import './classList.css';

const MARK_SYMBOLS = { added: '+', removed: '−', changed: '~', previous: '←', lost: '!' };
const MARK_LABELS = { added: '추가', removed: '삭제', changed: '변경', previous: '옮김', lost: '구현→예측' };
const TYPE_BADGES = { interface: 'I', enum: 'E', record: 'R' };
const MARK_ORDER = { lost: 0, changed: 1, added: 2, removed: 3, previous: 4 };

/** 사이드바의 클래스 목록. 어느 탭을 보고 있든 여기서 고른다. */
const ClassList = ({ classes, query, marks, selectedClassName, onSelectClass }) => {
  const order = (cls) => MARK_ORDER[marks?.get(cls.name)] ?? 5;
  const shown = classes
    .filter((cls) => cls.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));

  return (
    <section className="class-list">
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
    </section>
  );
};

export default ClassList;
