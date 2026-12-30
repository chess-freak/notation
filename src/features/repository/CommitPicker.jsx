import { useState } from 'react';

const MAX_RESULTS = 100;

const describe = (commit) => `${commit.shortOid} ${commit.message || '(메시지 없음)'}`;

/** ID 나 메시지로 찾아 고르는 칸. 눌러서 목록을 펼치면 드롭박스처럼 쓸 수 있다. */
const CommitPicker = ({ label, placeholder, commits, value, clearable, onChange }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const selected = commits.find((commit) => commit.oid === value);

  const needle = query.trim().toLowerCase();
  const results = open
    ? commits.filter((commit) => !needle || commit.oid.startsWith(needle) || commit.message.toLowerCase().includes(needle)).slice(0, MAX_RESULTS)
    : [];

  const show = () => { setOpen(true); setQuery(''); setActive(0); };
  const choose = (oid, input) => {
    setOpen(false);
    input?.blur();
    onChange(oid);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') { setOpen(false); return; }
    if (!open) { if (event.key === 'ArrowDown' || event.key === 'Enter') show(); return; }
    const offset = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (offset) {
      event.preventDefault();
      setActive((prev) => Math.max(0, Math.min(results.length - 1, prev + offset)));
    } else if (event.key === 'Enter' && results[active]) {
      choose(results[active].oid, event.currentTarget);
    }
  };

  return (
    <div className="commit-picker">
      <div className="commit-picker-field">
        <input
          className={`app-input${clearable ? ' filled' : ''}`}
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          value={open ? query : selected ? describe(selected) : ''}
          placeholder={open ? 'ID 나 메시지로 검색' : placeholder}
          title={selected ? `${selected.message}\n${selected.executor} · ${selected.date}` : undefined}
          onFocus={show}
          onClick={() => !open && show()}
          onBlur={() => setOpen(false)}
          onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }}
          onKeyDown={handleKeyDown}
        />
        {clearable && (
          <button className="commit-picker-clear" onClick={() => onChange('')} title="지우기" aria-label={`${label} 지우기`}>×</button>
        )}
      </div>
      {open && (
        // 목록을 누를 때 입력칸의 초점이 빠져 먼저 닫히지 않게 한다.
        <ul className="commit-picker-list" role="listbox" onMouseDown={(e) => e.preventDefault()}>
          {results.map((commit, i) => (
            <li key={commit.oid} role="option" aria-selected={commit.oid === value}>
              <button className={i === active ? 'active' : ''} onClick={(e) => choose(commit.oid, e.currentTarget.closest('.commit-picker').querySelector('input'))}>
                <code>{commit.shortOid}</code> {commit.message || '(메시지 없음)'}
                <small>{commit.date} · {commit.executor}</small>
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="empty">찾는 커밋이 없습니다.</li>}
        </ul>
      )}
    </div>
  );
};

export default CommitPicker;
