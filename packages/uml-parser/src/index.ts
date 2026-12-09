import { BaseParser } from './models/baseParser';
import { MermaidParser } from './parsers/mermaidParser';
import { PlantUMLParser } from './parsers/plantumlParser';
import { XMIParser } from './parsers/xmiParser';
import {
  UMLModel,
  ParseResult,
  ParserOptions,
  DiagramType,
  DiagramFormat,
} from '@uml-platform/core';

export interface UnifiedParserOptions extends ParserOptions {
  format?: DiagramFormat;
}

export class UMLParser {
  private mermaidParser: MermaidParser;
  private plantumlParser: PlantUMLParser;
  private xmiParser: XMIParser;

  constructor(options: UnifiedParserOptions = {}) {
    this.mermaidParser = new MermaidParser(options);
    this.plantumlParser = new PlantUMLParser(options);
    this.xmiParser = new XMIParser(options);
  }

  async parse(content: string, format?: DiagramFormat): Promise<ParseResult> {
    // Auto-detect format if not provided
    const detectedFormat = format || this.detectFormat(content);

    switch (detectedFormat) {
      case DiagramFormat.MERMAID:
        return this.mermaidParser.parse(content);
      case DiagramFormat.PLANTUML:
        return this.plantumlParser.parse(content);
      case DiagramFormat.XMI:
        return this.xmiParser.parse(content);
      case DiagramFormat.JSON:
        return this.parseJSON(content);
      default:
        return {
          model: this.createEmptyModel(),
          errors: [{ message: `Unsupported format: ${detectedFormat}`, code: 'UNSUPPORTED_FORMAT' }],
          warnings: [],
        };
    }
  }

  async parseMermaid(content: string, options?: UnifiedParserOptions): Promise<ParseResult> {
    const parser = new MermaidParser(options);
    return parser.parse(content);
  }

  async parsePlantUML(content: string, options?: UnifiedParserOptions): Promise<ParseResult> {
    const parser = new PlantUMLParser(options);
    return parser.parse(content);
  }

  async parseXMI(content: string, options?: UnifiedParserOptions): Promise<ParseResult> {
    const parser = new XMIParser(options);
    return parser.parse(content);
  }

  private async parseJSON(content: string): Promise<ParseResult> {
    try {
      const data = JSON.parse(content);
      // Validate and convert JSON to UMLModel
      if (this.isValidUMLModel(data)) {
        return {
          model: data as UMLModel,
          errors: [],
          warnings: [],
        };
      }
      return {
        model: this.createEmptyModel(),
        errors: [{ message: 'Invalid UML JSON structure', code: 'INVALID_JSON' }],
        warnings: [],
      };
    } catch {
      return {
        model: this.createEmptyModel(),
        errors: [{ message: 'Invalid JSON', code: 'PARSE_ERROR' }],
        warnings: [],
      };
    }
  }

  private detectFormat(content: string): DiagramFormat {
    const trimmed = content.trim();

    if (trimmed.startsWith('<?xml') || trimmed.startsWith('<xmi:') || trimmed.startsWith('<uml:')) {
      return DiagramFormat.XMI;
    }

    if (trimmed.startsWith('@startuml')) {
      return DiagramFormat.PLANTUML;
    }

    if (trimmed.startsWith('classDiagram') || trimmed.startsWith('sequenceDiagram') ||
        trimmed.startsWith('stateDiagram') || trimmed.startsWith('activityDiagram') ||
        trimmed.startsWith('classDiagram') || trimmed.startsWith('graph')) {
      return DiagramFormat.MERMAID;
    }

    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      return DiagramFormat.JSON;
    }

    return DiagramFormat.MERMAID; // default
  }

  private isValidUMLModel(data: any): boolean {
    return (
      data &&
      typeof data === 'object' &&
      data.metadata &&
      data.elements &&
      data.relationships &&
      Array.isArray(data.relationships)
    );
  }

  private createEmptyModel(): UMLModel {
    return {
      metadata: {
        name: 'Empty Model',
        version: '1.0.0',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      elements: new Map(),
      relationships: [],
      diagrams: new Map(),
    };
  }

  // Export parsers for direct use
  getMermaidParser(): MermaidParser {
    return this.mermaidParser;
  }

  getPlantUMLParser(): PlantUMLParser {
    return this.plantumlParser;
  }

  getXMIParser(): XMIParser {
    return this.xmiParser;
  }
}

export { MermaidParser } from './parsers/mermaidParser';
export { PlantUMLParser } from './parsers/plantumlParser';
export { XMIParser } from './parsers/xmiParser';
export { BaseParser } from './models/baseParser';