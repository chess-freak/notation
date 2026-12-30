// 원격 저장소의 히스토리 수치를 저장한다. 같은 커밋까지의 결과는 바뀌지 않는다.
// 계산 방식이 바뀌면 버전을 올려 이전 수치를 버린다.
const VERSION = 'git-history-v5';
const keyOf = (url, head) => [VERSION, url, head].join('|');

export const readHistory = (url, head) => {
  if (!url) return null;
  try {
    const raw = window.localStorage.getItem(keyOf(url, head));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const writeHistory = (url, head, history) => {
  if (!url) return;
  try {
    Object.keys(window.localStorage)
      .filter((key) => key.startsWith('git-history-') && !key.startsWith(`${VERSION}|`))
      .forEach((key) => window.localStorage.removeItem(key));
    window.localStorage.setItem(keyOf(url, head), JSON.stringify(history));
  } catch {
    /* 기록이 크면 저장 한도를 넘을 수 있다. */
  }
};
