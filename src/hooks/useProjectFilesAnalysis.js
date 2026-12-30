import { useCallback, useState } from 'react';
import { ProjectExtractor } from '../services/ProjectExtractor';
import { analyzeProject } from '@notation/core';

export const useProjectFilesAnalysis = ({ analyzer, setShowAnalysisModal, setCurrentClasses }) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState({
    current: 0,
    total: 0,
    fileName: ''
  });

  const analyzeZip = useCallback(async (event) => {
    const file = event.target.files[0];
    if (!file || !analyzer) return;
    try {
      setIsProcessing(true);
      const { projectMap } = await new ProjectExtractor().fromZip(file, setProcessingStatus);
      const files = [...projectMap].map(([path, { content }]) => ({ path, content }));
      setCurrentClasses(await analyzeProject(analyzer, files));
      setShowAnalysisModal(false);
      return file.name;
    } catch (err) {
      alert(`Zip 분석 실패: ${err.message}`);
    } finally {
      setIsProcessing(false);
      event.target.value = '';
    }
  }, [analyzer, setCurrentClasses, setShowAnalysisModal]);

  return { isProcessing, processingStatus, analyzeZip };
};
