import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRepo } from './helpers/gitRepo';
import { GitHistoryAnalyzer } from '../src/services/GitHistoryAnalyzer';
import { ProjectExtractor } from '../src/services/ProjectExtractor';

let repo;

const analyzer = { loadLanguage: async () => {}, extractClassMetadata: () => new Map() };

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
    const { projectMap } = await new ProjectExtractor().fromLocalGit(repo.pickFolder(), analyzer);
    expect([...projectMap.keys()]).toEqual(['src/A.js']);
    expect(projectMap.get('src/A.js').content).toContain('run()');
  });

  it('커밋 기록을 분석한다', async () => {
    const result = await GitHistoryAnalyzer.analyzeLocalFiles(repo.pickFolder(), {
      repoUrl: '', executors: [], directory: '', branch: 'HEAD', startCommit: '', endCommit: '',
    });
    expect(result.branches).toEqual(['main']);
    expect(result.commits.map((c) => [c.message, c.added, c.deleted])).toEqual([['first', 1, 0], ['second', 3, 1]]);
  });
});
