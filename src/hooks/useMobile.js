import { useSyncExternalStore } from 'react';

/** 이 너비 이하는 모바일 화면이다. CSS 의 `max-width: 720px` 과 맞춘다. */
const MOBILE = '(max-width: 720px)';

const subscribe = (onChange) => {
  const query = window.matchMedia(MOBILE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

export const useMobile = () => useSyncExternalStore(subscribe, () => window.matchMedia(MOBILE).matches);
