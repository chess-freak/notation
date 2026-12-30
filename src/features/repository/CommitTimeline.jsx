import { useState } from 'react';
import { assignLanes, cutsOf, stickyOffsets, laneColor as colorOf } from '../timeline/commitGraph';
import { useElementSize } from '../timeline/useElementSize';

const ROW = 24;
const LANE = 10;
/** `⋯` 표시의 높이 */
const CUT = 12;
const PAGE = 200;

/**
 * 세로 커밋 타임라인. 최신이 위다. 누르면 첫째, "비교" 나 Shift+클릭으로 둘째 커밋을 고르고, 고른 것을 다시 누르면 해제한다.
 * `commits` 는 최신부터이고, `range` 는 히스토리에 보여 주는 커밋이다.
 */
const CommitTimeline = ({ commits, heads, selection, range, onSelect }) => {
  const [limit, setLimit] = useState(PAGE);
  const [scrollTop, setScrollTop] = useState(0);
  // 목록이 화면에서 차지하는 높이
  const [boxRef, { height }] = useElementSize();
  const lanes = assignLanes(commits, heads);
  const gutter = (Math.max(...lanes.values(), 0) + 1) * LANE + 6;
  // 고른 커밋은 아무리 멀어도 목록에 있어야 위나 아래에 붙일 수 있다.
  const shown = commits.slice(0, Math.max(limit, ...selection.map((oid) => commits.findIndex((c) => c.oid === oid) + 1)));
  const rows = new Map(commits.map((commit, row) => [commit.oid, row]));
  const xOf = (oid) => 8 + lanes.get(oid) * LANE;
  const yOf = (oid) => rows.get(oid) * ROW + ROW / 2;
  // 다른 줄에서 갈라지거나 합쳐지는 선은 바깥 줄을 따라 그린다.
  const pathOf = (child, parent) => {
    const [x1, y1, x2, y2] = [xOf(child), yOf(child), xOf(parent), yOf(parent)];
    if (x1 === x2) return `M${x1},${y1}V${y2}`;
    return x1 > x2 ? `M${x1},${y1}V${y2 - ROW / 2}L${x2},${y2}` : `M${x1},${y1}L${x2},${y1 + ROW / 2}V${y2}`;
  };

  const edges = new Map();
  commits.forEach((commit) => commit.parents.forEach((parent) => {
    if (!rows.has(parent) || rows.get(parent) === rows.get(commit.oid)) return;
    edges.set(pathOf(commit.oid, parent), colorOf(Math.max(lanes.get(commit.oid), lanes.get(parent))));
  }));

  /** `row` 번째 줄과 그 다음 줄 사이를 지나는 선의 줄(lane)들. 목록 위에 덮이는 줄에 선을 이어 그린다. */
  const lanesAfter = (row) => [...new Set(commits.flatMap((commit, from) => (from > row ? [] : commit.parents
    .filter((parent) => rows.get(parent) > row)
    .map((parent) => Math.max(lanes.get(commit.oid), lanes.get(parent))))))];
  const segments = (list, y1, y2, dashed) => list.map((lane) => (
    <line key={`${lane}-${y1}`} x1={8 + lane * LANE} x2={8 + lane * LANE} y1={y1} y2={y2} stroke={colorOf(lane)} strokeWidth="2" strokeDasharray={dashed ? '2 2' : undefined} />
  ));

  // 고른 커밋은 스크롤해도 목록의 위나 아래에 붙어 있다.
  const picked = stickyOffsets(shown.flatMap((commit, row) => (selection.includes(commit.oid) ? [row] : [])), shown.length, ROW, CUT);
  const stickyOf = (oid) => picked.find(({ index }) => shown[index].oid === oid);
  const cuts = cutsOf({ scrollTop, height: Math.min(height, shown.length * ROW), rowHeight: ROW, count: shown.length, picked });

  return (
    <div className="commit-timeline">
      <div ref={boxRef} className="commit-box" style={{ flexBasis: commits.length * ROW }}>
      <ol style={{ '--gutter': `${gutter}px` }} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
        <svg width={gutter} height={shown.length * ROW} aria-hidden="true">
          {[...edges].map(([d, color]) => <path key={d} d={d} fill="none" stroke={color} strokeWidth="2" />)}
          {shown.map((commit) => (
            <circle key={commit.oid} cx={xOf(commit.oid)} cy={yOf(commit.oid)} r={selection.includes(commit.oid) ? 5 : 3.5} fill={colorOf(lanes.get(commit.oid))} />
          ))}
        </svg>
        {shown.map((commit) => {
          const order = selection.indexOf(commit.oid);
          const className = [order >= 0 && 'selected', !range.has(commit.oid) && 'outside'].filter(Boolean).join(' ');
          return (
            <li key={commit.oid} className={className} style={order >= 0 ? { top: stickyOf(commit.oid)?.top, bottom: stickyOf(commit.oid)?.bottom } : undefined}>
              {/* 붙어 있는 줄은 그래프를 덮으므로 점을 함께 가져간다. */}
              {order >= 0 && (
                <svg className="commit-pin" width={gutter} height={ROW} aria-hidden="true">
                  {segments(lanesAfter(rows.get(commit.oid) - 1), 0, ROW / 2)}
                  {segments(lanesAfter(rows.get(commit.oid)), ROW / 2, ROW)}
                  <circle cx={xOf(commit.oid)} cy={ROW / 2} r="5" fill={colorOf(lanes.get(commit.oid))} />
                </svg>
              )}
              <button className="commit-row" title={`${commit.shortOid} · ${commit.date} · ${commit.executor}\n${commit.message}`}
                aria-current={order >= 0 || undefined} onClick={(e) => onSelect(commit.oid, e.shiftKey)}>
                {order >= 0 && selection.length > 1 && <b>{order ? '대상' : '기준'}</b>}
                <code>{commit.shortOid}</code> {commit.message}
              </button>
              {/* 하나만 고른 최신 커밋은 해제할 것이 없다. */}
              {!(order >= 0 && selection.length === 1 && commit.oid === heads[0]) && (
                <button className="commit-compare" aria-pressed={order >= 0 && selection.length > 1} onClick={() => onSelect(commit.oid, true)}>{order >= 0 ? '해제' : '비교'}</button>
              )}
            </li>
          );
        })}
      </ol>
        {/* 화면에서 빠진 커밋이 있는 자리 */}
        {cuts.map(({ top, below, after }) => (
          <span key={`${top}-${below}`} className={`commit-cut${below ? '' : ' before'}`} style={{ top, paddingLeft: gutter }} aria-hidden="true">
            <svg width={gutter} height={CUT}>{segments(lanesAfter(after), 0, CUT, true)}</svg>
            ⋯
          </span>
        ))}
      </div>
      {commits.length > shown.length && <button className="app-btn app-btn-sm" onClick={() => setLimit(limit + PAGE)}>이전 커밋 더 보기</button>}
    </div>
  );
};

export default CommitTimeline;
