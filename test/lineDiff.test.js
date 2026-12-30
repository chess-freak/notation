import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { diffLineCounts } from '../src/services/lineDiff';

const text = (lines) => lines.map((line) => `${line}\n`).join('');
const range = (size, prefix = 'line') => Array.from({ length: size }, (_, i) => `${prefix} ${i}`);

describe('줄 변경 수', () => {
  it('큰 파일을 전부 고치면 줄 수가 같아도 모두 센다', () => {
    expect(diffLineCounts(text(range(600)), text(range(600, 'new')))).toEqual({ added: 600, deleted: 600 });
  });

  it('큰 파일의 일부 수정을 센다', () => {
    const after = range(5000);
    after[10] = 'changed';
    after.splice(3000, 2);
    after.push('tail');
    expect(diffLineCounts(text(range(5000)), text(after))).toEqual({ added: 2, deleted: 3 });
  });

  it('생성, 삭제, 빈 파일', () => {
    expect(diffLineCounts('', 'a\nb\n')).toEqual({ added: 2, deleted: 0 });
    expect(diffLineCounts('a\nb', '')).toEqual({ added: 0, deleted: 2 });
    expect(diffLineCounts('a\n', 'a\n')).toEqual({ added: 0, deleted: 0 });
    expect(diffLineCounts('a', 'a\n')).toEqual({ added: 1, deleted: 1 });
  });

  it('git diff --numstat 과 같다 (무작위 200건)', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'notation-diff-'));
    let seed = 7;
    const random = (limit) => { seed = (seed * 48271) % 2147483647; return seed % limit; };
    // 겹치는 줄이 많아야 순서를 따지는 경우가 생긴다.
    const randomLines = () => Array.from({ length: 1 + random(40) }, () => 'abcdefg'[random(7)]);
    const before = path.join(dir, 'before');
    const after = path.join(dir, 'after');
    try {
      for (let i = 0; i < 200; i += 1) {
        const a = text(randomLines());
        const b = text(randomLines());
        writeFileSync(before, a);
        writeFileSync(after, b);
        let out = '';
        try {
          execFileSync('git', ['diff', '--no-index', '--minimal', '--numstat', before, after], { encoding: 'utf8' });
        } catch (error) {
          out = error.stdout; // 차이가 있으면 종료 코드가 1이다.
        }
        const [added = 0, deleted = 0] = out ? out.split('\t').map(Number) : [];
        expect(diffLineCounts(a, b), `${JSON.stringify(a)} → ${JSON.stringify(b)}`).toEqual({ added, deleted });
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  // git 을 200번 실행하므로 느린 CI 를 고려해 시간을 늘린다.
  }, 30_000);
});
