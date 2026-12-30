import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { MARKS } from './layout';

const Rows = ({ rows }) => rows.length > 0 && (
  <ul>
    {rows.map((row, i) => <li key={i} title={row}>{row}</li>)}
  </ul>
);

const ClassNode = ({ data, selected }) => (
  <div className={`class-box${data.isExternal ? ' external' : ''}${selected ? ' selected' : ''}${data.mark ? ` ${data.mark}` : ''}`}>
    <Handle type="target" position={Position.Top} />
    <header title={data.id}>
      {data.mark && <b>{MARKS[data.mark].symbol} </b>}
      {data.badge && <em>{data.badge}</em>}
      {data.id}
    </header>
    <Rows rows={data.fields} />
    <Rows rows={data.methods} />
    <Handle type="source" position={Position.Bottom} />
  </div>
);

export default memo(ClassNode);
