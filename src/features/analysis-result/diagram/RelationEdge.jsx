import { memo } from 'react';
import { BaseEdge, EdgeLabelRenderer } from '@xyflow/react';
import { MARKERS, RELATION_STYLES, toPath } from './layout';

const TONES = { normal: 'var(--diagram-line)', active: 'var(--app-primary)' };

export const EdgeMarkers = ({ prefix }) => (
  <svg width="0" height="0" style={{ position: 'absolute' }}>
    <defs>
      {Object.entries(TONES).flatMap(([tone, color]) => Object.entries(MARKERS).map(([name, m]) => (
        <marker key={`${name}-${tone}`} id={`${prefix}-${name}-${tone}`} markerWidth={m.width} markerHeight={m.height} refX={m.refX} refY={m.refY} markerUnits="userSpaceOnUse" orient="auto-start-reverse">
          <path d={m.d} strokeWidth="1.4" style={{ stroke: color, fill: { hollow: 'var(--panel-bg)', solid: color, none: 'none' }[m.fill] }} />
        </marker>
      )))}
    </defs>
  </svg>
);

const RelationEdge = ({ id, data }) => {
  const { points, type, label, labelBox, prefix, active, faded } = data;
  if (points.length < 2) return null;
  const tone = active ? 'active' : 'normal';
  const { start, end, dashed } = RELATION_STYLES[type];
  return (
    <>
      <BaseEdge
        id={id}
        path={toPath(points)}
        markerStart={start ? `url(#${prefix}-${start}-${tone})` : undefined}
        markerEnd={end ? `url(#${prefix}-${end}-${tone})` : undefined}
        style={{
          stroke: TONES[tone],
          strokeWidth: active ? 2.2 : 1.2,
          strokeDasharray: dashed ? '6 4' : undefined,
          opacity: faded ? 0.15 : 1,
        }}
      />
      {labelBox && (
        <EdgeLabelRenderer>
          <span className="edge-label" style={{ transform: `translate(${labelBox.x}px, ${labelBox.y}px)`, width: labelBox.width, opacity: faded ? 0.15 : 1 }}>
            {label}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  );
};

export default memo(RelationEdge);
