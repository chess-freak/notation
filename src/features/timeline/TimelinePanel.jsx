import { Fragment } from 'react';
import TimelineChart from './TimelineChart';
import { laneColor } from './commitGraph';
import './timeline.css';

/** 고른 구간의 커밋별 줄 수. 구간은 사이드바에서 고른 커밋이 정한다. */
const TimelinePanel = ({ commits, showCommitIds, onShowCommitIdsChange, selection, status, lanes, names, parents }) => (
  <section className="timeline-panel">
    <header className="timeline-header">
      <span className="timeline-label">{selection.length > 1 ? '두 커밋 사이' : '처음부터 고른 커밋까지'}</span>
      <span className="timeline-label">{status}</span>
      {names.length > 1 && (
        <span className="timeline-label timeline-legend">
          {names.map((name, lane) => <Fragment key={name}><i style={{ background: laneColor(lane), borderRadius: '50%' }} />{name}</Fragment>)}
        </span>
      )}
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
    <TimelineChart commits={commits} selection={selection} showCommitIds={showCommitIds} lanes={lanes} names={names} parents={parents} />
  </section>
);

export default TimelinePanel;
