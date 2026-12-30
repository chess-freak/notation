import { useEffect } from 'react';
import { createAnalyzer } from '../services/createAnalyzer';

export const useAnalyzerBootstrap = ({ analyzer, setAnalyzer, extension, activeTab }) => {
  useEffect(() => {
    const initAnalyzer = async () => {
      const instance = createAnalyzer();
      await instance.init();
      setAnalyzer(instance);
    };
    initAnalyzer();
  }, [setAnalyzer]);

  useEffect(() => {
    if (analyzer && activeTab === 'input') {
      analyzer.loadLanguage(extension);
    }
  }, [extension, analyzer, activeTab]);
};

