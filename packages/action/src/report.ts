// 비교 결과를 GitHub 마크다운으로 만든다. 클래스와 파일 이름은 외부 입력이다.
import { toDiffDiagram, toMermaid, type Change, type ClassInfo, type Comparison, type Snapshot } from '@notation/core';

const MAX_LINES = 2000;
const SYMBOL = { added: '+', removed: '-', changed: '~' };
const KIND = { type: '종류', field: '필드', method: '메서드', parent: '상속', interface: '구현', association: '관계' };

/**
 * 코드 블록 안에서는 마크다운, HTML, `@` 멘션이 해석되지 않는다.
 * 줄바꿈을 없애고 블록을 내용보다 긴 백틱으로 감싸 밖으로 나가지 못하게 한다.
 */
const codeBlock = (language: string, lines: string[]) => {
  const clean = lines.map((line) => line.replace(/[\r\n\u2028\u2029]+/g, ' '));
  const longest = Math.max(2, ...clean.flatMap((line) => (line.match(/`+/g) ?? []).map((run) => run.length)));
  const fence = '`'.repeat(longest + 1);
  const shown = clean.length > MAX_LINES ? [...clean.slice(0, MAX_LINES), `… 외 ${clean.length - MAX_LINES}줄`] : clean;
  return [`${fence}${language}`, ...shown, fence].join('\n');
};

const changeLine = ({ op, kind, text, previous }: Change) =>
  `${SYMBOL[op]}     ${KIND[kind]}: ${previous ? `${previous} => ` : ''}${text}`;

const classLines = (symbol: string, label: string, cls: ClassInfo) =>
  [`${symbol} ${cls.name} (${label})`, `      ${cls.filePath ?? ''}`];

export const renderReport = (
  comparison: Comparison,
  before: Snapshot,
  after: Snapshot,
  { maxClasses }: { maxClasses: number },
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
    ]));

    const { classes, marks } = toDiffDiagram(comparison, before, after);
    sections.push(classes.length > maxClasses
      ? `그릴 클래스가 ${classes.length}개로 \`max-classes\`(${maxClasses})를 넘어 다이어그램은 생략했습니다.`
      : codeBlock('mermaid', toMermaid(classes, 'TB', { marks }).trimEnd().split('\n')));
  }

  if (failedFiles.length > 0) {
    sections.push(`분석하지 못해 비교에서 제외한 파일: ${failedFiles.length}개`, codeBlock('text', failedFiles));
  }
  return `${sections.join('\n\n')}\n`;
};
