// PR 의 비교 화면을 여는 웹 주소를 만든다.

export interface ViewerTarget {
  /** notation 웹 주소. 비어 있으면 링크를 만들지 않는다. */
  viewerUrl: string;
  serverUrl: string;
  repository: string;
  isPrivate: boolean;
  pullNumber: number;
  base: string;
  head: string;
}

/**
 * 웹은 인증 없이 CORS 프록시를 거쳐 저장소를 받으므로, github.com 의 공개 저장소만 열 수 있다.
 * fork 에서 온 PR 의 커밋도 받을 수 있게 `pull/번호/head` 를 알려 준다.
 */
export const viewerUrl = (target: ViewerTarget): string | undefined => {
  if (!target.viewerUrl || target.isPrivate || target.serverUrl !== 'https://github.com') return undefined;
  const url = new URL(target.viewerUrl);
  url.search = new URLSearchParams({
    repo: `${target.serverUrl}/${target.repository}.git`,
    branch: `pull/${target.pullNumber}/head`,
    commit: target.head,
    compare: target.base,
  }).toString();
  return url.href;
};
