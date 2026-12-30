import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Background, Controls, MiniMap, Panel, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './diagram.css';
import ClassNode from './ClassNode';
import RelationEdge, { EdgeMarkers } from './RelationEdge';
import { layoutDiagram } from './layout';
import { getElk } from './elk';

const nodeTypes = { classBox: ClassNode };
const edgeTypes = { relation: RelationEdge };

const FOCUS_ZOOM = 1.2;

/** 전체가 보이는 화면 위치. 작은 다이어그램은 지나치게 키우지 않는다. */
const toFitViewport = (layout, { width, height }) => {
  const zoom = Math.min(FOCUS_ZOOM, (width * 0.95) / layout.width, (height * 0.95) / layout.height);
  return { x: (width - layout.width * zoom) / 2, y: (height - layout.height * zoom) / 2, zoom };
};

const Canvas = ({ classes, marks, emptyMessage, layoutDir, selectedClassName, onSelectClass, size }) => {
  const prefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const { setViewport, setCenter } = useReactFlow();
  const hasSize = size.width > 0 && size.height > 0;
  const [layout, setLayout] = useState(null);
  const [error, setError] = useState('');
  const [showMap, setShowMap] = useState(true);
  const shownRef = useRef('');
  const pendingFitRef = useRef(false);
  const clickedRef = useRef(null);

  useEffect(() => {
    let active = true;
    layoutDiagram(classes, layoutDir, getElk(), marks)
      .then((result) => {
        if (!active) return;
        // 클래스 구성이나 방향이 바뀔 때만 다시 맞춘다. 내용 편집에는 확대 상태를 유지한다.
        const shown = `${layoutDir}|${result.boxes.map((b) => b.id).join('|')}`;
        if (shown !== shownRef.current) pendingFitRef.current = true;
        shownRef.current = shown;
        setError('');
        setLayout(result);
      })
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [classes, marks, layoutDir]);

  // 좌표는 배치 결과에 모두 있으므로, 상자가 그려지기를 기다리지 않고 화면 위치를 계산한다.
  const focusClass = useCallback((name) => {
    const box = layout?.boxes.find((b) => b.id === name);
    if (box) setCenter(box.x + box.width / 2, box.y + box.height / 2, { zoom: FOCUS_ZOOM, duration: 400 });
  }, [layout, setCenter]);

  // 패널이 화면에 보여 크기가 생긴 뒤에 맞춘다.
  useEffect(() => {
    if (!layout || !hasSize || !pendingFitRef.current) return;
    pendingFitRef.current = false;
    if (layout.boxes.some((b) => b.id === selectedClassName)) focusClass(selectedClassName);
    else setViewport(toFitViewport(layout, size));
  }, [layout, hasSize, size, selectedClassName, setViewport, focusClass]);

  // 다른 패널에서 고른 클래스로 이동한다. 다이어그램에서 직접 누른 경우에는 화면을 움직이지 않는다.
  const shownSelectionRef = useRef(selectedClassName);
  useEffect(() => {
    if (shownSelectionRef.current === selectedClassName) return;
    shownSelectionRef.current = selectedClassName;
    const clicked = clickedRef.current === selectedClassName;
    clickedRef.current = null;
    if (!clicked && selectedClassName && !pendingFitRef.current) focusClass(selectedClassName);
  }, [selectedClassName, focusClass]);

  const { nodes, edges } = useMemo(() => {
    if (!layout) return { nodes: [], edges: [] };
    const focused = layout.boxes.some((b) => b.id === selectedClassName);
    const near = new Set([selectedClassName]);
    layout.relations.forEach((r) => {
      if (r.source === selectedClassName) near.add(r.target);
      if (r.target === selectedClassName) near.add(r.source);
    });
    return {
      nodes: layout.boxes.map((box) => ({
        id: box.id,
        type: 'classBox',
        position: { x: box.x, y: box.y },
        width: box.width,
        height: box.height,
        data: box,
        selected: box.id === selectedClassName,
        style: { opacity: focused && !near.has(box.id) ? 0.3 : 1 },
      })),
      edges: layout.relations.map((r) => {
        const active = r.source === selectedClassName || r.target === selectedClassName;
        return {
          id: r.id,
          source: r.source,
          target: r.target,
          type: 'relation',
          zIndex: active ? 1 : 0,
          data: { ...r, prefix, active, faded: focused && !active },
        };
      }),
    };
  }, [layout, selectedClassName, prefix]);

  const handleNodeClick = (_, node) => {
    if (node.data.isExternal || node.id === selectedClassName) return;
    clickedRef.current = node.id;
    onSelectClass(node.id);
  };

  return (
    <>
      <EdgeMarkers prefix={prefix} />
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodeClick={handleNodeClick}
        onPaneClick={() => selectedClassName && onSelectClass(null)}
        nodesDraggable={false}
        nodesConnectable={false}
        deleteKeyCode={null}
        onlyRenderVisibleElements
        minZoom={0.05}
        maxZoom={4}
      >
        <Background />
        <Controls showInteractive={false} fitViewOptions={{ maxZoom: FOCUS_ZOOM }} />
        {showMap && <MiniMap pannable zoomable />}
        <Panel position="bottom-right" className={`diagram-map-toggle${showMap ? ' open' : ''}`}>
          <button onClick={() => setShowMap(!showMap)} title={showMap ? '미니맵 접기' : '미니맵 펼치기'} aria-label={showMap ? '미니맵 접기' : '미니맵 펼치기'} aria-expanded={showMap}>
            {showMap ? '↘' : '↖'}
          </button>
        </Panel>
      </ReactFlow>
      {(error || (!layout && classes.length > 0) || classes.length === 0) && (
        <div className="diagram-message">
          {error ? `다이어그램 배치 실패: ${error}` : classes.length === 0 ? emptyMessage ?? '표시할 클래스가 없습니다.' : '다이어그램 생성 중...'}
        </div>
      )}
    </>
  );
};

/** 숨은 탭에서는 크기가 0 이므로, 크기를 지켜본다. */
const useSize = () => {
  const ref = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
};

const DiagramCanvas = (props) => {
  const [ref, size] = useSize();
  return (
    <div ref={ref} className="class-diagram">
      <ReactFlowProvider>
        <Canvas {...props} size={size} />
      </ReactFlowProvider>
    </div>
  );
};

export default DiagramCanvas;
