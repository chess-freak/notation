import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRepo } from './helpers/gitRepo';
import { GitHistoryAnalyzer } from '../src/services/GitHistoryAnalyzer';
import { openLocalRepository } from '../src/services/repository';

let repo;

beforeAll(() => {
  repo = createRepo();
  repo.write('src/A.js', 'class A {}\n');
  repo.commit('first');
  repo.write('src/A.js', 'class A {\n  run() {}\n}\n');
  repo.commit('second');
});
afterAll(() => repo.remove());

describe.each(['느슨한 객체', '압축된 객체'])('로컬 Git 폴더 (%s)', (mode) => {
  beforeAll(() => {
    if (mode === '압축된 객체') repo.git('gc', '-q');
  });

  it('HEAD의 소스 파일을 읽는다', async () => {
    const opened = openLocalRepository(repo.pickFolder());
    const { files } = await opened.readSources(await opened.resolve('HEAD'));
    expect(files.map((f) => f.path)).toEqual(['src/A.js']);
    expect(files[0].content).toContain('run()');
  });

  it('지난 커밋과 브랜치를 읽는다', async () => {
    const opened = openLocalRepository(repo.pickFolder());
    expect(await opened.branches()).toEqual(['main']);
    const commits = await opened.log(await opened.resolve('main'));
    expect(commits.map((c) => c.message)).toEqual(['second', 'first']);
    expect((await opened.readSources(commits[0].parent)).files[0].content).toBe('class A {}\n');
  });

  it('커밋 기록을 분석한다', async () => {
    const result = await GitHistoryAnalyzer.analyzeLocalFiles(repo.pickFolder(), {
      repoUrl: '', executors: [], directory: '', branch: 'HEAD', startCommit: '', endCommit: '',
    });
    expect(result.branches).toEqual(['main']);
    expect(result.commits.map((c) => [c.message, c.added, c.deleted])).toEqual([['first', 1, 0], ['second', 3, 1]]);
  });
});
