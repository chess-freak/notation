import { describe, expect, it } from 'vitest';
import { assignLanes, cutsOf, historyRange, sortCommits, stickyOffsets } from '../src/features/timeline/commitGraph';

const commit = (oid, time, ...parents) => ({ oid, time, parents });
// a - b - c (main), b - x (feature)
const sorted = sortCommits([commit('c', 4, 'b'), commit('x', 3, 'b'), commit('a', 1), commit('b', 2, 'a'), commit('b', 2, 'a')]);
const range = (...args) => [...historyRange(sorted, ...args).oids].sort();

describe('commitGraph', () => {
  it('부모를 앞에 두고 겹치는 커밋은 한 번만 둔다', () => {
    expect(sorted.map((c) => c.oid)).toEqual(['a', 'b', 'x', 'c']);
    expect(sortCommits([commit('p', 9), commit('q', 1, 'p')]).map((c) => c.oid)).toEqual(['p', 'q']);
  });

  it('하나면 처음부터, 둘이면 그 사이를 보고, 갈라졌으면 갈라진 커밋부터 양쪽을 본다', () => {
    expect(range(['b'])).toEqual(['a', 'b']);
    expect(range(['c', 'b'])).toEqual(['b', 'c']);
    expect(historyRange(sorted, ['x', 'c']).diverged).toBe(true);
    expect(range(['x', 'c'])).toEqual(['b', 'c', 'x']);
  });

  it('브랜치마다 줄을 나눈다', () => {
    const lanes = assignLanes(sorted, ['c', 'x']);
    expect(['a', 'b', 'c', 'x'].map((oid) => lanes.get(oid))).toEqual([0, 0, 0, 1]);
  });

  it('스크롤로 빠진 자리를 위, 사이, 아래에서 찾는다', () => {
    const cuts = (scrollTop, rows, count = 20) => cutsOf({
      height: 100, rowHeight: 20, count, scrollTop, picked: stickyOffsets(rows, count, 20, 10),
    }).map(({ top, below }) => `${top}${below ? '↓' : '↑'}`);
    expect(cuts(0, [])).toEqual(['100↑']);
    expect(cuts(100, [])).toEqual(['0↓', '100↑']);
    expect(cuts(0, [1], 5)).toEqual([]);
    // 끝에 붙은 줄은 표시가 들어갈 자리를 남기고, 표시는 그 줄 밖에 놓인다.
    expect(stickyOffsets([5, 15], 20, 20, 10)).toEqual([{ index: 5, top: 10, bottom: 40 }, { index: 15, top: 40, bottom: 10 }]);
    expect(cuts(150, [5, 15])).toEqual(expect.arrayContaining(['0↓', '100↑']));
    // 맨 처음과 끝 커밋은 가려지는 것이 없어 자리를 비우지 않는다.
    expect(stickyOffsets([0, 19], 20, 20, 10)).toEqual([{ index: 0, top: 0, bottom: 30 }, { index: 19, top: 30, bottom: 0 }]);
  });
});
