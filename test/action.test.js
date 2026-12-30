import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRepo } from './helpers/gitRepo';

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
    expect(summary).toContain('추가 1 / 삭제 0 / 변경 2');
    expect(summary).toContain('+ PaymentService (추가)');
    expect(summary).toContain('-     필드: private paidAt: String');
    expect(summary).toContain('+     메서드: private cancel(): void');
    expect(summary).toContain('class PaymentService["[+] PaymentService"]');
    expect(summary).not.toContain('Other');
    expect(summary).not.toContain('Skip');
  });

  it('max-classes 를 넘으면 그림을 뺀다', () => {
    const { summary } = run({ 'INPUT_MAX-CLASSES': '1' });
    expect(summary).toContain('다이어그램은 생략');
    expect(summary).not.toContain('classDiagram');
  });

  it('paths 로 범위를 좁힌다', () => {
    expect(run({ INPUT_PATHS: 'lib/**', INPUT_EXCLUDE: '' }).summary).toContain('추가 0 / 삭제 0 / 변경 1');
  });

  it('실패해도 경고만 남기고 성공으로 끝낸다', () => {
    expect(run({}, {}).log).toContain('::warning title=Notation::');
  });
});
