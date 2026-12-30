import { useState } from 'react';
import { isQueryableRepoUrl } from '../services/repoUrl';
import { readViewParams } from '../services/viewParams';

const getInitialGitUrl = () => {
  if (typeof window === 'undefined') return '';
  return readViewParams(window.location.search).repoUrl;
};

export const useAppUiState = () => {
  const [extension, setExtension] = useState('js');
  const [layoutDir, setLayoutDir] = useState('TB');
  const [gitUrl, setGitUrl] = useState(getInitialGitUrl);
  const [activeTab, setActiveTab] = useState(() => (gitUrl ? 'git' : 'input'));
  const [showText, setShowText] = useState(false);
  // 주소에 저장소가 있으면 바로 열므로 시작 창을 띄우지 않는다.
  const [showAnalysisModal, setShowAnalysisModal] = useState(() => !isQueryableRepoUrl(getInitialGitUrl()));
  const [showExportModal, setShowExportModal] = useState(false);

  return {
    extension,
    setExtension,
    layoutDir,
    setLayoutDir,
    gitUrl,
    setGitUrl,
    activeTab,
    setActiveTab,
    showText,
    setShowText,
    showAnalysisModal,
    setShowAnalysisModal,
    showExportModal,
    setShowExportModal,
  };
};
