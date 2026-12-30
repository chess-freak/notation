import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import { expect, it } from 'vitest';

const read = (path) => load(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

it('action.yml 은 올바른 YAML 이고, 코드가 읽는 입력을 모두 선언한다', () => {
  const { inputs, runs } = read('action.yml');
  const source = readFileSync(new URL('../packages/action/src/main.ts', import.meta.url), 'utf8');
  const used = [...source.matchAll(/(?:input|patterns)\('([\w-]+)'\)/g)].map((match) => match[1]);

  expect(Object.keys(inputs).sort()).toEqual([...new Set(used)].sort());
  expect(runs.main).toBe('packages/action/dist/index.js');
});

it('워크플로는 올바른 YAML 이다', () => {
  expect(read('.github/workflows/notation.yml').jobs.structure.steps.length).toBeGreaterThan(0);
  expect(read('.github/workflows/deploy.yml').jobs).toBeDefined();
});
