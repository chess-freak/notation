import UploadProgress from './UploadProgress';

const GitFolderUpload = ({ onUpload, onRemoteAnalyze, gitUrl, setGitUrl, isProcessing, processingStatus }) => {
  const handleChange = (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 0) {
      onUpload(files);
    }
  };

  return (
    <>
      <form className="modal-field" onSubmit={(e) => { e.preventDefault(); if (!isProcessing && gitUrl) onRemoteAnalyze(gitUrl); }}>
        <label className="modal-label" htmlFor="git-url">원격 저장소 URL</label>
        <div className="modal-url">
          <input
            id="git-url"
            className="app-input"
            placeholder="https://github.com/username/project.git"
            value={gitUrl}
            onChange={(e) => setGitUrl(e.target.value)}
          />
          <button type="submit" className="app-btn app-btn-primary" disabled={isProcessing || !gitUrl}>분석 시작</button>
        </div>
      </form>

      <div className="modal-divider">또는</div>

      <div className="file-drop">
        <strong>로컬 프로젝트 폴더 선택</strong>
        <span className="modal-hint">최신 커밋의 구조를 보여 주고, 타임라인에서 지난 커밋을 고를 수 있습니다.</span>
        <input type="file" webkitdirectory="true" aria-label="로컬 프로젝트 폴더 선택" onChange={handleChange} disabled={isProcessing} />
      </div>
      <p className="modal-hint">브라우저 설정에 따라 .git 폴더가 빠질 수 있습니다. 분석이 안 되면 ZIP으로 압축해 업로드하세요.</p>

      {isProcessing && processingStatus && <UploadProgress status={processingStatus} />}
    </>
  );
};

export default GitFolderUpload;
