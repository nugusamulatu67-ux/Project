import { useRef, useEffect, useState, useCallback } from 'react';
import { DiagramType, Point } from '@uml-platform/core';
import { EditorElement, EditorConnection, EditorState, PaletteItem, getPaletteForDiagramType } from '../types';

interface UMLEditorProps {
  diagramType: DiagramType;
  initialState?: Partial<EditorState>;
  onChange?: (state: EditorState) => void;
  readOnly?: boolean;
}

export function UMLEditor({ diagramType, initialState, onChange, readOnly = false }: UMLEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<any>(null);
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

  // Initialize JointJS paper
  useEffect(() => {
    if (!containerRef.current) return;

    // Dynamic import for JointJS (heavy library)
    import('jointjs').then(({ dia, shapes }) => {
      const graph = new dia.Graph();
      const paper = new dia.Paper({
        el: containerRef.current!,
        model: graph,
        width: '100%',
        height: '100%',
        gridSize: state.gridSize,
        drawGrid: { name: 'mesh', args: { color: '#e2e8f0' } },
        background: { color: '#f8fafc' },
        interactive: !readOnly,
        cellViewNamespace: shapes,
      });

      paperRef.current = { graph, paper };

      // Handle selection
      paper.on('cell:pointerdown', (cellView: any) => {
        if (readOnly) return;
        const id = cellView.model.id;
        setState((prev: EditorState) => ({
          ...prev,
          selectedIds: prev.selectedIds.includes(id)
            ? prev.selectedIds.filter((s: string) => s !== id)
            : [...prev.selectedIds, id],
        }));
      });

      // Handle blank area click to deselect
      paper.on('blank:pointerdown', () => {
        if (readOnly) return;
        setState((prev: EditorState) => ({ ...prev, selectedIds: [] }));
      });

      // Handle element move
      paper.on('cell:change:position', () => {
        if (readOnly) return;
        updateStateFromGraph(graph);
      });

      // Handle connection
      paper.on('link:change:source', () => {
        if (readOnly) return;
        updateStateFromGraph(graph);
      });

      paper.on('link:change:target', () => {
        if (readOnly) return;
        updateStateFromGraph(graph);
      });

      // Initial state sync
      updateStateFromGraph(graph);
    });

    return () => {
      if (paperRef.current) {
        paperRef.current.paper.remove();
        paperRef.current = null;
      }
    };
  }, [diagramType, readOnly, state.gridSize]);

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
        const newState = { ...prev, elements, connections };
        onChange?.(newState);
        return newState;
      });
    }, [onChange]);

  const addElement = useCallback((type: PaletteItem['type'], position: Point) => {
    if (readOnly || !paperRef.current) return;

    const { graph } = paperRef.current;
    const { shapes } = require('jointjs');

    let element: any;
    const elementType = type as string;

    // Create element based on type
    switch (elementType) {
      case 'CLASS':
        element = new shapes.standard.Rectangle({
          position: { x: position.x, y: position.y },
          size: { width: 180, height: 100 },
          attrs: {
            body: { fill: '#ffffff', stroke: '#3b82f6', strokeWidth: 2 },
            label: { text: 'NewClass', fill: '#1e293b', fontSize: 14, fontWeight: 'bold' },
          },
        });
        element.set('elementType', 'CLASS');
        break;
      case 'INTERFACE':
        element = new shapes.standard.Rectangle({
          position: { x: position.x, y: position.y },
          size: { width: 180, height: 80 },
          attrs: {
            body: { fill: '#ffffff', stroke: '#10b981', strokeWidth: 2, strokeDasharray: '5,5' },
            label: { text: '<<Interface>>\nNewInterface', fill: '#1e293b', fontSize: 12 },
          },
        });
        element.set('elementType', 'INTERFACE');
        break;
      default:
        element = new shapes.standard.Rectangle({
          position: { x: position.x, y: position.y },
          size: { width: 120, height: 60 },
          attrs: {
            body: { fill: '#ffffff', stroke: '#64748b', strokeWidth: 2 },
            label: { text: elementType, fill: '#1e293b', fontSize: 12 },
          },
        });
        element.set('elementType', elementType);
    }

    graph.addCell(element);
    return element.id;
  }, [readOnly]);

  // const addConnection = useCallback((sourceId: string, targetId: string, type: PaletteItem['type']) => {
  //   if (readOnly || !paperRef.current) return;
  //
  //   const { graph } = paperRef.current;
  //   const { shapes } = require('jointjs');
  //
  //   const link = new shapes.standard.Link({
  //     source: { id: sourceId },
  //     target: { id: targetId },
  //     attrs: {
  //       line: { stroke: '#64748b', strokeWidth: 2 },
  //     },
  //   });
  //   link.set('connectionType', type);
  //
  //   graph.addCell(link);
  //   return link.id;
  // }, [readOnly]);

  // Render palette sidebar
  const categories = [...new Set(palette.map((item: PaletteItem) => item.category))];

  return (
    <div className="flex h-full bg-gray-50" ref={containerRef}>
      {!readOnly && (
        <aside className="w-64 bg-white border-r border-gray-200 p-4 overflow-y-auto">
          <h3 className="font-semibold text-gray-900 mb-4">Palette</h3>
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
                      className="w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 rounded transition-colors"
                      onClick={() => addElement(item.type, { x: 100, y: 100 })}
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