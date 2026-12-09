import { UMLModel, UMLNode, UMLRelationship, Language, GenerationConfig, GeneratedFile, GenerationResult } from '@uml-platform/core';

export interface CodeGenerator {
  generate(model: UMLModel, config: GenerationConfig): Promise<GenerationResult>;
}

export abstract class BaseCodeGenerator implements CodeGenerator {
  protected model: UMLModel;
  protected config: GenerationConfig;

  constructor(model: UMLModel, config: GenerationConfig) {
    this.model = model;
    this.config = config;
  }

  abstract generate(model: UMLModel, config: GenerationConfig): Promise<GenerationResult>;

  protected createFile(path: string, content: string, language: Language): GeneratedFile {
    return { path, content, language };
  }

  protected formatCode(code: string, language: Language): string {
    return code;
  }
}

export class TypeScriptGenerator extends BaseCodeGenerator {
  async generate(model: UMLModel, config: GenerationConfig): Promise<GenerationResult> {
    const files: GeneratedFile[] = [];
    const warnings: string[] = [];
    const errors: string[] = [];

    for (const [id, element] of model.elements) {
      if (element.type === 'CLASS' || element.type === 'INTERFACE' || element.type === 'ENUM') {
        const content = this.generateClass(element, model);
        files.push(this.createFile(`${config.outputPath}/${element.name}.ts`, content, Language.TYPESCRIPT));
      }
    }

    return { files, warnings: [], errors: [] };
  }

  private generateClass(element: UMLNode, model: UMLModel): string {
    const properties = Array.from(element.properties.values());
    const operations = element.operations;

    let code = '';

    if (element.stereotype === 'interface') {
      code += `export interface ${element.name} {\n`;
    } else if (element.type === 'ENUM') {
      code += `export enum ${element.name} {\n`;
      for (const prop of properties) {
        code += `  ${prop.name},\n`;
      }
      code += '}\n';
      return code;
    } else {
      code += `export class ${element.name} {\n`;
    }

    for (const prop of properties) {
      code += `  ${prop.name}: ${this.mapType(prop.type)};\n`;
    }

    if (operations.length > 0) {
      code += '\n';
    }

    for (const op of operations) {
      const params = op.parameters.map(p => `${p.name}: ${this.mapType(p.type)}`).join(', ');
      code += `  ${op.name}(${params}): ${this.mapType(op.returnType)} {\n`;
      code += '    // TODO: Implement\n';
      code += '  }\n';
    }

    code += '}\n';
    return code;
  }

  private mapType(type: string): string {
    const typeMap: Record<string, string> = {
      'string': 'string',
      'int': 'number',
      'boolean': 'boolean',
      'void': 'void',
      'any': 'any',
    };
    return typeMap[type.toLowerCase()] || type;
  }
}

export class PythonGenerator extends BaseCodeGenerator {
  async generate(model: UMLModel, config: GenerationConfig): Promise<GenerationResult> {
    const files: GeneratedFile[] = [];

    for (const [id, element] of model.elements) {
      if (element.type === 'CLASS' || element.type === 'INTERFACE' || element.type === 'ENUM') {
        const content = this.generateClass(element, model);
        const fileName = element.name.toLowerCase().replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
        files.push(this.createFile(`${config.outputPath}/${fileName}.py`, content, Language.PYTHON));
      }
    }

    return { files, warnings: [], errors: [] };
  }

  private generateClass(element: UMLNode, model: UMLModel): string {
    const properties = Array.from(element.properties.values());
    const operations = element.operations;

    let code = '';

    if (element.type === 'ENUM') {
      code += `from enum import Enum\n\n`;
      code += `class ${element.name}(Enum):\n`;
      for (const prop of properties) {
        code += `    ${prop.name.toUpperCase()} = "${prop.name}"\n`;
      }
      return code;
    }

    code += `class ${element.name}:\n`;
    code += '    def __init__(self):\n';

    for (const prop of properties) {
      code += `        self.${prop.name}: ${this.mapType(prop.type)} = None\n`;
    }

    if (operations.length > 0) {
      code += '\n';
    }

    for (const op of operations) {
      const params = op.parameters.map(p => `${p.name}: ${this.mapType(p.type)}`).join(', ');
      code += `    def ${op.name}(self, ${params}) -> ${this.mapType(op.returnType)}:\n`;
      code += '        # TODO: Implement\n';
      code += '        pass\n';
    }

    return code;
  }

  private mapType(type: string): string {
    const typeMap: Record<string, string> = {
      'string': 'str',
      'int': 'int',
      'boolean': 'bool',
      'void': 'None',
      'any': 'Any',
    };
    return typeMap[type.toLowerCase()] || type;
  }
}

export class JavaGenerator extends BaseCodeGenerator {
  async generate(model: UMLModel, config: GenerationConfig): Promise<GenerationResult> {
    const files: GeneratedFile[] = [];

    for (const [id, element] of model.elements) {
      if (element.type === 'CLASS' || element.type === 'INTERFACE' || element.type === 'ENUM') {
        const content = this.generateClass(element, model);
        files.push(this.createFile(`${config.outputPath}/${element.name}.java`, content, Language.JAVA));
      }
    }

    return { files, warnings: [], errors: [] };
  }

  private generateClass(element: UMLNode, model: UMLModel): string {
    const properties = Array.from(element.properties.values());
    const operations = element.operations;

    let code = '';

    if (element.type === 'INTERFACE') {
      code += `public interface ${element.name} {\n`;
    } else if (element.type === 'ENUM') {
      code += `public enum ${element.name} {\n`;
      const enumValues = properties.map(p => p.name).join(', ');
      code += `    ${enumValues}\n`;
      code += '}\n';
      return code;
    } else {
      code += `public class ${element.name} {\n`;
    }

    for (const prop of properties) {
      code += `    private ${this.mapType(prop.type)} ${prop.name};\n`;
    }

    if (operations.length > 0) {
      code += '\n';
    }

    for (const op of operations) {
      const params = op.parameters.map(p => `${this.mapType(p.type)} ${p.name}`).join(', ');
      code += `    public ${this.mapType(op.returnType)} ${op.name}(${params}) {\n`;
      code += '        // TODO: Implement\n';
      code += '        return null;\n';
      code += '    }\n';
    }

    code += '}\n';
    return code;
  }

  private mapType(type: string): string {
    const typeMap: Record<string, string> = {
      'string': 'String',
      'int': 'int',
      'boolean': 'boolean',
      'void': 'void',
      'any': 'Object',
    };
    return typeMap[type.toLowerCase()] || type;
  }
}

export class CSharpGenerator extends BaseCodeGenerator {
  async generate(model: UMLModel, config: GenerationConfig): Promise<GenerationResult> {
    const files: GeneratedFile[] = [];

    for (const [id, element] of model.elements) {
      if (element.type === 'CLASS' || element.type === 'INTERFACE' || element.type === 'ENUM') {
        const content = this.generateClass(element, model);
        files.push(this.createFile(`${config.outputPath}/${element.name}.cs`, content, Language.CSHARP));
      }
    }

    return { files, warnings: [], errors: [] };
  }

  private generateClass(element: UMLNode, model: UMLModel): string {
    const properties = Array.from(element.properties.values());
    const operations = element.operations;

    let code = '';

    if (element.type === 'INTERFACE') {
      code += `public interface ${element.name}\n{\n`;
    } else if (element.type === 'ENUM') {
      code += `public enum ${element.name}\n{\n`;
      const enumValues = properties.map(p => `    ${p.name}`).join(',\n');
      code += `${enumValues}\n`;
      code += '}\n';
      return code;
    } else {
      code += `public class ${element.name}\n{\n`;
    }

    for (const prop of properties) {
      code += `    public ${this.mapType(prop.type)} ${prop.name} { get; set; }\n`;
    }

    if (operations.length > 0) {
      code += '\n';
    }

    for (const op of operations) {
      const params = op.parameters.map(p => `${this.mapType(p.type)} ${p.name}`).join(', ');
      code += `    public ${this.mapType(op.returnType)} ${op.name}(${params})\n`;
      code += '    {\n';
      code += '        // TODO: Implement\n';
      code += '    }\n';
    }

    code += '}\n';
    return code;
  }

  private mapType(type: string): string {
    const typeMap: Record<string, string> = {
      'string': 'string',
      'int': 'int',
      'boolean': 'bool',
      'void': 'void',
      'any': 'object',
    };
    return typeMap[type.toLowerCase()] || type;
  }
}

export function createGenerator(language: Language): BaseCodeGenerator {
  // Placeholder - would need model and config
  throw new Error('Use language-specific generator classes directly');
}