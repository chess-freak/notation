import { useState } from 'react';

/** 제목을 눌러 여닫는 사이드바의 한 묶음. 닫혀도 안의 상태는 남는다. */
const NavSection = ({ title, note, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`nav-section${open ? ' open' : ''}`}>
      <button className="nav-section-title" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span>
        <strong>{title}</strong>
        <span className="nav-section-note">{note}</span>
      </button>
      {open && <div className="nav-section-body">{children}</div>}
    </section>
  );
};

export default NavSection;
