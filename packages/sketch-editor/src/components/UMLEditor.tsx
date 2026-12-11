import { useRef, useEffect, useState, useCallback } from 'react';
import { DiagramType, Point, RelationshipType } from '@uml-platform/core';
import { EditorElement, EditorConnection, EditorState, PaletteItem, getPaletteForDiagramType } from '../types';

interface UMLEditorProps {
  diagramType: DiagramType;
  initialState?: Partial<EditorState>;
  onChange?: (state: EditorState) => void;
  readOnly?: boolean;
}

const RELATIONSHIP_TYPES: string[] = [
  'ASSOCIATION', 'AGGREGATION', 'COMPOSITION', 'GENERALIZATION', 'REALIZATION',
  'DEPENDENCY', 'MESSAGE', 'TRANSITION', 'CONTROL_FLOW', 'OBJECT_FLOW',
];

export function UMLEditor({ diagramType, initialState, onChange, readOnly = false }: UMLEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<any>(null);
  const shapesRef = useRef<any>(null);
  const pendingRef = useRef<{ type: RelationshipType; sourceId?: string } | null>(null);
  const [pending, setPending] = useState<{ type: RelationshipType; sourceId?: string } | null>(null);
  const [state, setState] = useState<EditorState>({
    elements: new Map(),
    connections: new Map(),
    selectedIds: [],
    zoom: 1,
    pan: { x: 0, y: 0 },
    gridSize: 20,
    snapToGrid: true,
    ...initialState,
  });
  const [palette] = useState(() => getPaletteForDiagramType(diagramType));

  const setPendingBoth = useCallback((value: { type: RelationshipType; sourceId?: string } | null) => {
    pendingRef.current = value;
    setPending(value);
  }, []);

  const updateStateFromGraph = useCallback((graph: any) => {
    const elements = new Map<string, EditorElement>();
    const connections = new Map<string, EditorConnection>();

    graph.getElements().forEach((cell: any) => {
      const position = cell.position();
      const size = cell.size();
      elements.set(cell.id, {
        id: cell.id,
        type: cell.get('elementType') as any,
        name: cell.attr('label/text') || '',
        position: { x: position.x, y: position.y },
        size: { width: size.width, height: size.height },
        properties: [],
        operations: [],
        annotations: [],
      });
    });

    graph.getLinks().forEach((link: any) => {
      const vertices = link.get('vertices') || [];
      connections.set(link.id, {
        id: link.id,
        type: link.get('connectionType') as any,
        source: link.get('source').id,
        target: link.get('target').id,
        vertices: vertices.map((v: any) => ({ x: v.x, y: v.y })),
        labels: [],
      });
    });

    setState((prev: EditorState) => {
      // Preserve member data (properties/operations) that only lives in React state, not on the JointJS cell
      for (const el of elements.values()) {
        const previous = prev.elements.get(el.id);
        if (previous) {
          el.properties = previous.properties;
          el.operations = previous.operations;
          el.annotations = previous.annotations;
          el.stereotype = previous.stereotype;
        }
      }
      const newState = { ...prev, elements, connections };
      onChange?.(newState);
      return newState;
    });
  }, [onChange]);

  const createElementCell = useCallback((type: string, position: Point, name?: string, size?: { width: number; height: number }) => {
    const shapes = shapesRef.current;
    if (!shapes) return null;
    let element: any;
    switch (type) {
      case 'INTERFACE':
        element = new shapes.standard.Rectangle({
          position: { x: position.x, y: position.y },
          size: size ?? { width: 180, height: 80 },
          attrs: {
            body: { fill: '#ffffff', stroke: '#10b981', strokeWidth: 2, strokeDasharray: '5,5' },
            label: { text: name ?? 'NewInterface', fill: '#1e293b', fontSize: 12 },
          },
        });
        break;
      case 'CLASS':
        element = new shapes.standard.Rectangle({
          position: { x: position.x, y: position.y },
          size: size ?? { width: 180, height: 100 },
          attrs: {
            body: { fill: '#ffffff', stroke: '#3b82f6', strokeWidth: 2 },
            label: { text: name ?? 'NewClass', fill: '#1e293b', fontSize: 14, fontWeight: 'bold' },
          },
        });
        break;
      default:
        element = new shapes.standard.Rectangle({
          position: { x: position.x, y: position.y },
          size: size ?? { width: 140, height: 70 },
          attrs: {
            body: { fill: '#ffffff', stroke: '#64748b', strokeWidth: 2 },
            label: { text: name ?? type, fill: '#1e293b', fontSize: 12 },
          },
        });
    }
    element.set('elementType', type);
    return element;
  }, []);

  const createLinkCell = useCallback((type: RelationshipType, sourceId: string, targetId: string) => {
    const shapes = shapesRef.current;
    if (!shapes) return null;
    const link = new shapes.standard.Link({
      source: { id: sourceId },
      target: { id: targetId },
      attrs: { line: { stroke: '#64748b', strokeWidth: 2 } },
    });
    link.set('connectionType', type);
    return link;
  }, []);

  // Initialize JointJS paper (canvas only)
  useEffect(() => {
    if (!containerRef.current) return;
    let cancelled = false;

    import('jointjs').then(({ dia, shapes }) => {
      if (cancelled || !containerRef.current) return;
      shapesRef.current = shapes;

      const graph = new dia.Graph();
      const paper = new dia.Paper({
        el: containerRef.current,
        model: graph,
        width: '100%',
        height: '100%',
        gridSize: 20,
        drawGrid: { name: 'mesh', args: { color: '#e2e8f0' } },
        background: { color: '#f8fafc' },
        interactive: !readOnly,
        cellViewNamespace: shapes,
      });

      paperRef.current = { graph, paper };

      // Render initial elements/connections
      if (initialState?.elements) {
        for (const el of initialState.elements.values()) {
          const cell = createElementCell(el.type, el.position, el.name, el.size);
          if (cell) graph.addCell(cell);
        }
      }
      if (initialState?.connections) {
        for (const conn of initialState.connections.values()) {
          const link = createLinkCell(conn.type, conn.source, conn.target);
          if (link) {
            if (conn.vertices?.length) link.set('vertices', conn.vertices);
            graph.addCell(link);
          }
        }
      }

      paper.on('cell:pointerdown', (cellView: any) => {
        if (readOnly) return;
        const id = cellView.model.id;

        // Connection mode: first click picks the source, second click creates the link
        const pendingConn = pendingRef.current;
        if (pendingConn) {
          if (!pendingConn.sourceId) {
            setPendingBoth({ type: pendingConn.type, sourceId: id });
            return;
          }
          const link = createLinkCell(pendingConn.type, pendingConn.sourceId, id);
          if (link) graph.addCell(link);
          setPendingBoth(null);
          updateStateFromGraph(graph);
          return;
        }

        setState((prev: EditorState) => ({
          ...prev,
          selectedIds: prev.selectedIds.includes(id)
            ? prev.selectedIds.filter((s: string) => s !== id)
            : [...prev.selectedIds, id],
        }));
      });

      paper.on('blank:pointerdown', () => {
        if (readOnly) return;
        if (pendingRef.current) {
          setPendingBoth(null);
          return;
        }
        setState((prev: EditorState) => ({ ...prev, selectedIds: [] }));
      });

      paper.on('cell:change:position', () => {
        if (readOnly) return;
        updateStateFromGraph(graph);
      });

      paper.on('link:change:source', () => {
        if (readOnly) return;
        updateStateFromGraph(graph);
      });

      paper.on('link:change:target', () => {
        if (readOnly) return;
        updateStateFromGraph(graph);
      });

      paper.on('cell:remove', () => {
        if (readOnly) return;
        updateStateFromGraph(graph);
      });

      updateStateFromGraph(graph);
    });

    return () => {
      cancelled = true;
      if (paperRef.current) {
        paperRef.current.paper.remove();
        paperRef.current = null;
      }
    };
    // Initial state is intentionally only read on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diagramType, readOnly]);

  const addElement = useCallback((type: PaletteItem['type'], position: Point) => {
    if (readOnly || !paperRef.current) return;

    // Relationship palette items enter "connect mode" instead of creating a box
    if (RELATIONSHIP_TYPES.includes(type as string)) {
      setPendingBoth({ type: type as RelationshipType });
      return;
    }

    const cell = createElementCell(type as string, position);
    if (cell) {
      paperRef.current.graph.addCell(cell);
      updateStateFromGraph(paperRef.current.graph);
      return cell.id;
    }
    return undefined;
  }, [readOnly, createElementCell, setPendingBoth, updateStateFromGraph]);

  const deleteSelected = useCallback(() => {
    if (readOnly || !paperRef.current) return;
    const { graph } = paperRef.current;
    for (const id of state.selectedIds) {
      const cell = graph.getCell(id);
      if (cell) cell.remove();
    }
    setState((prev: EditorState) => ({ ...prev, selectedIds: [] }));
    updateStateFromGraph(graph);
  }, [readOnly, state.selectedIds, updateStateFromGraph]);

  const categories = [...new Set(palette.map((item: PaletteItem) => item.category))];

  return (
    <div className="flex h-full bg-gray-50">
      {!readOnly && (
        <aside className="w-64 bg-white border-r border-gray-200 p-4 overflow-y-auto shrink-0">
          <h3 className="font-semibold text-gray-900 mb-4">Palette</h3>
          {pending && (
            <div className="mb-4 p-2 text-xs bg-amber-50 border border-amber-200 rounded text-amber-800">
              {pending.sourceId ? 'Now click the target element.' : 'Click a source element to start the relationship.'}
              <button className="ml-2 underline" onClick={() => setPendingBoth(null)}>Cancel</button>
            </div>
          )}
          <button
            className="w-full mb-4 px-3 py-2 text-sm bg-red-50 text-red-700 hover:bg-red-100 rounded"
            onClick={deleteSelected}
            disabled={state.selectedIds.length === 0}
          >
            Delete selected ({state.selectedIds.length})
          </button>
          {categories.map((category: string) => (
            <div key={category} className="mb-4">
              <h4 className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">
                {category}
              </h4>
              <div className="space-y-1">
                {palette
                  .filter((item: PaletteItem) => item.category === category)
                  .map((item: PaletteItem) => (
                    <button
                      key={item.type}
                      className={`w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 rounded transition-colors ${pending?.type === item.type ? 'bg-blue-50 text-blue-700' : ''}`}
                      onClick={() => addElement(item.type, { x: 100 + Math.random() * 60, y: 100 + Math.random() * 60 })}
                    >
                      {item.label}
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </aside>
      )}
      <div className="flex-1 relative overflow-hidden">
        <div ref={containerRef} className="absolute inset-0" />
      </div>
    </div>
  );
}
