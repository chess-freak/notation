const CodeInput = ({ extension, setExtension, code, setCode, onAnalyze, onLoadSample }) => (
  <div className="code-input">
    <div className="code-input-bar">
      <label className="code-input-language">
        언어
        <select className="app-select" value={extension} onChange={(e) => setExtension(e.target.value)}>
          <option value="js">JavaScript</option>
          <option value="java">Java</option>
          <option value="py">Python</option>
          <option value="cpp">C++</option>
          <option value="cs">C#</option>
          <option value="ts">TypeScript</option>
        </select>
      </label>
      <button type="button" className="app-btn" onClick={onLoadSample}>샘플 로드</button>
    </div>
    <textarea
      className="app-textarea app-textarea-code"
      wrap="soft"
      value={code}
      onChange={(e) => setCode(e.target.value)}
      placeholder="여기에 코드를 입력하세요 (여러 클래스 가능)..."
      aria-label="분석할 코드"
    />
    <div className="code-input-actions">
      <button type="button" className="app-btn app-btn-primary" onClick={onAnalyze}>다이어그램 생성</button>
    </div>
  </div>
);

export default CodeInput;
