import { useState } from 'react';

export const useClassSelection = () => {
  const [selectedClassName, setSelectedClassName] = useState(null);
  const [navigationHistory, setNavigationHistory] = useState([]);

  const handleSelectClass = (name) => {
    if (name === null) {
      setSelectedClassName(null);
      setNavigationHistory([]);
      return;
    }

    setNavigationHistory((prev) => {
      if (selectedClassName && selectedClassName !== name) {
        return [...prev, selectedClassName];
      }
      return prev;
    });

    setSelectedClassName(name);
  };

  const handleGoBack = () => {
    setNavigationHistory((prev) => {
      if (prev.length === 0) {
        setSelectedClassName(null);
        return prev;
      }
      const nextHistory = [...prev];
      const prevClass = nextHistory.pop();
      setSelectedClassName(prevClass ?? null);
      return nextHistory;
    });
  };

  /** 다른 커밋을 보면 같은 클래스의 화면 이름이 달라질 수 있다. 뒤로 가기 기록은 버린다. */
  const renameSelection = (name) => {
    setSelectedClassName(name);
    setNavigationHistory([]);
  };

  return {
    renameSelection,
    selectedClassName,
    navigationHistory,
    handleSelectClass,
    handleGoBack,
    setSelectedClassName,
    setNavigationHistory,
  };
};
