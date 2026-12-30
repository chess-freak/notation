// 화면에 보여 줄 클래스 목록을 만든다. 구조 보기와 비교 보기, 폴더 필터를 여기서 처리한다.
import { compareSnapshots, splitMoves, toDiffDiagram } from '@notation/core';

const idOf = (cls) => cls.id ?? cls.name;

export const isInDirectory = (path = '', directory = '') =>
  !directory || path === directory || path.startsWith(`${directory}/`);

/** 분석한 파일들이 들어 있는 모든 폴더 */
export const listDirectories = (classes) => {
  const directories = new Set();
  classes.forEach((cls) => {
    const parts = (cls.filePath ?? '').split('/').slice(0, -1);
    parts.forEach((_, i) => directories.add(parts.slice(0, i + 1).join('/')));
  });
  return [...directories].sort();
};

/** 폴더 밖의 클래스와, 그 클래스를 가리키는 관계를 뺀다. 분석 대상이 아닌 타입은 남긴다. */
export const filterByDirectory = (classes, directory) => {
  if (!directory) return classes;
  const kept = classes.filter((cls) => isInDirectory(cls.filePath, directory));
  const names = new Set(kept.map((cls) => cls.name));
  const hidden = new Set(classes.filter((cls) => !names.has(cls.name)).map((cls) => cls.name));
  const visible = (name) => !hidden.has(name);
  return kept.map((cls) => ({
    ...cls,
    parents: (cls.parents ?? []).filter(visible),
    implements: (cls.implements ?? []).filter(visible),
    associations: (cls.associations ?? []).filter((a) => visible(a.target)),
    children: (cls.children ?? []).filter(visible),
  }));
};

/**
 * 두 시점의 비교 화면. `showAll` 이면 모든 클래스를 그대로 그리고, 아니면 바뀐 것과 직접 연결된 것만 담되
 * 연결만 된 클래스는 이름만 보여 준다. 상세 화면에는 항상 멤버까지 모두 보여 준다.
 */
export const buildComparisonView = (before, after, { directory = '', showAll = false } = {}) => {
  const full = compareSnapshots(before, after);
  const inside = (cls) => isInDirectory(cls.filePath, directory);
  // 폴더 안팎으로 옮긴 클래스는 그 폴더에서 보면 추가나 삭제이므로, 폴더로 거른 뒤에 묶는다.
  const { rest, moved } = splitMoves({
    ...full,
    added: full.added.filter(inside),
    removed: full.removed.filter(inside),
    changed: full.changed.filter((change) => inside(change.after)),
    failedFiles: full.failedFiles.filter((path) => isInDirectory(path, directory)),
  });
  const comparison = { ...rest, moved };

  const diff = toDiffDiagram(comparison, before, after, { all: showAll, external: true });
  const diagram = filterByDirectory(diff.classes, directory);

  const sources = new Map([...before.classes, ...after.classes].map((cls) => [idOf(cls), cls]));
  const changesById = new Map(comparison.changed.map((change) => [idOf(change.after), change.changes]));
  const changes = new Map();
  const editedById = new Map(moved.filter((move) => move.changes.length).map((move) => [idOf(move.to), move.changes]));
  const details = diagram.map((cls) => {
    const source = sources.get(idOf(cls));
    const own = changesById.get(idOf(cls)) ?? editedById.get(idOf(cls));
    if (own) changes.set(cls.name, own);
    return { ...cls, fields: source.fields, methods: source.methods };
  });

  const noteOf = (cls) => (diff.implemented.has(cls.name) && '예측→구현')
    || (diff.marks.get(cls.name) === 'lost' && '구현→예측')
    || (editedById.has(idOf(cls)) && '수정');
  const noted = diagram.map((cls) => (noteOf(cls) ? { ...cls, note: noteOf(cls) } : cls));

  return { classes: details, diagram: noted, marks: diff.marks, changes, comparison };
};
