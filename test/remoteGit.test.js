import git from 'isomorphic-git';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { cloneRepository } from '../src/services/repository';
import { createRepo } from './helpers/gitRepo';
import { serveRepo } from './helpers/gitServer';

let repo;
let server;

beforeAll(async () => {
  repo = createRepo();
  repo.write('src/A.js', 'class A {}\n');
  repo.write('node_modules/dep/index.js', 'class Dep {}\n');
  repo.write('src/Big.js', `// ${'x'.repeat(600 * 1024)}\n`);
  repo.write('README.md', '# readme\n');
  repo.commit('first');
  repo.git('tag', 'v1');
  repo.git('switch', '-q', '-c', 'feature');
  repo.write('src/B.js', 'class B {}\n');
  repo.commit('second');
  repo.git('switch', '-q', 'main');
  // GitHub 처럼 브랜치에 없는 PR 커밋을 둔다.
  repo.git('switch', '-q', '--detach');
  repo.write('src/C.js', 'class C {}\n');
  repo.commit('from pull request');
  repo.git('update-ref', 'refs/pull/7/head', 'HEAD');
  repo.git('switch', '-q', 'main');
  server = await serveRepo(repo.root);
});
afterAll(async () => {
  await server.close();
  repo.remove();
});

/** 외부 CORS 프록시 대신 로컬 서버에서 받는다. */
const withoutProxy = () => ['clone', 'fetch'].map((name) => {
  const original = git[name];
  return vi.spyOn(git, name).mockImplementation((options) => original({ ...options, corsProxy: undefined }));
});

it('작업 파일과 태그를 받지 않고 복제해, 고른 커밋의 소스를 읽는다', async () => {
  const spies = withoutProxy();
  const opened = await cloneRepository(server.url, 'HEAD');

  const head = await opened.resolve('HEAD');
  const { files, tooLarge } = await opened.readSources(head);
  expect(files).toEqual([{ path: 'src/A.js', content: 'class A {}\n' }]);
  expect(tooLarge).toEqual(['src/Big.js']);
  await expect(opened.fs.stat('/repo/src/A.js')).rejects.toThrow('ENOENT');
  expect(await git.listTags({ fs: opened.fs, dir: '/repo' })).toEqual([]);

  // 다른 브랜치는 고를 때 받아 온다.
  const feature = await opened.resolve('feature');
  expect((await opened.log(feature)).map((c) => [c.message, Boolean(c.parent)])).toEqual([['second', true], ['first', false]]);
  expect((await opened.readSources(feature)).files.map((f) => f.path)).toEqual(['src/A.js', 'src/B.js']);
  spies.forEach((spy) => spy.mockRestore());
});

it('브랜치에 없는 PR 커밋도 받아 온다', async () => {
  const spies = withoutProxy();
  const opened = await cloneRepository(server.url, 'pull/7/head');

  const head = await opened.resolve('pull/7/head');
  expect((await opened.log(head)).map((c) => c.message)).toEqual(['from pull request', 'first']);
  spies.forEach((spy) => spy.mockRestore());
});
