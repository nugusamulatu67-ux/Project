import { UMLNodeType, RelationshipType, DiagramType, Point, Property, Operation, Annotation } from '@uml-platform/core';

export interface EditorElement {
  id: string;
  type: UMLNodeType;
  name: string;
  stereotype?: string;
  position: Point;
  size: { width: number; height: number };
  properties: Property[];
  operations: Operation[];
  annotations: Annotation[];
}

export interface EditorConnection {
  id: string;
  type: RelationshipType;
  source: string;
  target: string;
  sourcePort?: string;
  targetPort?: string;
  vertices: Point[];
  labels: ConnectionLabel[];
}

export interface ConnectionLabel {
  id: string;
  text: string;
  position: number; // 0-1 along the path
  angle: number;
}

export interface EditorState {
  elements: Map<string, EditorElement>;
  connections: Map<string, EditorConnection>;
  selectedIds: string[];
  zoom: number;
  pan: Point;
  gridSize: number;
  snapToGrid: boolean;
}

export interface PaletteItem {
  type: UMLNodeType | RelationshipType;
  label: string;
  icon: string;
  category: string;
}

export const PALETTE_ITEMS: Record<DiagramType, PaletteItem[]> = {
  CLASS: [
    { type: 'CLASS', label: 'Class', icon: 'class', category: 'Elements' },
    { type: 'INTERFACE', label: 'Interface', icon: 'interface', category: 'Elements' },
    { type: 'ABSTRACT_CLASS', label: 'Abstract Class', icon: 'abstract', category: 'Elements' },
    { type: 'ENUM', label: 'Enum', icon: 'enum', category: 'Elements' },
    { type: 'PACKAGE', label: 'Package', icon: 'package', category: 'Elements' },
    { type: 'NOTE', label: 'Note', icon: 'note', category: 'Elements' },
    { type: 'ASSOCIATION', label: 'Association', icon: 'association', category: 'Relationships' },
    { type: 'AGGREGATION', label: 'Aggregation', icon: 'aggregation', category: 'Relationships' },
    { type: 'COMPOSITION', label: 'Composition', icon: 'composition', category: 'Relationships' },
    { type: 'GENERALIZATION', label: 'Generalization', icon: 'generalization', category: 'Relationships' },
    { type: 'REALIZATION', label: 'Realization', icon: 'realization', category: 'Relationships' },
    { type: 'DEPENDENCY', label: 'Dependency', icon: 'dependency', category: 'Relationships' },
  ],
  SEQUENCE: [
    { type: 'LIFELINE', label: 'Lifeline', icon: 'lifeline', category: 'Elements' },
    { type: 'ACTOR', label: 'Actor', icon: 'actor', category: 'Elements' },
    { type: 'MESSAGE', label: 'Message', icon: 'message', category: 'Relationships' },
  ],
  STATE: [
    { type: 'STATE', label: 'State', icon: 'state', category: 'Elements' },
    { type: 'INITIAL_STATE', label: 'Initial State', icon: 'initial', category: 'Elements' },
    { type: 'FINAL_STATE', label: 'Final State', icon: 'final', category: 'Elements' },
    { type: 'TRANSITION', label: 'Transition', icon: 'transition', category: 'Relationships' },
  ],
  ACTIVITY: [
    { type: 'ACTION', label: 'Action', icon: 'action', category: 'Elements' },
    { type: 'DECISION', label: 'Decision', icon: 'decision', category: 'Elements' },
    { type: 'MERGE', label: 'Merge', icon: 'merge', category: 'Elements' },
    { type: 'CONTROL_FLOW', label: 'Control Flow', icon: 'controlFlow', category: 'Relationships' },
    { type: 'OBJECT_FLOW', label: 'Object Flow', icon: 'objectFlow', category: 'Relationships' },
  ],
  USE_CASE: [
    { type: 'ACTOR', label: 'Actor', icon: 'actor', category: 'Elements' },
    { type: 'NOTE', label: 'Use Case', icon: 'usecase', category: 'Elements' },
    { type: 'ASSOCIATION', label: 'Association', icon: 'association', category: 'Relationships' },
  ],
  COMPONENT: [
    { type: 'PACKAGE', label: 'Component', icon: 'component', category: 'Elements' },
    { type: 'DEPENDENCY', label: 'Dependency', icon: 'dependency', category: 'Relationships' },
  ],
  DEPLOYMENT: [
    { type: 'PACKAGE', label: 'Node', icon: 'node', category: 'Elements' },
    { type: 'ASSOCIATION', label: 'Association', icon: 'association', category: 'Relationships' },
  ],
  OBJECT: [
    { type: 'NOTE', label: 'Object', icon: 'object', category: 'Elements' },
    { type: 'ASSOCIATION', label: 'Link', icon: 'link', category: 'Relationships' },
  ],
  PACKAGE: [
    { type: 'PACKAGE', label: 'Package', icon: 'package', category: 'Elements' },
    { type: 'DEPENDENCY', label: 'Dependency', icon: 'dependency', category: 'Relationships' },
  ],
  PROFILE: [],
  TIMING: [],
  INTERACTION_OVERVIEW: [],
  COMPOSITE_STRUCTURE: [],
};

export function getPaletteForDiagramType(diagramType: DiagramType): PaletteItem[] {
  return PALETTE_ITEMS[diagramType] || [];
}