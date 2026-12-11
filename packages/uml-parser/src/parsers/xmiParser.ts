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
import { parseString } from 'xml2js';

interface XMIElement {
  $: {
    'xmi:id'?: string;
    'xmi:type'?: string;
    name?: string;
    visibility?: string;
    isStatic?: string;
    isAbstract?: string;
    isLeaf?: string;
    isRoot?: string;
    isQuery?: string;
    changeability?: string;
    ownerScope?: string;
    targetScope?: string;
    aggregation?: string;
    navigable?: string;
    ordering?: string;
    lowerValue?: string;
    upperValue?: string;
    type?: string;
    'xmi:idref'?: string;
    association?: string;
    general?: string;
    contract?: string;
    definingFeature?: string;
    isReadOnly?: string;
    isOrdered?: string;
    isUnique?: string;
    defaultValue?: string;
    '_'?: string;
  };
  'ownedAttribute'?: XMIElement[];
  'ownedOperation'?: XMIElement[];
  'ownedParameter'?: XMIElement[];
  'ownedRule'?: XMIElement[];
  'appliedStereotype'?: XMIElement[];
  'slot'?: XMIElement[];
  'packagedElement'?: XMIElement[];
  'generalization'?: XMIElement[];
  'memberEnd'?: XMIElement[];
  'ownedEnd'?: XMIElement[];
  'type'?: XMIElement[];
  'value'?: XMIElement[];
  'body'?: XMIElement[];
  'name'?: XMIElement[];
  'annotation'?: XMIElement[];
  'model'?: XMIElement[];
  'interfaceRealization'?: XMIElement[];
}

interface ParsedXMIClass {
  id: string;
  name: string;
  type: UMLNodeType;
  visibility: Visibility;
  isAbstract: boolean;
  isStatic: boolean;
  properties: Property[];
  operations: Operation[];
  annotations: Annotation[];
  superClasses: string[];
  interfaces: string[];
}

interface ParsedXMIAssociation {
  id: string;
  name?: string;
  source: string;
  target: string;
  type: RelationshipType;
  sourceMultiplicity?: Multiplicity;
  targetMultiplicity?: Multiplicity;
  sourceNavigable: boolean;
  targetNavigable: boolean;
  sourceAggregation: 'none' | 'shared' | 'composite';
  targetAggregation: 'none' | 'shared' | 'composite';
}

export class XMIParser extends BaseParser {
  private classes: Map<string, ParsedXMIClass> = new Map();
  private associations: ParsedXMIAssociation[] = [];
  private currentDiagramType: DiagramType = DiagramType.CLASS;

  constructor(options: ParserOptions = {}) {
    super(options);
  }

  async parse(content: string): Promise<ParseResult> {
    this.reset();
    this.classes.clear();
    this.associations = [];

    try {
      const result = await this.parseXML(content);
      this.currentDiagramType = DiagramType.CLASS; // XMI is primarily for class diagrams

      // Process the parsed XMI
      this.processXMIModel(result);

      const model = this.buildModel();
      return this.buildResult(model);
    } catch (error) {
      this.addError(`Parse failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return this.buildResult(this.createEmptyModel());
    }
  }

  private parseXML(content: string): Promise<any> {
    return new Promise((resolve, reject) => {
      parseString(content, {
        explicitArray: true,
        mergeAttrs: false,
        ignoreAttrs: false,
        attrkey: '$',
        charkey: '_',
      }, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
  }

  private processXMIModel(xmiModel: any): void {
    // Handle different XMI structures (UML 2.x, MagicDraw, Enterprise Architect, etc.)
    const root = xmiModel['xmi:XMI'] || xmiModel['uml:Model'] || xmiModel;

    // Find all packaged elements recursively
    this.extractPackagedElements(root);

    // Extract associations
    this.extractAssociations(root);
  }

  private extractPackagedElements(obj: any, parentId?: string): void {
    if (!obj || typeof obj !== 'object') return;

    for (const [key, value] of Object.entries(obj)) {
      if (key === 'packagedElement' && Array.isArray(value)) {
        for (const element of value) {
          this.processPackagedElement(element, parentId);
        }
      } else if (typeof value === 'object') {
        this.extractPackagedElements(value, parentId);
      }
    }
  }

  private processPackagedElement(element: any, parentId?: string): void {
    if (!element || !element.$) return;

    const { 'xmi:id': id, 'xmi:type': type, name, visibility, isAbstract, isLeaf, isRoot } = element.$;

    if (!id) return;

    // Process different UML element types
    switch (type) {
      case 'uml:Class':
      case 'UML:Class':
        this.processClass(element, parentId);
        break;
      case 'uml:Interface':
      case 'UML:Interface':
        this.processInterface(element, parentId);
        break;
      case 'uml:Enumeration':
      case 'UML:Enumeration':
        this.processEnumeration(element, parentId);
        break;
      case 'uml:DataType':
      case 'UML:DataType':
        this.processDataType(element, parentId);
        break;
      case 'uml:PrimitiveType':
      case 'UML:PrimitiveType':
        this.processPrimitiveType(element, parentId);
        break;
      case 'uml:Package':
      case 'UML:Package':
        this.processPackage(element, parentId);
        break;
    }
  }

  private processClass(element: XMIElement, parentId?: string): void {
    const { 'xmi:id': id, name, visibility, isAbstract, isLeaf, isRoot } = element.$;
    if (!id || !name) return;

    const properties: Property[] = [];
    const operations: Operation[] = [];
    const annotations: Annotation[] = [];
    const superClasses: string[] = [];
    const interfaces: string[] = [];

    // Extract attributes
    if (element.ownedAttribute) {
      for (const attr of element.ownedAttribute) {
        if (attr.$) {
          // Check if it's an association end (has association reference)
          if (attr.$['association'] || attr.$.type) {
            // This is a property/attribute
            const prop = this.extractProperty(attr);
            if (prop) properties.push(prop);
          }
        }
      }
    }

    // Extract operations
    if (element.ownedOperation) {
      for (const op of element.ownedOperation) {
        if (op.$) {
          const operation = this.extractOperation(op);
          if (operation) operations.push(operation);
        }
      }
    }

    // Extract generalizations (inheritance)
    if (element.generalization) {
      for (const gen of element.generalization) {
        if (gen.$?.general) {
          superClasses.push(gen.$.general);
        }
      }
    }

    // Extract interface realizations
    if (element.interfaceRealization) {
      for (const ir of element.interfaceRealization) {
        if (ir.$?.contract) {
          interfaces.push(ir.$.contract);
        }
      }
    }

    // Extract stereotypes
    if (element.appliedStereotype) {
      for (const stereo of element.appliedStereotype) {
        annotations.push(this.extractAnnotation(stereo));
      }
    }

    this.classes.set(id, {
      id,
      name,
      type: 'CLASS',
      visibility: this.parseVisibility(visibility || 'public'),
      isAbstract: isAbstract === 'true',
      isStatic: false,
      properties,
      operations,
      annotations,
      superClasses,
      interfaces,
    });
  }

  private processInterface(element: XMIElement, parentId?: string): void {
    const { 'xmi:id': id, name, visibility, isAbstract, isLeaf } = element.$;
    if (!id || !name) return;

    const operations: Operation[] = [];
    const annotations: Annotation[] = [];

    if (element.ownedOperation) {
      for (const op of element.ownedOperation) {
        if (op.$) {
          const operation = this.extractOperation(op);
          if (operation) operations.push(operation);
        }
      }
    }

    if (element.appliedStereotype) {
      for (const stereo of element.appliedStereotype) {
        annotations.push(this.extractAnnotation(stereo));
      }
    }

    this.classes.set(id, {
      id,
      name,
      type: 'INTERFACE',
      visibility: this.parseVisibility(visibility || 'public'),
      isAbstract: isAbstract === 'true' || true,
      isStatic: false,
      properties: [],
      operations,
      annotations,
      superClasses: [],
      interfaces: [],
    });
  }

  private processEnumeration(element: XMIElement, parentId?: string): void {
    const { 'xmi:id': id, name, visibility } = element.$;
    if (!id || !name) return;

    const properties: Property[] = [];

    if (element.ownedAttribute) {
      for (const attr of element.ownedAttribute) {
        if (attr.$?.name) {
          properties.push(this.createProperty(attr.$.name, 'string', {
            visibility: this.parseVisibility(attr.$.visibility || 'public'),
            isStatic: true,
            isReadOnly: true,
          }));
        }
      }
    }

    this.classes.set(id, {
      id,
      name,
      type: 'ENUM',
      visibility: this.parseVisibility(visibility || 'public'),
      isAbstract: false,
      isStatic: false,
      properties,
      operations: [],
      annotations: [],
      superClasses: [],
      interfaces: [],
    });
  }

  private processDataType(element: XMIElement, parentId?: string): void {
    const { 'xmi:id': id, name, visibility } = element.$;
    if (!id || !name) return;

    this.classes.set(id, {
      id,
      name,
      type: 'DATA_TYPE',
      visibility: this.parseVisibility(visibility || 'public'),
      isAbstract: false,
      isStatic: false,
      properties: [],
      operations: [],
      annotations: [],
      superClasses: [],
      interfaces: [],
    });
  }

  private processPrimitiveType(element: XMIElement, parentId?: string): void {
    const { 'xmi:id': id, name, visibility } = element.$;
    if (!id || !name) return;

    this.classes.set(id, {
      id,
      name,
      type: 'PRIMITIVE_TYPE',
      visibility: this.parseVisibility(visibility || 'public'),
      isAbstract: false,
      isStatic: false,
      properties: [],
      operations: [],
      annotations: [],
      superClasses: [],
      interfaces: [],
    });
  }

  private processPackage(element: XMIElement, parentId?: string): void {
    const { 'xmi:id': id, name } = element.$;
    if (!id || !name) return;

    // Process nested packaged elements
    this.extractPackagedElements(element, id);
  }

  private extractProperty(attr: XMIElement): Property | null {
    const { name, visibility, isStatic, isReadOnly, isOrdered, isUnique, lowerValue, upperValue, type, defaultValue } = attr.$;
    if (!name) return null;

    const property = this.createProperty(name, type || 'any', {
      visibility: this.parseVisibility(visibility || 'public'),
      isStatic: isStatic === 'true',
      isReadOnly: isReadOnly === 'true',
      defaultValue: defaultValue,
    });

    // Handle multiplicity
    if (lowerValue !== undefined || upperValue !== undefined) {
      // Multiplicity would be stored in relationship
    }

    return property;
  }

  private extractOperation(op: XMIElement): Operation | null {
    const { name, visibility, isStatic, isAbstract, isLeaf, isQuery } = op.$;
    if (!name) return null;

    const parameters: Parameter[] = [];

    if (op.ownedParameter) {
      for (const param of op.ownedParameter) {
        if (param.$?.name) {
          parameters.push(this.createParameter(
            param.$.name,
            param.$.type || 'any',
            { defaultValue: param.$.defaultValue }
          ));
        }
      }
    }

    return this.createOperation(name, op.$.type || 'void', {
      visibility: this.parseVisibility(visibility || 'public'),
      isStatic: isStatic === 'true',
      isAbstract: isAbstract === 'true',
      parameters,
    });
  }

  private extractAnnotation(stereo: XMIElement): Annotation {
    const values: Record<string, string> = {};
    if (stereo.slot) {
      for (const slot of stereo.slot) {
        if (slot.$?.definingFeature && slot.value && slot.value.length > 0) {
          const firstValue = slot.value[0]!;
          if (firstValue.$?._) {
            values[slot.$.definingFeature] = firstValue.$._!;
          }
        }
      }
    }
    return this.createAnnotation(stereo.$?.name || 'stereotype', values);
  }

  private extractAssociations(obj: any): void {
    if (!obj || typeof obj !== 'object') return;

    for (const [key, value] of Object.entries(obj)) {
      if ((key === 'ownedMember' || key === 'packagedElement') && Array.isArray(value)) {
        for (const element of value) {
          if (element.$?.['xmi:type'] === 'uml:Association' || element.$?.['xmi:type'] === 'UML:Association') {
            this.processAssociation(element);
          }
        }
      } else if (typeof value === 'object') {
        this.extractAssociations(value);
      }
    }
  }

  private processAssociation(element: XMIElement): void {
    const { 'xmi:id': id, name } = element.$;
    if (!id) return;

    let source = '';
    let target = '';
    let sourceMultiplicity: Multiplicity | undefined;
    let targetMultiplicity: Multiplicity | undefined;
    let sourceNavigable = true;
    let targetNavigable = true;
    let sourceAggregation: 'none' | 'shared' | 'composite' = 'none';
    let targetAggregation: 'none' | 'shared' | 'composite' = 'none';

    if (element.memberEnd || element.ownedEnd) {
      const ends = element.memberEnd || element.ownedEnd;
      if (Array.isArray(ends) && ends.length >= 2) {
        const sourceEnd = ends[0];
        const targetEnd = ends[1];

        if (sourceEnd && sourceEnd.$) {
          source = sourceEnd.$.type || sourceEnd.$['xmi:idref'] || '';
          sourceNavigable = sourceEnd.$.navigable !== 'false';
          sourceAggregation = this.parseAggregation(sourceEnd.$.aggregation);
          sourceMultiplicity = this.parseMultiplicity(sourceEnd.$.lowerValue, sourceEnd.$.upperValue);
        }

        if (targetEnd && targetEnd.$) {
          target = targetEnd.$.type || targetEnd.$['xmi:idref'] || '';
          targetNavigable = targetEnd.$.navigable !== 'false';
          targetAggregation = this.parseAggregation(targetEnd.$.aggregation);
          targetMultiplicity = this.parseMultiplicity(targetEnd.$.lowerValue, targetEnd.$.upperValue);
        }
      }
    }

    // Determine relationship type based on aggregation and navigability
    let type = this.determineRelationshipType(sourceAggregation, targetAggregation, sourceNavigable, targetNavigable);

    this.associations.push({
      id,
      name,
      source,
      target,
      type,
      sourceMultiplicity,
      targetMultiplicity,
      sourceNavigable,
      targetNavigable,
      sourceAggregation,
      targetAggregation,
    });
  }

  private parseAggregation(agg?: string): 'none' | 'shared' | 'composite' {
    switch (agg) {
      case 'shared': return 'shared';
      case 'composite': return 'composite';
      default: return 'none';
    }
  }

  private parseMultiplicity(lower?: string, upper?: string): Multiplicity {
    const l = lower ? parseInt(lower, 10) : 0;
    const u = upper === '*' || upper === '-1' ? '*' : upper ? parseInt(upper, 10) : 1;
    return this.createMultiplicity(l, u);
  }

  private determineRelationshipType(
    sourceAgg: 'none' | 'shared' | 'composite',
    targetAgg: 'none' | 'shared' | 'composite',
    sourceNav: boolean,
    targetNav: boolean
  ): RelationshipType {
    // Composition takes precedence
    if (sourceAgg === 'composite' || targetAgg === 'composite') return RelationshipType.COMPOSITION;
    if (sourceAgg === 'shared' || targetAgg === 'shared') return RelationshipType.AGGREGATION;
    if (!sourceNav && !targetNav) return RelationshipType.DEPENDENCY;
    return RelationshipType.ASSOCIATION;
  }

  private parseVisibility(vis?: string): Visibility {
    if (!vis) return Visibility.PUBLIC;
    switch (vis.toLowerCase()) {
      case 'public': return Visibility.PUBLIC;
      case 'private': return Visibility.PRIVATE;
      case 'protected': return Visibility.PROTECTED;
      case 'package': return Visibility.PACKAGE;
      default: return Visibility.PUBLIC;
    }
  }

  private buildModel(): UMLModel {
    const elements = new Map<string, UMLNode>();
    const relationships: UMLRelationship[] = [];

    for (const [id, cls] of this.classes) {
      const node = this.createNode(id, cls.type, cls.name, {
        visibility: cls.visibility,
        properties: cls.properties,
        operations: cls.operations,
        annotations: cls.annotations,
      });
      elements.set(id, node);
    }

    for (const assoc of this.associations) {
      const relationship = this.createRelationship(
        assoc.id,
        assoc.type,
        assoc.source,
        assoc.target,
        {
          name: assoc.name,
          multiplicity: assoc.sourceMultiplicity,
        }
      );
      relationships.push(relationship);
    }

    return {
      metadata: this.createMetadata('Parsed XMI Model', 'Parsed from XMI (UML 2.x)'),
      elements,
      relationships,
      diagrams: new Map(),
    };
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