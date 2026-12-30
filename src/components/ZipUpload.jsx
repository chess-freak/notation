import UploadProgress from './UploadProgress';

const ZipUpload = ({ isProcessing, processingStatus, onUpload }) => (
  <>
    <div className="file-drop">
      <strong>ZIP 파일 선택</strong>
      <span className="modal-hint">분석할 프로젝트를 압축한 .zip 파일</span>
      <input type="file" accept=".zip" aria-label="ZIP 파일 선택" onChange={onUpload} disabled={isProcessing} />
    </div>
    {isProcessing && processingStatus && <UploadProgress status={processingStatus} />}
  </>
);

export default ZipUpload;
