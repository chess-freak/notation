// 비교 결과를 GitHub 마크다운으로 만든다. PR 댓글은 요약, Job Summary 는 전체 내용이다.
// 클래스와 파일 이름은 외부 입력이다.
import {
  toDiffDiagram, toMermaid,
  type Change, type ClassChange, type ClassInfo, type Comparison, type Snapshot,
} from '@notation/core';

const MAX_ITEMS = 500;
const MAX_LINE = 120;
const MAX_NAMES = 10;
const LABEL = { type: '종류: ', field: '', method: '', parent: '상속: ', interface: '구현: ', association: '관계: ' };

const oneLine = (text: string) => text.replace(/[\r\n\u2028\u2029]+/g, ' ');
const longestRun = (text: string) => Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
const truncate = (text: string) => (text.length > MAX_LINE ? `${text.slice(0, MAX_LINE - 1)}…` : text);

/*
 * 코드 안에서는 마크다운, HTML, `@` 멘션이 해석되지 않는다.
 * 감싸는 백틱을 내용의 백틱보다 길게 해 밖으로 나가지 못하게 한다.
 */
const code = (text: string) => {
  const clean = oneLine(text);
  const fence = '`'.repeat(longestRun(clean) + 1);
  const pad = clean.startsWith('`') || clean.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${clean}${pad}${fence}`;
};
/** 표 안에서는 코드 안의 `|` 도 칸을 나눈다. */
const cell = (text: string) => code(text).replace(/\|/g, '\\|');

const codeBlock = (language: string, lines: string[]) => {
  const clean = lines.map(oneLine);
  const fence = '`'.repeat(Math.max(2, ...clean.map(longestRun)) + 1);
  return [`${fence}${language}`, ...clean, fence].join('\n');
};

const details = (summary: string, content: string) =>
  `<details><summary>${summary}</summary>\n\n${content}\n\n</details>`;

const limit = <T>(items: T[], max: number) => ({ shown: items.slice(0, max), rest: Math.max(0, items.length - max) });
const restNote = (rest: number) => (rest ? [`… 외 ${rest}개`] : []);

/* 옮긴 클래스 */

interface Move {
  from: ClassInfo;
  to: ClassInfo;
}

const shapeOf = ({ scope, name, type, fields, methods }: ClassInfo) => JSON.stringify([
  scope || name,
  type,
  fields.map((f) => `${f.visibility} ${f.name} ${f.type}`).sort(),
  methods.map((m) => `${m.visibility} ${m.name} ${(m.params ?? []).join(',')} ${m.type}`).sort(),
]);

/**
 * 이름과 멤버가 그대로인 삭제와 추가는 파일만 옮긴 것으로 묶어 보여 준다.
 * 비교 결과는 그대로이며 보여 주는 방법만 다르다.
 */
const splitMoves = (comparison: Comparison) => {
  const added = [...comparison.added];
  const moved: Move[] = [];
  const removed = comparison.removed.filter((from) => {
    const index = added.findIndex((to) => shapeOf(to) === shapeOf(from));
    if (index < 0) return true;
    moved.push({ from, to: added.splice(index, 1)[0] });
    return false;
  });
  return { rest: { ...comparison, added, removed }, moved };
};

/* 본문 */

/** `public` 은 기본값이라 생략해 줄을 줄인다. */
const short = (text: string) => truncate(text.replace(/^public /, ''));

const changeLines = ({ op, kind, text, previous }: Change) => [
  ...(previous === undefined ? [] : [`- ${LABEL[kind]}${short(previous)}`]),
  `${op === 'removed' ? '-' : '+'} ${LABEL[kind]}${short(text)}`,
];

const changedSection = (changed: ClassChange[], max: number) => {
  const { shown, rest } = limit(changed, max);
  return [
    '### 변경',
    ...shown.map(({ after, changes }) =>
      `**${code(after.name)}** ${code(after.filePath ?? '')}\n\n${codeBlock('diff', changes.flatMap(changeLines))}`),
    ...restNote(rest),
  ];
};

/** 파일 하나를 한 줄로 모은다. */
const fileTable = (title: string, classes: ClassInfo[], max: number) => {
  const files = new Map<string, string[]>();
  classes.forEach((cls) => {
    const path = cls.filePath ?? '';
    files.set(path, [...(files.get(path) ?? []), cls.name]);
  });
  const { shown, rest } = limit([...files], max);
  return [
    `### ${title}`,
    ['| 파일 | 클래스 |', '| --- | --- |', ...shown.map(([path, names]) => `| ${cell(path)} | ${names.map(cell).join(', ')} |`)].join('\n'),
    ...restNote(rest),
  ];
};

const movedSection = (moved: Move[], max: number) => {
  const { shown, rest } = limit(moved, max);
  const table = [
    '| 클래스 | 이전 | 이후 |',
    '| --- | --- | --- |',
    ...shown.map(({ from, to }) => `| ${cell(to.name)} | ${cell(from.filePath ?? '')} | ${cell(to.filePath ?? '')} |`),
  ].join('\n');
  return details(`파일만 옮긴 클래스 ${moved.length}개`, [table, ...restNote(rest)].join('\n\n'));
};

interface Options {
  maxClasses: number;
  /** 결과의 최대 글자 수. 넘으면 그림을 빼고, 그래도 넘으면 목록을 줄인다. */
  maxLength?: number;
}

const render = (
  comparison: Comparison,
  before: Snapshot,
  after: Snapshot,
  maxClasses: number,
  { diagram, maxItems }: { diagram: boolean; maxItems: number },
): string => {
  const { rest, moved } = splitMoves(comparison);
  const { added, removed, changed, failedFiles } = rest;
  const sections = ['## Notation 구조 변화'];
  const summary = countLine(rest, moved);

  if (!summary) {
    sections.push('구조 변화 없음');
  } else {
    sections.push(summary);
    if (changed.length) sections.push(...changedSection(changed, maxItems));
    if (added.length) sections.push(...fileTable('추가', added, maxItems));
    if (removed.length) sections.push(...fileTable('삭제', removed, maxItems));
    if (moved.length) sections.push(movedSection(moved, maxItems));

    const { classes, marks } = toDiffDiagram(rest, before, after);
    if (classes.length > maxClasses) {
      sections.push(`그릴 클래스가 ${classes.length}개로 \`max-classes\`(${maxClasses})를 넘어 다이어그램은 생략했습니다.`);
    } else if (classes.length > 0) {
      // 연결이 없는 클래스가 옆으로 늘어서지 않도록 좌우 방향으로 그린다.
      sections.push(diagram
        ? details(`다이어그램 (클래스 ${classes.length}개)`, codeBlock('mermaid', toMermaid(classes, 'LR', { marks }).trimEnd().split('\n')))
        : '내용이 길어 다이어그램은 생략했습니다.');
    }
  }

  if (failedFiles.length > 0) {
    const { shown, rest: hidden } = limit(failedFiles, maxItems);
    sections.push(details(
      `분석하지 못해 비교에서 제외한 파일: ${failedFiles.length}개`,
      codeBlock('text', [...shown, ...restNote(hidden)]),
    ));
  }
  return `${sections.join('\n\n')}\n`;
};

export const renderReport = (
  comparison: Comparison,
  before: Snapshot,
  after: Snapshot,
  { maxClasses, maxLength = Infinity }: Options,
): string => {
  let shape = { diagram: true, maxItems: MAX_ITEMS };
  let report = render(comparison, before, after, maxClasses, shape);
  while (report.length > maxLength && shape.maxItems > 0) {
    shape = shape.diagram ? { ...shape, diagram: false } : { ...shape, maxItems: Math.floor(shape.maxItems / 2) };
    report = render(comparison, before, after, maxClasses, shape);
  }
  // 한 줄이 지나치게 긴 경우까지 대비한다.
  return report.length > maxLength ? `## Notation 구조 변화\n\n내용이 너무 길어 표시하지 못했습니다.\n` : report;
};

const countLine = (rest: Comparison, moved: Move[]) =>
  ([['변경', rest.changed], ['추가', rest.added], ['삭제', rest.removed], ['이동', moved]] as const)
    .filter(([, list]) => list.length)
    .map(([name, list]) => `**${name} ${list.length}**`)
    .join(' · ');

/** 무엇이 바뀌었는지만 알리고, 자세한 내용은 링크로 넘긴다. */
export const renderSummary = (comparison: Comparison, { detailUrl }: { detailUrl?: string }): string => {
  const { rest, moved } = splitMoves(comparison);
  const names = (title: string, classes: ClassInfo[]) => {
    if (!classes.length) return [];
    const { shown, rest: hidden } = limit(classes, MAX_NAMES);
    const more = hidden ? ` 외 ${hidden}개` : '';
    return [`- **${title}:** ${shown.map(({ name }) => code(truncate(name))).join(', ')}${more}`];
  };
  const list = [
    ...names('변경', rest.changed.map(({ after }) => after)),
    ...names('추가', rest.added),
    ...names('삭제', rest.removed),
  ].join('\n');

  const sections = ['## Notation 구조 변화', countLine(rest, moved) || '구조 변화 없음'];
  if (list) sections.push(list);
  if (rest.failedFiles.length) sections.push(`분석하지 못해 비교에서 제외한 파일: ${rest.failedFiles.length}개`);
  if (detailUrl) sections.push(`[자세히 보기](${detailUrl})`);
  return `${sections.join('\n\n')}\n`;
};
