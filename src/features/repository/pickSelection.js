/**
 * 볼 커밋을 정한다. 주소의 값은 짧은 ID 일 수 있고, 비어 있거나 없는 커밋이면 최신 커밋을 본다.
 */
export const pickSelection = (commits, head, { commit, compare } = {}) => {
  const find = (oid) => (oid ? commits.find((c) => c.oid.startsWith(oid))?.oid : undefined);
  const target = find(commit) ?? head;
  const base = find(compare);
  return base && base !== target ? [base, target] : [target];
};
