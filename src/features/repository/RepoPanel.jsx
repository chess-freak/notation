import { getPullNumber } from '../../services/repository';
import CommitPicker from './CommitPicker';
import ExecutorFilter from './ExecutorFilter';
import './repoPanel.css';

/** 브랜치와 폴더, 그리고 지금 무엇을 보고 있는지를 보여 준다. */
const RepoPanel = ({
  repository, directory, directories, onDirectoryChange, comparison, showAll, onShowAllChange,
   executorOptions, executors, onExecutorsChange, failedFiles, pathFilter, onClearPathFilter, onAction,
}) => {
  const { repo, branch, branches, commits, head, slots, selection, loading, opening, setSlot, changeBranch } = repository;
  const comparing = selection.length === 2;
  // 고른 결과가 바로 보이도록 모바일 메뉴를 닫는다.
  const fill = (index, oid) => {
    setSlot(index, oid);
    if (oid) onAction();
  };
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
      {repo && <ExecutorFilter options={executorOptions} selected={executors} onChange={onExecutorsChange} />}
      {repo && ['커밋 1', '커밋 2'].map((label, index) => (
        <CommitPicker
          key={label}
          label={label}
          placeholder="비교할 커밋 검색"
          commits={commits}
          value={index === 0 ? slots[0] || head : slots[1]}
          clearable={Boolean(slots[index])}
          onChange={(oid) => fill(index, oid)}
        />
      ))}
      {comparing && comparison && (
        <span className="repo-counts">
          <b className="added">+{comparison.added.length}</b>
          <b className="removed">−{comparison.removed.length}</b>
          <b className="changed">~{comparison.changed.length}</b>
          {comparison.moved.length > 0 && <b className="moved" title="파일만 옮긴 클래스">←{comparison.moved.length}</b>}
        </span>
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
      {comparing && (
        <label><input type="checkbox" checked={showAll} onChange={(e) => onShowAllChange(e.target.checked)} />전체 보기</label>
      )}
    </section>
  );
};

export default RepoPanel;
