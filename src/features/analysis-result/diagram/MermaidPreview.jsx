import { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';

mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', maxTextSize: 500000 });

/** 편집 패널에서 고친 Mermaid 글을 보여 준다. */
const MermaidPreview = ({ script }) => {
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [result, setResult] = useState({ svg: '', error: '' });

  useEffect(() => {
    if (!script) return undefined;
    let active = true;
    // 문법 오류일 때 mermaid 가 본문에 오류 그림을 남기지 않도록 먼저 검사한다.
    mermaid.parse(script)
      .then(() => mermaid.render(id, script))
      .then(({ svg }) => active && setResult({ svg, error: '' }))
      .catch((error) => active && setResult({ svg: '', error: error.message }));
    return () => { active = false; };
  }, [script, id]);

  if (!script) return null;
  if (result.error) return <pre style={{ margin: 0, padding: 12, color: 'var(--app-danger)', whiteSpace: 'pre-wrap' }}>{result.error}</pre>;
  return <div style={{ padding: 12, background: '#fff' }} dangerouslySetInnerHTML={{ __html: result.svg }} />;
};

export default MermaidPreview;
