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

  const runAnalysisPipeline = useCallback(async (projectMap) => {
    const files = [...projectMap].map(([path, { content }]) => ({ path, content }));
    setCurrentClasses(await analyzeProject(analyzer, files));
    setShowAnalysisModal(false);
  }, [analyzer, setCurrentClasses, setShowAnalysisModal]);

  const analyzeZip = useCallback(async (event) => {
    const file = event.target.files[0];
    if (!file || !analyzer) return;
    try {
      setIsProcessing(true);
      const extractor = new ProjectExtractor();
      const { projectMap } = await extractor.fromZip(file, setProcessingStatus);
      await runAnalysisPipeline(projectMap);
    } catch (err) {
      alert(`Zip 분석 실패: ${err.message}`);
    } finally {
      setIsProcessing(false);
      event.target.value = '';
    }
  }, [analyzer, runAnalysisPipeline]);

  const analyzeRemoteGit = useCallback(async (url) => {
    try {
      setIsProcessing(true);
      const extractor = new ProjectExtractor();
      const { projectMap } = await extractor.fromRemoteGit(url, setProcessingStatus);
      await runAnalysisPipeline(projectMap);
    } catch (err) {
      alert(`원격 Git 분석 실패: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  }, [runAnalysisPipeline]);

  const analyzeLocalGit = useCallback(async (files) => {
    try {
      setIsProcessing(true);
      const extractor = new ProjectExtractor();
      const { projectMap } = await extractor.fromLocalGit(files, setProcessingStatus);
      await runAnalysisPipeline(projectMap);
    } catch (err) {
      alert(`로컬 Git 분석 실패: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  }, [runAnalysisPipeline]);

  return {
    isProcessing,
    processingStatus,
    analyzeZip,
    analyzeRemoteGit,
    analyzeLocalGit,
  };
};

