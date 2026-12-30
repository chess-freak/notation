const UploadProgress = ({ status }) => (
  <div className="modal-progress" role="status">
    <span>{status.fileName}</span>
    <progress value={status.current} max={status.total || 1} />
  </div>
);

export default UploadProgress;
