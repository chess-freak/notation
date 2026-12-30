// 옮긴 클래스를 찾는다. 웹과 GitHub Action 이 같은 기준을 쓴다.
import type { ClassInfo } from './analyzer/types.ts';
import { compareClasses, type Change, type Comparison } from './compare.ts';

export interface Move {
  from: ClassInfo;
  to: ClassInfo;
  /** 옮기면서 고친 내용. 파일만 옮겼으면 비어 있다. */
  changes: Change[];
}

const shapeOf = ({ scope, name, type, fields, methods }: ClassInfo) => JSON.stringify([
  scope || name,
  type,
  fields.map((f) => `${f.visibility} ${f.name} ${f.type}`).sort(),
  methods.map((m) => `${m.visibility} ${m.name} ${(m.params ?? []).join(',')} ${m.type}`).sort(),
]);

const keyOf = ({ scope, name, type }: ClassInfo) => `${type} ${scope || name}`;
const membersOf = ({ fields, methods }: ClassInfo) =>
  new Set([...fields.map((f) => `field ${f.name}`), ...methods.map((m) => `method ${m.name}`)]);

/** git 의 이름 바꾸기처럼, 옛 내용이 절반 이상 남아 있으면 같은 것으로 본다. 새로 더한 것은 따지지 않는다. */
const keptEnough = (from: ClassInfo, to: ClassInfo) => {
  const before = [...membersOf(from)];
  const after = membersOf(to);
  return before.length > 0 && before.filter((member) => after.has(member)).length * 2 >= before.length;
};

/**
 * 삭제와 추가 가운데 옮긴 것을 묶는다. 이름과 멤버가 그대로인 것을 먼저 묶고, 남은 것은
 * 이름과 종류가 같은 것이 양쪽에 하나씩이고 옛 멤버가 충분히 남아 있을 때만 묶는다.
 * 비교 결과는 그대로이며 보여 주는 방법만 다르다.
 */
export const splitMoves = (comparison: Comparison) => {
  let added = [...comparison.added];
  const moved: Move[] = [];
  const take = (from: ClassInfo, to: ClassInfo) => {
    added = added.filter((cls) => cls !== to);
    moved.push({ from, to, changes: compareClasses(from, to) });
  };
  const unmatched = comparison.removed.filter((from) => {
    const to = added.find((cls) => shapeOf(cls) === shapeOf(from));
    if (!to) return true;
    take(from, to);
    return false;
  });
  const removed = unmatched.filter((from) => {
    const same = added.filter((cls) => keyOf(cls) === keyOf(from));
    const alone = unmatched.filter((cls) => keyOf(cls) === keyOf(from)).length === 1;
    if (!alone || same.length !== 1 || !keptEnough(from, same[0])) return true;
    take(from, same[0]);
    return false;
  });
  return { rest: { ...comparison, added, removed }, moved };
};
