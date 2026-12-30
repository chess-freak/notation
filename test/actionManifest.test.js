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
  expect(read('.github/workflows/notation.yml').jobs.structure.uses).toBe('./.github/workflows/structure.yml');
  expect(read('.github/workflows/deploy.yml').jobs).toBeDefined();
});

it('재사용 워크플로는 action.yml 의 입력을 같은 기본값으로 받아 넘긴다', () => {
  // 토큰은 Action 의 기본값(부른 작업의 토큰)을 그대로 쓴다.
  const { 'github-token': _token, ...inputs } = read('action.yml').inputs;
  const workflow = read('.github/workflows/structure.yml');
  const declared = workflow.on.workflow_call.inputs;
  const step = workflow.jobs.structure.steps.find(({ uses }) => uses === './.notation');

  expect(Object.keys(declared).sort()).toEqual(Object.keys(inputs).sort());
  Object.entries(inputs).forEach(([name, input]) => {
    expect(String(declared[name].default)).toBe(input.default ?? '');
    expect(step.with[name]).toBe(`\${{ inputs.${name} }}`);
  });
});
