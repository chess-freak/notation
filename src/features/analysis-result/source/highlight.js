// 코드를 줄마다 [{ text, className }] 조각으로 나눈다. HTML 문자열을 만들지 않는다.
import { createLowlight } from 'lowlight';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import python from 'highlight.js/lib/languages/python';
import typescript from 'highlight.js/lib/languages/typescript';
import { splitByQuery } from './findMatches';

const lowlight = createLowlight({ cpp, csharp, java, javascript, python, typescript });
const LANGUAGES = {
  js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
  java: 'java', py: 'python', cpp: 'cpp', h: 'cpp', hpp: 'cpp', cs: 'csharp',
};

/** 모르는 확장자는 색 없이 보여 준다. */
export const highlightLines = (text, extension) => {
  const source = text.replace(/\r\n?/g, '\n');
  const language = LANGUAGES[extension];
  const lines = [[]];

  const push = (value, className) => value.split('\n').forEach((part, i) => {
    if (i > 0) lines.push([]);
    if (part) lines.at(-1).push({ text: part, className });
  });
  // 안쪽 조각은 가장 가까운 바깥 조각의 색을 이어받는다.
  const walk = (node, className) => {
    if (node.type === 'text') return push(node.value, className);
    const own = node.properties?.className?.join(' ');
    node.children.forEach((child) => walk(child, own ?? className));
  };

  if (language) walk(lowlight.highlight(language, source), '');
  else push(source, '');
  return lines;
};

/** 찾은 글자를 조각의 경계와 상관없이 표시한다. */
export const markSegments = (segments, query) => {
  if (!query) return segments;
  const ranges = [];
  let start = 0;
  splitByQuery(segments.map((s) => s.text).join(''), query).forEach((part, i) => {
    if (i % 2) ranges.push([start, start + part.length]);
    start += part.length;
  });

  let offset = 0;
  return segments.flatMap(({ text, className }) => {
    const from = offset;
    offset += text.length;
    const cuts = [...new Set([0, text.length, ...ranges.flat().map((at) => at - from).filter((at) => at > 0 && at < text.length)])]
      .sort((a, b) => a - b);
    return cuts.slice(1).map((end, i) => ({
      text: text.slice(cuts[i], end),
      className,
      marked: ranges.some(([a, b]) => from + cuts[i] >= a && from + end <= b),
    }));
  });
};
