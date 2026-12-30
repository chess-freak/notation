// 비교 결과를 그릴 클래스 목록으로 바꾼다. 바뀐 클래스와 직접 연결된 클래스만 담는다.
import type { ClassInfo } from './analyzer/types.ts';
import type { Snapshot } from './analyzeProject.ts';
import { createResolver, type Comparison } from './compare.ts';

export type DiffMark = 'added' | 'removed' | 'changed';

const idOf = (cls: ClassInfo) => cls.id ?? cls.name;

/** 관계의 대상을 ID 로 바꾼다. 분석 대상이 아닌 타입은 그림에 넣지 않는다. */
const linksOf = (cls: ClassInfo, resolve: ReturnType<typeof createResolver>) => {
  const toId = (name: string) => resolve(name).id;
  return {
    parents: cls.parents.map(toId).filter(Boolean) as string[],
    implements: cls.implements.map(toId).filter(Boolean) as string[],
    associations: cls.associations.flatMap((a) => {
      const target = toId(a.target);
      return target ? [{ ...a, target }] : [];
    }),
  };
};

export const toDiffDiagram = (
  comparison: Comparison,
  before: Snapshot,
  after: Snapshot,
  /** `all` 이면 바뀌지 않았고 연결도 없는 클래스까지 담는다. */
  { all = false } = {},
) => {
  const marks = new Map<string, DiffMark>([
    ...comparison.added.map((c) => [idOf(c), 'added'] as const),
    ...comparison.changed.map((c) => [idOf(c.after), 'changed'] as const),
    ...comparison.removed.map((c) => [idOf(c), 'removed'] as const),
  ]);
  const resolveBefore = createResolver(before.classes);
  const resolveAfter = createResolver(after.classes);

  const entries = new Map(after.classes.map((cls) => [idOf(cls), { cls, links: linksOf(cls, resolveAfter) }]));
  comparison.removed.forEach((cls) => entries.set(idOf(cls), { cls, links: linksOf(cls, resolveBefore) }));

  const targets = (id: string) => {
    const { parents, implements: bases, associations } = entries.get(id)!.links;
    return [...parents, ...bases, ...associations.map((a) => a.target)];
  };
  const included = new Set(all ? [...entries.keys(), ...marks.keys()] : marks.keys());
  for (const id of entries.keys()) {
    for (const target of targets(id)) {
      if (marks.has(id) && entries.has(target)) included.add(target);
      if (marks.has(target)) included.add(id);
    }
  }

  // 옮긴 클래스는 삭제와 추가에 같은 이름이 있으므로, 삭제 쪽 이름을 구별한다.
  const names = new Map<string, string>();
  const used = new Set<string>();
  [...included]
    .sort((a, b) => Number(marks.get(a) === 'removed') - Number(marks.get(b) === 'removed'))
    .forEach((id) => {
      const base = entries.get(id)!.cls.name;
      let name = marks.get(id) === 'removed' && used.has(base) ? `${base} (이전)` : base;
      for (let n = 2; used.has(name); n += 1) name = `${base} (${n})`;
      used.add(name);
      names.set(id, name);
    });

  const nameOf = (id: string) => names.get(id)!;
  const keep = (ids: string[]) => ids.filter((id) => included.has(id)).map(nameOf);
  const classes = [...included].map((id) => {
    const { cls, links } = entries.get(id)!;
    // 연결만 된 클래스는 이름만 보여 주어 그림을 작게 유지한다.
    const focused = marks.has(id);
    return {
      ...cls,
      name: nameOf(id),
      fields: focused ? cls.fields : [],
      methods: focused ? cls.methods : [],
      parents: keep(links.parents),
      implements: keep(links.implements),
      associations: links.associations
        .filter((a) => included.has(a.target))
        .map((a) => ({ ...a, target: nameOf(a.target) })),
    };
  });

  return { classes, marks: new Map([...marks].map(([id, mark]) => [nameOf(id), mark])) };
};
