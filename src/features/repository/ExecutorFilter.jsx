import Dropdown from './Dropdown';

/** 히스토리에 보일 작성자를 고른다. */
const ExecutorFilter = ({ options, selected, onChange }) => {
  const toggle = (name) => onChange(selected.includes(name) ? selected.filter((item) => item !== name) : [...selected, name]);

  return (
    <Dropdown label="작성자" summary={selected.length ? `${selected.length}명` : '전체'} disabled={!options.length}>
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
    </Dropdown>
  );
};

export default ExecutorFilter;
