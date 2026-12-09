import { BaseParser } from '../models/baseParser';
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
  DiagramFormat,
  ParseResult,
  ParserOptions,
} from '@uml-platform/core';

interface PlantUMLClassDef {
  id: string;
  name: string;
  type: 'class' | 'interface' | 'abstract' | 'enum' | 'annotation';
  stereotype?: string;
  members: PlantUMLMember[];
  generics?: string[];
  extends?: string[];
  implements?: string[];
}

interface PlantUMLMember {
  type: 'field' | 'method';
  visibility: Visibility;
  name: string;
  typeStr?: string;
  returnType?: string;
  parameters?: PlantUMLParameter[];
  isStatic: boolean;
  isAbstract: boolean;
  annotations: PlantUMLAnnotation[];
}

interface PlantUMLParameter {
  name: string;
  type: string;
  defaultValue?: string;
  annotations: PlantUMLAnnotation[];
}

interface PlantUMLAnnotation {
  name: string;
  values: Record<string, string>;
}

interface PlantUMLRelationship {
  source: string;
  target: string;
  type: RelationshipType;
  label?: string;
  sourceMultiplicity?: string;
  targetMultiplicity?: string;
}

export class PlantUMLParser extends BaseParser {
  private classDefs: Map<string, PlantUMLClassDef> = new Map();
  private relationships: PlantUMLRelationship[] = [];
  private currentDiagramType: DiagramType = DiagramType.CLASS;

  constructor(options: ParserOptions = {}) {
    super(options);
  }

  async parse(content: string): Promise<ParseResult> {
    this.reset();
    this.classDefs.clear();
    this.relationships = [];

    try {
      this.currentDiagramType = this.detectDiagramType(content);

      switch (this.currentDiagramType) {
        case DiagramType.CLASS:
          this.parseClassDiagram(content);
          break;
        case DiagramType.SEQUENCE:
          this.parseSequenceDiagram(content);
          break;
        case DiagramType.STATE:
          this.parseStateDiagram(content);
          break;
        case DiagramType.ACTIVITY:
          this.parseActivityDiagram(content);
          break;
        case DiagramType.USE_CASE:
          this.parseUseCaseDiagram(content);
          break;
        case DiagramType.COMPONENT:
          this.parseComponentDiagram(content);
          break;
        default:
          this.addError(`Unsupported diagram type: ${this.currentDiagramType}`);
      }

      const model = this.buildModel();
      return this.buildResult(model);
    } catch (error) {
      this.addError(`Parse failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return this.buildResult(this.createEmptyModel());
    }
  }

  private detectDiagramType(content: string): DiagramType {
    const trimmed = content.trim();
    if (trimmed.startsWith('@startuml')) {
      const firstLine = trimmed.split('\n')[1]?.toLowerCase() || '';
      if (firstLine.includes('class')) return DiagramType.CLASS;
      if (firstLine.includes('sequence')) return DiagramType.SEQUENCE;
      if (firstLine.includes('state')) return DiagramType.STATE;
      if (firstLine.includes('activity')) return DiagramType.ACTIVITY;
      if (firstLine.includes('usecase') || firstLine.includes('use case')) return DiagramType.USE_CASE;
      if (firstLine.includes('component')) return DiagramType.COMPONENT;
      if (firstLine.includes('deployment')) return DiagramType.DEPLOYMENT;
      if (firstLine.includes('object')) return DiagramType.OBJECT;
      if (firstLine.includes('package')) return DiagramType.PACKAGE;
      return DiagramType.CLASS;
    }
    return DiagramType.CLASS;
  }

  private parseClassDiagram(content: string): void {
    const lines = content.split('\n');
    let currentClass: PlantUMLClassDef | null = null;
    let inClass = false;
    let braceCount = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!.trim();
      const lineNum = i + 1;

      if (!line || line.startsWith("'") || line.startsWith('//')) continue;

      // Skip @startuml/@enduml
      if (line.startsWith('@')) continue;

      // Class/Interface/Enum definition
      const classMatch = line.match(/^(class|interface|abstract\s+class|enum|annotation)\s+(\w+)(?:\s*<<(\w+)>>)?\s*(?:\{)?/i);
      if (classMatch) {
        if (currentClass) this.classDefs.set(currentClass.id, currentClass);

        const type = classMatch[1]!.toLowerCase().replace('abstract class', 'abstract');
        const name = classMatch[2]!;
        const stereotype = classMatch[3];
        currentClass = {
          id: this.generateId('class'),
          name,
          type: type as PlantUMLClassDef['type'],
          stereotype,
          members: [],
        };
        inClass = true;
        braceCount = line.includes('{') ? 1 : 0;
        continue;
      }

      // End of class
      if (inClass && line === '}') {
        braceCount--;
        if (braceCount <= 0) {
          if (currentClass) this.classDefs.set(currentClass.id, currentClass);
          currentClass = null;
          inClass = false;
        }
        continue;
      }

      // Inside class - parse members
      if (inClass && currentClass) {
        if (line.includes('{')) braceCount++;
        if (line.includes('}')) braceCount--;

        const member = this.parseClassMember(line, lineNum);
        if (member) currentClass.members.push(member);
        continue;
      }

      // Relationships
      const relMatch = line.match(/^(\w+)\s*(--|\.\.|<\|--|\*--|o--|--\*|--o)\s*(\w+)(?:\s*:\s*(.+))?/);
      if (relMatch) {
        const source = relMatch[1]!;
        const relType = relMatch[2]!;
        const target = relMatch[3]!;
        const label = relMatch[4];
        if (source && target) {
          const relationshipType = this.parseRelationshipType(relType);
          this.relationships.push({
            source,
            target,
            type: relationshipType,
            label: label?.trim(),
          });
        }
        continue;
      }

      // Inheritance with extends/implements
      const inheritMatch = line.match(/^(\w+)\s+(?:extends|implements)\s+(\w+)/i);
      if (inheritMatch) {
        const child = inheritMatch[1]!;
        const parent = inheritMatch[2]!;
        if (child && parent) {
          this.relationships.push({
            source: child,
            target: parent,
            type: RelationshipType.GENERALIZATION,
          });
        }
        continue;
      }
    }

    if (currentClass) this.classDefs.set(currentClass.id, currentClass);
  }

  private parseClassMember(line: string, lineNum: number): PlantUMLMember | null {
    // Method: + methodName(param: type): returnType
    const methodMatch = line.match(/^([+\-#~])\s*(\w+)\s*\(([^)]*)\)\s*(?::\s*(\w+))?/);
    if (methodMatch) {
      const vis = methodMatch[1]!;
      const name = methodMatch[2]!;
      const paramsStr = methodMatch[3]!;
      const returnType = methodMatch[4];
      if (!name) return null;
      return {
        type: 'method',
        visibility: this.parseVisibility(vis),
        name,
        returnType: returnType || 'void',
        parameters: this.parseParameters(paramsStr),
        isStatic: line.includes('{static}') || line.includes('static'),
        isAbstract: line.includes('{abstract}') || line.includes('abstract'),
        annotations: this.parseAnnotations(line),
      };
    }

    // Field: + fieldName: type = default
    const fieldMatch = line.match(/^([+\-#~])\s*(\w+)\s*:\s*(\w+)(?:\s*=\s*(.+))?/);
    if (fieldMatch) {
      const vis = fieldMatch[1]!;
      const name = fieldMatch[2]!;
      const type = fieldMatch[3]!;
      const defaultValue = fieldMatch[4];
      if (!name) return null;
      return {
        type: 'field',
        visibility: this.parseVisibility(vis),
        name,
        typeStr: type,
        isStatic: line.includes('{static}') || line.includes('static'),
        isAbstract: false,
        annotations: this.parseAnnotations(line),
      };
    }

    return null;
  }

  private parseParameters(paramsStr: string): PlantUMLParameter[] {
    if (!paramsStr.trim()) return [];
    return paramsStr.split(',').map(p => {
      const trimmed = p.trim();
      const parts = trimmed.split(':').map(s => s.trim());
      return {
        name: parts[0] || 'param',
        type: parts[1] || 'any',
        defaultValue: parts[2],
        annotations: [],
      };
    });
  }

  private parseAnnotations(line: string): PlantUMLAnnotation[] {
    const annotations: PlantUMLAnnotation[] = [];
    const annotationRegex = /@(\w+)(?:\(([^)]*)\))?/g;
    let match;
    while ((match = annotationRegex.exec(line)) !== null) {
      const name = match[1]!;
      const valuesStr = match[2];
      const values: Record<string, string> = {};
      if (valuesStr) {
        valuesStr.split(',').forEach(v => {
          const [k, val] = v.split('=').map(s => s.trim());
          if (k) values[k] = val || 'true';
        });
      }
      annotations.push({ name, values });
    }
    return annotations;
  }

  private parseVisibility(vis: string): Visibility {
    switch (vis) {
      case '+': return Visibility.PUBLIC;
      case '-': return Visibility.PRIVATE;
      case '#': return Visibility.PROTECTED;
      case '~': return Visibility.PACKAGE;
      default: return Visibility.PUBLIC;
    }
  }

  private parseRelationshipType(relType: string): RelationshipType {
    switch (relType) {
      case '--': return RelationshipType.ASSOCIATION;
      case '..': return RelationshipType.DEPENDENCY;
      case '<|--': return RelationshipType.GENERALIZATION;
      case '*--': return RelationshipType.COMPOSITION;
      case 'o--': return RelationshipType.AGGREGATION;
      case '--*': return RelationshipType.COMPOSITION;
      case '--o': return RelationshipType.AGGREGATION;
      default: return RelationshipType.ASSOCIATION;
    }
  }

  private parseSequenceDiagram(content: string): void {
    this.addWarning('Sequence diagram parsing not fully implemented yet');
  }

  private parseStateDiagram(content: string): void {
    this.addWarning('State diagram parsing not fully implemented yet');
  }

  private parseActivityDiagram(content: string): void {
    this.addWarning('Activity diagram parsing not fully implemented yet');
  }

  private parseUseCaseDiagram(content: string): void {
    this.addWarning('Use case diagram parsing not fully implemented yet');
  }

  private parseComponentDiagram(content: string): void {
    this.addWarning('Component diagram parsing not fully implemented yet');
  }

  private buildModel(): UMLModel {
    const elements = new Map<string, UMLNode>();
    const relationships: UMLRelationship[] = [];

    for (const [id, classDef] of this.classDefs) {
      const properties: Property[] = [];
      const operations: Operation[] = [];
      const annotations: Annotation[] = [];

      for (const member of classDef.members) {
        if (member.type === 'field') {
          properties.push(this.createProperty(member.name, member.typeStr || 'any', {
            visibility: member.visibility,
            isStatic: member.isStatic,
            isReadOnly: false,
          }));
          annotations.push(...member.annotations.map(a => this.createAnnotation(a.name, a.values)));
        } else {
          operations.push(this.createOperation(member.name, member.returnType || 'void', {
            visibility: member.visibility,
            isStatic: member.isStatic,
            isAbstract: member.isAbstract,
            parameters: member.parameters?.map(p => this.createParameter(p.name, p.type)) || [],
          }));
          annotations.push(...member.annotations.map(a => this.createAnnotation(a.name, a.values)));
        }
      }

      const nodeType = this.mapClassTypeToNodeType(classDef.type);
      const node = this.createNode(id, nodeType, classDef.name, {
        stereotype: classDef.stereotype,
        properties,
        operations,
        annotations,
      });
      elements.set(id, node);
    }

    for (const rel of this.relationships) {
      const relationship = this.createRelationship(
        this.generateId('rel'),
        rel.type,
        rel.source,
        rel.target,
        { name: rel.label }
      );
      relationships.push(relationship);
    }

    return {
      metadata: this.createMetadata('Parsed PlantUML Model', `Parsed from ${this.currentDiagramType} diagram`),
      elements,
      relationships,
      diagrams: new Map(),
    };
  }

  private mapClassTypeToNodeType(type: PlantUMLClassDef['type']): UMLNodeType {
    switch (type) {
      case 'interface': return 'INTERFACE';
      case 'abstract': return 'ABSTRACT_CLASS';
      case 'enum': return 'ENUM';
      case 'annotation': return 'CLASS'; // with stereotype
      default: return 'CLASS';
    }
  }

  private createEmptyModel(): UMLModel {
    return {
      metadata: this.createMetadata('Empty Model'),
      elements: new Map(),
      relationships: [],
      diagrams: new Map(),
    };
  }
}