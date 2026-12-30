import React from 'react';
import Modal from './Modal';

const ExportModal = ({ isOpen, onClose, onExportData, onExportPng }) => {
  if (!isOpen) return null;
  const options = [
    ['Mermaid', '.mmd', () => onExportData('mmd')],
    ['이미지', '.png', onExportPng],
    ['PlantUML', '.puml', () => onExportData('puml')],
    ['Graphviz', '.dot', () => onExportData('dot')],
  ];
  return (
    <Modal
      onClose={onClose}
      maxWidth="420px"
      title="다이어그램 내보내기"
      description="저장할 파일 형식을 선택하세요."
    >
      <div className="modal-options">
        {options.map(([name, extension, run]) => (
          <button key={extension} type="button" className="app-btn" onClick={() => { run(); onClose(); }}>
            {name}<span className="modal-option-meta">{extension}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
};

export default ExportModal;
