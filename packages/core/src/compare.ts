// 두 시점의 클래스 구조를 비교한다. 파일이나 Git 을 읽지 않는 순수 함수다.
import type { AssociationInfo, ClassInfo, MemberInfo } from './analyzer/types.ts';
import type { Snapshot } from './analyzeProject.ts';

export interface Change {
  op: 'added' | 'removed' | 'changed';
  kind: 'type' | 'field' | 'method' | 'parent' | 'interface' | 'association';
  text: string;
  /** `changed` 일 때의 이전 모습 */
  previous?: string;
}

export interface ClassChange {
  before: ClassInfo;
  after: ClassInfo;
  changes: Change[];
}

export interface Comparison {
  added: ClassInfo[];
  removed: ClassInfo[];
  changed: ClassChange[];
  /** 어느 한쪽에서 읽지 못해 양쪽 모두에서 제외한 파일 */
  failedFiles: string[];
}

/** 다른 클래스를 가리키는 값. 분석 대상이 아닌 타입은 `id` 가 없다. */
interface Reference {
  id?: string;
  /** 경로를 붙이지 않은 원래 이름 */
  baseName: string;
  label: string;
}

const compact = (text = '') => text.replace(/\s+/g, '');
const idOf = (cls: ClassInfo) => cls.id ?? cls.name;

const describeField = ({ visibility, name, type }: MemberInfo) =>
  `${visibility} ${name}${type ? `: ${type}` : ''}`;

const describeMethod = ({ visibility, name, type, params }: MemberInfo) =>
  `${visibility} ${name}(${(params ?? []).map((p) => p || '_').join(', ')})${type ? `: ${type}` : ''}`;

/**
 * 같은 열쇠의 멤버가 여러 개일 수 있으므로(오버로드, getter/setter) 개수까지 맞춰 본다.
 * 내용이 같은 것을 먼저 지우고, 남은 것 중 열쇠가 같으면 "변경"으로 묶는다.
 * 파라미터가 바뀐 메서드처럼 열쇠가 달라도, 같은 이름이 하나씩만 남으면 "변경"이다.
 */
const compareMembers = (
  kind: 'field' | 'method',
  before: MemberInfo[],
  after: MemberInfo[],
  keyOf: (member: MemberInfo) => string,
  describe: (member: MemberInfo) => string,
): Change[] => {
  const toItem = (m: MemberInfo) => ({ name: m.name, key: keyOf(m), text: describe(m) });
  const left = before.map(toItem);
  const added = after.map(toItem).filter((item) => {
    const index = left.findIndex((other) => compact(other.text) === compact(item.text));
    if (index < 0) return true;
    left.splice(index, 1);
    return false;
  });

  const previousOf = new Map<(typeof added)[number], string>();
  const pair = (matches: (a: (typeof added)[number], b: (typeof added)[number]) => boolean) => {
    for (const item of added) {
      if (previousOf.has(item)) continue;
      const index = left.findIndex((other) => matches(other, item));
      if (index >= 0) previousOf.set(item, left.splice(index, 1)[0].text);
    }
  };
  pair((a, b) => a.key === b.key);
  const only = (items: typeof added, name: string) => items.filter((item) => item.name === name).length === 1;
  const unpaired = added.filter((item) => !previousOf.has(item));
  pair((a, b) => a.name === b.name && only(left, a.name) && only(unpaired, b.name));

  return [
    ...added.map((item): Change => {
      const previous = previousOf.get(item);
      return previous === undefined
        ? { op: 'added', kind, text: item.text }
        : { op: 'changed', kind, text: item.text, previous };
    }),
    ...left.map(({ text }): Change => ({ op: 'removed', kind, text })),
  ];
};

/** 관계에 적힌 화면 이름을 ID 로 바꾼다. 화면 이름은 같은 이름의 클래스가 생기면 달라진다. */
export const createResolver = (classes: ClassInfo[]) => {
  const byName = new Map(classes.map((cls) => [cls.name, cls]));
  return (name: string): Reference => {
    const target = byName.get(name);
    if (!target) return { baseName: name, label: name };
    return { id: idOf(target), baseName: (target.scope || name).split('.').pop()!, label: name };
  };
};

interface Relation {
  target: Reference;
  /** 상속·구현은 비어 있고, 연관은 합성인지 연관인지 */
  relationType: string;
}

/**
 * 관계를 비교한다. 대상의 ID 가 달라도 이름이 같고 이전 대상이 사라졌으면 같은 관계로 본다.
 * 대상 클래스를 옮기거나 새로 만든 것일 뿐, 이 클래스의 선언은 그대로이기 때문이다.
 */
const compareRelations = (
  kind: 'parent' | 'interface' | 'association',
  before: Relation[],
  after: Relation[],
  exists: { before: Set<string>; after: Set<string> },
): Change[] => {
  const unique = (relations: Relation[]) =>
    [...new Map(relations.map((r) => [`${r.relationType} ${r.target.id ?? r.target.baseName}`, r])).values()];
  const left = unique(before);
  let right = unique(after);

  const cancel = (matches: (a: Relation, b: Relation) => boolean) => {
    right = right.filter((item) => {
      const index = left.findIndex((other) => other.relationType === item.relationType && matches(other, item));
      if (index < 0) return true;
      left.splice(index, 1);
      return false;
    });
  };
  cancel((a, b) => (a.target.id ?? a.target.baseName) === (b.target.id ?? b.target.baseName));
  cancel((a, b) => a.target.baseName === b.target.baseName
    && !(a.target.id && exists.after.has(a.target.id))
    && !(b.target.id && exists.before.has(b.target.id)));

  const describe = ({ target, relationType }: Relation) =>
    (relationType ? `${target.label} (${relationType})` : target.label);
  return [
    ...right.map((r): Change => ({ op: 'added', kind, text: describe(r) })),
    ...left.map((r): Change => ({ op: 'removed', kind, text: describe(r) })),
  ];
};

/**
 * 같은 클래스로 묶은 두 선언의 차이. 옮긴 클래스는 대상의 ID 가 달라질 수 있어 관계를 이름으로 비교한다.
 */
export const compareClasses = (previous: ClassInfo, next: ClassInfo): Change[] => {
  const byName = createResolver([]);
  const none = { before: new Set<string>(), after: new Set<string>() };
  const relations = (names: string[]) => names.map((name) => ({ target: byName(name), relationType: '' }));
  const associations = (list: AssociationInfo[]) => list.map((a) => ({ target: byName(a.target), relationType: a.relationType }));
  return [
    ...(previous.type === next.type ? [] : [{ op: 'changed', kind: 'type', text: next.type, previous: previous.type } as Change]),
    ...compareMembers('field', previous.fields, next.fields, (m) => m.name, describeField),
    ...compareMembers('method', previous.methods, next.methods,
      (m) => `${m.name}(${(m.params ?? []).join(',')})`, describeMethod),
    ...compareRelations('parent', relations(previous.parents), relations(next.parents), none),
    ...compareRelations('interface', relations(previous.implements), relations(next.implements), none),
    ...compareRelations('association', associations(previous.associations), associations(next.associations), none),
  ];
};

export const compareSnapshots = (before: Snapshot, after: Snapshot): Comparison => {
  const failedFiles = [...new Set([...before.failedFiles, ...after.failedFiles])].sort();
  const failed = new Set(failedFiles);
  const readable = (classes: ClassInfo[]) => classes.filter((cls) => !failed.has(cls.filePath ?? ''));

  const oldClasses = new Map(readable(before.classes).map((cls) => [idOf(cls), cls]));
  const newClasses = new Map(readable(after.classes).map((cls) => [idOf(cls), cls]));
  // 읽지 못한 파일의 클래스도 관계의 대상으로는 남아 있어야 한다.
  const resolveBefore = createResolver(before.classes);
  const resolveAfter = createResolver(after.classes);
  const exists = {
    before: new Set(before.classes.map(idOf)),
    after: new Set(after.classes.map(idOf)),
  };

  const relationsOf = (names: string[], resolve: (name: string) => Reference): Relation[] =>
    names.map((name) => ({ target: resolve(name), relationType: '' }));
  // 연관의 이름표는 파라미터 이름일 수 있으므로 비교하지 않는다.
  const associationsOf = (list: AssociationInfo[], resolve: (name: string) => Reference): Relation[] =>
    list.map((a) => ({ target: resolve(a.target), relationType: a.relationType }));

  const changed: ClassChange[] = [];
  for (const [id, next] of newClasses) {
    const previous = oldClasses.get(id);
    if (!previous) continue;

    const changes: Change[] = [
      ...(previous.type === next.type ? [] : [{ op: 'changed', kind: 'type', text: next.type, previous: previous.type } as Change]),
      ...compareMembers('field', previous.fields, next.fields, (m) => m.name, describeField),
      ...compareMembers('method', previous.methods, next.methods,
        (m) => `${m.name}(${(m.params ?? []).join(',')})`, describeMethod),
      ...compareRelations('parent', relationsOf(previous.parents, resolveBefore), relationsOf(next.parents, resolveAfter), exists),
      ...compareRelations('interface', relationsOf(previous.implements, resolveBefore), relationsOf(next.implements, resolveAfter), exists),
      ...compareRelations('association', associationsOf(previous.associations, resolveBefore), associationsOf(next.associations, resolveAfter), exists),
    ];
    if (changes.length > 0) changed.push({ before: previous, after: next, changes });
  }

  return {
    added: [...newClasses].filter(([id]) => !oldClasses.has(id)).map(([, cls]) => cls),
    removed: [...oldClasses].filter(([id]) => !newClasses.has(id)).map(([, cls]) => cls),
    changed,
    failedFiles,
  };
};
