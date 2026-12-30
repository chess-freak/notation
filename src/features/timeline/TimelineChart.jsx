import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getContentWidth, getIndexAt, getVisibleRange, getX } from './timelineScale';

const PAD_TOP = 14;
const LABEL_SPACE = 46;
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

/** 커밋별 추가·삭제 막대와 누적 변화량. 커밋을 누르면 그 시점의 구조를 본다. */
const TimelineChart = ({ commits, selection, showCommitIds, onSelect }) => {
  const [ref, { width, height }] = useElementSize();
  const [scrollLeft, setScrollLeft] = useState(0);
  const [hovered, setHovered] = useState(null);

  const count = commits.length;
  const contentWidth = getContentWidth(count, width);
  const bottom = showCommitIds ? LABEL_SPACE : 10;
  const half = Math.max(10, (height - PAD_TOP - bottom) / 2);
  const zeroY = PAD_TOP + half;
  const maxBar = commits.reduce((max, c) => Math.max(max, c.added, c.deleted), 1);
  const maxCumulative = commits.reduce((max, c) => Math.max(max, Math.abs(c.cumulative)), 1);
  const barWidth = Math.max(3, Math.min(24, (contentWidth / Math.max(count, 1)) * 0.36));
  const xFor = (index) => getX(index, count, width);
  const barHeight = (value) => (value / maxBar) * (half - 4);
  const lineY = (value) => zeroY - (value / maxCumulative) * (half - 4);

  const [first, last] = getVisibleRange(scrollLeft, count, width);
  const visible = commits.slice(first, last + 1).map((commit, i) => ({ commit, index: first + i }));
  const marks = selection
    .map((oid, i) => ({
      index: commits.findIndex((c) => c.oid === oid),
      label: selection.length > 1 ? (i === 0 ? '기준' : '대상') : '',
    }))
    .filter((mark) => mark.index >= 0);

  // 고른 커밋이 보이지 않으면 그곳으로, 처음에는 최신 커밋 쪽으로 스크롤한다.
  const target = selection.at(-1);
  const targetIndex = commits.findIndex((c) => c.oid === target);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !width || targetIndex < 0) return;
    const x = getX(targetIndex, count, width);
    if (x < element.scrollLeft + 24 || x > element.scrollLeft + width - 24) element.scrollLeft = x - width / 2;
    setScrollLeft(element.scrollLeft);
  }, [ref, width, count, targetIndex]);

  const indexOfEvent = (event) => {
    const element = ref.current;
    return getIndexAt(event.clientX - element.getBoundingClientRect().left + element.scrollLeft, count, width);
  };

  const handleKeyDown = (event) => {
    const offset = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!offset) return;
    event.preventDefault();
    const next = commits[targetIndex < 0 ? count - 1 : targetIndex + offset];
    if (next) onSelect(next.oid, false);
  };

  const hoveredCommit = hovered === null ? null : commits[hovered];

  return (
    <div className="timeline-chart">
      <div className="timeline-axis">
        <span style={{ top: PAD_TOP }}>+/- {maxBar}</span>
        <span style={{ top: zeroY }}>0</span>
      </div>
      <div
        ref={ref}
        className="timeline-scroll"
        tabIndex={0}
        role="group"
        aria-label="커밋 타임라인. 좌우 화살표로 커밋을 옮깁니다."
        onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
        onKeyDown={handleKeyDown}
      >
        <svg
          width={contentWidth}
          height={height}
          onMouseMove={(e) => count && setHovered(indexOfEvent(e))}
          onMouseLeave={() => setHovered(null)}
          onClick={(e) => count && onSelect(commits[indexOfEvent(e)].oid, e.shiftKey)}
        >
          <line x1="0" y1={zeroY} x2={contentWidth} y2={zeroY} stroke="var(--panel-border)" strokeWidth="1.5" />
          {marks.map(({ index, label }) => (
            <g key={commits[index].oid}>
              <rect x={xFor(index) - 7} y={0} width="14" height={height - bottom} rx="3" fill="var(--app-primary)" opacity="0.18" />
              <text x={xFor(index)} y="11" fill="var(--app-primary)" fontSize="11" fontWeight="700" textAnchor="middle">{label}</text>
            </g>
          ))}
          {visible.map(({ commit, index }) => (
            <g key={commit.oid}>
              <rect x={xFor(index) - barWidth / 2} y={zeroY - barHeight(commit.added)} width={barWidth} height={barHeight(commit.added)} fill="var(--app-success)" />
              <rect x={xFor(index) - barWidth / 2} y={zeroY} width={barWidth} height={barHeight(commit.deleted)} fill="var(--app-danger)" />
              {showCommitIds && (
                <text x={xFor(index)} y={height - bottom + 12} fill="var(--panel-muted)" fontSize="10" textAnchor="end" transform={`rotate(-45 ${xFor(index)} ${height - bottom + 12})`}>
                  {commit.shortOid}
                </text>
              )}
            </g>
          ))}
          <polyline
            fill="none"
            stroke="var(--app-info)"
            strokeWidth="2"
            points={[...(first === 0 && count ? [`${xFor(0)},${zeroY}`] : []), ...visible.map(({ commit, index }) => `${xFor(index)},${lineY(commit.cumulative)}`)].join(' ')}
          />
          {visible.map(({ commit, index }) => (
            <circle key={commit.oid} cx={xFor(index)} cy={lineY(commit.cumulative)} r={selection.includes(commit.oid) ? 5 : 3} fill="var(--app-info)" />
          ))}
          {hoveredCommit && (
            <line x1={xFor(hovered)} y1={PAD_TOP} x2={xFor(hovered)} y2={height - bottom} stroke="var(--app-info)" strokeDasharray="4 4" opacity="0.65" />
          )}
        </svg>
      </div>
      <div className="timeline-axis right">
        <span style={{ top: PAD_TOP }}>누적 {maxCumulative}</span>
      </div>
      {hoveredCommit && (
        <div className="timeline-tooltip" style={xFor(hovered) - scrollLeft > width / 2 ? { left: 72 } : { right: 76 }}>
          <strong>{hoveredCommit.shortOid} · {hoveredCommit.date}</strong>
          <span className="muted">{hoveredCommit.message || '(메시지 없음)'}</span>
          <span>커밋 실행자: <b>{hoveredCommit.executor}</b></span>
          <span>추가 <b style={{ color: 'var(--app-success)' }}>+{hoveredCommit.added}</b> · 삭제 <b style={{ color: 'var(--app-danger)' }}>-{hoveredCommit.deleted}</b></span>
          <span>시작 커밋 대비 <b>{formatSigned(hoveredCommit.cumulative)}</b> · 직전 대비 <b>{formatSigned(hoveredCommit.added - hoveredCommit.deleted)}</b></span>
        </div>
      )}
    </div>
  );
};

export default TimelineChart;
