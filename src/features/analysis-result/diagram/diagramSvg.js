// 배치 결과를 그대로 SVG 문자열로 그린다. 화면에 다이어그램이 없어도 PNG 를 만들 수 있다.
import {
  HEADER_HEIGHT, LABEL_HEIGHT, MARKERS, MARKS, RELATION_STYLES, ROW_HEIGHT, SECTION_PADDING, toPath,
} from './layout';

const MARGIN = 20;
const LINE = '#64748b';
const BORDER = '#94a3b8';
const TEXT = '#0f172a';

const escapeXml = (text) => String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

const marker = (name) => {
  const { width, height, refX, refY, d, fill } = MARKERS[name];
  const color = { hollow: '#fff', solid: LINE, none: 'none' }[fill];
  return `<marker id="${name}" markerWidth="${width}" markerHeight="${height}" refX="${refX}" refY="${refY}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="${d}" fill="${color}" stroke="${LINE}" stroke-width="1.4"/></marker>`;
};

const text = (value, x, y, extra = '') => `<text x="${x}" y="${y}" fill="${TEXT}" ${extra}>${escapeXml(value)}</text>`;

const box = ({ id, x, y, width, height, badge, mark, fields, methods }, index) => {
  const style = MARKS[mark];
  let top = y + HEADER_HEIGHT;
  const clipped = (content) => `<g clip-path="url(#box${index})">${content}</g>`;
  const section = (rows) => {
    if (!rows.length) return '';
    const start = top;
    top += rows.length * ROW_HEIGHT + SECTION_PADDING;
    return `<line x1="${x}" y1="${start}" x2="${x + width}" y2="${start}" stroke="#cbd5e1"/>`
      + clipped(rows.map((row, i) => text(row, x + 11, start + 17 + i * ROW_HEIGHT)).join(''));
  };
  return `<clipPath id="box${index}"><rect x="${x}" y="${y}" width="${width - 6}" height="${height}"/></clipPath>`
    + `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="6" fill="${style?.fill ?? '#fff'}" stroke="${style?.color ?? BORDER}"/>`
    + clipped(text(`${style ? `${style.symbol} ` : ''}${badge}${id}`, x + width / 2, y + 21, 'text-anchor="middle" font-weight="700"'))
    + section(fields) + section(methods);
};

const relation = ({ type, points }) => {
  if (points.length < 2) return '';
  const { start, end, dashed } = RELATION_STYLES[type];
  return `<path d="${toPath(points)}" fill="none" stroke="${LINE}" stroke-width="1.2"`
    + `${dashed ? ' stroke-dasharray="6 4"' : ''}`
    + `${start ? ` marker-start="url(#${start})"` : ''}${end ? ` marker-end="url(#${end})"` : ''}/>`;
};

const label = ({ label: value, labelBox }) => (labelBox
  ? `<rect x="${labelBox.x}" y="${labelBox.y}" width="${labelBox.width}" height="${LABEL_HEIGHT}" rx="3" fill="#fff"/>`
    + text(value, labelBox.x + labelBox.width / 2, labelBox.y + 12, 'text-anchor="middle"')
  : '');

export const toSvg = ({ boxes, relations, width, height }) => {
  const fullWidth = Math.ceil(width) + MARGIN * 2;
  const fullHeight = Math.ceil(height) + MARGIN * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${fullWidth}" height="${fullHeight}" font-family="ui-monospace, Menlo, monospace" font-size="12">`
    + `<defs>${Object.keys(MARKERS).map(marker).join('')}</defs>`
    + `<rect width="100%" height="100%" fill="#fff"/>`
    + `<g transform="translate(${MARGIN} ${MARGIN})">`
    + relations.map(relation).join('') + boxes.map(box).join('') + relations.map(label).join('')
    + '</g></svg>';
  return { svg, width: fullWidth, height: fullHeight };
};
