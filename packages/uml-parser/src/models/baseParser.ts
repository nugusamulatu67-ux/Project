import {
  UMLModel,
  UMLNode,
  UMLRelationship,
  ModelMetadata,
  DiagramView,
  Point,
  Bounds,
  Property,
  Operation,
  Parameter,
  Annotation,
  Multiplicity,
  UMLNodeType,
  RelationshipType,
  Visibility,
  DiagramType,
  ParseResult,
  ParseError,
  ParseWarning,
  ParserOptions,
} from '@uml-platform/core';

export interface ParsedElement extends UMLNode {
  rawData?: Record<string, unknown>;
}

export interface ParsedRelationship extends UMLRelationship {
  rawData?: Record<string, unknown>;
}

export abstract class BaseParser {
  protected errors: ParseError[] = [];
  protected warnings: ParseWarning[] = [];
  protected options: ParserOptions;

  constructor(options: ParserOptions = {}) {
    this.options = {
      strictMode: false,
      includePosition: true,
      ...options,
    };
  }

  abstract parse(content: string): Promise<ParseResult>;

  protected addError(message: string, location?: { line: number; column: number }, code = 'PARSE_ERROR') {
    this.errors.push({ message, location: location ? { file: '', line: location.line, column: location.column } : undefined, code });
  }

  protected addWarning(message: string, location?: { line: number; column: number }, code = 'PARSE_WARNING') {
    this.warnings.push({ message, location: location ? { file: '', line: location.line, column: location.column } : undefined, code });
  }

  protected createMetadata(name: string, description?: string): ModelMetadata {
    return {
      name,
      version: '1.0.0',
      createdAt: new Date(),
      updatedAt: new Date(),
      description,
    };
  }

  protected createNode(
    id: string,
    type: UMLNodeType,
    name: string,
    options: {
      stereotype?: string;
      visibility?: Visibility;
      properties?: Property[];
      operations?: Operation[];
      annotations?: Annotation[];
      position?: Point;
      bounds?: Bounds;
      rawData?: Record<string, unknown>;
    } = {}
  ): ParsedElement {
    return {
      id,
      type,
      name,
      stereotype: options.stereotype,
      visibility: options.visibility,
      properties: new Map(options.properties?.map(p => [p.name, p]) || []),
      operations: options.operations || [],
      annotations: options.annotations || [],
      position: options.position,
      bounds: options.bounds,
      rawData: options.rawData,
    };
  }

  protected createRelationship(
    id: string,
    type: RelationshipType,
    source: string,
    target: string,
    options: {
      name?: string;
      multiplicity?: Multiplicity;
      properties?: Property[];
      waypoints?: Point[];
      rawData?: Record<string, unknown>;
    } = {}
  ): ParsedRelationship {
    return {
      id,
      type,
      source,
      target,
      name: options.name,
      multiplicity: options.multiplicity,
      properties: new Map(options.properties?.map(p => [p.name, p]) || []),
      waypoints: options.waypoints,
      rawData: options.rawData,
    };
  }

  protected createProperty(
    name: string,
    type: string,
    options: {
      visibility?: Visibility;
      isStatic?: boolean;
      isReadOnly?: boolean;
      defaultValue?: string;
      description?: string;
    } = {}
  ): Property {
    return {
      name,
      type,
      visibility: options.visibility || Visibility.PUBLIC,
      isStatic: options.isStatic || false,
      isReadOnly: options.isReadOnly || false,
      defaultValue: options.defaultValue,
      description: options.description,
    };
  }

  protected createOperation(
    name: string,
    returnType: string,
    options: {
      visibility?: Visibility;
      isStatic?: boolean;
      isAbstract?: boolean;
      parameters?: Parameter[];
      description?: string;
    } = {}
  ): Operation {
    return {
      name,
      returnType,
      visibility: options.visibility || Visibility.PUBLIC,
      isStatic: options.isStatic || false,
      isAbstract: options.isAbstract || false,
      parameters: options.parameters || [],
      description: options.description,
    };
  }

  protected createParameter(
    name: string,
    type: string,
    options: {
      defaultValue?: string;
      direction?: 'IN' | 'OUT' | 'INOUT';
    } = {}
  ): Parameter {
    return {
      name,
      type,
      defaultValue: options.defaultValue,
      direction: options.direction || 'IN',
    };
  }

  protected createAnnotation(name: string, values: Record<string, string> = {}): Annotation {
    return { name, values };
  }

  protected createMultiplicity(lower: number, upper: number | '*'): Multiplicity {
    return { lower, upper };
  }

  protected generateId(prefix = 'elem'): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  protected reset() {
    this.errors = [];
    this.warnings = [];
  }

  protected buildResult(model: UMLModel): ParseResult {
    return {
      model,
      errors: this.errors,
      warnings: this.warnings,
    };
  }
}