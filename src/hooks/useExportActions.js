import { toMermaid, toPlantUML, toDOT } from '@notation/core';
import { layoutDiagram } from '../features/analysis-result/diagram/layout';
import { toSvg } from '../features/analysis-result/diagram/diagramSvg';
import { getElk } from '../features/analysis-result/diagram/elk';

export const useExportActions = ({ currentClasses, marks, layoutDir, onAlert }) => {
  const downloadFile = (content, filename) => {
    const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportData = (type) => {
    if (!currentClasses || currentClasses.length === 0) {
      onAlert('먼저 분석을 진행해주세요.');
      return;
    }
    if (type === 'mmd') downloadFile(toMermaid(currentClasses, layoutDir, { marks }), 'diagram.mmd');
    if (type === 'puml') downloadFile(toPlantUML(currentClasses, layoutDir), 'diagram.puml');
    if (type === 'dot') downloadFile(toDOT(currentClasses), 'diagram.dot');
  };

  const handlePngExport = async () => {
    if (!currentClasses || currentClasses.length === 0) {
      onAlert('먼저 분석을 진행해주세요.');
      return;
    }
    try {
      const { svg, width, height } = toSvg(await layoutDiagram(currentClasses, layoutDir, getElk(), marks));
      const img = new Image();
      img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
      await img.decode();
      // 선명하게 두 배로 그리되, 브라우저의 캔버스 크기 한도를 넘지 않게 줄인다.
      const scale = Math.min(2, 16000 / Math.max(width, height), Math.sqrt(100_000_000 / (width * height)));
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(width * scale);
      canvas.height = Math.floor(height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('이미지가 너무 큽니다.');
      downloadFile(blob, 'diagram.png');
    } catch (error) {
      onAlert(`PNG 내보내기 실패: ${error.message}`);
    }
  };

  return { exportData, handlePngExport };
};

