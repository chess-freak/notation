import { Buffer } from 'node:buffer';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GitHistoryAnalyzer } from '../src/services/GitHistoryAnalyzer';
import { createRepo } from './helpers/gitRepo';

const filters = { repoUrl: '', executors: [], directory: '', branch: 'HEAD', startCommit: '', endCommit: '' };
const text = (count, prefix) => Array.from({ length: count }, (_, i) => `${prefix} ${i}\n`).join('');
const binary = (size) => Buffer.from(Array.from({ length: size }, (_, i) => (i % 7 === 0 ? 0 : 10)));

let repo;
const analyze = (extra = {}) => GitHistoryAnalyzer.analyzeLocalFiles(repo.pickFolder(), { ...filters, ...extra });
const byMessage = (result) => Object.fromEntries(result.commits.map((c) => [c.message, [c.added, c.deleted]]));

beforeAll(() => {
  repo = createRepo();
  repo.write('src/a.txt', text(10, 'a'));
  repo.write('docs/deep/readme.txt', text(3, 'doc'));
  repo.commit('init');

  repo.git('switch', '-q', '-c', 'feature');
  repo.write('src/feature.txt', text(20, 'f'));
  repo.commit('feature');
  repo.git('switch', '-q', 'main');
  repo.write('src/a.txt', text(12, 'a'));
  repo.commit('main work');
  repo.git('merge', '-q', '--no-ff', '-m', 'merge', 'feature');

  repo.write('src/image.bin', binary(5000));
  repo.commit('add binary');
  repo.write('src/image.bin', binary(9000));
  repo.commit('change binary');
  repo.write('src/a.txt', binary(100));
  repo.commit('text to binary');
});
afterAll(() => repo.remove());

describe('Git 히스토리 수치', () => {
  it('병합한 브랜치의 변경을 한 번만 센다', async () => {
    const result = await analyze();
    expect(byMessage(result).feature).toEqual([20, 0]);
    expect(byMessage(result).merge).toEqual([0, 0]);
  });

  it('바이너리는 줄 수에서 빼고, 텍스트가 바이너리가 되면 삭제로 센다', async () => {
    const result = byMessage(await analyze());
    expect(result['add binary']).toEqual([0, 0]);
    expect(result['change binary']).toEqual([0, 0]);
    expect(result['text to binary']).toEqual([0, 12]);
  });

  it('누적 값이 마지막 상태의 줄 수와 같다', async () => {
    const result = await analyze();
    // src/feature.txt 20줄 + docs/deep/readme.txt 3줄
    expect(result.commits.at(-1).cumulative).toBe(23);
  });

  it('폴더를 지정해 분석해도 다른 폴더로 바꿀 수 있다', async () => {
    const result = await analyze({ directory: 'docs' });
    expect(result.commits.at(-1).cumulative).toBe(3);
    expect(GitHistoryAnalyzer.applyFilters(result, filters).commits.at(-1).cumulative).toBe(23);
  });

  it('바뀌지 않은 폴더도 목록에 남는다', async () => {
    const result = await analyze();
    expect(result.directoryOptions).toEqual(['docs', 'docs/deep', 'src']);
  });

  it('로컬 분석 결과에는 입력해 둔 원격 URL을 붙이지 않는다', async () => {
    const result = await analyze({ repoUrl: 'https://github.com/o/other' });
    expect(result.repoUrl).toBe('');
  });
});
