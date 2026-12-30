// 저장소를 한 번 열어 구조 분석과 히스토리 분석이 함께 쓴다.
import { Buffer } from 'buffer';
import git from 'isomorphic-git';
import http from 'isomorphic-git/http/web';
import { isIgnoredPath, isSupportedPath, MAX_FILE_SIZE, type SourceFile } from '@notation/core';
import { assertSafeRepoUrl } from './repoUrl';
import { nameFromFolder, nameFromUrl } from './projectName';
import { createLocalGitFs, createMemoryFs, type VirtualFileSystem } from './gitFs';

if (typeof window !== 'undefined' && !window.Buffer) {
  (window as Window & typeof globalThis & { Buffer?: typeof Buffer }).Buffer = Buffer;
}

const CORS_PROXY = 'https://cors.isomorphic-git.org';
const MAX_DEPTH = 10000;

export interface CommitInfo {
  oid: string;
  shortOid: string;
  message: string;
  executor: string;
  date: string;
  /** 첫 번째 부모. 받아 오지 않은 커밋이면 없다. */
  parent?: string;
  /** 받아 온 부모 전부 */
  parents: string[];
  /** 커밋한 시각(초). 여러 브랜치의 커밋을 합쳐 늘어놓는 데 쓴다. */
  time: number;
}

export interface Sources {
  files: SourceFile[];
  /** 너무 커서 읽지 않은 파일 */
  tooLarge: string[];
}

export interface Repository {
  /** 원격 저장소의 URL. 로컬 폴더는 비어 있다. */
  url: string;
  /** 화면 제목으로 쓰는 저장소 이름 */
  name: string;
  fs: VirtualFileSystem;
  location: { dir: string; gitdir?: string };
  branches(): Promise<string[]>;
  /** 브랜치(또는 `HEAD`)의 커밋 ID. 원격의 다른 브랜치는 이때 받아 온다. */
  resolve(branch: string): Promise<string>;
  /** `ref` 에서 거슬러 올라가는 커밋. 최신이 앞이다. */
  log(ref: string): Promise<CommitInfo[]>;
  readSources(oid: string): Promise<Sources>;
}

export const getCommitExecutor = (commit: {
  author: { name?: string; email?: string };
  committer: { name?: string; email?: string };
}) => commit.author.name || commit.author.email || commit.committer.name || commit.committer.email || 'Unknown';

const createRepository = (
  url: string,
  fs: VirtualFileSystem,
  location: { dir: string; gitdir?: string },
  cache: object,
): Pick<Repository, 'url' | 'fs' | 'location' | 'log' | 'readSources'> => ({
  url,
  fs,
  location,

  async log(ref) {
    const logs = await git.log({ fs, ...location, cache, ref, depth: MAX_DEPTH });
    // isomorphic-git 은 갈라졌다 합쳐진 조상 커밋을 두 번 돌려줄 수 있다.
    const unique = [...new Map(logs.map((entry) => [entry.oid, entry])).values()];
    const known = new Set(unique.map((entry) => entry.oid));
    return unique.map(({ oid, commit }) => ({
      oid,
      shortOid: oid.slice(0, 7),
      message: commit.message.split('\n')[0],
      executor: getCommitExecutor(commit),
      date: new Date((commit.committer.timestamp || commit.author.timestamp) * 1000).toISOString().slice(0, 10),
      parent: known.has(commit.parent[0]) ? commit.parent[0] : undefined,
      parents: commit.parent.filter((parent) => known.has(parent)),
      time: commit.committer.timestamp || commit.author.timestamp,
    }));
  },

  // Action 과 같은 규칙으로 읽어야 비교 결과가 같다.
  async readSources(oid) {
    const files: SourceFile[] = [];
    const tooLarge: string[] = [];
    await git.walk({
      fs,
      ...location,
      cache,
      trees: [git.TREE({ ref: oid })],
      map: async (filepath, [entry]) => {
        if (filepath === '.') return filepath;
        // null 을 돌려주면 그 폴더 안은 방문하지 않는다.
        if (!entry || isIgnoredPath(filepath)) return null;
        if ((await entry.type()) !== 'blob' || !isSupportedPath(filepath)) return filepath;
        const content = await entry.content();
        if (!content) return filepath;
        if (content.length > MAX_FILE_SIZE) tooLarge.push(filepath);
        else files.push({ path: filepath, content: new TextDecoder().decode(content) });
        return filepath;
      },
    });
    return { files, tooLarge };
  },
});

export const openLocalRepository = (picked: File[]): Repository => {
  const gitEntry = picked.find((file) => file.webkitRelativePath.includes('.git/'));
  if (!gitEntry) throw new Error('.git 폴더가 포함된 Git 저장소 폴더를 선택해주세요.');

  const prefix = gitEntry.webkitRelativePath.split('.git/')[0];
  const fs = createLocalGitFs(picked, prefix);
  // dir 은 작업 폴더이고, Git 데이터는 gitdir 에 있다.
  const location = { dir: '/', gitdir: '/.git' };
  const base = createRepository('', fs, location, {});

  return {
    ...base,
    name: nameFromFolder(prefix),
    branches: () => git.listBranches({ fs, ...location }),
    resolve: (branch) => git.resolveRef({ fs, ...location, ref: branch === 'HEAD' ? branch : `refs/heads/${branch}` }),
  };
};

export const listRemoteBranches = async (url: string): Promise<string[]> => {
  assertSafeRepoUrl(url);
  const refs = await git.listServerRefs({ http, url, corsProxy: CORS_PROXY, prefix: 'refs/heads/' });
  return refs.map((entry) => entry.ref.replace(/^refs\/heads\//, '')).filter(Boolean).sort();
};

/** `pull/7/head` 는 브랜치가 아니라 GitHub 가 PR 마다 두는 ref 다. */
export const getPullNumber = (branch: string): string | undefined => /^pull\/(\d+)\/head$/.exec(branch)?.[1];

export const cloneRepository = async (
  url: string,
  branch: string,
  onProgress?: (message: string) => void,
): Promise<Repository> => {
  assertSafeRepoUrl(url);
  const fs = createMemoryFs();
  const location = { dir: '/repo' };
  // 복제와 분석이 팩 파일 해석 결과를 함께 쓴다.
  const cache = {};
  const options = {
    fs,
    http,
    cache,
    ...location,
    url,
    corsProxy: CORS_PROXY,
    singleBranch: true,
    depth: MAX_DEPTH,
    onProgress: (event: { phase: string; loaded: number; total?: number }) => {
      onProgress?.(`Git ${event.phase}: ${event.loaded}${event.total ? ` / ${event.total}` : ''}`);
    },
  };
  // 소스는 Git 객체에서 바로 읽으므로 작업 파일을 풀지 않는다.
  await git.clone({ ...options, ref: branch === 'HEAD' || getPullNumber(branch) ? undefined : branch, noCheckout: true, noTags: true });

  const local = (name: string) => git.resolveRef({ fs, ...location, ref: name });
  return {
    ...createRepository(url, fs, location, cache),
    name: nameFromUrl(url),
    branches: () => listRemoteBranches(url),
    async resolve(name) {
      if (name === 'HEAD') return local('HEAD');
      if (getPullNumber(name)) {
        const { fetchHead } = await git.fetch({ ...options, ref: `refs/${name}`, tags: false });
        if (!fetchHead) throw new Error(`PR 의 커밋을 받지 못했습니다: ${name}`);
        return fetchHead;
      }
      try {
        return await local(`refs/heads/${name}`);
      } catch {
        const fetched = () => local(`refs/remotes/origin/${name}`);
        try {
          return await fetched();
        } catch {
          await git.fetch({ ...options, ref: name, tags: false });
          return fetched();
        }
      }
    },
  };
};
