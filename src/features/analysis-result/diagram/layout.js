// 클래스 목록을 다이어그램 좌표로 바꾼다. 화면과 PNG 내보내기가 함께 쓰며 DOM 에 의존하지 않는다.
export const ROW_HEIGHT = 18;
export const HEADER_HEIGHT = 34;
export const SECTION_PADDING = 9;
export const LABEL_HEIGHT = 16;

const CHAR_WIDTH = 7.3; // 12px 고정폭 글꼴
const MAX_WIDTH = 520;
const BADGES = { interface: '«I» ', enum: '«E» ', record: '«R» ' };
const VISIBILITY = { private: '-', protected: '#', internal: '~' };
const DIRECTIONS = { TB: 'DOWN', LR: 'RIGHT', BT: 'UP', RL: 'LEFT' };

// 한글처럼 넓은 글자는 두 칸으로 센다.
const textWidth = (text) =>
  [...text].reduce((sum, ch) => sum + (ch.codePointAt(0) > 0x2e7f ? 2 : 1), 0) * CHAR_WIDTH;

const toRow = (member, isMethod) => {
  const { name, type, visibility } = typeof member === 'string' ? { name: member } : member;
  return `${VISIBILITY[visibility] || '+'}${name}${isMethod ? '()' : ''}${type ? `: ${type}` : ''}`;
};

const toBox = (name, cls, mark) => {
  const badge = `${cls?.note ? `[${cls.note}] ` : ''}${BADGES[cls?.type] ?? ''}`;
  const fields = (cls?.fields ?? []).map((m) => toRow(m, false));
  const methods = (cls?.methods ?? []).map((m) => toRow(m, true));
  const widest = Math.max(
    textWidth(`${badge}${name}`) + (mark ? 44 : 24),
    ...[...fields, ...methods].map((row) => textWidth(row) + 22),
  );
  const section = (rows) => (rows.length ? rows.length * ROW_HEIGHT + SECTION_PADDING : 0);
  return {
    id: name,
    badge,
    mark,
    isExternal: !cls,
    fields,
    methods,
    width: Math.ceil(Math.min(MAX_WIDTH, Math.max(130, widest))),
    height: HEADER_HEIGHT + section(fields) + section(methods),
  };
};

/**
 * 상자와 관계를 만든다. 상속·구현·합성은 부모(소유자)를 source 로 두어 위쪽에 놓는다.
 * 분석 대상에 없는 상위 타입은 이름만 있는 상자로 그린다.
 */
export const toDiagramModel = (classes, marks) => {
  const boxes = new Map(classes.map((cls) => [cls.name, toBox(cls.name, cls, marks?.get(cls.name))]));
  const relations = [];
  const add = (source, target, type, label = '') => {
    for (const name of [source, target]) if (!boxes.has(name)) boxes.set(name, toBox(name));
    relations.push({ id: `e${relations.length}`, source, target, type, label });
  };
  classes.forEach((cls) => {
    (cls.parents ?? []).filter(Boolean).forEach((parent) => add(parent, cls.name, 'inheritance'));
    (cls.implements ?? []).filter(Boolean).forEach((base) => add(base, cls.name, 'implementation'));
    (cls.associations ?? []).filter((a) => a.target).forEach((a) => add(cls.name, a.target, a.relationType, a.label));
  });
  return { boxes: [...boxes.values()], relations };
};

export const layoutDiagram = async (classes, direction, elk, marks) => {
  const { boxes, relations } = toDiagramModel(classes, marks);
  const graph = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': DIRECTIONS[direction] ?? 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.aspectRatio': '1.6',
      'elk.separateConnectedComponents': 'true',
      'elk.spacing.nodeNode': '40',
      'elk.spacing.edgeNode': '20',
      'elk.spacing.edgeEdge': '14',
      'elk.spacing.componentComponent': '60',
      'elk.layered.spacing.nodeNodeBetweenLayers': '60',
      'elk.layered.spacing.edgeNodeBetweenLayers': '24',
    },
    children: boxes.map(({ id, width, height }) => ({ id, width, height })),
    edges: relations.map((r) => ({
      id: r.id,
      sources: [r.source],
      targets: [r.target],
      // 관계 이름의 자리를 배치에 포함해야 선이나 상자와 겹치지 않는다.
      labels: r.label ? [{ text: r.label, width: Math.ceil(textWidth(r.label)) + 8, height: LABEL_HEIGHT }] : [],
    })),
  });

  const positions = new Map(graph.children.map((n) => [n.id, n]));
  const routes = new Map(graph.edges.map((e) => [e.id, e]));
  return {
    boxes: boxes.map((box) => ({ ...box, x: positions.get(box.id).x, y: positions.get(box.id).y })),
    relations: relations.map((r) => {
      const { sections = [], labels = [] } = routes.get(r.id);
      return {
        ...r,
        points: sections.flatMap((s) => [s.startPoint, ...(s.bendPoints ?? []), s.endPoint]),
        labelBox: labels[0],
      };
    }),
    width: graph.width,
    height: graph.height,
  };
};

/** 비교 화면의 표시. 색만으로 구분하지 않도록 기호를 함께 쓴다. */
export const MARKS = {
  added: { symbol: '+', color: '#059669', fill: '#d1fae5' },
  removed: { symbol: '−', color: '#dc2626', fill: '#fee2e2' },
  changed: { symbol: '~', color: '#d97706', fill: '#fef3c7' },
  previous: { symbol: '←', color: '#ea580c', fill: '#ffedd5' },
  lost: { symbol: '!', color: '#ea580c', fill: '#ffedd5' },
};

export const toPath = (points) => points.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');

// 상속·구현은 빈 삼각형, 합성은 채운 마름모(source 쪽), 연관은 화살표(target 쪽)
export const RELATION_STYLES = {
  inheritance: { start: 'triangle' },
  implementation: { start: 'triangle', dashed: true },
  composition: { start: 'diamond' },
  association: { end: 'arrow' },
};

export const MARKERS = {
  triangle: { width: 14, height: 14, refX: 12, refY: 7, d: 'M1,1 L12,7 L1,13 Z', fill: 'hollow' },
  diamond: { width: 18, height: 12, refX: 16, refY: 6, d: 'M0,6 L8,1 L16,6 L8,11 Z', fill: 'solid' },
  arrow: { width: 12, height: 12, refX: 10, refY: 6, d: 'M1,1 L10,6 L1,11', fill: 'none' },
};
