import { randomUUID } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, join, matchesGlob } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import {
  analyzeSnapshot, CodeAnalyzer, compareSnapshots, isIgnoredPath, isSupportedPath, MAX_FILE_SIZE, type Snapshot,
} from '@notation/core';
import { GitHubError, MARKER, upsertComment } from './comment.ts';
import { findMergeBase, listFiles, readFiles } from './git.ts';
import { renderReport, renderSummary } from './report.ts';
import { viewerUrl } from './viewerUrl.ts';

// src 와 dist 는 저장소 루트에서 같은 깊이다.
const WASM_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../../public');
// Job Summary 는 1 MiB 까지다. 한글은 한 글자가 3바이트다.
const MAX_SUMMARY_LENGTH = 300_000;

const input = (name: string) => process.env[`INPUT_${name.toUpperCase()}`]?.trim() ?? '';
const patterns = (name: string) => input(name).split(/[\n,]/).map((p) => p.trim()).filter(Boolean);

const readSnapshot = async (analyzer: CodeAnalyzer, cwd: string, commit: string): Promise<Snapshot> => {
  const include = patterns('paths');
  const exclude = patterns('exclude');
  const matches = (path: string, list: string[]) => list.some((pattern) => matchesGlob(path, pattern));

  const files = listFiles(cwd, commit).filter(({ path }) => isSupportedPath(path) && !isIgnoredPath(path)
    && (include.length === 0 || matches(path, include)) && !matches(path, exclude));

  // 너무 큰 파일을 조용히 빼면, 커져서 넘은 파일의 클래스가 삭제된 것처럼 보인다.
  const readable = files.filter((file) => file.size <= MAX_FILE_SIZE);
  const tooLarge = files.filter((file) => file.size > MAX_FILE_SIZE).map((file) => file.path);

  const contents = readFiles(cwd, readable);
  const snapshot = await analyzeSnapshot(analyzer, readable.map(({ path }, i) => ({ path, content: contents[i] })));
  return { ...snapshot, failedFiles: [...snapshot.failedFiles, ...tooLarge] };
};

const escapeCommand = (message: string) => message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const annotate = (level: 'notice' | 'warning', message: string) =>
  console.log(`::${level} title=notation::${escapeCommand(message)}`);

/** 전체 내용이 있는 Job Summary 는 실행 결과 화면에 있다. */
const runUrl = () => {
  const { GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: repository, GITHUB_RUN_ID: id } = process.env;
  return server && repository && id ? `${server}/${repository}/actions/runs/${id}` : undefined;
};

/** 댓글을 달지 못해도 결과는 Job Summary 에 남아 있으므로 실패로 처리하지 않는다. */
const comment = async (pullNumber: number, body: string, hasChanges: boolean) => {
  if (input('comment') === 'false') return;
  const token = input('github-token');
  if (!token) return annotate('notice', 'github-token 이 없어 PR 댓글을 건너뛰었습니다.');

  const target = {
    apiUrl: process.env.GITHUB_API_URL || 'https://api.github.com',
    repository: process.env.GITHUB_REPOSITORY ?? '',
    pullNumber,
    token,
  };
  try {
    console.log(`PR 댓글: ${await upsertComment(target, body, { hasChanges })}`);
  } catch (error) {
    // fork 에서 온 PR 의 토큰은 읽기 권한만 있어 403 이 난다.
    if (error instanceof GitHubError && error.status === 403) {
      return annotate('notice', 'PR 댓글을 쓸 권한이 없어 Job Summary 에만 결과를 남겼습니다.');
    }
    annotate('warning', `PR 댓글 실패: ${error instanceof Error ? error.message : error}`);
  }
};

const main = async () => {
  const cwd = process.env.GITHUB_WORKSPACE || process.cwd();
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH ?? '', 'utf8'));
  const pull = event.pull_request;
  if (!pull) throw new Error('pull_request 이벤트에서만 동작합니다.');

  // 대상 브랜치의 최신 커밋과 비교하면 남이 올린 변경이 섞이므로, 갈라진 지점을 기준으로 한다.
  const base = findMergeBase(cwd, pull.base.sha, pull.head.sha);

  const analyzer = new CodeAnalyzer({ locateWasm: (name) => join(WASM_DIR, name) });
  await analyzer.init();
  const before = await readSnapshot(analyzer, cwd, base);
  const after = await readSnapshot(analyzer, cwd, pull.head.sha);

  const comparison = compareSnapshots(before, after);
  const maxClasses = Number(input('max-classes')) || 30;
  const report = renderReport(comparison, before, after, { maxClasses, maxLength: MAX_SUMMARY_LENGTH });
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);

  // 로그에도 남긴다. 파일 내용이 `::` 로 시작하는 워크플로 명령으로 읽히지 않게 막는다.
  const token = randomUUID();
  console.log(`::stop-commands::${token}\n${report}\n::${token}::`);

  const hasChanges = comparison.added.length + comparison.removed.length + comparison.changed.length > 0;
  // 웹에서 열 수 없는 저장소는 Job Summary 로 안내한다.
  const detailUrl = viewerUrl({
    viewerUrl: input('viewer-url'),
    serverUrl: process.env.GITHUB_SERVER_URL ?? '',
    repository: process.env.GITHUB_REPOSITORY ?? '',
    isPrivate: event.repository?.private !== false,
    pullNumber: pull.number,
    base,
    head: pull.head.sha,
  }) ?? runUrl();
  const body = `${MARKER}\n${renderSummary(comparison, { detailUrl })}`;
  await comment(pull.number, body, hasChanges);
};

try {
  await main();
} catch (error) {
  // 분석 오류 때문에 PR 병합이 막히지 않게, 경고만 남기고 성공으로 끝낸다.
  annotate('warning', error instanceof Error ? error.message : String(error));
}
