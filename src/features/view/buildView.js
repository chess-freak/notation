// 화면에 보여 줄 클래스 목록을 만든다. 구조 보기와 비교 보기, 폴더 필터를 여기서 처리한다.
import { compareSnapshots, toDiffDiagram } from '@notation/core';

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
 * 두 시점의 비교 화면. 다이어그램에는 바뀐 것과 직접 연결된 것만 담되 연결만 된 클래스는 이름만 보여 주고,
 * 상세 화면에는 멤버까지 모두 보여 준다.
 */
export const buildComparisonView = (before, after, { directory = '', showAll = false } = {}) => {
  const full = compareSnapshots(before, after);
  const inside = (cls) => isInDirectory(cls.filePath, directory);
  const comparison = {
    ...full,
    added: full.added.filter(inside),
    removed: full.removed.filter(inside),
    changed: full.changed.filter((change) => inside(change.after)),
    failedFiles: full.failedFiles.filter((path) => isInDirectory(path, directory)),
  };

  const diff = toDiffDiagram(comparison, before, after, { all: showAll });
  const diagram = filterByDirectory(diff.classes, directory);

  const sources = new Map([...before.classes, ...after.classes].map((cls) => [idOf(cls), cls]));
  const changesById = new Map(comparison.changed.map((change) => [idOf(change.after), change.changes]));
  const changes = new Map();
  const details = diagram.map((cls) => {
    const source = sources.get(idOf(cls));
    if (changesById.has(idOf(cls))) changes.set(cls.name, changesById.get(idOf(cls)));
    return { ...cls, fields: source.fields, methods: source.methods };
  });

  return { classes: details, diagram, marks: diff.marks, changes, comparison };
};
