export const DEFAULT_WIDTH = 264;
export const MIN_WIDTH = 200;
export const MAX_WIDTH = 440;
/** 끌어서 이보다 좁히면 접는다. */
export const COLLAPSE_AT = 160;
/** 창이 이보다 좁으면 접은 채로 시작한다. */
export const EXPAND_FROM = 1100;

const clamp = (width) => Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, width));

/** 조절 바를 끈 위치를 사이드바의 상태로 바꾼다. 접을 때는 펼쳤던 너비를 남긴다. */
export const resizeSidebar = (dragged, previousWidth) => (
  dragged < COLLAPSE_AT ? { expanded: false, width: previousWidth } : { expanded: true, width: clamp(dragged) }
);
