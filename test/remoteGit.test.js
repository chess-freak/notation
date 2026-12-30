import git from 'isomorphic-git';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { ProjectExtractor } from '../src/services/ProjectExtractor';
import { createRepo } from './helpers/gitRepo';
import { serveRepo } from './helpers/gitServer';

let repo;
let server;

beforeAll(async () => {
  repo = createRepo();
  repo.write('src/A.js', 'class A {}\n');
  repo.write('README.md', '# readme\n');
  repo.commit('first');
  repo.git('tag', 'v1');
  server = await serveRepo(repo.root);
});
afterAll(async () => {
  await server.close();
  repo.remove();
});

it('작업 파일과 태그를 받지 않고 복제해 소스 파일을 읽는다', async () => {
  const clone = git.clone;
  let cloned;
  // 외부 CORS 프록시 대신 로컬 서버에서 받는다.
  const spy = vi.spyOn(git, 'clone').mockImplementation((options) => {
    cloned = options;
    return clone({ ...options, corsProxy: undefined });
  });
  const analyzer = { loadLanguage: async () => {}, extractClassMetadata: () => new Map() };

  const { projectMap } = await new ProjectExtractor().fromRemoteGit(server.url, analyzer);
  spy.mockRestore();

  expect([...projectMap.keys()]).toEqual(['src/A.js']);
  expect(projectMap.get('src/A.js').content).toBe('class A {}\n');
  await expect(cloned.fs.stat('/repo/src/A.js')).rejects.toThrow('ENOENT');
  expect(await git.listTags({ fs: cloned.fs, dir: '/repo' })).toEqual([]);
});
