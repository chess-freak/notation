import { execFile, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRepo } from './helpers/gitRepo';
import { viewerUrl } from '../packages/action/src/viewerUrl';
import { readViewParams } from '../src/services/viewParams';

const main = fileURLToPath(new URL('../packages/action/src/main.ts', import.meta.url));

let repo;
let base;
let head;

const sha = (ref) => repo.git('rev-parse', ref).trim();

beforeAll(() => {
  repo = createRepo();
  repo.write('src/Order.java', 'class Order { private String paidAt; }');
  repo.write('src/OrderService.java', 'class OrderService { private Order order; }');
  repo.write('lib/Skip.java', 'class Skip {}');
  repo.commit('first');
  repo.git('checkout', '-q', '-b', 'feature');
  repo.write('src/Order.java', 'class Order {}');
  repo.write('src/PaymentService.java', 'class PaymentService {}');
  repo.write('src/OrderService.java', 'class OrderService { private Order order; private PaymentService pay; void cancel() {} }');
  repo.write('lib/Skip.java', 'class Skip { int changed; }');
  repo.commit('feature');
  head = sha('HEAD');
  // 갈라진 뒤에 대상 브랜치에 올라온 변경은 결과에 섞이지 않아야 한다.
  repo.git('checkout', '-q', 'main');
  repo.write('src/Other.java', 'class Other {}');
  repo.commit('other');
  base = sha('HEAD');
});
afterAll(() => repo.remove());

const run = (inputs = {}, event = { pull_request: { base: { sha: base }, head: { sha: head } } }) => {
  const eventPath = path.join(repo.root, '.git', 'event.json');
  const summaryPath = path.join(repo.root, '.git', 'summary.md');
  writeFileSync(eventPath, JSON.stringify(event));
  writeFileSync(summaryPath, '');
  const log = execFileSync(process.execPath, [main], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GITHUB_WORKSPACE: repo.root,
      GITHUB_EVENT_PATH: eventPath,
      GITHUB_STEP_SUMMARY: summaryPath,
      INPUT_EXCLUDE: 'lib/**',
      ...inputs,
    },
  });
  return { log, summary: readFileSync(summaryPath, 'utf8') };
};

describe('Job Summary', () => {
  it('갈라진 지점과 비교한 구조 변화를 남긴다', () => {
    const { summary } = run();
    expect(summary).toContain('**변경 2** · **추가 1**');
    expect(summary).toContain('| `src/PaymentService.java` | `PaymentService` |');
    expect(summary).toContain('- private paidAt: String');
    expect(summary).toContain('+ private cancel(): void');
    expect(summary).toContain('class PaymentService["[+] PaymentService"]');
    expect(summary).not.toContain('Other');
    expect(summary).not.toContain('Skip');
  });

  it('파일만 옮긴 클래스는 추가와 삭제가 아니라 이동으로 보여 준다', () => {
    repo.git('checkout', '-q', 'feature');
    repo.git('mv', 'src/PaymentService.java', 'src/Pay.java');
    repo.commit('move');
    const moved = sha('HEAD');
    repo.git('reset', '-q', '--hard', head);
    repo.git('checkout', '-q', 'main');

    const { summary } = run({}, { pull_request: { base: { sha: head }, head: { sha: moved } } });
    expect(summary).toContain('**이동 1**');
    expect(summary).toContain('| `PaymentService` | `src/PaymentService.java` | `src/Pay.java` |');
    expect(summary).not.toContain('### 추가');
    expect(summary).not.toContain('classDiagram');
  });

  it('max-classes 를 넘으면 그림을 뺀다', () => {
    const { summary } = run({ 'INPUT_MAX-CLASSES': '1' });
    expect(summary).toContain('다이어그램은 생략');
    expect(summary).not.toContain('classDiagram');
  });

  it('paths 로 범위를 좁힌다', () => {
    expect(run({ INPUT_PATHS: 'lib/**', INPUT_EXCLUDE: '' }).summary).toContain('**변경 1**');
  });

  it('실패해도 경고만 남기고 성공으로 끝낸다', () => {
    expect(run({}, {}).log).toContain('::warning title=notation::');
  });
});

describe('PR 댓글', () => {
  let server;
  let comments;
  let status;
  let requests;

  beforeAll(async () => {
    server = createServer((req, res) => {
      let data = '';
      req.on('data', (chunk) => { data += chunk; });
      req.on('end', () => {
        requests.push(`${req.method} ${req.url}`);
        const respond = (code, value) => { res.writeHead(code); res.end(JSON.stringify(value)); };
        if (status !== 200) return respond(status, { message: 'Resource not accessible by integration' });
        if (req.method === 'GET') {
          const page = Number(new URL(req.url, 'http://x').searchParams.get('page'));
          return respond(200, comments.slice((page - 1) * 100, page * 100));
        }
        const { body } = JSON.parse(data);
        if (req.method === 'POST') comments.push({ id: comments.length + 1, body, user: { type: 'Bot' } });
        else comments.find((c) => c.id === Number(req.url.split('/').pop())).body = body;
        return respond(200, {});
      });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  });
  afterAll(() => server.close());
  beforeEach(() => { comments = []; requests = []; status = 200; });

  // 가짜 API 서버가 같은 프로세스에 있으므로 비동기로 실행한다.
  const post = async (inputs = {}, headSha = head) => {
    const eventPath = path.join(repo.root, '.git', 'event.json');
    writeFileSync(eventPath, JSON.stringify({ pull_request: { number: 7, base: { sha: base }, head: { sha: headSha } } }));
    const { stdout } = await promisify(execFile)(process.execPath, [main], {
      env: {
        ...process.env,
        GITHUB_WORKSPACE: repo.root,
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_STEP_SUMMARY: path.join(repo.root, '.git', 'summary.md'),
        GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`,
        GITHUB_REPOSITORY: 'owner/repo',
        'INPUT_GITHUB-TOKEN': 'test-token',
        INPUT_EXCLUDE: 'lib/**',
        ...inputs,
      },
    });
    return stdout;
  };
  /** PR 에서 변경을 모두 되돌린 상태 */
  const unchanged = () => repo.git('merge-base', base, head).trim();

  it('여러 번 실행해도 댓글은 하나다', async () => {
    await post();
    await post();
    expect(comments).toHaveLength(1);
    expect(comments[0].body.startsWith('<!-- notation-structure -->\n## notation 구조 변화')).toBe(true);
    expect(requests.filter((r) => !r.startsWith('GET'))).toEqual([
      'POST /repos/owner/repo/issues/7/comments', 'PATCH /repos/owner/repo/issues/comments/1',
    ]);
  });

  it('댓글은 요약만 담고 실행 결과로 연결한다', async () => {
    await post({ GITHUB_SERVER_URL: 'https://github.com', GITHUB_RUN_ID: '42' });
    const [{ body }] = comments;
    expect(body).toContain('**변경 2** · **추가 1**');
    expect(body).toContain('- **추가:** `PaymentService`');
    expect(body).toContain('[자세히 보기](https://github.com/owner/repo/actions/runs/42)');
    expect(body).not.toContain('paidAt');
    expect(body).not.toContain('classDiagram');
  });

  it('구조 변화가 없으면 달지 않고, 이미 단 댓글은 고친다', async () => {
    await post({}, unchanged());
    expect(comments).toEqual([]);
    await post();
    await post({}, unchanged());
    expect(comments).toHaveLength(1);
    expect(comments[0].body).toContain('구조 변화 없음');
  });

  it('사람이 표식을 적은 댓글은 건드리지 않고, 둘째 쪽의 댓글도 찾는다', async () => {
    const human = { id: 1, body: '<!-- notation-structure -->', user: { type: 'User' } };
    comments = [human, ...Array.from({ length: 100 }, (_, i) => ({ id: i + 2, body: 'hi', user: { type: 'Bot' } }))];
    await post();
    await post();
    expect(comments[0]).toEqual(human);
    expect(comments).toHaveLength(102);
  });

  it('권한이 없으면 안내만 남기고 성공으로 끝낸다', async () => {
    status = 403;
    const log = await post();
    expect(log).toContain('::notice title=notation::');
    expect(log).not.toContain('::warning');
  });

  it('comment: false 면 API 를 부르지 않는다', async () => {
    await post({ INPUT_COMMENT: 'false' });
    expect(requests).toEqual([]);
  });
});

describe('viewerUrl', () => {
  const target = {
    viewerUrl: 'https://example.github.io/notation/', serverUrl: 'https://github.com', repository: 'o/r',
    isPrivate: false, pullNumber: 7, base: 'a'.repeat(40), head: 'b'.repeat(40),
  };

  it('paths 와 exclude 를 웹에 넘긴다', () => {
    const url = viewerUrl({ ...target, paths: ['src/**'], exclude: ['**/*.{test,spec}.js', 'test/**'] });
    expect(readViewParams(new URL(url).search)).toMatchObject({
      paths: ['src/**'], exclude: ['**/*.{test,spec}.js', 'test/**'],
    });
  });

  it('PR 의 두 커밋을 비교하는 주소를 만든다', () => {
    expect(readViewParams(new URL(viewerUrl(target)).search)).toMatchObject({
      repoUrl: 'https://github.com/o/r.git', branch: 'pull/7/head', commit: target.head, compare: target.base,
    });
  });

  it('웹에서 열 수 없으면 만들지 않는다', () => {
    expect(viewerUrl({ ...target, isPrivate: true })).toBeUndefined();
    expect(viewerUrl({ ...target, viewerUrl: '' })).toBeUndefined();
    expect(viewerUrl({ ...target, serverUrl: 'https://github.example.com' })).toBeUndefined();
  });
});
