// 커밋의 부모 관계로 순서, 조상, 줄(lane)을 정한다. 커밋은 { oid, parents, time } 이다.

/** 부모가 항상 앞에 오고, 그 안에서는 오래된 것부터 */
export const sortCommits = (commits) => {
  const byId = new Map(commits.map((commit) => [commit.oid, commit]));
  const done = new Set();
  const sorted = [];
  [...byId.values()].sort((a, b) => a.time - b.time).forEach((start) => {
    const stack = [start];
    while (stack.length) {
      const commit = stack.at(-1);
      const waiting = commit.parents.find((oid) => byId.has(oid) && !done.has(oid));
      if (waiting && !done.has(commit.oid)) {
        stack.push(byId.get(waiting));
      } else {
        stack.pop();
        if (!done.has(commit.oid)) { done.add(commit.oid); sorted.push(commit); }
      }
    }
  });
  return sorted;
};

/** `oid` 와 그 조상 */
export const ancestorsOf = (byId, oid) => {
  const seen = new Set();
  const stack = [oid];
  while (stack.length) {
    const next = stack.pop();
    if (seen.has(next) || !byId.has(next)) continue;
    seen.add(next);
    stack.push(...byId.get(next).parents);
  }
  return seen;
};

/**
 * 고른 커밋으로 히스토리에 보여 줄 구간을 정한다. 하나면 처음부터 거기까지, 둘이면 그 사이다.
 * 갈라진 브랜치라면 갈라진 커밋부터 양쪽을 모두 본다. `commits` 는 오래된 것부터든 최신부터든 상관없다.
 */
export const historyRange = (commits, selection) => {
  const byId = new Map(commits.map((commit) => [commit.oid, commit]));
  const [first, second] = selection;
  if (!second) return { diverged: false, oids: ancestorsOf(byId, first) };

  const ofFirst = ancestorsOf(byId, first);
  const ofSecond = ancestorsOf(byId, second);
  const onlyIn = (a, b) => [...a].filter((oid) => !b.has(oid));
  if (ofSecond.has(first)) return { diverged: false, oids: new Set([first, ...onlyIn(ofSecond, ofFirst)]) };
  if (ofFirst.has(second)) return { diverged: false, oids: new Set([second, ...onlyIn(ofFirst, ofSecond)]) };

  const apart = [...onlyIn(ofFirst, ofSecond), ...onlyIn(ofSecond, ofFirst)];
  // 양쪽이 함께 가진 커밋 가운데, 갈라진 커밋이 바로 이어받은 것
  const forks = apart.flatMap((oid) => byId.get(oid).parents).filter((oid) => ofFirst.has(oid) && ofSecond.has(oid));
  return { diverged: true, oids: new Set([...apart, ...forks]) };
};

/**
 * 고른 줄이 붙을 자리를 정한다. 가려지는 커밋이 생길 수 있는 곳은 `⋯` 가 들어갈 `space` 만큼 비워,
 * 표시가 고른 커밋을 덮지 않게 한다. `picked` 는 줄 번호이며 작은 것부터다.
 */
export const stickyOffsets = (picked, count, rowHeight, space) => {
  const tops = [];
  picked.forEach((index, i) => {
    tops.push(i ? tops[i - 1] + rowHeight + (index - picked[i - 1] > 1 ? space : 0) : (index > 0 ? space : 0));
  });
  const bottoms = [];
  for (let i = picked.length - 1; i >= 0; i -= 1) {
    const index = picked[i];
    bottoms[i] = i < picked.length - 1
      ? bottoms[i + 1] + rowHeight + (picked[i + 1] - index > 1 ? space : 0)
      : (index < count - 1 ? space : 0);
  }
  return picked.map((index, i) => ({ index, top: tops[i], bottom: bottoms[i] }));
};

/**
 * 스크롤하는 목록에서 커밋이 빠져 보이는 자리를 찾는다. `top` 은 화면 위에서부터의 높이이고,
 * `below` 면 표시를 그 아래에, 아니면 그 위에 놓는다. `after` 는 빠진 곳 바로 위의 줄 번호이며, `picked` 는 `stickyOffsets` 의 결과다.
 */
export const cutsOf = ({ scrollTop, height, rowHeight, count, picked }) => {
  if (!height) return [];
  const above = [];
  const below = [];
  picked.forEach(({ index, top, bottom }) => {
    const natural = index * rowHeight - scrollTop;
    const lowest = height - bottom - rowHeight;
    if (natural < top) above.push({ index, top, stuck: true });
    else if (natural > lowest) below.push({ index, top: lowest });
  });
  const start = above.length ? above.at(-1).top + rowHeight : 0;
  const end = below.length ? below[0].top : height;
  const middle = [];
  for (let index = Math.max(0, Math.floor((scrollTop + start) / rowHeight)); index < count; index += 1) {
    const top = index * rowHeight - scrollTop;
    if (top + rowHeight / 2 > end) break;
    if (top + rowHeight / 2 >= start && ![...above, ...below].some((row) => row.index === index)) middle.push({ index, top });
  }
  const seen = [...above, ...middle, ...below];
  if (!seen.length) return [];
  // 앞의 줄이 위에 붙어 있으면 그 줄의 아래, 아니면 뒤 줄의 위에 둔다.
  const gaps = seen.slice(1).flatMap((row, i) => {
    const prev = seen[i];
    if (row.index - prev.index <= 1) return [];
    return [prev.stuck ? { top: prev.top + rowHeight, below: true, after: prev.index } : { top: row.top, below: false, after: row.index - 1 }];
  });
  return [
    ...(seen[0].index > 0 ? [{ top: 0, below: true, after: seen[0].index - 1 }] : []),
    ...gaps,
    ...(seen.at(-1).index < count - 1 ? [{ top: height, below: false, after: seen.at(-1).index }] : []),
  ];
};

/** 줄의 색. 첫째 브랜치, 둘째 브랜치, 병합으로 들어온 나머지 순이다. 추가·삭제·이동의 색과 겹치지 않는다. */
export const LANE_COLORS = ['var(--app-primary)', '#8b5cf6', 'var(--panel-muted)'];
export const laneColor = (lane) => LANE_COLORS[Math.min(lane, LANE_COLORS.length - 1)];

/**
 * 커밋마다 그릴 줄을 정한다. 0 은 첫째 브랜치, 1 은 둘째 브랜치의 첫 부모를 따라가는 줄이고,
 * 병합으로 들어온 나머지는 그 위의 줄에 둔다.
 */
export const assignLanes = (commits, heads) => {
  const byId = new Map(commits.map((commit) => [commit.oid, commit]));
  const lanes = new Map();
  const unique = [...new Set(heads.filter(Boolean))];
  unique.forEach((head, lane) => {
    for (let oid = head; byId.has(oid) && !lanes.has(oid); oid = byId.get(oid).parents[0]) lanes.set(oid, lane);
  });
  commits.forEach(({ oid }) => { if (!lanes.has(oid)) lanes.set(oid, unique.length); });
  return lanes;
};
