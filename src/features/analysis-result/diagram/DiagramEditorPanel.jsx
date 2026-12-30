import { Suspense, lazy } from 'react';
import MermaidCodeEditor from './MermaidCodeEditor';

// Mermaid 는 이 패널에서만 쓰므로 열 때 불러온다.
const MermaidPreview = lazy(() => import('./MermaidPreview'));

const DiagramEditorPanel = ({ value, onChange, onApply, previewScript }) => (
  <div className="analysis-panel-shell flush" style={{ position: 'relative', flex: 1 }}>
    <button className="app-btn app-btn-primary" onClick={onApply} style={{ position: 'absolute', top: '10px', right: '10px', zIndex: 40 }}>
      적용하기
    </button>
    <div style={{ flex: 1, minHeight: 0, display: 'flex', minWidth: 0 }}>
      <MermaidCodeEditor value={value} onChange={onChange} />
    </div>
    <div style={{ flex: 1, minHeight: 0, overflow: 'auto', borderTop: '1px solid var(--panel-border)' }}>
      <Suspense fallback={<div style={{ padding: 12, color: 'var(--panel-muted)' }}>미리보기 준비 중...</div>}>
        <MermaidPreview script={previewScript} />
      </Suspense>
    </div>
  </div>
);

export default DiagramEditorPanel;
