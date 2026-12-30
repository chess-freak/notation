import Dropdown from './Dropdown';

/** 함께 볼 브랜치를 두 개까지 고른다. 먼저 고른 쪽이 첫째 줄이고, 새 커밋의 기본값이 된다. */
const BranchFilter = ({ options, selected, labelOf, disabled, onChange }) => {
  const toggle = (name) => onChange(selected.includes(name) ? selected.filter((item) => item !== name) : [...selected, name]);
  const names = selected.map(labelOf).join(', ');

  return (
    <Dropdown label="브랜치" summary={names} title={names} disabled={disabled}>
      {options.map((name) => {
        const checked = selected.includes(name);
        return (
          <label key={name} title={labelOf(name)}>
            <input type="checkbox" checked={checked} disabled={disabled || (checked ? selected.length === 1 : selected.length === 2)} onChange={() => toggle(name)} />
            <span>{labelOf(name)}</span>
          </label>
        );
      })}
    </Dropdown>
  );
};

export default BranchFilter;
