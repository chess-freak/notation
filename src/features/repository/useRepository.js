import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analyzeSnapshot, createPathFilter } from '@notation/core';
import { cloneRepository, openLocalRepository } from '../../services/repository';
import { GitHistoryAnalyzer } from '../../services/GitHistoryAnalyzer';
import { readHistory, writeHistory } from '../../services/historyCache';
import { nameFromFiles, nameFromUrl } from '../../services/projectName';
import { pickSlots, toSelection } from './pickSelection';

const CACHED_SNAPSHOTS = 6;

/** 열려 있는 저장소와 고른 커밋. 고른 커밋이 둘이면 [기준, 대상] 이다. */
export const useRepository = ({ analyzer, pathFilter, initialUrl = '', onSnapshot, onError }) => {
  const [state, setState] = useState(null);
  const [opening, setOpening] = useState('');
  /** 여는 중인 저장소의 이름. 다 읽기 전에 먼저 보여 준다. */
  const [openingName, setOpeningName] = useState(() => nameFromUrl(initialUrl));
  /** 커밋 검색 칸 두 개의 값 */
  const [slots, setSlots] = useState(['', '']);
  const [loaded, setLoaded] = useState(null);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState({ raw: null, status: '' });
  const generation = useRef(0);
  const snapshots = useRef(new Map());
  // 콜백이 바뀌어도 다시 분석하지 않는다.
  const callbacks = useRef({});
  useEffect(() => { callbacks.current = { onSnapshot, onError }; });

  const close = useCallback(() => {
    generation.current += 1;
    snapshots.current = new Map();
    setState(null);
    setSlots(['', '']);
    setLoaded(null);
    setLoading(false);
    setOpening('');
    setOpeningName('');
    setHistory({ raw: null, status: '' });
  }, []);

  /** 브랜치의 커밋 목록을 읽고 볼 커밋을 정한다. */
  const readBranch = async (repo, branch, wanted) => {
    const head = await repo.resolve(branch);
    const commits = await repo.log(head);
    return { head, commits, slots: pickSlots(commits, head, wanted) };
  };

  /** 성공하면 `true` */
  const open = async (source, { branch = 'HEAD', commit, compare } = {}) => {
    generation.current += 1;
    const current = generation.current;
    setOpening('Git 저장소를 여는 중');
    setOpeningName(typeof source === 'string' ? nameFromUrl(source) : nameFromFiles(source));
    try {
      const repo = typeof source === 'string'
        ? await cloneRepository(source, branch, (message) => current === generation.current && setOpening(message))
        : openLocalRepository(source);
      const view = await readBranch(repo, branch, { commit, compare });
      const branches = await repo.branches().catch(() => []);
      if (current !== generation.current) return false;
      snapshots.current = new Map();
      setLoaded(null);
      setHistory({ raw: null, status: '' });
      setState({ repo, branch, branches, head: view.head, commits: view.commits });
      setSlots(view.slots);
      return true;
    } catch (error) {
      if (current === generation.current) callbacks.current.onError(`저장소를 열지 못했습니다: ${error.message}`);
      return false;
    } finally {
      if (current === generation.current) {
        setOpening('');
        setOpeningName('');
      }
    }
  };

  const changeBranch = async (branch) => {
    const current = generation.current;
    setOpening(`${branch} 브랜치를 여는 중`);
    try {
      const view = await readBranch(state.repo, branch);
      if (current !== generation.current) return;
      setState((prev) => ({ ...prev, branch, head: view.head, commits: view.commits }));
      setHistory({ raw: null, status: '' });
      setSlots(view.slots);
    } catch (error) {
      callbacks.current.onError(`브랜치를 열지 못했습니다: ${error.message}`);
    } finally {
      if (current === generation.current) setOpening('');
    }
  };

  const repo = state?.repo;
  const head = state?.head;
  const commits = state?.commits;
  const selection = useMemo(() => toSelection(slots, commits ?? [], head), [slots, commits, head]);

  // 구조를 먼저 보여 주고, 히스토리는 뒤에서 분석한다.
  useEffect(() => {
    if (!repo) return undefined;
    const cached = readHistory(repo.url, head);
    if (cached) {
      setHistory({ raw: cached, status: `${cached.rawCommits.length}개 커밋` });
      return undefined;
    }
    let stopped = false;
    const filters = { repoUrl: repo.url, executors: [], directory: '', branch: 'HEAD', startCommit: '', endCommit: '' };
    GitHistoryAnalyzer.analyzeFs(
      repo.fs, repo.location, filters,
      (message) => !stopped && setHistory((prev) => ({ ...prev, status: message })),
      { ref: head, shouldStop: () => stopped },
    )
      .then(({ rawCommits, executors, directoryOptions }) => {
        if (stopped) return;
        const raw = { rawCommits, executors, directoryOptions };
        writeHistory(repo.url, head, raw);
        setHistory({ raw, status: `${rawCommits.length}개 커밋` });
      })
      .catch((error) => !stopped && setHistory({ raw: null, status: `히스토리 분석 실패: ${error.message}` }));
    return () => { stopped = true; };
  }, [repo, head]);

  // 고른 커밋의 구조를 분석한다. 빠르게 여러 번 고르면 마지막 것만 반영한다.
  useEffect(() => {
    if (!repo || !analyzer || selection.length === 0) return undefined;
    let stale = false;
    const selected = createPathFilter(pathFilter);
    const filterKey = JSON.stringify(pathFilter);
    const read = (oid) => {
      const cache = snapshots.current;
      const key = `${oid} ${filterKey}`;
      if (!cache.has(key)) {
        const pending = repo.readSources(oid).then(async ({ files, tooLarge }) => {
          const snapshot = await analyzeSnapshot(analyzer, files.filter((file) => selected(file.path)));
          return { ...snapshot, failedFiles: [...snapshot.failedFiles, ...tooLarge.filter(selected)] };
        });
        cache.set(key, pending);
        pending.catch(() => cache.delete(key));
        if (cache.size > CACHED_SNAPSHOTS) cache.delete(cache.keys().next().value);
      }
      return cache.get(key);
    };
    setLoading(true);
    (async () => {
      try {
        const result = [];
        for (const oid of selection) result.push(await read(oid));
        if (stale) return;
        setLoaded({ selection, snapshots: result });
        if (result.length === 1) callbacks.current.onSnapshot(result[0]);
      } catch (error) {
        if (!stale) callbacks.current.onError(`구조를 분석하지 못했습니다: ${error.message}`);
      } finally {
        if (!stale) setLoading(false);
      }
    })();
    return () => { stale = true; };
  }, [repo, analyzer, selection, pathFilter]);

  const setSlot = useCallback((index, oid) => {
    // 첫째 칸에 최신 커밋을 고르면 '' 로 두어, 새 커밋이 생겨도 최신을 따라간다.
    const next = index === 0 && oid === state?.head ? '' : oid;
    setSlots((prev) => prev.map((value, i) => (i === index ? next : value)));
  }, [state]);

  return {
    repo,
    name: openingName || (repo?.name ?? ''),
    branch: state?.branch,
    branches: state?.branches ?? [],
    commits: commits ?? [],
    head,
    slots,
    selection,
    /** 지금 고른 커밋의 분석이 끝난 결과 */
    loaded: loaded?.selection === selection ? loaded : null,
    loading,
    opening,
    history,
    open,
    close,
    changeBranch,
    setSlot,
  };
};
