// 비교 결과를 그릴 클래스 목록으로 바꾼다. 기본은 바뀐 클래스와 직접 연결된 클래스만 담는다.
import type { ClassInfo } from './analyzer/types.ts';
import type { Snapshot } from './analyzeProject.ts';
import { createResolver, type Comparison } from './compare.ts';
import type { Move } from './moves.ts';

/** `previous` 는 파일만 옮긴 클래스, `lost` 는 구현은 사라졌는데 이름은 계속 쓰이는 클래스 */
export type DiffMark = 'added' | 'removed' | 'changed' | 'previous' | 'lost';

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
  /** `moved` 를 주면 옮긴 클래스를 `previous` 로 표시한다. `comparison` 에는 빠져 있어야 한다. */
  comparison: Comparison & { moved?: Move[] },
  before: Snapshot,
  after: Snapshot,
  /**
   * `all` 이면 모든 클래스를 멤버까지 담는다.
   * `external` 이면 분석 대상이 아닌 타입(예측 클래스)도 관계에 남겨, 새로 쓰거나 더는 쓰지 않는 것을 표시한다.
   */
  { all = false, external = false } = {},
) => {
  const marks = new Map<string, DiffMark>([
    ...comparison.added.map((c) => [idOf(c), 'added'] as const),
    ...comparison.changed.map((c) => [idOf(c.after), 'changed'] as const),
    ...comparison.removed.map((c) => [idOf(c), 'removed'] as const),
    ...(comparison.moved ?? []).map(({ to }) => [idOf(to), 'previous'] as const),
  ]);
  const resolveBefore = createResolver(before.classes);
  const resolveAfter = createResolver(after.classes);

  const entries = new Map(after.classes.map((cls) => [idOf(cls), { cls, links: linksOf(cls, resolveAfter) }]));
  comparison.removed.forEach((cls) => entries.set(idOf(cls), { cls, links: linksOf(cls, resolveBefore) }));

  // 예측 클래스는 ID 가 없어 이름으로 다룬다. 한쪽에만 있으면 새로 썼거나 더는 쓰지 않는 것이다.
  const externalsOf = (cls: ClassInfo, resolve: ReturnType<typeof createResolver>) => {
    const outside = (name: string) => Boolean(name) && !resolve(name).id;
    return {
      parents: external ? cls.parents.filter(outside) : [],
      implements: external ? cls.implements.filter(outside) : [],
      associations: external ? cls.associations.filter((a) => outside(a.target)) : [],
    };
  };
  const namesOf = ({ parents, implements: bases, associations }: ReturnType<typeof externalsOf>) =>
    [...parents, ...bases, ...associations.map((a) => a.target)];
  const usedBy = (snapshot: Snapshot, resolve: ReturnType<typeof createResolver>) =>
    new Set(snapshot.classes.flatMap((cls) => namesOf(externalsOf(cls, resolve))));
  const oldExternals = usedBy(before, resolveBefore);
  const newExternals = usedBy(after, resolveAfter);
  const realNow = new Set(after.classes.map((cls) => cls.name));

  // 지운 클래스를 계속 쓰면 상자를 따로 만들지 않고, 지운 클래스의 상자에 이어 그린다.
  const lost = new Set(comparison.removed
    .filter((cls) => newExternals.has(cls.name) && !realNow.has(cls.name))
    .map((cls) => cls.name));
  comparison.removed.filter((cls) => lost.has(cls.name)).forEach((cls) => marks.set(idOf(cls), 'lost'));

  const externalMarks = new Map<string, DiffMark>([
    ...[...newExternals].filter((name) => !oldExternals.has(name) && !lost.has(name)).map((name) => [name, 'added'] as const),
    ...[...oldExternals].filter((name) => !newExternals.has(name) && !realNow.has(name)).map((name) => [name, 'removed'] as const),
  ]);

  const previousById = new Map(before.classes.map((cls) => [idOf(cls), cls]));
  const removedIds = new Set(comparison.removed.map(idOf));
  const externals = new Map([...entries].map(([id, { cls }]) => {
    const now = externalsOf(cls, removedIds.has(id) ? resolveBefore : resolveAfter);
    const previous = previousById.get(id);
    if (!previous || removedIds.has(id)) return [id, now] as const;
    // 더는 쓰지 않는 예측 클래스는 이전 관계를 이어 그려야 어디서 빠졌는지 보인다.
    const gone = externalsOf(previous, resolveBefore);
    const dropped = (name: string) => externalMarks.get(name) === 'removed';
    return [id, {
      parents: [...now.parents, ...gone.parents.filter(dropped)],
      implements: [...now.implements, ...gone.implements.filter(dropped)],
      associations: [...now.associations, ...gone.associations.filter((a) => dropped(a.target))],
    }] as const;
  }));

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

  for (const [id, found] of externals) {
    if (namesOf(found).some((name) => externalMarks.has(name) || lost.has(name))) included.add(id);
  }

  // 옮긴 클래스는 삭제와 추가에 같은 이름이 있으므로, 삭제 쪽 이름을 구별한다.
  const names = new Map<string, string>();
  // 예측 클래스의 이름과 겹치는 삭제된 클래스도 구별한다.
  const used = new Set<string>([...oldExternals, ...newExternals].filter((name) => !realNow.has(name) && !lost.has(name)));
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
    const focused = all || marks.has(id);
    const found = externals.get(id)!;
    const shown = (name: string) => focused || externalMarks.has(name) || lost.has(name);
    return {
      ...cls,
      name: nameOf(id),
      fields: focused ? cls.fields : [],
      methods: focused ? cls.methods : [],
      parents: [...keep(links.parents), ...found.parents.filter(shown)],
      implements: [...keep(links.implements), ...found.implements.filter(shown)],
      associations: [
        ...links.associations
          .filter((a) => included.has(a.target))
          .map((a) => ({ ...a, target: nameOf(a.target) })),
        ...found.associations.filter((a) => shown(a.target)),
      ],
    };
  });

  // 예측이던 타입이 프로젝트 안에 구현된 클래스
  const implemented = new Set(comparison.added
    .filter((cls) => oldExternals.has(cls.name) && included.has(idOf(cls)))
    .map((cls) => nameOf(idOf(cls))));

  return {
    classes,
    marks: new Map<string, DiffMark>([...externalMarks, ...[...marks].map(([id, mark]) => [nameOf(id), mark] as const)]),
    implemented,
  };
};
