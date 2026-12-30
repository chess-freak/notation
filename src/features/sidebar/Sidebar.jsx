import { useEffect, useRef, useState } from 'react';
import { useMobile } from '../../hooks/useMobile';
import { DEFAULT_WIDTH, EXPAND_FROM, MAX_WIDTH, MIN_WIDTH, resizeSidebar } from './sidebarSize';
import './sidebar.css';

/** 접고 펴는 애니메이션의 길이. CSS 와 맞춘다. */
const TOGGLE_MS = 250;

/** 접으면 아이콘만 남고, 넓어지는 동안 글자가 드러난다. */
const Actions = ({ theme, onToggleTheme, onOpenExport, onOpenAnalysis }) => {
  const items = [
    { label: '업로드', icon: '⇧', title: '새 프로젝트 분석하기', onClick: onOpenAnalysis, primary: true },
    { label: '다운로드', icon: '⇩', title: '저장 및 내보내기', onClick: onOpenExport },
    theme === 'dark'
      ? { label: '라이트 모드', icon: '☀', title: '라이트모드로 전환', onClick: onToggleTheme }
      : { label: '다크 모드', icon: '☾', title: '다크모드로 전환', onClick: onToggleTheme },
  ];
  return (
    <div className="nav-foot">
      {items.map(({ label, icon, title, onClick, primary }, i) => (
        <button key={i} className={`nav-item${primary ? ' primary' : ''}`} onClick={onClick} title={title} aria-label={title}>
          <span className="nav-icon" aria-hidden="true">{icon}</span>
          <span className="nav-label">{label}</span>
        </button>
      ))}
    </div>
  );
};

/**
 * 앱의 모든 조작을 모은 곳. 넓은 화면에서는 왼쪽에서 접고 펴고, 좁은 화면에서는
 * 상단 막대를 누르면 위에서 내려온다. `children` 은 내용을 닫는 함수를 받는다.
 * `search` 는 접기 버튼과 같은 줄에 놓는다.
 */
const Sidebar = ({ title, summary, search, searching, theme, onToggleTheme, onOpenExport, onOpenAnalysis, children }) => {
  const mobile = useMobile();
  const [{ expanded, width }, setSize] = useState(() => ({ expanded: window.innerWidth >= EXPAND_FROM, width: DEFAULT_WIDTH }));
  const [dragging, setDragging] = useState(false);
  /** 끄는 동안 너비를 바로 따라갈지. 접히거나 펼쳐지는 순간에는 애니메이션을 남긴다. */
  const [instant, setInstant] = useState(false);
  const ref = useRef(null);
  const setExpanded = (next) => setSize((prev) => ({ ...prev, expanded: next }));
  const resizeTo = (dragged) => setSize((prev) => resizeSidebar(dragged, prev.width));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const open = () => setDrawerOpen(true);
  const close = () => {
    setDrawerOpen(false);
    // 결과를 고른 뒤에 화상 키보드가 화면을 가리지 않게 한다.
    document.activeElement?.blur();
  };

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (event) => event.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  // 창을 열면 오버레이가 가리지 않게 닫는다.
  const actions = {
    theme,
    onToggleTheme,
    onOpenExport: () => { close(); onOpenExport(); },
    onOpenAnalysis: () => { close(); onOpenAnalysis(); },
  };

  if (mobile) {
    return (
      <>
        {/* 검색창을 누르면 메뉴가 막대 아래로 열려 결과가 바로 보인다. */}
        <div className="nav-card nav-topbar">
          <button className="nav-heading" onClick={() => setDrawerOpen(true)} tabIndex={-1}>
            <strong className="nav-title">{title || '메뉴'}</strong>
            {summary && <span className="nav-summary">{summary}</span>}
          </button>
          <div className="nav-search" onFocus={open} onClick={open} onInput={open}>{search}</div>
          <button className="app-btn app-icon-btn" onClick={() => setDrawerOpen((prev) => !prev)} aria-expanded={drawerOpen} aria-label={drawerOpen ? '메뉴 닫기' : '메뉴 열기'}>{drawerOpen ? '▴' : '▾'}</button>
        </div>
        <div className={`nav-backdrop${drawerOpen ? ' open' : ''}`} onClick={close} />
        <nav className={`nav-card nav-drawer${drawerOpen ? ' open' : ''}${searching ? ' searching' : ''}`} inert={!drawerOpen}>
          {children(close)}
          <Actions {...actions} />
        </nav>
      </>
    );
  }

  const startResize = (event) => {
    event.preventDefault();
    const handle = event.currentTarget;
    const { left } = ref.current.getBoundingClientRect();
    handle.setPointerCapture(event.pointerId);
    setDragging(true);
    let wasExpanded = expanded;
    let toggledAt = -Infinity;
    const move = (e) => {
      const next = resizeSidebar(e.clientX - left, width);
      if (next.expanded !== wasExpanded) {
        wasExpanded = next.expanded;
        toggledAt = e.timeStamp;
      }
      setInstant(next.expanded && e.timeStamp - toggledAt > TOGGLE_MS);
      resizeTo(e.clientX - left);
    };
    const stop = () => {
      setDragging(false);
      setInstant(false);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', stop);
      handle.removeEventListener('pointercancel', stop);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);
  };

  const handleResizeKey = (event) => {
    const step = { ArrowLeft: -24, ArrowRight: 24 }[event.key];
    if (!step) return;
    event.preventDefault();
    if (!expanded) { if (step > 0) setExpanded(true); return; }
    // 가장 좁은 상태에서 더 줄이면 접는다.
    if (step < 0 && width <= MIN_WIDTH) setExpanded(false);
    else setSize({ expanded: true, width: Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, width + step)) });
  };

  const toggleLabel = expanded ? '사이드바 접기' : '사이드바 열기';
  return (
    <>
    <nav
      ref={ref}
      className={`nav-card nav-side${expanded ? '' : ' collapsed'}${instant ? ' instant' : ''}`}
      style={{ '--nav-width': `${width}px` }}
    >
      <header className="nav-head">
        <div className="nav-search" inert={!expanded}>{search}</div>
        <button className="app-btn app-icon-btn" onClick={() => setExpanded(!expanded)} title={toggleLabel} aria-label={toggleLabel} aria-expanded={expanded}>
          {expanded ? '«' : '»'}
        </button>
      </header>
      <div className="nav-middle">
        <div className="nav-body" inert={!expanded}>{children(close)}</div>
        <span className="nav-rail-summary" aria-hidden={expanded}>{summary}</span>
      </div>
      <Actions {...actions} />
    </nav>
    {/* 사이드바는 넘치는 내용을 자르므로, 핸들은 밖의 틈에 둔다. */}
    <div className="nav-gap">
      <div
        className={`nav-resize${dragging ? ' dragging' : ''}`}
        role="separator"
        aria-orientation="vertical"
        aria-label="사이드바 너비 조절"
        aria-valuenow={expanded ? width : 0}
        aria-valuemax={MAX_WIDTH}
        tabIndex={0}
        onPointerDown={startResize}
        onKeyDown={handleResizeKey}
        title="끌어서 너비 조절"
      />
    </div>
    </>
  );
};

export default Sidebar;
