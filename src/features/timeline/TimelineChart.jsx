import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getIndexAt, getLabelEvery, getStep, getX } from './timelineScale';

const PAD_TOP = 14;
const LABEL_SPACE = 46;
/** 숫자가 길어도 축 밖으로 넘치지 않는 너비 */
const axisWidth = (value) => Math.max(64, 46 + String(value).length * 7);
const formatSigned = (value) => `${value > 0 ? '+' : ''}${value}`;

const useElementSize = () => {
  const ref = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
};

/** 커밋별 추가·삭제·이동 막대. 커밋을 누르면 그 시점의 구조를 본다. */
const TimelineChart = ({ commits, selection, showCommitIds, onSelect }) => {
  const [ref, { width, height }] = useElementSize();
  const chartRef = useRef(null);
  /** 가리키는 커밋과 마우스 위치(차트 기준) */
  const [hover, setHover] = useState(null);
  const tooltipRef = useRef(null);

  const count = commits.length;
  const bottom = showCommitIds ? LABEL_SPACE : 10;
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

  const targetIndex = commits.findIndex((c) => c.oid === selection.at(-1));
  const indexOfEvent = (event) => getIndexAt(event.clientX - ref.current.getBoundingClientRect().left, count, width);

  const handleKeyDown = (event) => {
    const offset = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!offset) return;
    event.preventDefault();
    const next = commits[targetIndex < 0 ? count - 1 : targetIndex + offset];
    if (next) onSelect(next.oid, false);
  };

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

  // 마우스를 움직일 때마다 막대를 다시 만들지 않는다.
  const series = useMemo(() => (
    <>
      {commits.map((commit, index) => (
        <g key={commit.oid}>
          <rect x={xFor(index) - barWidth / 2} y={zeroY - barHeight(commit.moved)} width={barWidth} height={barHeight(commit.moved)} fill="var(--app-moved)" />
          <rect x={xFor(index) - barWidth / 2} y={zeroY - barHeight(commit.moved) - barHeight(commit.added)} width={barWidth} height={barHeight(commit.added)} fill="var(--app-success)" />
          <rect x={xFor(index) - barWidth / 2} y={zeroY} width={barWidth} height={barHeight(commit.deleted)} fill="var(--app-danger)" />
          {showCommitIds && (count - 1 - index) % labelEvery === 0 && (
            <text x={xFor(index)} y={height - bottom + 12} fill="var(--panel-muted)" fontSize="10" textAnchor="end" transform={`rotate(-45 ${xFor(index)} ${height - bottom + 12})`}>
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
      <div
        ref={ref}
        className="timeline-plot"
        tabIndex={0}
        role="group"
        aria-label="커밋 타임라인. 좌우 화살표로 커밋을 옮깁니다."
        onKeyDown={handleKeyDown}
      >
        <svg
          width="100%"
          height={height}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHover(null)}
          onClick={(e) => count && onSelect(commits[indexOfEvent(e)].oid, e.shiftKey)}
        >
          <line x1="0" y1={zeroY} x2={width} y2={zeroY} stroke="var(--panel-border)" strokeWidth="1.5" />
          {marks.map(({ index, label }) => (
            <g key={commits[index].oid}>
              <rect x={xFor(index) - 7} y={0} width="14" height={height - bottom} rx="3" fill="var(--app-primary)" opacity="0.18" />
              <text x={xFor(index)} y="11" fill="var(--app-primary)" fontSize="11" fontWeight="700" textAnchor="middle">{label}</text>
            </g>
          ))}
          {series}
          {hoveredCommit && (
            <line x1={xFor(hovered)} y1={PAD_TOP} x2={xFor(hovered)} y2={height - bottom} stroke="var(--app-info)" strokeDasharray="4 4" opacity="0.65" />
          )}
        </svg>
      </div>
      {hoveredCommit && (
        <div ref={tooltipRef} className="timeline-tooltip">
          <strong>{hoveredCommit.shortOid} · {hoveredCommit.date}</strong>
          <span className="muted">{hoveredCommit.message || '(메시지 없음)'}</span>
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
