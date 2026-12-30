// 커밋이 많아도 가로 스크롤 없이 한 화면에 모두 그린다.
/** 양 끝 여백. 첫 커밋의 기울인 Id 가 잘리지 않을 만큼 둔다. */
export const EDGE = 28;
/** 커밋 Id 가 겹치지 않는 최소 간격 */
export const LABEL_STEP = 14;

export const getStep = (count, width) =>
  (count > 1 ? Math.max(0, width - EDGE * 2) / (count - 1) : 0);

export const getX = (index, count, width) =>
  (count > 1 ? EDGE + index * getStep(count, width) : width / 2);

export const getIndexAt = (x, count, width) => {
  const step = getStep(count, width);
  if (!step) return 0;
  return Math.max(0, Math.min(count - 1, Math.round((x - EDGE) / step)));
};

/** 몇 커밋마다 Id 를 적을지 */
export const getLabelEvery = (count, width) =>
  Math.max(1, Math.ceil(LABEL_STEP / (getStep(count, width) || LABEL_STEP)));
