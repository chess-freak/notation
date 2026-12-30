import { useId, useRef, useState } from 'react';

/**
 * 사이드바의 여러 개 고르기. 목록은 다른 내용을 밀거나 잘리지 않게 위에 띄운다.
 * popover 라서 바깥을 누르거나 Esc 를 누르면 닫힌다.
 */
const Dropdown = ({ label, summary, title, disabled, children }) => {
  const id = useId();
  const button = useRef(null);
  const [place, setPlace] = useState(null);

  // 열기 전에 자리를 잰다. 아래가 좁으면(바텀 시트) 위로 펼친다.
  const measure = () => {
    const rect = button.current.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom - 12;
    const up = below < 160 && rect.top > below;
    setPlace({
      ...(up ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
      left: rect.left, width: rect.width, maxHeight: Math.min(240, up ? rect.top - 12 : below),
    });
  };

  return (
    <div className="repo-field">
      {label}
      <button ref={button} className="app-btn app-btn-sm" popoverTarget={id} onClick={measure} disabled={disabled} title={title}>
        <span>{summary}</span> ▾
      </button>
      <div id={id} popover="auto" className="repo-dropdown" style={place ?? undefined}>{children}</div>
    </div>
  );
};

export default Dropdown;
