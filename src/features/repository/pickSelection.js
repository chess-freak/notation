/**
 * 볼 커밋을 정한다. 주소의 값은 짧은 ID 일 수 있고, 비어 있거나 없는 커밋이면 최신 커밋을 본다.
 */
export const pickSelection = (commits, head, { commit, compare } = {}) => {
  const find = (oid) => (oid ? commits.find((c) => c.oid.startsWith(oid))?.oid : undefined);
  const target = find(commit) ?? head;
  const base = find(compare);
  return base && base !== target ? [base, target] : [target];
};

/**
 * 커밋을 눌렀을 때의 선택. 비교 중(`compare`)에는 최대 두 개이며 오래된 쪽이 기준이다.
 * 이미 고른 것을 누르면 빼고, 셋째를 고르면 가장 최근에 고른 것(`lastPicked`)을 남긴다.
 * `ageRank` 는 클수록 오래된 커밋이다.
 */
export const nextSelection = (selection, oid, { compare, lastPicked, ageRank }) => {
  if (!compare || selection.length === 0) return [oid];
  if (selection.includes(oid)) return selection.length > 1 ? selection.filter((id) => id !== oid) : selection;
  const keep = selection.includes(lastPicked) ? lastPicked : selection.at(-1);
  return [oid, keep].sort((a, b) => ageRank(b) - ageRank(a));
};
