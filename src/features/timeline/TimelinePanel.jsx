import TimelineChart from './TimelineChart';
import './timeline.css';

const formatCommit = (commit) => `${commit.shortOid} · ${commit.date} · ${commit.message || '(메시지 없음)'}`;

/** 표시 기간은 타임라인에만 적용한다. */
const TimelinePanel = ({
  commits, allCommits, filters, onFiltersChange, showCommitIds, onShowCommitIdsChange,
  selection, onSelect, status,
}) => {
  // 표시 기간의 목록은 최신 커밋이 앞이다.
  const options = [...allCommits].reverse();
  const indexOf = (oid) => (oid ? options.findIndex((c) => c.oid.startsWith(oid)) : -1);
  const startIndex = indexOf(filters.startCommit);
  const endIndex = indexOf(filters.endCommit);
  const rangeSelect = (key, emptyLabel, isDisabled) => (
    <select
      className="app-select"
      value={options[indexOf(filters[key])]?.oid ?? ''}
      onChange={(e) => onFiltersChange({ [key]: e.target.value })}
      aria-label={emptyLabel}
    >
      <option value="">{emptyLabel}</option>
      {options.map((commit, i) => <option key={commit.oid} value={commit.oid} disabled={isDisabled(i)}>{formatCommit(commit)}</option>)}
    </select>
  );

  return (
    <section className="timeline-panel">
      <header className="timeline-header">
        <span className="timeline-label">표시 기간</span>
        {rangeSelect('startCommit', '처음부터', (i) => endIndex >= 0 && i < endIndex)}
        {rangeSelect('endCommit', '끝까지', (i) => startIndex >= 0 && i > startIndex)}
        <span className="timeline-label">{status}</span>
        {/* 줄이 바뀌어도 두 항목은 오른쪽에 함께 붙어 있다. */}
        <span className="timeline-view">
          <label className="timeline-label">
            <input type="checkbox" checked={showCommitIds} onChange={(e) => onShowCommitIdsChange(e.target.checked)} />
            커밋 Id 표시
          </label>
          <span className="timeline-label timeline-legend">
            <i style={{ background: 'var(--app-success)' }} />추가
            <i style={{ background: 'var(--app-danger)' }} />삭제
            <i style={{ background: 'var(--app-moved)' }} />이동
          </span>
        </span>
      </header>
      <TimelineChart commits={commits} selection={selection} showCommitIds={showCommitIds} onSelect={onSelect} />
    </section>
  );
};

export default TimelinePanel;
