import { getPullNumber } from '../../services/repository';
import './repoPanel.css';

const Commit = ({ commit }) => (
  <span className="repo-commit" title={`${commit.message}\n${commit.executor} · ${commit.date}`}>
    <code>{commit.shortOid}</code> {commit.message || '(메시지 없음)'}
  </span>
);

/** 브랜치와 폴더, 그리고 지금 무엇을 보고 있는지를 보여 준다. */
const RepoPanel = ({
  repository, directory, directories, onDirectoryChange, comparison, showAll, onShowAllChange,
  adding, onAddingChange, failedFiles, pathFilter, onClearPathFilter, onAction,
}) => {
  const { repo, branch, branches, commits, selection, loading, opening, select, changeBranch } = repository;
  const chosen = selection.map((oid) => commits.find((c) => c.oid === oid)).filter(Boolean);
  const comparing = chosen.length === 2;
  const target = chosen.at(-1);
  const patterns = [
    ...pathFilter.paths.map((pattern) => `포함: ${pattern}`),
    ...pathFilter.exclude.map((pattern) => `제외: ${pattern}`),
  ];

  return (
    <section className="repo-panel">
      {repo && (
        <label>
          브랜치
          <select className="app-select" value={branch} onChange={(e) => changeBranch(e.target.value)} disabled={Boolean(opening)}>
            <option value="HEAD">HEAD</option>
            {getPullNumber(branch) && <option value={branch}>PR #{getPullNumber(branch)}</option>}
            {branches.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      )}
      {(directories.length > 0 || directory) && (
        <label>
          폴더
          <select className="app-select" value={directory} onChange={(e) => onDirectoryChange(e.target.value)}>
            <option value="">전체</option>
            {[...new Set([...directories, ...(directory ? [directory] : [])])].sort().map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      )}
      {target && (
        <div className="repo-view">
          {comparing ? (
            <>
              <strong>비교</strong>
              <Commit commit={chosen[0]} />
              <span aria-hidden="true">↓</span>
              <Commit commit={target} />
              {comparison && (
                <span className="repo-counts">
                  <b className="added">+{comparison.added.length}</b>
                  <b className="removed">−{comparison.removed.length}</b>
                  <b className="changed">~{comparison.changed.length}</b>
                </span>
              )}
            </>
          ) : (
            <><strong>보는 중</strong><Commit commit={target} /></>
          )}
        </div>
      )}
      {repo && patterns.length > 0 && (
        <span className="repo-note" title={patterns.join('\n')}>
          링크의 경로 필터 적용 중 <button className="app-btn app-btn-sm" onClick={onClearPathFilter}>해제</button>
        </span>
      )}
      {loading && <span className="repo-note">구조 분석 중...</span>}
      {opening && <span className="repo-note">{opening}</span>}
      {failedFiles.length > 0 && (
        <span className="repo-note warning" title={failedFiles.join('\n')}>분석하지 못한 파일 {failedFiles.length}개{comparing ? ' (비교에서 제외)' : ''}</span>
      )}
      {target && (
        <div className="repo-actions">
          {comparing ? (
            <>
              <label><input type="checkbox" checked={showAll} onChange={(e) => onShowAllChange(e.target.checked)} />전체 보기</label>
              <button className="app-btn app-btn-sm" onClick={() => { select(target.oid); onAction(); }}>비교 끝내기</button>
            </>
          ) : (
            <button
              className="app-btn app-btn-sm"
              onClick={() => { select(target.parent, true); onAction(); }}
              disabled={!target.parent}
              title={target.parent ? '첫 번째 부모와 비교합니다.' : '이전 커밋이 없습니다.'}
            >
              직전 커밋과 비교
            </button>
          )}
          <button
            className={`app-btn app-btn-sm${adding ? ' app-btn-primary' : ''}`}
            onClick={() => { onAddingChange(!adding); onAction(); }}
            aria-pressed={adding}
            title="타임라인에서 고르는 커밋을 비교 대상으로 더합니다. Shift+클릭과 같습니다."
          >
            {adding ? '타임라인에서 커밋 선택' : '비교 추가'}
          </button>
        </div>
      )}
    </section>
  );
};

export default RepoPanel;
