// 실행 환경의 git 명령으로 특정 커밋의 파일을 읽는다. 작업 폴더의 파일은 건드리지 않는다.
import { execFileSync } from 'node:child_process';

export interface TreeFile {
  path: string;
  oid: string;
  size: number;
}

const run = (cwd: string, args: string[], input?: string) =>
  execFileSync('git', args, { cwd, input, maxBuffer: 1024 * 1024 * 1024 });

const assertCommit = (commit: string) => {
  if (!/^[0-9a-f]{40,64}$/.test(commit)) throw new Error(`커밋 ID 가 아닙니다: ${commit}`);
};

export const findMergeBase = (cwd: string, base: string, head: string): string => {
  [base, head].forEach(assertCommit);
  return run(cwd, ['merge-base', base, head]).toString().trim();
};

/** 일반 파일만 돌려준다. 심볼릭 링크와 서브모듈은 소스가 아니다. */
export const listFiles = (cwd: string, commit: string): TreeFile[] => {
  assertCommit(commit);
  return run(cwd, ['ls-tree', '-r', '-z', '-l', '--full-tree', commit])
    .toString()
    .split('\0')
    .filter(Boolean)
    .flatMap((line) => {
      const tab = line.indexOf('\t');
      const [mode, , oid, size] = line.slice(0, tab).split(/ +/);
      return mode.startsWith('100') ? [{ path: line.slice(tab + 1), oid, size: Number(size) }] : [];
    });
};

/** 파일마다 git 을 띄우지 않도록 한 번에 읽는다. */
export const readFiles = (cwd: string, files: TreeFile[]): string[] => {
  if (files.length === 0) return [];
  const output = run(cwd, ['cat-file', '--batch'], `${files.map((f) => f.oid).join('\n')}\n`);
  let offset = 0;
  return files.map(({ path }) => {
    const headerEnd = output.indexOf('\n', offset);
    const [, type, size] = output.toString('utf8', offset, headerEnd).split(' ');
    if (type !== 'blob') throw new Error(`파일을 읽을 수 없습니다: ${path}`);
    const start = headerEnd + 1;
    offset = start + Number(size) + 1;
    return output.toString('utf8', start, start + Number(size));
  });
};
