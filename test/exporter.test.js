import { describe, expect, it } from 'vitest';
import { toDOT, toMermaid, toPlantUML } from '../packages/core/src/exporter';

const cls = (name, extra = {}) => ({
  name, type: 'class', parents: [], implements: [], fields: [], methods: [], associations: [], ...extra,
});
const classes = [
  cls('Parent'),
  cls('Runner', { type: 'interface' }),
  cls('Child', {
    parents: ['Parent'],
    implements: ['Runner'],
    fields: [{ name: 'items', type: 'List<Order>', visibility: 'private' }],
    methods: [{ name: '__init__', type: 'void', visibility: 'public' }],
    associations: [
      { target: 'Order', label: 'items', relationType: 'composition' },
      { target: 'Repo', label: 'repo', relationType: 'association' },
    ],
  }),
];
const lines = (script) => script.split('\n').map((l) => l.trim());

describe('DOT', () => {
  const out = lines(toDOT(classes));

  it('상속 삼각형은 부모 쪽에 붙는다', () => {
    expect(out).toContain('"Parent" -> "Child" [dir=back, arrowtail=empty];');
    expect(out).toContain('"Runner" -> "Child" [dir=back, arrowtail=empty, style=dashed];');
  });

  it('합성 관계와 멤버 타입을 남긴다', () => {
    expect(out).toContain('"Child" -> "Order" [dir=back, arrowtail=diamond, label="items"];');
    expect(out).toContain('"Child" -> "Repo" [label="repo"];');
    expect(toDOT(classes)).toContain('-items : List\\<Order\\>\\l');
  });
});

describe('PlantUML', () => {
  const out = lines(toPlantUML(classes));

  it('합성 관계와 멤버 타입을 남긴다', () => {
    expect(out).toContain('Child *-- Order : items');
    expect(out).toContain('Child --> Repo : repo');
    expect(out).toContain('{field} -items : List<Order>');
    expect(out).toContain('{method} +~__init~__() : void');
  });

  it('선언되지 않은 대상의 별칭은 관계보다 먼저 선언한다', () => {
    const script = lines(toPlantUML([cls('A', { parents: ['ns.Base'] })]));
    expect(script.indexOf('class "ns.Base" as ns_Base')).toBeLessThan(script.indexOf('ns_Base <|-- A'));
  });

  it('기호가 있는 이름은 별칭을 쓴다', () => {
    const script = toPlantUML([cls('User (a/User.ts)')]);
    expect(script).toContain('class "User (a/User.ts)" as User__a_User_ts_ {');
  });
});

describe('Mermaid', () => {
  it('한글 이름을 유지한다', () => {
    expect(lines(toMermaid([cls('주문')]))).toContain('class 주문 {');
  });

  it('밑줄로 감싼 클래스 이름을 그대로 보여준다', () => {
    expect(lines(toMermaid([cls('__Meta__')]))).toContain('class __Meta__["\\_\\_Meta\\_\\_"] {');
  });

  it('_Foo 와 Foo 를 합치지 않는다', () => {
    const out = toMermaid([cls('_Foo'), cls('Foo', { parents: ['_Foo'] })]);
    expect(out.match(/^ {4}class /gm)).toHaveLength(2);
    expect(lines(out)).not.toContain('Foo <|-- Foo');
  });

  it('기호가 있는 이름은 라벨로 보여준다', () => {
    const out = lines(toMermaid([cls('User (a/User.ts)'), cls('User (b/User.ts)')]));
    expect(out).toContain('class User__a_User_ts_["User (a/User.ts)"] {');
    expect(out).toContain('class User__b_User_ts_["User (b/User.ts)"] {');
  });

  it('제네릭 타입을 읽을 수 있게 남긴다', () => {
    expect(lines(toMermaid(classes))).toContain('-items : List~Order~');
  });

  it('밑줄 이름과 반환형을 그대로 보여준다', () => {
    expect(lines(toMermaid(classes))).toContain('+\\_\\_init\\_\\_() void');
  });

  it('쉼표가 있는 제네릭과 괄호가 있는 타입을 깨뜨리지 않는다', () => {
    const out = lines(toMermaid([cls('A', { fields: [
      { name: 'map', type: 'Map<string, List<int>>', visibility: 'public' },
      { name: 'cb', type: '(a) => void', visibility: 'public' },
    ] })]));
    expect(out).toContain('+map : Map~string， List~int~~');
    expect(out).toContain('+cb : （a） => void');
  });
});

it('enum 과 record 를 표시한다', () => {
  const classes = ['enum', 'record'].map((type) => ({
    name: `My${type}`, type, parents: [], implements: [], fields: [], methods: [], associations: [],
  }));
  expect(toMermaid(classes)).toContain('<<enumeration>>');
  expect(toMermaid(classes)).toContain('<<record>>');
  expect(toPlantUML(classes)).toContain('enum Myenum {');
  expect(toPlantUML(classes)).toContain('class Myrecord <<record>> {');
  expect(toDOT(classes)).toContain('«enumeration»');
});

it('변경 표시가 있으면 style 문이 읽을 수 있는 영문 식별자를 쓴다', () => {
  const classes = ['주문', '결제'].map((name) => ({
    name, type: 'class', parents: [], implements: [], fields: [], methods: [], associations: [],
  }));
  const script = toMermaid(classes, 'TB', { marks: new Map([['주문', 'added'], ['결제', 'removed']]) });
  expect(script).toContain('class __["[+] 주문"]');
  expect(script).toContain('class ___2["[-] 결제"]');
  expect(script).toContain('style __ fill:');
  expect(script).toContain('style ___2 fill:');
});
