import { useState } from 'react';
import './classList.css';

const MARK_SYMBOLS = { added: '+', removed: '−', changed: '~' };
const MARK_LABELS = { added: '추가', removed: '삭제', changed: '변경' };
const TYPE_BADGES = { interface: 'I', enum: 'E', record: 'R' };
const MARK_ORDER = { changed: 0, added: 1, removed: 2 };

/** 화면 왼쪽에 고정된 클래스 목록. 어느 탭을 보고 있든 여기서 고른다. */
const ClassList = ({ classes, marks, selectedClassName, onSelectClass }) => {
  const [open, setOpen] = useState(() => window.innerWidth >= 720);
  const [query, setQuery] = useState('');

  if (!open) {
    return (
      <aside className="class-list closed">
        <button className="app-btn app-icon-btn" onClick={() => setOpen(true)} title="클래스 목록 열기" aria-label="클래스 목록 열기">»</button>
      </aside>
    );
  }

  const order = (cls) => MARK_ORDER[marks?.get(cls.name)] ?? 3;
  const shown = classes
    .filter((cls) => cls.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));

  return (
    <aside className="class-list">
      <div className="class-list-head">
        <input className="app-input app-input-sm" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`클래스 검색 (${classes.length})`} />
        <button className="app-btn app-btn-sm" onClick={() => setOpen(false)} title="클래스 목록 접기" aria-label="클래스 목록 접기">«</button>
      </div>
      <ul>
        {shown.map((cls) => {
          const mark = marks?.get(cls.name);
          return (
            <li key={cls.id ?? cls.name}>
              <button
                className={cls.name === selectedClassName ? 'selected' : ''}
                onClick={() => onSelectClass(cls.name)}
                title={cls.filePath}
                aria-current={cls.name === selectedClassName}
              >
                <span className={`mark ${mark ?? ''}`} title={MARK_LABELS[mark]}>{MARK_SYMBOLS[mark] ?? TYPE_BADGES[cls.type] ?? ''}</span>
                <span className="name">{cls.name}</span>
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className="empty">{classes.length ? '검색 결과가 없습니다.' : '클래스가 없습니다.'}</li>}
      </ul>
    </aside>
  );
};

export default ClassList;
