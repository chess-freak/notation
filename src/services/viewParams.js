// 주소에 담는 화면 상태. 원격 저장소의 화면은 이 주소로 다시 열 수 있다.
import { hasCredentials } from './repoUrl';

const list = (value) => (value ?? '').split(',').map((item) => item.trim()).filter(Boolean);

export const readViewParams = (search) => {
  const params = new URLSearchParams(search);
  const first = (...names) => names.map((name) => params.get(name)).find(Boolean) ?? '';
  return {
    repoUrl: first('repo', 'gitUrl'),
    branch: first('branch') || 'HEAD',
    directory: first('dir', 'directory'),
    executors: list(first('executors', 'authors')),
    startCommit: first('start', 'startCommit'),
    endCommit: first('end', 'endCommit'),
    showCommitIds: params.get('showCommitIds') !== 'false',
    commit: first('commit'),
    compare: first('compare'),
    /** Action 의 `paths`·`exclude` 와 같은 glob. 하나에 값 하나씩 여러 번 적는다. */
    paths: params.getAll('paths').filter(Boolean),
    exclude: params.getAll('exclude').filter(Boolean),
    /** 예전의 히스토리 화면 링크. 타임라인을 크게 펼친다. */
    largeTimeline: params.get('analysisType') === 'gitHistory',
  };
};

const VIEW_PARAMS = [
  'repo', 'gitUrl', 'branch', 'dir', 'directory', 'executors', 'authors', 'start', 'startCommit',
  'end', 'endCommit', 'showCommitIds', 'commit', 'compare', 'analysisType', 'paths', 'exclude',
];

/** `view` 가 없으면 저장소와 관련된 값을 모두 지운다. */
export const writeViewParams = (href, view) => {
  const url = new URL(href);
  VIEW_PARAMS.forEach((name) => url.searchParams.delete(name));
  if (view?.repoUrl && !hasCredentials(view.repoUrl)) {
    const values = {
      repo: view.repoUrl,
      branch: view.branch === 'HEAD' ? '' : view.branch,
      dir: view.directory,
      executors: view.executors.join(','),
      start: view.startCommit,
      end: view.endCommit,
      showCommitIds: view.showCommitIds ? '' : 'false',
      commit: view.commit,
      compare: view.compare,
    };
    Object.entries(values).forEach(([name, value]) => value && url.searchParams.set(name, value));
    view.paths?.forEach((pattern) => url.searchParams.append('paths', pattern));
    view.exclude?.forEach((pattern) => url.searchParams.append('exclude', pattern));
  }
  return `${url.pathname}${url.search}${url.hash}`;
};
