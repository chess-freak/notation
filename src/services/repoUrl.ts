// 원격 저장소 URL 에 든 인증 정보를 걸러낸다.
// URL 은 외부 CORS 프록시를 거치고 주소창과 브라우저 저장소에 남으므로 토큰을 받지 않는다.

const TOKEN_PATTERN = /gh[pousr]_[A-Za-z0-9]{10,}|github_pat_\w{20,}|glpat-[\w-]{10,}/;
const SECRET_PARAMETER = /[?&#](access_token|private_token|token|auth|password)=/i;
const URL_PARAMETERS = ['gitUrl', 'repo'];
const CACHE_PREFIX = 'git-history';

export const CREDENTIALS_MESSAGE =
  '토큰이나 비밀번호 같은 인증 정보가 든 URL은 사용할 수 없습니다. 인증 정보를 빼고 입력하거나, 비공개 저장소는 로컬 폴더나 ZIP으로 분석해주세요.';

export const hasCredentials = (url: string): boolean => {
  const value = url.trim();
  if (TOKEN_PATTERN.test(value) || SECRET_PARAMETER.test(value)) return true;
  // `git@github.com:owner/repo` 의 git 은 비밀이 아닌 SSH 계정 이름이다.
  if (value.startsWith('git@')) return false;
  const authority = value.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/)[0];
  return authority.includes('@');
};

export const assertSafeRepoUrl = (url: string): void => {
  if (hasCredentials(url)) throw new Error(CREDENTIALS_MESSAGE);
};

/** 입력 중인 문자열이 밖으로 나가지 않도록, 호스트와 경로를 갖춘 URL 만 자동 조회한다. */
export const isQueryableRepoUrl = (url: string): boolean =>
  /^https?:\/\/[^/\s]+\.[^/\s]+\/[^\s]+$/i.test(url.trim()) && !hasCredentials(url);

interface BrowserLike {
  location: { href: string };
  history: { replaceState(data: unknown, unused: string, url: string): void };
  localStorage: { length: number; key(index: number): string | null; removeItem(key: string): void };
}

/** 이전 버전이나 공유받은 링크가 남긴 토큰을 주소창과 저장소에서 지운다. */
export const scrubStoredCredentials = (browser: BrowserLike): void => {
  const url = new URL(browser.location.href);
  const unsafe = URL_PARAMETERS.filter((name) => hasCredentials(url.searchParams.get(name) || ''));
  if (unsafe.length > 0) {
    unsafe.forEach((name) => url.searchParams.delete(name));
    browser.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }

  try {
    const storage = browser.localStorage;
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index) || '');
    keys
      .filter((key) => key.startsWith(CACHE_PREFIX) && hasCredentials(key.split('|')[1] || ''))
      .forEach((key) => storage.removeItem(key));
  } catch {
    /* 저장소 접근이 차단된 환경 */
  }
};
