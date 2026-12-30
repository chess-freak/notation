// 비교 결과를 GitHub 마크다운으로 만든다. 클래스와 파일 이름은 외부 입력이다.
import { toDiffDiagram, toMermaid, type Change, type ClassInfo, type Comparison, type Snapshot } from '@notation/core';

const MAX_LINES = 2000;
const SYMBOL = { added: '+', removed: '-', changed: '~' };
const KIND = { type: '종류', field: '필드', method: '메서드', parent: '상속', interface: '구현', association: '관계' };

/**
 * 코드 블록 안에서는 마크다운, HTML, `@` 멘션이 해석되지 않는다.
 * 줄바꿈을 없애고 블록을 내용보다 긴 백틱으로 감싸 밖으로 나가지 못하게 한다.
 */
const codeBlock = (language: string, lines: string[], maxLines = MAX_LINES) => {
  const clean = lines.map((line) => line.replace(/[\r\n\u2028\u2029]+/g, ' '));
  const longest = Math.max(2, ...clean.flatMap((line) => (line.match(/`+/g) ?? []).map((run) => run.length)));
  const fence = '`'.repeat(longest + 1);
  const shown = clean.length > maxLines ? [...clean.slice(0, maxLines), `… 외 ${clean.length - maxLines}줄`] : clean;
  return [`${fence}${language}`, ...shown, fence].join('\n');
};

const changeLine = ({ op, kind, text, previous }: Change) =>
  `${SYMBOL[op]}     ${KIND[kind]}: ${previous ? `${previous} => ` : ''}${text}`;

const classLines = (symbol: string, label: string, cls: ClassInfo) =>
  [`${symbol} ${cls.name} (${label})`, `      ${cls.filePath ?? ''}`];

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
  { diagram, maxLines }: { diagram: boolean; maxLines: number },
): string => {
  const { added, removed, changed, failedFiles } = comparison;
  const sections = ['## Notation 구조 변화'];

  if (added.length + removed.length + changed.length === 0) {
    sections.push('구조 변화 없음');
  } else {
    sections.push(`추가 ${added.length} / 삭제 ${removed.length} / 변경 ${changed.length}`);
    sections.push(codeBlock('diff', [
      ...added.flatMap((cls) => classLines('+', '추가', cls)),
      ...removed.flatMap((cls) => classLines('-', '삭제', cls)),
      ...changed.flatMap(({ after: cls, changes }) => [...classLines('~', '변경', cls), ...changes.map(changeLine)]),
    ], maxLines));

    const { classes, marks } = toDiffDiagram(comparison, before, after);
    if (classes.length > maxClasses) {
      sections.push(`그릴 클래스가 ${classes.length}개로 \`max-classes\`(${maxClasses})를 넘어 다이어그램은 생략했습니다.`);
    } else if (diagram) {
      sections.push(codeBlock('mermaid', toMermaid(classes, 'TB', { marks }).trimEnd().split('\n')));
    } else {
      sections.push('내용이 길어 다이어그램은 생략했습니다.');
    }
  }

  if (failedFiles.length > 0) {
    sections.push(
      `<details><summary>분석하지 못해 비교에서 제외한 파일: ${failedFiles.length}개</summary>`,
      codeBlock('text', failedFiles, maxLines),
      '</details>',
    );
  }
  return `${sections.join('\n\n')}\n`;
};

export const renderReport = (
  comparison: Comparison,
  before: Snapshot,
  after: Snapshot,
  { maxClasses, maxLength = Infinity }: Options,
): string => {
  let shape = { diagram: true, maxLines: MAX_LINES };
  let report = render(comparison, before, after, maxClasses, shape);
  while (report.length > maxLength && shape.maxLines > 0) {
    shape = shape.diagram ? { ...shape, diagram: false } : { ...shape, maxLines: Math.floor(shape.maxLines / 2) };
    report = render(comparison, before, after, maxClasses, shape);
  }
  // 한 줄이 지나치게 긴 경우까지 대비한다.
  return report.length > maxLength ? `## Notation 구조 변화\n\n내용이 너무 길어 실행 결과 요약에서 확인해 주세요.\n` : report;
};
