import { UMLModel, UMLNode, DiagramType } from '@uml-platform/core';
import { EditorState, EditorElement, EditorConnection } from './types';

export function modelToEditorState(model: UMLModel, _diagramType: DiagramType): Partial<EditorState> {
  const elements = new Map<string, EditorElement>();
  let index = 0;
  for (const node of model.elements.values()) {
    const col = index % 3;
    const row = Math.floor(index / 3);
    elements.set(node.id, {
      id: node.id,
      type: node.type,
      name: node.name,
      stereotype: node.stereotype,
      position: node.position ?? { x: 40 + col * 240, y: 40 + row * 180 },
      size: node.bounds ? { width: node.bounds.width, height: node.bounds.height } : { width: 180, height: 100 },
      properties: [...node.properties.values()],
      operations: node.operations ?? [],
      annotations: node.annotations ?? [],
    });
    index++;
  }

  const connections = new Map<string, EditorConnection>();
  for (const rel of model.relationships) {
    connections.set(rel.id, {
      id: rel.id,
      type: rel.type,
      source: rel.source,
      target: rel.target,
      vertices: rel.waypoints ?? [],
      labels: rel.name ? [{ id: `${rel.id}_label`, text: rel.name, position: 0.5, angle: 0 }] : [],
    });
  }

  return { elements, connections, selectedIds: [] };
}

export function editorStateToModel(
  state: EditorState,
  meta: { name: string; version?: string; diagramType?: DiagramType },
): UMLModel {
  const elements = new Map<string, UMLNode>();
  for (const el of state.elements.values()) {
    elements.set(el.id, {
      id: el.id,
      type: el.type,
      name: el.name || el.type,
      stereotype: el.stereotype,
      properties: new Map(el.properties.map(p => [p.name, p])),
      operations: el.operations ?? [],
      annotations: el.annotations ?? [],
      position: el.position,
      bounds: { x: el.position.x, y: el.position.y, width: el.size.width, height: el.size.height },
    });
  }

  const relationships = [...state.connections.values()]
    .filter(c => elements.has(c.source) && elements.has(c.target))
    .map(c => ({
      id: c.id,
      type: c.type,
      source: c.source,
      target: c.target,
      name: c.labels[0]?.text,
      properties: new Map<string, never>(),
      waypoints: c.vertices,
    }));

  const now = new Date();
  const model: UMLModel = {
    metadata: { name: meta.name, version: meta.version ?? '1.0.0', createdAt: now, updatedAt: now },
    elements,
    relationships,
    diagrams: new Map(),
  };

  if (meta.diagramType) {
    model.diagrams.set('main', {
      id: 'main',
      name: meta.name,
      type: meta.diagramType,
      elements: [...elements.keys()],
      relationships: relationships.map(r => r.id),
    });
  }

  return model;
}
