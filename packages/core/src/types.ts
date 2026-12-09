export type Language =
  | 'TYPESCRIPT'
  | 'JAVASCRIPT'
  | 'PYTHON'
  | 'JAVA'
  | 'CSHARP'
  | 'GO'
  | 'RUST'
  | 'CPP'
  | 'PHP'
  | 'RUBY'
  | 'SWIFT'
  | 'KOTLIN'
  | 'SCALA'
  | 'DART';

export const Language = {
  TYPESCRIPT: 'TYPESCRIPT' as Language,
  JAVASCRIPT: 'JAVASCRIPT' as Language,
  PYTHON: 'PYTHON' as Language,
  JAVA: 'JAVA' as Language,
  CSHARP: 'CSHARP' as Language,
  GO: 'GO' as Language,
  RUST: 'RUST' as Language,
  CPP: 'CPP' as Language,
  PHP: 'PHP' as Language,
  RUBY: 'RUBY' as Language,
  SWIFT: 'SWIFT' as Language,
  KOTLIN: 'KOTLIN' as Language,
  SCALA: 'SCALA' as Language,
  DART: 'DART' as Language,
} as const;

export type DiagramType =
  | 'CLASS'
  | 'SEQUENCE'
  | 'STATE'
  | 'ACTIVITY'
  | 'USE_CASE'
  | 'COMPONENT'
  | 'DEPLOYMENT'
  | 'OBJECT'
  | 'PACKAGE'
  | 'PROFILE'
  | 'TIMING'
  | 'INTERACTION_OVERVIEW'
  | 'COMPOSITE_STRUCTURE';

export const DiagramType = {
  CLASS: 'CLASS' as DiagramType,
  SEQUENCE: 'SEQUENCE' as DiagramType,
  STATE: 'STATE' as DiagramType,
  ACTIVITY: 'ACTIVITY' as DiagramType,
  USE_CASE: 'USE_CASE' as DiagramType,
  COMPONENT: 'COMPONENT' as DiagramType,
  DEPLOYMENT: 'DEPLOYMENT' as DiagramType,
  OBJECT: 'OBJECT' as DiagramType,
  PACKAGE: 'PACKAGE' as DiagramType,
  PROFILE: 'PROFILE' as DiagramType,
  TIMING: 'TIMING' as DiagramType,
  INTERACTION_OVERVIEW: 'INTERACTION_OVERVIEW' as DiagramType,
  COMPOSITE_STRUCTURE: 'COMPOSITE_STRUCTURE' as DiagramType,
} as const;

export type DiagramFormat = 'MERMAID' | 'PLANTUML' | 'XMI' | 'JSON';

export const DiagramFormat = {
  MERMAID: 'MERMAID' as DiagramFormat,
  PLANTUML: 'PLANTUML' as DiagramFormat,
  XMI: 'XMI' as DiagramFormat,
  JSON: 'JSON' as DiagramFormat,
} as const;

export type JobType = 'FORWARD' | 'REVERSE';

export const JobType = {
  FORWARD: 'FORWARD' as JobType,
  REVERSE: 'REVERSE' as JobType,
} as const;

export type JobStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export const JobStatus = {
  PENDING: 'PENDING' as JobStatus,
  RUNNING: 'RUNNING' as JobStatus,
  COMPLETED: 'COMPLETED' as JobStatus,
  FAILED: 'FAILED' as JobStatus,
} as const;

export type Visibility = 'PUBLIC' | 'PRIVATE' | 'PROTECTED' | 'PACKAGE';

export const Visibility = {
  PUBLIC: 'PUBLIC' as Visibility,
  PRIVATE: 'PRIVATE' as Visibility,
  PROTECTED: 'PROTECTED' as Visibility,
  PACKAGE: 'PACKAGE' as Visibility,
} as const;

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Property {
  name: string;
  type: string;
  visibility: Visibility;
  isStatic: boolean;
  isReadOnly: boolean;
  defaultValue?: string;
  description?: string;
}

export interface Operation {
  name: string;
  returnType: string;
  visibility: Visibility;
  isStatic: boolean;
  isAbstract: boolean;
  parameters: Parameter[];
  description?: string;
}

export interface Parameter {
  name: string;
  type: string;
  defaultValue?: string;
  direction: 'IN' | 'OUT' | 'INOUT';
}

export interface Annotation {
  name: string;
  values: Record<string, string>;
}

export interface Multiplicity {
  lower: number;
  upper: number | '*';
}

export type UMLNodeType =
  | 'CLASS'
  | 'INTERFACE'
  | 'ABSTRACT_CLASS'
  | 'ENUM'
  | 'DATA_TYPE'
  | 'PRIMITIVE_TYPE'
  | 'PACKAGE'
  | 'NOTE'
  | 'LIFELINE'
  | 'ACTOR'
  | 'STATE'
  | 'INITIAL_STATE'
  | 'FINAL_STATE'
  | 'CHOICE'
  | 'JUNCTION'
  | 'FORK'
  | 'JOIN'
  | 'ACTION'
  | 'DECISION'
  | 'MERGE'
  | 'PARTITION';

export type RelationshipType =
  | 'ASSOCIATION'
  | 'AGGREGATION'
  | 'COMPOSITION'
  | 'GENERALIZATION'
  | 'REALIZATION'
  | 'DEPENDENCY'
  | 'MESSAGE'
  | 'TRANSITION'
  | 'CONTROL_FLOW'
  | 'OBJECT_FLOW';

export const RelationshipType = {
  ASSOCIATION: 'ASSOCIATION' as RelationshipType,
  AGGREGATION: 'AGGREGATION' as RelationshipType,
  COMPOSITION: 'COMPOSITION' as RelationshipType,
  GENERALIZATION: 'GENERALIZATION' as RelationshipType,
  REALIZATION: 'REALIZATION' as RelationshipType,
  DEPENDENCY: 'DEPENDENCY' as RelationshipType,
  MESSAGE: 'MESSAGE' as RelationshipType,
  TRANSITION: 'TRANSITION' as RelationshipType,
  CONTROL_FLOW: 'CONTROL_FLOW' as RelationshipType,
  OBJECT_FLOW: 'OBJECT_FLOW' as RelationshipType,
} as const;

export interface ModelMetadata {
  name: string;
  version: string;
  createdAt: Date;
  updatedAt: Date;
  author?: string;
  description?: string;
}

export interface DiagramView {
  id: string;
  name: string;
  type: DiagramType;
  elements: string[];
  relationships: string[];
  layout?: Record<string, Point>;
}

export interface UMLNode {
  id: string;
  type: UMLNodeType;
  name: string;
  stereotype?: string;
  visibility?: Visibility;
  properties: Map<string, Property>;
  operations: Operation[];
  annotations: Annotation[];
  position?: Point;
  bounds?: Bounds;
}

export interface UMLRelationship {
  id: string;
  type: RelationshipType;
  source: string;
  target: string;
  name?: string;
  multiplicity?: Multiplicity;
  properties: Map<string, Property>;
  waypoints?: Point[];
}

export interface UMLModel {
  metadata: ModelMetadata;
  elements: Map<string, UMLNode>;
  relationships: UMLRelationship[];
  diagrams: Map<string, DiagramView>;
}

export interface GenerationConfig {
  language: Language;
  framework?: string;
  orm?: string;
  validation?: string;
  testFramework?: string;
  outputPath: string;
  options: Record<string, unknown>;
}

export interface GenerationResult {
  files: GeneratedFile[];
  warnings: GenerationWarning[];
  errors: GenerationError[];
}

export interface GeneratedFile {
  path: string;
  content: string;
  language: Language;
}

export interface GenerationWarning {
  message: string;
  elementId?: string;
  code: string;
}

export interface GenerationError {
  message: string;
  elementId?: string;
  code: string;
  severity: 'ERROR' | 'WARNING';
}

export interface ParseResult {
  model: UMLModel;
  errors: ParseError[];
  warnings: ParseWarning[];
}

export interface ParseError {
  message: string;
  location?: {
    file: string;
    line: number;
    column: number;
  };
  code: string;
}

export interface ParseWarning {
  message: string;
  location?: {
    file: string;
    line: number;
    column: number;
  };
  code: string;
}

export interface ParserOptions {
  diagramType?: DiagramType;
  strictMode?: boolean;
  includePosition?: boolean;
}