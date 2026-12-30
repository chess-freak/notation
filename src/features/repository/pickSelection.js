// 커밋 검색 칸 두 개(`slots`)와 화면에 보이는 커밋의 관계. 빈 칸은 '' 이다.

/**
 * 주소에서 검색 칸의 값을 정한다. 주소의 값은 짧은 ID 일 수 있고, 없는 커밋이면 비워 둔다.
 * */
export const pickSlots = (commits, head, { commit, compare } = {}) => {
  const find = (oid) => (oid ? commits.find((c) => c.oid.startsWith(oid))?.oid : undefined);
  const target = find(commit);
  const base = find(compare);
  // 첫째 칸의 '' 는 최신 커밋이다.
  const first = target && target !== head ? target : '';
  if (!base || base === (target ?? head)) return [first, ''];
  return first ? [base, first] : ['', base];
};

/** 첫째 칸은 비어 있으면 최신 커밋이다. 둘째 칸까지 다르면 오래된 쪽을 기준으로 비교한다. */
export const toSelection = (slots, commits, head) => {
  const chosen = [...new Set([slots[0] || head, slots[1]].filter(Boolean))];
  // `commits` 는 최신이 앞이다.
  const rank = (oid) => commits.findIndex((c) => c.oid === oid);
  return chosen.sort((a, b) => rank(b) - rank(a));
};
