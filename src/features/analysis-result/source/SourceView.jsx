import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { findMatches } from './findMatches';
import { highlightLines, markSegments } from './highlight';
import './source.css';

const SETTINGS_KEY = 'notation-source-view';
const MIN_SIZE = 9;
const MAX_SIZE = 18;

/** 가로 스크롤이 생기지 않도록 줄 바꿈이 기본이다. */
const readSettings = () => {
  const defaults = { wrap: true, size: 13 };
  try {
    return { ...defaults, ...JSON.parse(window.localStorage.getItem(SETTINGS_KEY)) };
  } catch {
    return defaults;
  }
};

/** 코드만 패널에 가득 보여 준다. 패널을 누른 뒤 Ctrl/⌘+F 로 찾는다. */
const SourceView = ({ text, extension }) => {
  const [finding, setFinding] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [{ wrap, size }, setSettings] = useState(readSettings);
  const viewRef = useRef(null);
  const codeRef = useRef(null);
  const inputRef = useRef(null);

  const highlighted = useMemo(() => highlightLines(text, extension), [text, extension]);
  const lines = useMemo(() => highlighted.map((segments) => segments.map((s) => s.text).join('')), [highlighted]);
  const matches = useMemo(() => (finding ? findMatches(lines, query) : []), [finding, lines, query]);
  const current = matches.length ? matches[Math.min(cursor, matches.length - 1)] : -1;

  useEffect(() => {
    if (current >= 0) codeRef.current.children[current]?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, [current, query]);

  useEffect(() => {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ wrap, size }));
  }, [wrap, size]);
  const resize = (offset) => setSettings((prev) => ({ ...prev, size: Math.max(MIN_SIZE, Math.min(MAX_SIZE, prev.size + offset)) }));

  const open = () => {
    setFinding(true);
    // 검색 창이 그려진 뒤에 초점을 옮긴다.
    requestAnimationFrame(() => inputRef.current?.select());
  };
  const close = () => {
    setFinding(false);
    viewRef.current.focus();
  };
  const move = (offset) => matches.length && setCursor((prev) => (Math.min(prev, matches.length - 1) + offset + matches.length) % matches.length);

  const handleKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      open();
    } else if (event.key === 'Escape' && finding) {
      event.preventDefault();
      close();
    }
  };

  return (
    // 누르면 초점을 받아 단축키가 이 패널에 온다.
    <div ref={viewRef} className="source-view" tabIndex={0} onKeyDown={handleKeyDown} aria-label="소스 코드">
      {finding && (
        <div className="source-find">
          <input
            ref={inputRef}
            className="app-input"
            value={query}
            placeholder="코드에서 찾기"
            aria-label="코드에서 찾기"
            onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
            onKeyDown={(e) => e.key === 'Enter' && move(e.shiftKey ? -1 : 1)}
          />
          <span className="source-find-count">{matches.length ? Math.min(cursor, matches.length - 1) + 1 : 0}/{matches.length}</span>
          <button onClick={() => move(-1)} disabled={!matches.length} title="이전" aria-label="이전 결과">↑</button>
          <button onClick={() => move(1)} disabled={!matches.length} title="다음" aria-label="다음 결과">↓</button>
          <button onClick={close} title="닫기" aria-label="검색 닫기">×</button>
        </div>
      )}
      <div ref={codeRef} className={`source-code${wrap ? ' wrap' : ''}`} style={{ fontSize: size }}>
        {highlighted.map((segments, index) => (
          <div key={index} className={index === current ? 'current' : undefined}>
            {markSegments(segments, finding ? query : '').map(({ text: part, className, marked }, i) => {
              const content = marked ? <mark>{part}</mark> : part;
              return className ? <span key={i} className={className}>{content}</span> : <Fragment key={i}>{content}</Fragment>;
            })}
            {segments.length === 0 && <br />}
          </div>
        ))}
      </div>
      <div className="source-tools">
        <button onClick={() => setSettings((prev) => ({ ...prev, wrap: !prev.wrap }))} aria-pressed={wrap} title={wrap ? '줄 바꿈 끄기' : '줄 바꿈 켜기'}>줄 바꿈</button>
        <button onClick={() => resize(-1)} disabled={size <= MIN_SIZE} title="글자 작게" aria-label="글자 작게">A−</button>
        <button onClick={() => resize(1)} disabled={size >= MAX_SIZE} title="글자 크게" aria-label="글자 크게">A+</button>
      </div>
    </div>
  );
};

export default SourceView;
