import DiagramCanvas from './DiagramCanvas';

const headerStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '10px 12px',
  borderBottom: '1px solid var(--panel-border)',
  gap: '12px',
  overflowX: 'auto',
  overflowY: 'hidden',
  whiteSpace: 'nowrap',
  flexShrink: 0,
};

const DiagramDisplay = ({ classes, marks, emptyMessage, selectedClassName, onSelectClass, onOpenExport, layoutDir, setLayoutDir }) => (
  <>
    <div style={headerStyle}>
      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.7rem', fontWeight: 800, color: 'var(--panel-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Layout
        <select className="app-select app-select-sm" style={{ width: 'auto', minWidth: 90 }} value={layoutDir} onChange={(e) => setLayoutDir(e.target.value)}>
          <option value="TB">상하 (TB)</option>
          <option value="LR">좌우 (LR)</option>
          <option value="BT">하상 (BT)</option>
          <option value="RL">우좌 (RL)</option>
        </select>
      </label>
      {onOpenExport && <button className="app-btn app-btn-sm" onClick={onOpenExport}>내보내기</button>}
    </div>
    <div style={{ flex: 1, minHeight: 0 }}>
      <DiagramCanvas classes={classes} marks={marks} emptyMessage={emptyMessage} layoutDir={layoutDir} selectedClassName={selectedClassName} onSelectClass={onSelectClass} />
    </div>
  </>
);

export default DiagramDisplay;
