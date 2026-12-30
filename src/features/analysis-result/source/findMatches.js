/** 찾는 글자가 있는 줄의 번호. 대소문자는 가리지 않는다. */
export const findMatches = (lines, query) => {
  const needle = query.toLowerCase();
  if (!needle) return [];
  return lines.flatMap((line, index) => (line.toLowerCase().includes(needle) ? [index] : []));
};

/** 줄을 [앞, 일치, 뒤, 일치, ...] 로 나눈다. 홀수 자리가 일치한 부분이다. */
export const splitByQuery = (line, query) => {
  if (!query) return [line];
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return line.split(new RegExp(`(${escaped})`, 'gi'));
};
