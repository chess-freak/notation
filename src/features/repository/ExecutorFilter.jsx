import { useState } from 'react';

/** 히스토리에 보일 작성자를 고른다. 목록은 사이드바에서 잘리지 않게 아래로 펼친다. */
const ExecutorFilter = ({ options, selected, onChange }) => {
  const [open, setOpen] = useState(false);
  const toggle = (name) => onChange(selected.includes(name) ? selected.filter((item) => item !== name) : [...selected, name]);

  return (
    <div className="repo-executors">
      <div className="repo-field">
        작성자
        <button className="app-btn app-btn-sm" onClick={() => setOpen(!open)} disabled={!options.length} aria-expanded={open}>
          {selected.length ? `${selected.length}명` : '전체'} {open ? '▴' : '▾'}
        </button>
      </div>
      {open && (
        <div className="repo-executor-list">
          <label>
            <input type="checkbox" checked={!selected.length} onChange={() => onChange([])} />
            전체
          </label>
          {options.map((name) => (
            <label key={name} title={name}>
              <input type="checkbox" checked={selected.includes(name)} onChange={() => toggle(name)} />
              <span>{name}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
};

export default ExecutorFilter;
