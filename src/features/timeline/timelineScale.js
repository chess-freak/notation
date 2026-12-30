// 커밋이 많아도 하나씩 고를 수 있도록 간격을 보장하고, 넘치면 가로로 스크롤한다.
export const MIN_STEP = 12;
export const EDGE = 16;

export const getStep = (count, width) =>
  (count > 1 ? Math.max(MIN_STEP, (width - EDGE * 2) / (count - 1)) : 0);

export const getContentWidth = (count, width) =>
  Math.max(width, EDGE * 2 + getStep(count, width) * (count - 1));

export const getX = (index, count, width) =>
  (count > 1 ? EDGE + index * getStep(count, width) : width / 2);

export const getIndexAt = (x, count, width) => {
  if (count <= 1) return 0;
  return Math.max(0, Math.min(count - 1, Math.round((x - EDGE) / getStep(count, width))));
};

/** 화면에 보이는 커밋의 범위. 선이 끊기지 않게 앞뒤로 여유를 둔다. */
export const getVisibleRange = (scrollLeft, count, width) =>
  [getIndexAt(scrollLeft, count, width) - 3, getIndexAt(scrollLeft + width, count, width) + 3]
    .map((index) => Math.max(0, Math.min(count - 1, index)));
