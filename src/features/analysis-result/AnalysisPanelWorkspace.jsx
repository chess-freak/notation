import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GenericPanelLayout } from '@underhand-lab/panel-layout';
import '@underhand-lab/panel-layout/style.css';
import DiagramDisplay from './diagram/DiagramDisplay';
import { useMobile } from '../../hooks/useMobile';
import DiagramEditorPanel from './diagram/DiagramEditorPanel';
import ClassDetailView from './details/ClassDetailView';
import Modal from '../../components/Modal';
import { toMermaid } from '@notation/core';

const PANEL_TYPES = {
  source: { title: '소스' },
  details: { title: '상세' },
  diagram: { title: '다이어그램' },
  history: { title: '히스토리' },
  diagramEditor: { title: '다이어그램 편집' },
};

// 넓은 화면에서는 왼쪽에 다이어그램과 히스토리, 오른쪽에 상세·소스 탭. 모바일에서는 하나의 탭 묶음으로 둔다.
const cell = (id, width, height, tabs) => ({ id, width, height, tabs });
/** 예전 히스토리 링크(`largeHistory`)는 히스토리를 크게 보여 준다. */
const createLayout = (mobile, largeHistory) => (mobile
  ? {
    groups: [[cell('main', 100, 100, ['diagram-1', 'history-1', 'details-1', 'source-1'])]],
    activeTabMap: { main: largeHistory ? 'history-1' : 'diagram-1' },
    panelTypes: {},
  }
  : {
    groups: [
      [cell('main', 62, largeHistory ? 35 : 65, ['diagram-1']), cell('bottom', 62, largeHistory ? 65 : 35, ['history-1'])],
      [cell('side', 38, 100, ['details-1', 'source-1'])],
    ],
    activeTabMap: { main: 'diagram-1', bottom: 'history-1', side: 'details-1' },
    panelTypes: {},
  });

const createPanel = (type) => ({
  id: `${type}-${Math.random().toString(36).slice(2, 9)}`,
  type,
  title: PANEL_TYPES[type]?.title ?? type,
});

// --panel-text는 패널 내용에서도 쓰는 앱 토큰이므로 덮어쓰지 않고 color만 지정한다.
const panelLayoutStyle = {
  '--panel-background': 'var(--panel-layout-bg)',
  '--panel-box': 'var(--panel-layout-box)',
  '--panel-surface': 'var(--panel-layout-surface)',
  '--panel-primary': 'var(--app-primary)',
  color: 'var(--panel-layout-text)',
  fontFamily: 'inherit',
};

const renderPanelTabLabel = (item, isActive) => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      minHeight: 24,
      fontSize: 13,
      lineHeight: '18px',
      fontWeight: isActive ? 800 : 600,
      letterSpacing: '-0.01em',
      color: isActive ? 'var(--app-primary)' : 'var(--panel-layout-text)',
      opacity: isActive ? 1 : 0.72,
    }}
  >
    {item.title}
  </span>
);

const searchDropdownStyle = {
  width: '100%',
  backgroundColor: 'var(--panel-bg)',
  border: '1px solid var(--panel-border)',
  boxShadow: '0 16px 32px rgba(15, 23, 42, 0.08)',
  maxHeight: '220px',
  overflowY: 'auto',
  borderRadius: 'var(--control-radius)',
};

const SourcePanel = ({ selectedClass }) => {
  const [sourceQuery, setSourceQuery] = useState('');
  const sourceText = selectedClass?.fileContent || '';
  const matchedLines = sourceQuery
    ? sourceText
        .split(/\r?\n/)
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => line.toLowerCase().includes(sourceQuery.toLowerCase()))
    : [];

  if (!selectedClass) {
    return (
      <div className="analysis-panel-shell">
        <div style={{ color: 'var(--panel-muted)', fontSize: '0.9rem' }}>클래스 목록이나 다이어그램에서 클래스를 선택하세요.</div>
      </div>
    );
  }

  return (
    <div className="analysis-panel-shell">
      <div className="analysis-panel-stack" style={{ position: 'relative' }}>
        <input className="app-input" value={sourceQuery} onChange={(e) => setSourceQuery(e.target.value)} placeholder="원본 코드 검색" />
        <div style={{ background: 'var(--panel-code-bg)', borderRadius: 'var(--control-radius)', border: '1px solid var(--panel-border)', overflow: 'hidden', minHeight: 0, flex: sourceQuery ? '0 0 auto' : '1 1 auto', display: 'flex', flexDirection: 'column' }}>
          <pre style={{ margin: 0, padding: 14, color: 'var(--panel-text)', fontSize: '0.85rem', fontFamily: 'monospace', overflow: 'auto', lineHeight: '1.6', flex: 1, minHeight: 0, textAlign: 'left' }}>
            {sourceText || '// No content available'}
          </pre>
        </div>
        {sourceQuery && (
          <div style={searchDropdownStyle}>
            <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--panel-border)', fontSize: '0.75rem', fontWeight: 700, color: 'var(--panel-muted)' }}>검색 결과 {matchedLines.length}개</div>
            {matchedLines.length > 0 ? matchedLines.map(({ line, index }) => (
              <div key={index} style={{ padding: '12px', borderBottom: '1px solid var(--panel-border)', fontFamily: 'monospace', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--panel-text)' }}>
                <span style={{ color: 'var(--panel-muted)', marginRight: 8 }}>{index + 1}</span>
                {line}
              </div>
            )) : <div style={{ padding: 12, color: 'var(--panel-muted)', fontSize: '0.85rem' }}>일치하는 코드가 없습니다.</div>}
          </div>
        )}
      </div>
    </div>
  );
};

const KIND_LABELS = { type: '종류', field: '필드', method: '메서드', parent: '상속', interface: '구현', association: '관계' };

/** 비교 화면에서 고른 클래스의 무엇이 바뀌었는지 보여 준다. */
const ChangeList = ({ mark, changes }) => (
  <div style={{ padding: 'var(--panel-space)', borderBottom: '1px solid var(--panel-border)', fontSize: '0.8rem', textAlign: 'left', maxHeight: '45%', overflow: 'auto', flexShrink: 0 }}>
    {mark === 'added' && <strong style={{ color: 'var(--app-success)' }}>+ 새로 생긴 클래스</strong>}
    {mark === 'removed' && <strong style={{ color: 'var(--app-danger)' }}>− 없어진 클래스</strong>}
    {mark === 'changed' && <strong style={{ color: 'var(--app-warning)' }}>~ 바뀐 클래스</strong>}
    {changes?.map(({ op, kind, text, previous }, i) => {
      const style = { added: ['+', 'var(--app-success)'], removed: ['−', 'var(--app-danger)'], changed: ['~', 'var(--app-warning)'] }[op];
      return (
        <div key={i} style={{ fontFamily: 'monospace', marginTop: 4, overflowWrap: 'anywhere' }}>
          <b style={{ color: style[1] }}>{style[0]}</b> {KIND_LABELS[kind]}: {previous !== undefined && <><s>{previous}</s> → </>}{text}
        </div>
      );
    })}
  </div>
);

const AnalysisPanelWorkspace = (props) => {
  const { panels, setPanels, currentClasses, diagramClasses, marks, changes, emptyMessage, readOnly, selectedClassName, handleSelectClass, handleGoBack, navigationHistory, handleUpdateClass, extension, layoutDir, setLayoutDir, onOpenExport, historyPanel, largeHistory } = props;
  const [addModalOpen, setAddModalOpen] = useState(false);
  const mobile = useMobile();
  // 레이아웃 객체가 바뀌면 사용자가 바꾼 배치가 초기화되므로 고정해 둔다.
  const layout = useMemo(() => createLayout(mobile, largeHistory), [mobile, largeHistory]);
  const [previewScript, setPreviewScript] = useState('');
  const [diagramDraft, setDiagramDraft] = useState('');
  const layoutRef = useRef(null);
  const addPanel = (type) => {
    const panel = createPanel(type);
    setPanels((prev) => [...prev, panel]);
    // + 버튼을 누른 패널에 새 탭을 배치한다.
    layoutRef.current?.placeItemInLastPanel(panel);
  };
  const selectedClass = currentClasses.find((c) => c.name === selectedClassName);

  useEffect(() => {
    if (currentClasses.length > 0) {
      const script = toMermaid(diagramClasses, layoutDir, { marks });
      setPreviewScript(script);
      setDiagramDraft(script);
    } else {
      setPreviewScript('');
      setDiagramDraft('');
    }
  }, [currentClasses, diagramClasses, marks, layoutDir]);

  const renderPanel = (item) => {
    if (item.type === 'history') {
      return historyPanel ?? <div className="analysis-panel-shell"><div style={{ color: 'var(--panel-muted)', fontSize: '0.9rem' }}>Git 저장소를 열면 커밋 기록이 표시됩니다.</div></div>;
    }
    if (item.type === 'source') return <SourcePanel selectedClass={selectedClass} />;
    if (item.type === 'details') {
      const mark = marks?.get(selectedClassName);
      return (
        <div className="analysis-panel-shell flush">
          {selectedClass && mark && <ChangeList mark={mark} changes={changes?.get(selectedClassName)} />}
          <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
            <ClassDetailView classInfo={selectedClass} onSelectClass={handleSelectClass} extension={extension} onBack={handleGoBack} hasHistory={navigationHistory.length > 0} onUpdate={handleUpdateClass} allClassNames={currentClasses.map((c) => c.name)} readOnly={readOnly} />
          </div>
        </div>
      );
    }
    if (item.type === 'diagram') return <div className="analysis-panel-shell flush"><div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}><DiagramDisplay classes={diagramClasses} marks={marks} emptyMessage={emptyMessage} selectedClassName={selectedClassName} onSelectClass={handleSelectClass} onOpenExport={onOpenExport} layoutDir={layoutDir} setLayoutDir={setLayoutDir} /></div></div>;
    if (item.type === 'diagramEditor') {
      if (readOnly) return <div className="analysis-panel-shell"><div style={{ color: 'var(--panel-muted)', fontSize: '0.9rem' }}>비교 중에는 편집할 수 없습니다.</div></div>;
      return <DiagramEditorPanel value={diagramDraft} onChange={setDiagramDraft} onApply={() => setPreviewScript(diagramDraft)} previewScript={previewScript} />;
    }
    return null;
  };

  return <>
      <div style={{ width: '100%', height: '100%', maxHeight: '100%', minWidth: 0, minHeight: 0, overflow: 'hidden' }}>
        <GenericPanelLayout key={mobile ? 'mobile' : 'wide'} ref={layoutRef} items={panels} layout={layout} style={panelLayoutStyle} controlLabels={{ close: '닫기', add: '패널 추가' }} renderTabLabel={renderPanelTabLabel} renderItem={(item) => renderPanel(item)} onAddItem={async () => { setAddModalOpen(true); return undefined; }} onRemoveItem={(item) => setPanels((prev) => prev.filter((panel) => panel.id !== item.id))} labels={{ toVertical: '세로', toHorizontal: '가로' }} maxColumns={mobile ? 1 : 4} maxRows={mobile ? 1 : 3} />
      </div>
    {addModalOpen && (
      <Modal
        onClose={() => setAddModalOpen(false)}
        maxWidth="420px"
        title="추가할 패널을 선택하세요"
      >
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10 }}>
          {Object.entries(PANEL_TYPES).map(([key, meta]) => (
            <button
              key={key}
              className="secondary-btn"
              onClick={() => {
                addPanel(key);
                setAddModalOpen(false);
              }}
            >
              {meta.title}
            </button>
          ))}
        </div>
      </Modal>
    )}
  </>;
};

export default AnalysisPanelWorkspace;
