import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import { layoutDiagram, toDiagramModel } from '../src/features/analysis-result/diagram/layout';
import { toSvg } from '../src/features/analysis-result/diagram/diagramSvg';

const make = (name, extra = {}) => ({
  name, type: 'class', parents: [], implements: [], associations: [], fields: [], methods: [], ...extra,
});

const classes = [
  make('Repo', { type: 'interface', methods: [{ name: 'find', type: 'List<Order>', visibility: 'public' }] }),
  make('Order', { parents: ['External'], fields: ['id'] }),
  make('SqlRepo', { implements: ['Repo'], associations: [{ target: 'Order', label: 'cache', relationType: 'composition' }] }),
  make('Service', { associations: [{ target: 'Repo', label: 'repo', relationType: 'association' }] }),
];

/** 상자 안쪽을 지나는 가로·세로 선분이 있는지 본다. */
const crosses = (a, b, box) => Math.max(a.x, b.x) > box.x + 1 && Math.min(a.x, b.x) < box.x + box.width - 1
  && Math.max(a.y, b.y) > box.y + 1 && Math.min(a.y, b.y) < box.y + box.height - 1;

describe('toDiagramModel', () => {
  const { boxes, relations } = toDiagramModel(classes);

  it('분석 대상에 없는 상위 타입도 상자로 만든다', () => {
    expect(boxes.filter((b) => b.isExternal).map((b) => b.id)).toEqual(['External']);
  });

  it('부모와 소유자를 source 로 둔다', () => {
    expect(relations.map((r) => `${r.source} ${r.type} ${r.target}`)).toEqual([
      'External inheritance Order',
      'Repo implementation SqlRepo',
      'SqlRepo composition Order',
      'Service association Repo',
    ]);
  });

  it('문자열 멤버도 읽는다', () => {
    expect(boxes.find((b) => b.id === 'Order').fields).toEqual(['+id']);
  });
});

describe('layoutDiagram', () => {
  const elk = new ELK();

  it.each(['TB', 'LR', 'BT', 'RL'])('%s: 선이 다른 상자를 가로지르지 않는다', async (direction) => {
    const { boxes, relations } = await layoutDiagram(classes, direction, elk);
    for (const { source, target, points } of relations) {
      expect(points.length).toBeGreaterThan(1);
      const others = boxes.filter((b) => b.id !== source && b.id !== target);
      expect(others.filter((box) => points.some((p, i) => i > 0 && crosses(points[i - 1], p, box)))).toEqual([]);
    }
  });

  it('방향에 따라 부모의 위치가 달라진다', async () => {
    const position = async (direction) => {
      const { boxes } = await layoutDiagram(classes, direction, elk);
      return Object.fromEntries(boxes.map((b) => [b.id, b]));
    };
    const down = await position('TB');
    const right = await position('LR');
    expect(down.Repo.y).toBeLessThan(down.SqlRepo.y);
    expect(right.Repo.x).toBeLessThan(right.SqlRepo.x);
  });

  it('PNG 용 SVG 는 특수 문자를 이스케이프한다', async () => {
    const { svg, width, height } = toSvg(await layoutDiagram(classes, 'TB', elk));
    expect(svg).toContain('List&#60;Order&#62;');
    expect(svg).not.toContain('<Order>');
    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
  });
});
