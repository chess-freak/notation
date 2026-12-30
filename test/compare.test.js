import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { analyzeSnapshot } from '../packages/core/src/analyzeProject';
import { CodeAnalyzer } from '../packages/core/src/CodeAnalyzer';
import { compareSnapshots } from '../packages/core/src/compare';

let analyzer;

beforeAll(async () => {
  analyzer = new CodeAnalyzer({
    locateWasm: (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url)),
  });
  await analyzer.init();
});

const snapshot = (files) =>
  analyzeSnapshot(analyzer, Object.entries(files).map(([path, content]) => ({ path, content })));
const compare = async (before, after) => compareSnapshots(await snapshot(before), await snapshot(after));
const names = (classes) => classes.map((c) => c.name);
const lines = (result) => Object.fromEntries(result.changed.map(({ after, changes }) => [
  after.name,
  changes.map((c) => `${c.op} ${c.kind} ${c.previous ? `${c.previous} -> ` : ''}${c.text}`),
]));

describe('클래스의 추가와 삭제', () => {
  it('ID 로 맞춘다', async () => {
    const result = await compare(
      { 'A.java': 'class A {}', 'B.java': 'class B {}' },
      { 'A.java': 'class A {}', 'C.java': 'class C {}' },
    );
    expect(names(result.added)).toEqual(['C']);
    expect(names(result.removed)).toEqual(['B']);
    expect(result.changed).toEqual([]);
  });

  it('옮긴 클래스는 삭제와 추가이고, 가리키는 쪽은 바뀌지 않는다', async () => {
    const user = 'class User extends Base { Item item; }';
    const moved = 'class Base {} class Item {}';
    const result = await compare(
      { 'User.java': user, 'old/Types.java': moved },
      { 'User.java': user, 'new/Types.java': moved },
    );
    expect(names(result.added)).toEqual(['Base', 'Item']);
    expect(names(result.removed)).toEqual(['Base', 'Item']);
    expect(result.changed).toEqual([]);
  });

  it('같은 이름의 클래스가 생겨도 다른 클래스는 바뀌지 않는다', async () => {
    const files = { 'a/User.java': 'class User {}', 'a/Cart.java': 'class Cart { User owner; }' };
    const result = await compare(files, { ...files, 'b/User.java': 'class User {}' });
    expect(result.added).toHaveLength(1);
    expect(result.removed).toEqual([]);
    expect(result.changed).toEqual([]);
  });

  it('밖에 있던 상위 타입이 프로젝트에 들어와도 선언은 그대로다', async () => {
    const files = { 'A.java': 'class A extends Base {}' };
    const result = await compare(files, { ...files, 'Base.java': 'class Base {}' });
    expect(names(result.added)).toEqual(['Base']);
    expect(result.changed).toEqual([]);
  });
});

describe('클래스의 변경', () => {
  it('필드, 메서드, 상속, 구현, 연관을 알려 준다', async () => {
    const shared = 'class Base {} class Other {} interface I {} class Repo {} class Log {}';
    const result = await compare(
      { 'S.java': shared, 'A.java': 'class A extends Base { private int n; private int gone; private Repo repo; void f(int a) {} void same() {} }' },
      { 'S.java': shared, 'A.java': 'class A extends Other implements I { public int n; private Log log; void f(String a) {} void same() {} }' },
    );
    expect(lines(result).A).toEqual([
      'changed field private n: int -> public n: int',
      'added field private log: Log',
      'removed field private gone: int',
      'removed field private repo: Repo',
      'changed method private f(int): void -> private f(String): void',
      'added parent Other',
      'removed parent Base',
      'added interface I',
      'added association Log (composition)',
      'removed association Repo (composition)',
    ]);
  });

  it('오버로드 추가, 반환형과 종류의 변경', async () => {
    const result = await compare(
      { 'A.java': 'class A { void f(int a) {} int g() { return 0; } } class B {}' },
      { 'A.java': 'class A { void f(int a) {} void f(int a, int b) {} long g() { return 0; } } interface B {}' },
    );
    expect(lines(result)).toEqual({
      A: ['added method private f(int, int): void', 'changed method private g(): int -> private g(): long'],
      B: ['changed type class -> interface'],
    });
  });

  it('메서드 본문, 파라미터 이름, 띄어쓰기, 순서만 바뀌면 변경이 아니다', async () => {
    const result = await compare(
      { 'A.ts': 'class Dep {} class A { a: Map<string, number>; b: number; f(dep: Dep) { return 1; } g() {} }' },
      { 'A.ts': 'class Dep {} class A { b: number; a: Map<string,number>; g() {} f(other: Dep) { return 2; } }' },
    );
    expect(result).toEqual({ added: [], removed: [], changed: [], failedFiles: [] });
  });
});

describe('읽지 못한 파일', () => {
  it('JSX 글자의 & 는 오류로 보지 않는다', async () => {
    const { failedFiles, classes } = await snapshot({
      'View.jsx': 'class View { render() { return <h4>Types & Relations</h4>; } }',
    });
    expect(failedFiles).toEqual([]);
    expect(names(classes)).toEqual(['View']);
  });

  it('양쪽에서 제외하고 알려 준다', async () => {
    const result = await compare(
      { 'A.java': 'class A { void f() {} void g() {} }', 'B.java': 'class B { A a; }' },
      { 'A.java': 'class A { void f( {} }', 'B.java': 'class B { A a; }' },
    );
    expect(result).toEqual({ added: [], removed: [], changed: [], failedFiles: ['A.java'] });
  });
});
