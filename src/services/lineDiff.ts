// 두 텍스트 사이에서 추가·삭제된 줄 수를 센다. `git diff --minimal --numstat` 과 같은 값이다.

// git 처럼 개행 문자까지 줄의 일부로 본다. 마지막 개행이 생기거나 없어져도 변경이다.
const splitLines = (content: string): string[] => content.match(/[^\n]*\n|[^\n]+$/g) ?? [];

/** Myers 알고리즘으로 추가와 삭제를 합친 최소 편집 횟수를 구한다. 메모리는 줄 수에 비례한다. */
const editDistance = (a: Int32Array, b: Int32Array): number => {
  const max = a.length + b.length;
  // furthest[k + max] 는 대각선 k 에서 가장 멀리 간 a 의 위치다.
  const furthest = new Int32Array(2 * max + 2);

  for (let d = 0; d <= max; d += 1) {
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && furthest[k - 1 + max] < furthest[k + 1 + max])
        ? furthest[k + 1 + max]
        : furthest[k - 1 + max] + 1;
      let y = x - k;
      while (x < a.length && y < b.length && a[x] === b[y]) {
        x += 1;
        y += 1;
      }
      furthest[k + max] = x;
      if (x >= a.length && y >= b.length) return d;
    }
  }
  return max;
};

export const diffLineCounts = (before: string, after: string) => {
  const oldLines = splitLines(before);
  const newLines = splitLines(after);

  // 한쪽에만 있는 줄은 반드시 추가·삭제이므로 미리 빼면 결과는 같고 훨씬 빠르다.
  const oldSet = new Set(oldLines);
  const newSet = new Set(newLines);
  const ids = new Map<string, number>();
  const toIds = (lines: string[], other: Set<string>) => Int32Array.from(
    lines.filter((line) => other.has(line)),
    (line) => {
      if (!ids.has(line)) ids.set(line, ids.size);
      return ids.get(line)!;
    },
  );
  const a = toIds(oldLines, newSet);
  const b = toIds(newLines, oldSet);
  const common = (a.length + b.length - editDistance(a, b)) / 2;

  return { added: newLines.length - common, deleted: oldLines.length - common };
};
