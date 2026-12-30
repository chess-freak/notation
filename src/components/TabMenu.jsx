const TABS = [
  ['input', '코드 입력'],
  ['git', 'Git 저장소'],
  ['zip', 'ZIP 업로드'],
];

const TabMenu = ({ activeTab, setActiveTab }) => (
  <div className="modal-tabs" role="tablist">
    {TABS.map(([key, label]) => (
      <button key={key} type="button" role="tab" className="modal-tab" aria-selected={activeTab === key} onClick={() => setActiveTab(key)}>
        {label}
      </button>
    ))}
  </div>
);

export default TabMenu;
