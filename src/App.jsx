import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SAMPLE_CODE } from './constants/SampleCode';
import { useAppCoreState } from './hooks/useAppCoreState';
import { useClassSelection } from './hooks/useClassSelection';
import { useAppUiState } from './hooks/useAppUiState';
import { useProjectAnalysis } from './hooks/useProjectAnalysis';
import { useExportActions } from './hooks/useExportActions';
import { useAnalyzerBootstrap } from './hooks/useAnalyzerBootstrap';
import { GitHistoryAnalyzer } from './services/GitHistoryAnalyzer';
import { readViewParams, writeViewParams } from './services/viewParams';
import { isQueryableRepoUrl } from './services/repoUrl';
import { getPullNumber } from './services/repository';
import { nameFromZip } from './services/projectName';
import { useRepository } from './features/repository/useRepository';
import RepoPanel from './features/repository/RepoPanel';
import TimelinePanel from './features/timeline/TimelinePanel';
import { assignLanes, historyRange } from './features/timeline/commitGraph';
import ClassList from './features/classlist/ClassList';
import { buildComparisonView, filterByDirectory, listDirectories } from './features/view/buildView';
import Sidebar from './features/sidebar/Sidebar';
import NavSection from './features/sidebar/NavSection';
import AnalysisModal from './components/AnalysisModal';
import ExportModal from './components/ExportModal';
import AppStyles from './components/AppStyles';
import AnalysisPanelWorkspace from './features/analysis-result/AnalysisPanelWorkspace';

const initialView = readViewParams(window.location.search);

const App = () => {
  const {
    code,
    setCode,
    analyzer,
    setAnalyzer,
  } = useAppCoreState();
  const [panels, setPanels] = useState([
    { id: 'diagram-1', type: 'diagram', title: '다이어그램' },
    { id: 'history-1', type: 'history', title: '히스토리' },
    { id: 'details-1', type: 'details', title: '상세' },
    { id: 'source-1', type: 'source', title: '소스' },
  ]);
  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'light';
    return window.localStorage.getItem('notation-theme') || 'light';
  });
  const {
    extension,
    setExtension,
    layoutDir,
    setLayoutDir,
    gitUrl,
    setGitUrl,
    activeTab,
    setActiveTab,
    showAnalysisModal,
    setShowAnalysisModal,
    showExportModal,
    setShowExportModal,
  } = useAppUiState();

  const {
    selectedClassName,
    navigationHistory,
    handleSelectClass,
    handleGoBack,
    renameSelection,
  } = useClassSelection();

  const {
    currentClasses,
    setCurrentClasses,
    isProcessing,
    processingStatus,
    loadSample,
    handleAnalyze,
    handleZipUpload,
    handleUpdateClass,
  } = useProjectAnalysis({
    analyzer,
    setShowAnalysisModal,
  });

  const [directory, setDirectory] = useState(initialView.directory);
  const [pathFilter, setPathFilter] = useState({ paths: initialView.paths, exclude: initialView.exclude });
  const [filters, setFilters] = useState({
    executors: initialView.executors,
  });
  const [showCommitIds, setShowCommitIds] = useState(initialView.showCommitIds);
  const [showAll, setShowAll] = useState(true);
  const [classQuery, setClassQuery] = useState('');
  const [staticFailed, setStaticFailed] = useState([]);
  const [zipName, setZipName] = useState('');

  const repository = useRepository({
    analyzer,
    pathFilter,
    initialUrl: isQueryableRepoUrl(initialView.repoUrl) ? initialView.repoUrl : '',
    onSnapshot: (snapshot) => {
      setCurrentClasses(snapshot.classes);
      setStaticFailed(snapshot.failedFiles);
    },
    onError: (message) => alert(message),
  });
  const { repo, loaded, selection, commits, history } = repository;
  const comparing = selection.length === 2;

  // 직접 입력한 코드와 샘플은 이름이 없다.
  const projectName = repository.name || zipName;
  useEffect(() => {
    document.title = projectName ? `notation | ${projectName}` : 'notation';
  }, [projectName]);

  // 구조 보기와 비교 보기가 같은 화면을 쓴다.
  const view = useMemo(() => {
    if (comparing) {
      if (!loaded) return { classes: [], diagram: [], failedFiles: [] };
      const result = buildComparisonView(...loaded.snapshots, { directory, showAll });
      return { ...result, failedFiles: result.comparison.failedFiles };
    }
    const classes = filterByDirectory(currentClasses, directory);
    return { classes, diagram: classes, failedFiles: staticFailed };
  }, [comparing, loaded, directory, showAll, currentClasses, staticFailed]);

  // 커밋이 바뀌어도 같은 클래스를 계속 보여 준다.
  const shownClassesRef = useRef(view.classes);
  useEffect(() => {
    const previous = shownClassesRef.current;
    if (previous === view.classes || view.classes.length === 0) return;
    shownClassesRef.current = view.classes;
    if (!selectedClassName) return;
    const id = previous.find((c) => c.name === selectedClassName)?.id;
    const next = view.classes.find((c) => c.id === id);
    if (next?.name !== selectedClassName) renameSelection(next?.name ?? null);
  }, [view.classes, selectedClassName, renameSelection]);

  const { exportData, handlePngExport } = useExportActions({
    currentClasses: view.diagram,
    marks: view.marks,
    layoutDir,
    onAlert: (message) => alert(message),
  });

  const directories = useMemo(
    () => [...new Set([...listDirectories(currentClasses), ...(history.raw?.directoryOptions ?? [])])].sort(),
    [currentClasses, history.raw],
  );

  // 히스토리 분석이 끝나기 전에도 커밋을 고를 수 있게, 줄 수 없이 먼저 보여 준다.
  const graph = useMemo(() => ({
    commits: [...commits].reverse(),
    heads: [repository.head, repository.head2],
  }), [commits, repository.head, repository.head2]);
  const range = useMemo(() => historyRange(commits, selection), [commits, selection]);
  const lanes = useMemo(() => assignLanes(graph.commits, graph.heads), [graph]);
  const parentsOf = useMemo(() => new Map(graph.commits.map((commit) => [commit.oid, commit.parents])), [graph]);
  const branchNames = useMemo(
    () => [repository.branch, repository.branch2].filter(Boolean)
      .map((name) => (getPullNumber(name) ? `PR #${getPullNumber(name)}` : name)),
    [repository.branch, repository.branch2],
  );
  const historyCommits = useMemo(
    () => {
      // 히스토리는 커밋 타임라인과 같은 순서로 그린다.
      const analyzed = new Map(history.raw?.rawCommits.map((commit) => [commit.oid, commit]));
      return graph.commits.filter((commit) => range.oids.has(commit.oid))
        .map((commit) => analyzed.get(commit.oid) ?? { ...commit, files: [] });
    },
    [history.raw, graph.commits, range],
  );
  const timelineCommits = useMemo(
    () => GitHistoryAnalyzer.applyFilters({ rawCommits: historyCommits, commits: [] }, { ...filters, directory }).commits,
    [historyCommits, filters, directory],
  );
  // 고른 커밋을 다시 누르면 해제한다. 비교 중이면 남은 하나를, 하나였으면 최신 커밋을 본다.
  const selectCommit = (oid, second) => {
    if (!selection.includes(oid)) {
      repository.setSlot(second ? 1 : 0, oid);
      return;
    }
    repository.setSlot(0, selection.find((other) => other !== oid) ?? repository.head);
    repository.setSlot(1, '');
  };

  const updateFilters = (updates) => setFilters((prev) => ({ ...prev, ...updates }));

  const resetRepositoryView = () => {
    setDirectory('');
    setFilters({ executors: [] });
    setShowAll(true);
    setPathFilter({ paths: [], exclude: [] });
  };

  const openRepository = async (source, options) => {
    if (!await repository.open(source, options)) return false;
    setShowAnalysisModal(false);
    renameSelection(null);
    return true;
  };

  const handleOpenRemote = (url) => {
    resetRepositoryView();
    return openRepository(url.trim());
  };

  const handleOpenFolder = (files) => {
    resetRepositoryView();
    return openRepository(files);
  };

  // ZIP 이나 코드를 분석하면 타임라인 없는 같은 화면이 된다.
  const leaveRepository = () => {
    repository.close();
    resetRepositoryView();
    setStaticFailed([]);
    setZipName('');
  };

  const handleZip = async (event) => {
    leaveRepository();
    // 분석이 끝나기 전에 이름부터 보여 주고, 실패하면 지운다.
    setZipName(nameFromZip(event.target.files?.[0]?.name ?? ''));
    const fileName = await handleZipUpload(event);
    setZipName(fileName ? nameFromZip(fileName) : '');
  };

  const handleLoadSample = () => {
    leaveRepository();
    setCode(SAMPLE_CODE);
    void loadSample(SAMPLE_CODE);
  };

  // 공유받은 링크는 저장소를 바로 연다.
  const openedFromUrlRef = useRef(false);
  useEffect(() => {
    if (!analyzer || openedFromUrlRef.current) return;
    openedFromUrlRef.current = true;
    const { repoUrl, branch, branch2, commit, compare } = initialView;
    // 열지 못하면 다른 입력을 고를 수 있게 시작 창을 띄운다.
    if (isQueryableRepoUrl(repoUrl)) {
      void openRepository(repoUrl, { branch, branch2, commit, compare }).then((opened) => opened || setShowAnalysisModal(true));
    }
  });

  // 저장소를 열면 주소로 같은 화면을 다시 열 수 있게 한다.
  useEffect(() => {
    if (!repo) return;
    window.history.replaceState(null, '', writeViewParams(window.location.href, {
      repoUrl: repo.url,
      branch: repository.branch,
      branch2: repository.branch2,
      directory,
      ...filters,
      showCommitIds,
      commit: selection.at(-1),
      compare: comparing ? selection[0] : '',
      ...pathFilter,
    }));
  }, [repo, repository.branch, repository.branch2, directory, filters, showCommitIds, selection, comparing, pathFilter]);

  useAnalyzerBootstrap({ analyzer, setAnalyzer, extension, activeTab });

  useEffect(() => {
    const root = document.documentElement;
    const isDark = theme === 'dark';
    const vars = isDark
        ? {
          '--app-bg': '#0b1220',
          '--app-surface': '#111827',
          '--app-surface-2': '#0f172a',
          '--app-border': '#243244',
          '--app-text': '#e5e7eb',
          '--app-muted': '#94a3b8',
          '--app-code-bg': '#0b1120',
          '--app-primary': '#60a5fa',
          '--app-success': '#34d399',
          '--app-danger': '#f87171',
          '--app-warning': '#fbbf24',
          '--app-info': '#818cf8',
          '--app-link-bg': 'rgba(96, 165, 250, 0.14)',
          '--app-link-text': '#93c5fd',
          '--panel-layout-bg': '#070d19',
          '--panel-layout-box': '#111827',
          '--panel-layout-surface': '#273449',
          '--panel-layout-text': '#dbeafe',
        }
      : {
          '--app-bg': '#f8fafc',
          '--app-surface': '#ffffff',
          '--app-surface-2': '#f8fafc',
          '--app-border': '#e2e8f0',
          '--app-text': '#0f172a',
          '--app-muted': '#64748b',
          '--app-code-bg': '#f1f5f9',
          '--app-primary': '#3b82f6',
          '--app-success': '#10b981',
          '--app-danger': '#ef4444',
          '--app-warning': '#f59e0b',
          '--app-info': '#6366f1',
          '--app-link-bg': '#eff6ff',
          '--app-link-text': '#2563eb',
          '--panel-layout-bg': '#d9e2ee',
          '--panel-layout-box': '#ffffff',
          '--panel-layout-surface': '#c2cedd',
          '--panel-layout-text': '#1e293b',
        };

    Object.entries(vars).forEach(([key, value]) => root.style.setProperty(key, value));
    root.dataset.theme = theme;
    document.body.dataset.theme = theme;
    document.body.style.backgroundColor = vars['--app-bg'];
    document.body.style.color = vars['--app-text'];
    window.localStorage.setItem('notation-theme', theme);
  }, [theme]);

  const busy = isProcessing || Boolean(repository.opening);
  const shortId = (oid) => oid?.slice(0, 7);
  // Git 비교를 접어도 무엇을 보고 있는지 알 수 있게 한다.
  const summary = !repo ? ''
    : comparing
      ? `${shortId(selection[0])} → ${shortId(selection[1])}${view.comparison ? ` +${view.comparison.added.length} −${view.comparison.removed.length} ~${view.comparison.changed.length}` : ''}`
      : shortId(selection[0]) ?? '';
  // 시작 창이 없을 때도 진행 상황이 보이게 한다.
  const emptyMessage = repository.opening ? repository.opening : repository.loading ? '구조 분석 중...' : comparing ? '구조 변화 없음' : undefined;

  return (
    <div style={{ padding: 0, margin: 0, width: '100%', minHeight: 0, height: '100dvh', maxHeight: '100dvh', overflow: 'hidden', backgroundColor: 'var(--app-bg)', color: 'var(--app-text)', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      <AppStyles />

      <div className="app-shell">
        <Sidebar
          title={projectName}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onOpenExport={() => setShowExportModal(true)}
          onOpenAnalysis={() => setShowAnalysisModal(true)}
        >
          {(closeDrawer) => (
            <>
              <NavSection title="검색" defaultOpen>
                <div className="nav-search">
                  <input className="app-input" value={classQuery} onChange={(e) => setClassQuery(e.target.value)} placeholder={`클래스 검색 (${view.classes.length})`} aria-label="클래스 검색" />
                </div>
                <ClassList
                  classes={view.classes}
                  query={classQuery}
                  marks={view.marks}
                  selectedClassName={selectedClassName}
                  onSelectClass={(name) => { handleSelectClass(name); closeDrawer(); }}
                />
              </NavSection>
              {(repo || directories.length > 0 || repository.opening) && (
                <NavSection title={repo ? 'Git 비교' : '폴더'} note={summary}>
                  <RepoPanel
                    repository={repository}
                    graph={graph}
                    range={range.oids}
                    onSelectCommit={selectCommit}
                    directory={directory}
                    directories={directories}
                    onDirectoryChange={setDirectory}
                    comparison={view.comparison}
                    showAll={showAll}
                    onShowAllChange={setShowAll}
                    executorOptions={history.raw?.executors ?? []}
                    executors={filters.executors}
                    onExecutorsChange={(executors) => updateFilters({ executors })}
                    failedFiles={view.failedFiles}
                    pathFilter={pathFilter}
                    onClearPathFilter={() => setPathFilter({ paths: [], exclude: [] })}
                  />
                </NavSection>
              )}
            </>
          )}
        </Sidebar>

        <AnalysisModal
          isOpen={showAnalysisModal}
          onClose={() => !busy && setShowAnalysisModal(false)}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          isProcessing={busy}
          processingStatus={repository.opening ? { fileName: repository.opening, current: 0, total: 1 } : processingStatus}
          gitUrl={gitUrl}
          setGitUrl={setGitUrl}
          extension={extension}
          setExtension={setExtension}
          code={code}
          setCode={setCode}
          onAnalyze={() => { leaveRepository(); void handleAnalyze(code, extension); }}
          onLoadSample={handleLoadSample}
          onZipUpload={handleZip}
          onRemoteAnalyze={handleOpenRemote}
          onGitUpload={handleOpenFolder}
        />

        <main className="app-main">
          <AnalysisPanelWorkspace
            panels={panels}
            setPanels={setPanels}
            theme={theme}
            currentClasses={view.classes}
            diagramClasses={view.diagram}
            marks={view.marks}
            changes={view.changes}
            emptyMessage={emptyMessage}
            readOnly={comparing}
            selectedClassName={selectedClassName}
            handleSelectClass={handleSelectClass}
            handleGoBack={handleGoBack}
            navigationHistory={navigationHistory}
            handleUpdateClass={handleUpdateClass}
            extension={extension}
            layoutDir={layoutDir}
            setLayoutDir={setLayoutDir}
            onOpenExport={() => setShowExportModal(true)}
            largeHistory={initialView.largeTimeline}
            historyPanel={repo && (
            <TimelinePanel
              commits={timelineCommits}
              showCommitIds={showCommitIds}
              onShowCommitIdsChange={setShowCommitIds}
              selection={selection}
              status={history.status}
              lanes={lanes}
              names={branchNames}
              parents={parentsOf}
            />
            )}
          />
        </main>

          <ExportModal
            isOpen={showExportModal}
            onClose={() => setShowExportModal(false)}
            onExportData={exportData}
            onExportPng={handlePngExport}
          />
      </div>
    </div>
  );
};

      export default App;
