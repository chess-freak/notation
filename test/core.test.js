import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { analyzeProject } from '../packages/core/src/analyzeProject';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));

describe('Node 에서 실행', () => {
  let result;

  beforeAll(() => {
    result = JSON.parse(execFileSync(
      process.execPath,
      [path('helpers/analyzeInNode.mjs'), path('fixtures/project')],
      { encoding: 'utf8' },
    ));
  });

  it('지원하는 언어를 모두 분석한다', () => {
    const files = new Set(result.classes.map((c) => c.filePath));
    expect([...files].sort()).toEqual(result.files.map((f) => f.path).sort());
  });

  it('모든 클래스의 ID 가 다르다', () => {
    const ids = result.classes.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

it('파일을 넘기는 순서가 달라도 같은 순서로 읽는다', async () => {
  const read = [];
  const analyzer = {
    loadLanguage: async () => {},
    extractClassMetadata: () => new Map(),
    analyze: (content) => { read.push(content); return []; },
  };
  await analyzeProject(analyzer, [{ path: 'b.js', content: 'b' }, { path: 'a.js', content: 'a' }]);
  expect(read).toEqual(['a', 'b']);
});
