import { Buffer } from 'buffer';
import git, { type WalkerEntry } from 'isomorphic-git';
import { diffLineCounts } from './lineDiff';
import { findRenames, type FileContent } from './renames';
import { createLocalGitFs, type VirtualFileSystem } from './gitFs';
import { getCommitExecutor } from './repository';

if (typeof window !== 'undefined' && !window.Buffer) {
  (window as Window & typeof globalThis & { Buffer?: typeof Buffer }).Buffer = Buffer;
}

export interface GitHistoryFilters {
  repoUrl: string;
  executors: string[];
  directory: string;
  branch: string;
  startCommit: string;
  endCommit: string;
}

export interface GitHistoryCommitPoint {
  oid: string;
  shortOid: string;
  message: string;
  executor: string;
  date: string;
  added: number;
  deleted: number;
  /** 파일을 옮기면서 그대로 남은 줄. 추가·삭제에는 넣지 않는다. */
  moved: number;
  cumulative: number;
}

export interface GitHistoryCommitOption {
  oid: string;
  shortOid: string;
  message: string;
  executor: string;
  date: string;
}

export interface GitHistoryFileChange {
  path: string;
  added: number;
  deleted: number;
  /** 옮긴 파일의 옛 경로와, 옮기면서 그대로 남은 줄 수 */
  from?: string;
  moved?: number;
}

export interface GitHistoryRawCommit {
  oid: string;
  shortOid: string;
  message: string;
  executor: string;
  date: string;
  files: GitHistoryFileChange[];
}

export interface GitHistoryAnalysisResult {
  repoUrl?: string;
  executors: string[];
  branches: string[];
  commitOptions: GitHistoryCommitOption[];
  directoryOptions: string[];
  directory: string;
  branch: string;
  commits: GitHistoryCommitPoint[];
  rawCommits: GitHistoryRawCommit[];
}

const decoder = new TextDecoder();

const normalizeDirectory = (directory: string) =>
  directory.trim().replace(/^\/+|\/+$/g, '');

const isUnderDirectory = (filepath: string, directory: string) => {
  const normalized = normalizeDirectory(directory);
  return !normalized || filepath === normalized || filepath.startsWith(`${normalized}/`);
};

const addDirectoryOptions = (directories: Set<string>, filepath: string) => {
  const parts = filepath.split('/').filter(Boolean);
  parts.pop();
  let current = '';
  parts.forEach((part) => {
    current = current ? `${current}/${part}` : part;
    directories.add(current);
  });
};

/** git 과 같은 기준: 앞부분에 NUL 바이트가 있으면 바이너리다. */
const isBinary = (data: Uint8Array) => data.subarray(0, 8000).includes(0);

/** 줄 수를 셀 텍스트를 읽는다. 파일이 아니거나 바이너리면 내용이 없는 것으로 본다. */
const readEntryText = async (entry: WalkerEntry | null, type: string | null) => {
  if (!entry || type !== 'blob') return '';
  const data = await entry.content();
  return !data || isBinary(data) ? '' : decoder.decode(data);
};

export class GitHistoryAnalyzer {
  static getInitialFilters(): GitHistoryFilters {
    if (typeof window === 'undefined') {
      return { repoUrl: '', executors: [], directory: '', branch: 'HEAD', startCommit: '', endCommit: '' };
    }
    const params = new URLSearchParams(window.location.search);
    return {
      repoUrl: params.get('repo') || params.get('gitUrl') || '',
      executors: (params.get('executors') || params.get('authors') || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      directory: params.get('dir') || params.get('directory') || '',
      branch: params.get('branch') || 'HEAD',
      startCommit: params.get('start') || params.get('startCommit') || '',
      endCommit: params.get('end') || params.get('endCommit') || '',
    };
  }

  static async analyzeLocalFiles(
    files: File[],
    filters: GitHistoryFilters,
    onProgress?: (message: string) => void,
  ): Promise<GitHistoryAnalysisResult> {
    const gitEntries = files.filter((file) => file.webkitRelativePath.includes('.git/'));
    if (gitEntries.length === 0) throw new Error('No .git directory found');

    const pathPrefix = gitEntries[0].webkitRelativePath.split('.git/')[0];
    const fs = createLocalGitFs(files, pathPrefix);
    // 로컬 결과가 입력란에 남아 있던 원격 URL 의 것으로 보이지 않게 비운다.
    return this.analyzeFs(fs, { dir: '/', gitdir: '/.git' }, { ...filters, repoUrl: '' }, onProgress);
  }

  static applyFilters(result: GitHistoryAnalysisResult, filters: GitHistoryFilters): GitHistoryAnalysisResult {
    const rawCommits = result.rawCommits || result.commits.map((commit) => ({
      oid: commit.oid,
      shortOid: commit.shortOid,
      message: commit.message,
      executor: commit.executor,
      date: commit.date,
      files: [{ path: result.directory === '/' ? '' : result.directory, added: commit.added, deleted: commit.deleted }],
    }));
    const startIndex = filters.startCommit
      ? rawCommits.findIndex((commit) => commit.oid.startsWith(filters.startCommit))
      : 0;
    const boundedStart = startIndex >= 0 ? startIndex : 0;
    const endIndex = filters.endCommit
      ? rawCommits.findIndex((commit) => commit.oid.startsWith(filters.endCommit))
      : rawCommits.length - 1;
    const boundedEnd = endIndex >= 0 ? endIndex : rawCommits.length - 1;
    const executorSet = new Set(filters.executors);
    let cumulative = 0;
    const commits = rawCommits
      .slice(Math.min(boundedStart, boundedEnd), Math.max(boundedStart, boundedEnd) + 1)
      .filter((commit) => executorSet.size === 0 || executorSet.has(commit.executor))
      .map((commit) => {
        const stat = commit.files.reduce((sum, file) => {
          const here = isUnderDirectory(file.path, filters.directory);
          const there = file.from === undefined ? here : isUnderDirectory(file.from, filters.directory);
          const moved = file.moved ?? 0;
          // 폴더 안팎으로 옮긴 줄은 그 폴더에서 보면 추가나 삭제다.
          return {
            added: sum.added + (here ? file.added + (there ? 0 : moved) : 0),
            deleted: sum.deleted + (there ? file.deleted + (here ? 0 : moved) : 0),
            moved: sum.moved + (here && there ? moved : 0),
          };
        }, { added: 0, deleted: 0, moved: 0 });
        cumulative += stat.added - stat.deleted;
        return {
          oid: commit.oid,
          shortOid: commit.shortOid,
          message: commit.message,
          executor: commit.executor,
          date: commit.date,
          added: stat.added,
          deleted: stat.deleted,
          moved: stat.moved,
          cumulative,
        };
      });

    return {
      ...result,
      directory: normalizeDirectory(filters.directory) || '/',
      branch: filters.branch || result.branch,
      commits,
      rawCommits,
    };
  }

  static async analyzeFs(
    fs: VirtualFileSystem,
    location: { dir: string; gitdir?: string },
    filters: GitHistoryFilters,
    onProgress?: (message: string) => void,
    /** `refs` 는 분석을 시작할 커밋들, `shouldStop` 은 필요 없어진 분석을 멈춘다. */
    { refs, shouldStop }: { refs?: string[]; shouldStop?: () => boolean } = {},
  ): Promise<GitHistoryAnalysisResult> {
    // 압축된 객체를 커밋마다 다시 읽지 않도록 공유한다.
    const cache = {};
    const branches = await git.listBranches({ fs, ...location }).catch(() => []);
    const branch = filters.branch || 'HEAD';
    const logs = (await Promise.all((refs ?? [branch]).map((ref) => git.log({ fs, ...location, cache, ref, depth: 10000 })))).flat();
    // isomorphic-git 은 갈라졌다 합쳐진 조상 커밋을 두 번 돌려줄 수 있다.
    const uniqueLogs = [...new Map(logs.map((entry) => [entry.oid, entry])).values()];
    const newestFirst = uniqueLogs.map((entry) => ({ ...entry.commit, oid: entry.oid }));
    const commitOptions = newestFirst.map((commit) => ({
      oid: commit.oid,
      shortOid: commit.oid.slice(0, 7),
      message: commit.message.split('\n')[0],
      executor: getCommitExecutor(commit),
      date: new Date((commit.committer.timestamp || commit.author.timestamp) * 1000).toISOString().slice(0, 10),
    }));
    const oldestFirst = [...newestFirst].reverse();
    const executors = Array.from(new Set(oldestFirst.map((commit) => getCommitExecutor(commit)).filter(Boolean))).sort();

    const directories = new Set<string>();
    const rawCommits: GitHistoryRawCommit[] = [];
    for (let index = 0; index < oldestFirst.length; index += 1) {
      if (shouldStop?.()) throw new Error('히스토리 분석을 중단했습니다.');
      // 뒤에서 분석하는 동안에도 화면이 반응하도록 가끔 차례를 넘긴다.
      if (index % 10 === 0) await new Promise((resolve) => setTimeout(resolve));
      const commit = oldestFirst[index];
      const oid = commit.oid;
      onProgress?.(`${index + 1}/${oldestFirst.length} ${oid.slice(0, 7)} 분석 중`);
      const parent = commit.parent[0];
      const files: GitHistoryFileChange[] = [];
      const removed: FileContent[] = [];
      const added: FileContent[] = [];

      // 병합 커밋의 변경은 합쳐진 브랜치의 커밋에서 이미 셌다.
      if (commit.parent.length < 2) {
        await git.walk({
          fs,
          ...location,
          cache,
          trees: parent
            ? [git.TREE({ ref: parent }), git.TREE({ ref: oid })]
            : [git.TREE({ ref: oid })],
          map: async (filepath, entries) => {
            if (filepath === '.') return;
            const [beforeEntry, afterEntry] = parent ? entries : [null, entries[0]];
            const beforeOid = beforeEntry ? await beforeEntry.oid() : null;
            const afterOid = afterEntry ? await afterEntry.oid() : null;
            // null 을 돌려주면 내용이 같은 폴더의 하위 항목은 방문하지 않는다.
            if (beforeOid === afterOid) return null;

            addDirectoryOptions(directories, filepath);
            const beforeType = beforeEntry ? await beforeEntry.type() : null;
            const afterType = afterEntry ? await afterEntry.type() : null;
            const before = await readEntryText(beforeEntry, beforeType);
            const after = await readEntryText(afterEntry, afterType);
            // 지우거나 더한 파일은 옮긴 것인지 다 모은 뒤에 정한다.
            if (before && !afterEntry) removed.push({ path: filepath, oid: beforeOid!, text: before });
            else if (after && !beforeEntry) added.push({ path: filepath, oid: afterOid!, text: after });
            const stat = diffLineCounts(before, after);
            // 폴더 필터는 나중에 바꿀 수 있으므로 applyFilters 에서만 적용한다.
            if (stat.added > 0 || stat.deleted > 0) {
              files.push({ path: filepath, added: stat.added, deleted: stat.deleted });
            }
            return filepath;
          },
        });
      }

      const byPath = new Map(files.map((file) => [file.path, file]));
      for (const { from, to } of findRenames(removed, added)) {
        const stat = diffLineCounts(from.text, to.text);
        const total = byPath.get(to.path)!.added;
        files.splice(files.indexOf(byPath.get(from.path)!), 1);
        Object.assign(byPath.get(to.path)!, { ...stat, from: from.path, moved: total - stat.added });
      }

      rawCommits.push({
        oid,
        shortOid: oid.slice(0, 7),
        message: commit.message.split('\n')[0],
        executor: getCommitExecutor(commit),
        date: new Date((commit.committer.timestamp || commit.author.timestamp) * 1000).toISOString().slice(0, 10),
        files,
      });
    }

    const baseResult: GitHistoryAnalysisResult = {
      repoUrl: filters.repoUrl,
      executors,
      branches,
      commitOptions,
      directoryOptions: Array.from(directories).sort(),
      directory: normalizeDirectory(filters.directory) || '/',
      branch,
      commits: [],
      rawCommits,
    };
    return this.applyFilters(baseResult, filters);
  }
}
