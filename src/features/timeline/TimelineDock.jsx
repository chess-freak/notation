import { useRef, useState } from 'react';
import TimelineChart from './TimelineChart';
import './timeline.css';

const MIN_HEIGHT = 140;
const DEFAULT_HEIGHT = 230;
/** 위의 화면이 완전히 가려지지 않게 남기는 높이 */
const MIN_REST = 120;

const formatCommit = (commit) => `${commit.shortOid} · ${commit.date} · ${commit.message || '(메시지 없음)'}`;

/** 작성자와 표시 기간은 타임라인에만 적용한다. */
const TimelineDock = ({
  commits, allCommits, executorOptions, filters, onFiltersChange, showCommitIds, onShowCommitIdsChange,
  selection, onSelect, status, initiallyLarge,
}) => {
  const ref = useRef(null);
  const [open, setOpen] = useState(true);
  const [height, setHeight] = useState(initiallyLarge ? Math.round(window.innerHeight * 0.65) : DEFAULT_HEIGHT);
  const [executorMenuOpen, setExecutorMenuOpen] = useState(false);
  const large = height > DEFAULT_HEIGHT + 40;

  const maxHeight = () => (ref.current?.parentElement.clientHeight ?? window.innerHeight) - MIN_REST;
  const clamp = (value) => Math.max(MIN_HEIGHT, Math.min(maxHeight(), value));

  const startResize = (event) => {
    const startY = event.clientY;
    const startHeight = ref.current.offsetHeight;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const move = (e) => setHeight(clamp(startHeight + startY - e.clientY));
    const stop = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', stop);
      handle.removeEventListener('pointercancel', stop);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);
  };

  const toggleExecutor = (executor) => {
    const { executors } = filters;
    onFiltersChange({
      executors: executors.includes(executor) ? executors.filter((e) => e !== executor) : [...executors, executor],
    });
  };

  // 표시 기간의 목록은 최신 커밋이 앞이다.
  const options = [...allCommits].reverse();
  const indexOf = (oid) => (oid ? options.findIndex((c) => c.oid.startsWith(oid)) : -1);
  const startIndex = indexOf(filters.startCommit);
  const endIndex = indexOf(filters.endCommit);
  const rangeSelect = (key, emptyLabel, isDisabled) => (
    <select
      className="app-select app-select-sm"
      value={options[indexOf(filters[key])]?.oid ?? ''}
      onChange={(e) => onFiltersChange({ [key]: e.target.value })}
      aria-label={emptyLabel}
    >
      <option value="">{emptyLabel}</option>
      {options.map((commit, i) => <option key={commit.oid} value={commit.oid} disabled={isDisabled(i)}>{formatCommit(commit)}</option>)}
    </select>
  );

  return (
    <section ref={ref} className="timeline-dock" style={open ? { height, maxHeight: `calc(100% - ${MIN_REST}px)` } : undefined}>
      {open && <div className="timeline-resize" onPointerDown={startResize} title="끌어서 타임라인 높이 조절" />}
      <header className="timeline-header">
        <button className="app-btn app-btn-sm" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? '▾ 타임라인 접기' : '▸ 타임라인'}
        </button>
        {open && (
          <>
            <button className="app-btn app-btn-sm" onClick={() => setHeight(large ? DEFAULT_HEIGHT : clamp(window.innerHeight))}>
              {large ? '작게' : '크게'}
            </button>
            <div className="timeline-menu">
              <button className="app-btn app-btn-sm" onClick={() => setExecutorMenuOpen(!executorMenuOpen)} disabled={!executorOptions.length}>
                {filters.executors.length ? `작성자 ${filters.executors.length}명` : '작성자 전체'} ▾
              </button>
              {executorMenuOpen && (
                <div className="timeline-menu-list">
                  <label>
                    <input type="checkbox" checked={!filters.executors.length} onChange={() => onFiltersChange({ executors: [] })} />
                    전체
                  </label>
                  {executorOptions.map((executor) => (
                    <label key={executor}>
                      <input type="checkbox" checked={filters.executors.includes(executor)} onChange={() => toggleExecutor(executor)} />
                      <span>{executor}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <span className="timeline-label">표시 기간</span>
            {rangeSelect('startCommit', '처음부터', (i) => endIndex >= 0 && i < endIndex)}
            {rangeSelect('endCommit', '끝까지', (i) => startIndex >= 0 && i > startIndex)}
            <label className="timeline-label">
              <input type="checkbox" checked={showCommitIds} onChange={(e) => onShowCommitIdsChange(e.target.checked)} />
              커밋 Id 표시
            </label>
            <span className="timeline-label">{status}</span>
            <span className="timeline-label timeline-legend">
              <i style={{ background: 'var(--app-success)' }} />추가
              <i style={{ background: 'var(--app-danger)' }} />삭제
              <i style={{ background: 'var(--app-info)' }} />누적
            </span>
          </>
        )}
      </header>
      {open && <TimelineChart commits={commits} selection={selection} showCommitIds={showCommitIds} onSelect={onSelect} />}
    </section>
  );
};

export default TimelineDock;
