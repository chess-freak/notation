import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getIndexAt, getLabelEvery, getStep, getX } from './timelineScale';
import { useElementSize } from './useElementSize';
import { laneColor } from './commitGraph';

const PAD_TOP = 14;
const LABEL_SPACE = 46;
/** 브랜치 줄기 하나의 높이 */
const STRAND = 10;
/** 숫자가 길어도 축 밖으로 넘치지 않는 너비 */
const axisWidth = (value) => Math.max(64, 46 + String(value).length * 7);
const formatSigned = (value) => `${value > 0 ? '+' : ''}${value}`;

/** 커밋별 추가·삭제·이동 막대. 커밋은 위의 타임라인에서 고른다. */
const TimelineChart = ({ commits, selection, showCommitIds, lanes, names, parents }) => {
  const [ref, { width, height }] = useElementSize();
  const chartRef = useRef(null);
  /** 가리키는 커밋과 마우스 위치(차트 기준) */
  const [hover, setHover] = useState(null);
  const tooltipRef = useRef(null);

  const count = commits.length;
  // 구간에 두 줄기 이상이 섞여 있으면 막대 아래에 어느 줄기의 커밋인지 그린다.
  const strands = [...new Set(commits.map((c) => lanes.get(c.oid) ?? 0))].sort();
  const stripHeight = strands.length > 1 ? strands.length * STRAND + 4 : 0;
  const labelSpace = showCommitIds ? LABEL_SPACE : 10;
  const bottom = labelSpace + stripHeight;
  const half = Math.max(10, (height - PAD_TOP - bottom) / 2);
  const zeroY = PAD_TOP + half;
  const maxBar = commits.reduce((max, c) => Math.max(max, c.added + c.moved, c.deleted), 1);
  const step = getStep(count, width);
  const barWidth = Math.max(1, Math.min(24, step ? step * 0.36 : 24));
  const labelEvery = getLabelEvery(count, width);
  const xFor = (index) => getX(index, count, width);
  const barHeight = (value) => (value / maxBar) * (half - 4);

  const marks = selection
    .map((oid, i) => ({
      index: commits.findIndex((c) => c.oid === oid),
      label: selection.length > 1 ? (i === 0 ? '기준' : '대상') : '',
    }))
    .filter((mark) => mark.index >= 0);

  const indexOfEvent = (event) => getIndexAt(event.clientX - ref.current.getBoundingClientRect().left, count, width);

  const hovered = hover && hover.index < count ? hover.index : null;
  const hoveredCommit = hovered === null ? null : commits[hovered];

  const handleMouseMove = (event) => {
    if (!count) return;
    const rect = chartRef.current.getBoundingClientRect();
    setHover({ index: indexOfEvent(event), x: event.clientX - rect.left, y: event.clientY - rect.top });
  };

  // 마우스 옆에 띄우고, 차트를 벗어나면 반대쪽으로 넘긴다.
  useLayoutEffect(() => {
    const tooltip = tooltipRef.current;
    if (!tooltip || !hover) return;
    const chart = chartRef.current;
    const beside = (at, size, limit) => Math.max(0, at + 14 + size <= limit ? at + 14 : Math.min(at - 14 - size, limit - size));
    tooltip.style.left = `${beside(hover.x, tooltip.offsetWidth, chart.clientWidth)}px`;
    tooltip.style.top = `${beside(hover.y, tooltip.offsetHeight, chart.clientHeight)}px`;
  }, [hover]);

  const strandY = (lane) => height - labelSpace - STRAND / 2 - strands.indexOf(lane) * STRAND;

  const indexes = new Map(commits.map((c, index) => [c.oid, index]));
  // 다른 줄기에서 갈라진 곳은 그 커밋까지 이어 그린다.
  const forks = stripHeight ? commits.flatMap((commit, index) => (parents.get(commit.oid) ?? [])
    .filter((oid) => indexes.has(oid) && (lanes.get(oid) ?? 0) !== (lanes.get(commit.oid) ?? 0))
    .map((oid) => ({ from: indexes.get(oid), to: index, lane: lanes.get(commit.oid) ?? 0, base: lanes.get(oid) ?? 0 }))) : [];

  // 마우스를 움직일 때마다 막대를 다시 만들지 않는다.
  const series = useMemo(() => (
    <>
      {commits.map((commit, index) => (
        <g key={commit.oid}>
          <rect x={xFor(index) - barWidth / 2} y={zeroY - barHeight(commit.moved)} width={barWidth} height={barHeight(commit.moved)} fill="var(--app-moved)" />
          <rect x={xFor(index) - barWidth / 2} y={zeroY - barHeight(commit.moved) - barHeight(commit.added)} width={barWidth} height={barHeight(commit.added)} fill="var(--app-success)" />
          <rect x={xFor(index) - barWidth / 2} y={zeroY} width={barWidth} height={barHeight(commit.deleted)} fill="var(--app-danger)" />
          {showCommitIds && (count - 1 - index) % labelEvery === 0 && (
            <text x={xFor(index)} y={height - labelSpace + 12} fill="var(--panel-muted)" fontSize="10" textAnchor="end" transform={`rotate(-45 ${xFor(index)} ${height - labelSpace + 12})`}>
              {commit.shortOid}
            </text>
          )}
        </g>
      ))}
    </>
    // 위치를 정하는 함수들은 아래 값에서 나온다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [commits, selection, showCommitIds, width, height]);

  return (
    <div className="timeline-chart" ref={chartRef}>
      <div className="timeline-axis" style={{ flexBasis: axisWidth(maxBar) }}>
        <span style={{ top: PAD_TOP }}>+/- {maxBar}</span>
        <span style={{ top: zeroY }}>0</span>
      </div>
      <div ref={ref} className="timeline-plot">
        <svg
          width="100%"
          height={height}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHover(null)}
        >
          <line x1="0" y1={zeroY} x2={width} y2={zeroY} stroke="var(--panel-border)" strokeWidth="1.5" />
          {marks.map(({ index, label }) => (
            <g key={commits[index].oid}>
              <rect x={xFor(index) - 7} y={0} width="14" height={height - bottom} rx="3" fill="var(--app-primary)" opacity="0.18" />
              <text x={xFor(index)} y="11" fill="var(--app-primary)" fontSize="11" fontWeight="700" textAnchor="middle">{label}</text>
            </g>
          ))}
          {series}
          {forks.map(({ from, to, lane, base }) => (
            <path key={`${from}-${to}`} fill="none" stroke={laneColor(Math.max(lane, base))} strokeWidth="1.5" opacity="0.5"
              d={lane > base ? `M${xFor(from)},${strandY(base)}L${Math.min(xFor(from) + 12, xFor(to))},${strandY(lane)}H${xFor(to)}`
                : `M${xFor(from)},${strandY(base)}H${Math.max(xFor(to) - 12, xFor(from))}L${xFor(to)},${strandY(lane)}`} />
          ))}
          {stripHeight > 0 && strands.map((lane) => {
            const xs = commits.flatMap((c, index) => ((lanes.get(c.oid) ?? 0) === lane ? [xFor(index)] : []));
            return (
              <g key={lane} className="timeline-strand" fill={laneColor(lane)} stroke={laneColor(lane)}>
                <line x1={xs[0]} y1={strandY(lane)} x2={xs.at(-1)} y2={strandY(lane)} strokeWidth="1.5" opacity="0.5" />
                {xs.map((x) => <circle key={x} cx={x} cy={strandY(lane)} r="3" stroke="none" />)}
              </g>
            );
          })}
          {hoveredCommit && (
            <line x1={xFor(hovered)} y1={PAD_TOP} x2={xFor(hovered)} y2={height - bottom} stroke="var(--app-info)" strokeDasharray="4 4" opacity="0.65" />
          )}
        </svg>
      </div>
      {hoveredCommit && (
        <div ref={tooltipRef} className="timeline-tooltip">
          <strong>{hoveredCommit.shortOid} · {hoveredCommit.date}</strong>
          <span className="muted">{hoveredCommit.message || '(메시지 없음)'}</span>
          {stripHeight > 0 && <span>브랜치 <b style={{ color: laneColor(lanes.get(hoveredCommit.oid) ?? 0) }}>{names[lanes.get(hoveredCommit.oid) ?? 0] ?? '병합된 줄기'}</b></span>}
          <span>커밋 실행자: <b>{hoveredCommit.executor}</b></span>
          <span>추가 <b style={{ color: 'var(--app-success)' }}>+{hoveredCommit.added}</b> · 삭제 <b style={{ color: 'var(--app-danger)' }}>-{hoveredCommit.deleted}</b></span>
          {hoveredCommit.moved > 0 && <span>이동 <b style={{ color: 'var(--app-moved)' }}>{hoveredCommit.moved}</b>줄</span>}
          <span>직전 대비 <b>{formatSigned(hoveredCommit.added - hoveredCommit.deleted)}</b></span>
        </div>
      )}
    </div>
  );
};

export default TimelineChart;
