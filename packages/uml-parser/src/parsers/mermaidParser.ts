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

interface MermaidClassDef {
  id: string;
  type: 'class' | 'interface' | 'abstract' | 'enum';
  name: string;
  members: MermaidMember[];
  generics?: string[];
  extends?: string[];
  implements?: string[];
}

interface MermaidMember {
  type: 'field' | 'method';
  visibility: Visibility;
  name: string;
  returnType?: string;
  parameters?: MermaidParameter[];
  isStatic: boolean;
  isAbstract: boolean;
}

interface MermaidParameter {
  name: string;
  type: string;
  defaultValue?: string;
}

interface MermaidRelationship {
  source: string;
  target: string;
  type: RelationshipType;
  label?: string;
  multiplicity?: { source: Multiplicity; target: Multiplicity };
}

export class MermaidParser extends BaseParser {
  private classDefs: Map<string, MermaidClassDef> = new Map();
  private relationships: MermaidRelationship[] = [];
  private currentDiagramType: DiagramType = DiagramType.CLASS;

  constructor(options: ParserOptions = {}) {
    super(options);
  }

  async parse(content: string): Promise<ParseResult> {
    this.reset();
    this.classDefs.clear();
    this.relationships = [];

    try {
      // Detect diagram type
      this.currentDiagramType = this.detectDiagramType(content);

      // Parse based on diagram type
      switch (this.currentDiagramType) {
        case DiagramType.CLASS:
          await this.parseClassDiagram(content);
          break;
        case DiagramType.SEQUENCE:
          await this.parseSequenceDiagram(content);
          break;
        case DiagramType.STATE:
          await this.parseStateDiagram(content);
          break;
        case DiagramType.ACTIVITY:
          await this.parseActivityDiagram(content);
          break;
        default:
          this.addError(`Unsupported diagram type: ${this.currentDiagramType}`);
      }

      // Build UML model
      const model = this.buildModel();
      return this.buildResult(model);
    } catch (error) {
      this.addError(`Parse failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return this.buildResult(this.createEmptyModel());
    }
  }

  private detectDiagramType(content: string): DiagramType {
    const trimmed = content.trim().toLowerCase();
    if (trimmed.startsWith('classdiagram') || trimmed.startsWith('class diagram')) return DiagramType.CLASS;
    if (trimmed.startsWith('sequencediagram') || trimmed.startsWith('sequence diagram')) return DiagramType.SEQUENCE;
    if (trimmed.startsWith('statediagram') || trimmed.startsWith('state diagram') || trimmed.startsWith('stategraph')) return DiagramType.STATE;
    if (trimmed.startsWith('activitydiagram') || trimmed.startsWith('activity diagram')) return DiagramType.ACTIVITY;
    if (trimmed.startsWith('usecasediagram') || trimmed.startsWith('use case diagram')) return DiagramType.USE_CASE;
    if (trimmed.startsWith('componentdiagram') || trimmed.startsWith('component diagram')) return DiagramType.COMPONENT;
    if (trimmed.startsWith('deploymentdiagram') || trimmed.startsWith('deployment diagram')) return DiagramType.DEPLOYMENT;
    return DiagramType.CLASS; // default
  }

  private async parseClassDiagram(content: string): Promise<void> {
    const lines = content.split('\n');
    let currentClass: MermaidClassDef | null = null;
    let inClass = false;
    let braceCount = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!.trim();
      const lineNum = i + 1;

      if (!line || line.startsWith('%%') || line.startsWith('//')) continue;

      // Class/Interface/Enum definition
      const classMatch = line.match(/^(class|interface|abstract\s+class|enum)\s+(\w+)(?:\s*\{)?/i);
      if (classMatch) {
        if (currentClass) this.classDefs.set(currentClass.id, currentClass);

        const type = classMatch[1]!.toLowerCase().replace('abstract class', 'abstract');
        const name = classMatch[2]!;
        currentClass = {
          id: this.generateId('class'),
          type: type as MermaidClassDef['type'],
          name,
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

      // Relationships (with optional quoted multiplicities, e.g. User "1" -- "many" Project : owns)
      const relMatch = line.match(/^(\w+)(?:\s+"([^"]*)")?\s*(<\|--|--\|>|<\|..|\.\.|\*\-\-|o\-\-|-->|\.\.>|--)\s*(?:"([^"]*)"\s*)?(\w+)(?:\s*:\s*(.+))?$/);
      if (relMatch) {
        const source = relMatch[1]!;
        const sourceMult = relMatch[2];
        const relType = relMatch[3]!;
        const targetMult = relMatch[4];
        const target = relMatch[5]!;
        const label = relMatch[6];
        if (source && target) {
          const relationshipType = this.parseRelationshipType(relType);
          this.relationships.push({
            source,
            target,
            type: relationshipType,
            label: label?.trim(),
            multiplicity: {
              source: this.parseMermaidMultiplicity(sourceMult),
              target: this.parseMermaidMultiplicity(targetMult),
            },
          });
        }
        continue;
      }

      // Inheritance
      const inheritMatch = line.match(/^(\w+)\s*<\|--\s*(\w+)/);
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

    // Don't forget the last class
    if (currentClass) this.classDefs.set(currentClass.id, currentClass);
  }

  private parseClassMember(line: string, lineNum: number): MermaidMember | null {
    // Method: + methodName(param: type): returnType
    const methodMatch = line.match(/^([+\-#~])\s*(\w+)\s*\(([^)]*)\)\s*(?::\s*(\w+))?/);
    if (methodMatch) {
      const vis = methodMatch[1]!;
      const name = methodMatch[2]!;
      const paramsStr = methodMatch[3]!;
      const returnType = methodMatch[4];
      if (!name) return null;
      const parameters = this.parseParameters(paramsStr);
      return {
        type: 'method',
        visibility: this.parseVisibility(vis),
        name,
        returnType: returnType || 'void',
        parameters,
        isStatic: line.includes('$') || line.includes('static'),
        isAbstract: line.includes('*') || line.includes('abstract'),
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
        returnType: type,
        isStatic: line.includes('$') || line.includes('static'),
        isAbstract: false,
      };
    }

    return null;
  }

  private parseParameters(paramsStr: string): MermaidParameter[] {
    if (!paramsStr.trim()) return [];
    return paramsStr.split(',').map(p => {
      const trimmed = p.trim();
      const [name, type] = trimmed.split(':').map(s => s.trim());
      return { name: name || 'param', type: type || 'any' };
    });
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
      case '--|>': return RelationshipType.GENERALIZATION;
      case '<|..': return RelationshipType.REALIZATION;
      case '..>': return RelationshipType.DEPENDENCY;
      case '-->': return RelationshipType.ASSOCIATION;
      case '*--': return RelationshipType.COMPOSITION;
      case 'o--': return RelationshipType.AGGREGATION;
      default: return RelationshipType.ASSOCIATION;
    }
  }

  private parseMermaidMultiplicity(raw?: string): Multiplicity {
    if (!raw) return this.createMultiplicity(0, 1);
    const value = raw.trim();
    if (value === '*' || value.toLowerCase() === 'many') return this.createMultiplicity(0, '*');
    const range = value.match(/^(\d+)\.\.(\d+|\*)$/);
    if (range) return this.createMultiplicity(parseInt(range[1]!, 10), range[2] === '*' ? '*' : parseInt(range[2]!, 10));
    const num = parseInt(value, 10);
    if (!Number.isNaN(num)) return this.createMultiplicity(num, num);
    return this.createMultiplicity(0, 1);
  }

  private async parseSequenceDiagram(content: string): Promise<void> {
    // TODO: Implement sequence diagram parsing
    this.addWarning('Sequence diagram parsing not fully implemented yet');
  }

  private async parseStateDiagram(content: string): Promise<void> {
    // TODO: Implement state diagram parsing
    this.addWarning('State diagram parsing not fully implemented yet');
  }

  private async parseActivityDiagram(content: string): Promise<void> {
    // TODO: Implement activity diagram parsing
    this.addWarning('Activity diagram parsing not fully implemented yet');
  }

  private buildModel(): UMLModel {
    const elements = new Map<string, UMLNode>();
    const relationships: UMLRelationship[] = [];

    // Convert class definitions to UML nodes
    for (const [id, classDef] of this.classDefs) {
      const properties: Property[] = [];
      const operations: Operation[] = [];

      for (const member of classDef.members) {
        if (member.type === 'field') {
          properties.push(this.createProperty(member.name, member.returnType || 'any', {
            visibility: member.visibility,
            isStatic: member.isStatic,
            isReadOnly: false,
          }));
        } else {
          operations.push(this.createOperation(member.name, member.returnType || 'void', {
            visibility: member.visibility,
            isStatic: member.isStatic,
            isAbstract: member.isAbstract,
            parameters: member.parameters?.map(p => this.createParameter(p.name, p.type)) || [],
          }));
        }
      }

      const nodeType = this.mapClassTypeToNodeType(classDef.type);
      const node = this.createNode(id, nodeType, classDef.name, {
        stereotype: classDef.type === 'interface' ? 'interface' : classDef.type === 'abstract' ? 'abstract' : undefined,
        properties,
        operations,
      });
      elements.set(id, node);
    }

    // Convert relationships
    for (const rel of this.relationships) {
      const relationship = this.createRelationship(
        this.generateId('rel'),
        rel.type,
        rel.source,
        rel.target,
        { name: rel.label, multiplicity: rel.multiplicity?.target }
      );
      relationships.push(relationship);
    }

    return {
      metadata: this.createMetadata('Parsed Model', `Parsed from ${this.currentDiagramType} diagram`),
      elements,
      relationships,
      diagrams: new Map(),
    };
  }

  private mapClassTypeToNodeType(type: MermaidClassDef['type']): UMLNodeType {
    switch (type) {
      case 'interface': return 'INTERFACE';
      case 'abstract': return 'ABSTRACT_CLASS';
      case 'enum': return 'ENUM';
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