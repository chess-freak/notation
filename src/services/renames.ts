// 한 커밋에서 지운 파일과 더한 파일 가운데 옮긴 것을 짝짓는다. git 처럼 내용이 절반 이상 같으면 옮긴 것으로 본다.

export interface FileContent {
  path: string;
  oid: string;
  text: string;
}

export interface Rename {
  from: FileContent;
  to: FileContent;
}

const linesOf = (text: string) => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
const nameOf = (path: string) => path.split('/').pop();

const countLines = (text: string) => {
  const counts = new Map<string, number>();
  linesOf(text).forEach((line) => counts.set(line, (counts.get(line) ?? 0) + 1));
  return counts;
};

/** 두 파일에 함께 있는 줄의 비율. 줄의 순서는 따지지 않아 빠르다. */
const similarity = (a: Map<string, number>, b: Map<string, number>) => {
  let common = 0;
  let sizeA = 0;
  let sizeB = 0;
  a.forEach((count, line) => { sizeA += count; common += Math.min(count, b.get(line) ?? 0); });
  b.forEach((count) => { sizeB += count; });
  return common / Math.max(1, sizeA, sizeB);
};

export const findRenames = (removed: FileContent[], added: FileContent[]): Rename[] => {
  const addedLines = added.map((file) => countLines(file.text));
  const candidates = removed.flatMap((from) => {
    const lines = countLines(from.text);
    return added.flatMap((to, index) => {
      const score = from.oid === to.oid ? 1 : similarity(lines, addedLines[index]);
      return score >= 0.5 ? [{ from, to, score, sameName: Number(nameOf(from.path) === nameOf(to.path)) }] : [];
    });
  });
  // 가장 닮은 것부터 짝짓고, 똑같이 닮았으면 파일 이름이 같은 것을 고른다.
  candidates.sort((x, y) => y.score - x.score || y.sameName - x.sameName);
  const used = new Set<FileContent>();
  return candidates.filter(({ from, to }) => {
    if (used.has(from) || used.has(to)) return false;
    used.add(from);
    used.add(to);
    return true;
  });
};
