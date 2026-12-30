import { useCallback } from 'react';
import { analyzeProject } from '@notation/core';

export const useCodeInputAnalysis = ({ analyzer, setShowAnalysisModal, setCurrentClasses }) => {
  const loadSample = useCallback(async (sampleCode) => {
    if (!analyzer) return;
    setCurrentClasses(await analyzeProject(analyzer, [{ path: 'sample.js', content: sampleCode }]));
    setShowAnalysisModal(false);
  }, [analyzer, setCurrentClasses, setShowAnalysisModal]);

  const analyzeCodeInput = useCallback(async (sourceCode, ext) => {
    if (!analyzer || !sourceCode) return;
    setCurrentClasses(await analyzeProject(analyzer, [{ path: `input.${ext}`, content: sourceCode }]));
    setShowAnalysisModal(false);
    alert('코드 분석이 완료되었습니다.');
  }, [analyzer, setCurrentClasses, setShowAnalysisModal]);

  return { loadSample, analyzeCodeInput };
};
