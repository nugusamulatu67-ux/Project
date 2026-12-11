import { UMLModel, UMLNode, UMLRelationship, Language, GenerationConfig, GeneratedFile, GenerationResult, RelationshipType, UMLNodeType } from '@uml-platform/core';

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

  protected getRelationshipsForElement(elementId: string, type?: RelationshipType): UMLRelationship[] {
    return this.model.relationships.filter(r => 
      (r.source === elementId || r.target === elementId) && 
      (!type || r.type === type)
    );
  }

  protected getSuperClass(elementId: string): string | undefined {
    const rels = this.getRelationshipsForElement(elementId, RelationshipType.GENERALIZATION);
    const superRel = rels.find(r => r.source === elementId);
    return superRel ? superRel.target : undefined;
  }

  protected getInterfaces(elementId: string): string[] {
    const rels = this.getRelationshipsForElement(elementId, RelationshipType.REALIZATION);
    return rels.filter(r => r.source === elementId).map(r => r.target);
  }

  protected getAssociations(elementId: string): UMLRelationship[] {
    return this.getRelationshipsForElement(elementId).filter(r => 
      r.type === RelationshipType.ASSOCIATION || 
      r.type === RelationshipType.AGGREGATION || 
      r.type === RelationshipType.COMPOSITION
    );
  }
}

export class TypeScriptGenerator extends BaseCodeGenerator {
  async generate(model: UMLModel, config: GenerationConfig): Promise<GenerationResult> {
    const files: GeneratedFile[] = [];

    for (const [id, element] of model.elements) {
      if (element.type === 'CLASS' || element.type === 'INTERFACE' || element.type === 'ENUM' || element.type === 'ABSTRACT_CLASS') {
        const content = this.generateClass(element, model, config);
        const fileName = `${element.name}.ts`;
        files.push(this.createFile(`${config.outputPath}/${fileName}`, content, Language.TYPESCRIPT));
      }
    }

    // Generate index file
    const indexContent = this.generateIndex(model);
    files.push(this.createFile(`${config.outputPath}/index.ts`, indexContent, Language.TYPESCRIPT));

    return { files, warnings: [], errors: [] };
  }

  private generateClass(element: UMLNode, model: UMLModel, config: GenerationConfig): string {
    const properties = Array.from(element.properties.values());
    const operations = element.operations;
    const superClass = this.getSuperClass(element.id);
    const interfaces = this.getInterfaces(element.id);
    const associations = this.getAssociations(element.id);

    let code = '';

    // Imports
    const imports = new Set<string>();
    if (superClass) {
      imports.add(superClass);
    }
    for (const iface of interfaces) {
      imports.add(iface);
    }
    for (const assoc of associations) {
      const targetName = assoc.source === element.id ? assoc.target : assoc.source;
      if (targetName !== element.name) {
        imports.add(targetName);
      }
    }

    if (imports.size > 0) {
      for (const imp of imports) {
        code += `import { ${imp} } from './${imp}';\n`;
      }
      code += '\n';
    }

    // Class declaration
    let classDecl = '';
    if (element.type === 'INTERFACE') {
      classDecl = `export interface ${element.name}`;
    } else if (element.type === 'ENUM') {
      classDecl = `export enum ${element.name}`;
    } else if (element.type === 'ABSTRACT_CLASS') {
      classDecl = `export abstract class ${element.name}`;
    } else {
      classDecl = `export class ${element.name}`;
    }

    if (superClass && element.type !== 'INTERFACE' && element.type !== 'ENUM') {
      classDecl += ` extends ${superClass}`;
    }

    if (interfaces.length > 0 && element.type !== 'INTERFACE' && element.type !== 'ENUM') {
      classDecl += ` implements ${interfaces.join(', ')}`;
    }

    code += classDecl + ' {\n';

    // Enum values
    if (element.type === 'ENUM') {
      for (const prop of properties) {
        code += `  ${prop.name.toUpperCase()} = "${prop.name}",\n`;
      }
      code += '}\n';
      return code;
    }

    // Properties
    for (const prop of properties) {
      const visibility = this.getVisibilityModifier(prop.visibility);
      const staticMod = prop.isStatic ? 'static ' : '';
      const readonlyMod = prop.isReadOnly ? 'readonly ' : '';
      code += `  ${visibility}${staticMod}${readonlyMod}${prop.name}: ${this.mapType(prop.type)};\n`;
    }

    // Association properties
    for (const assoc of associations) {
      const targetName = assoc.source === element.id ? assoc.target : assoc.source;
      const propName = targetName.charAt(0).toLowerCase() + targetName.slice(1);
      if (assoc.type === 'COMPOSITION' || assoc.type === 'AGGREGATION') {
        code += `  ${propName}: ${targetName};\n`;
      } else {
        code += `  ${propName}?: ${targetName};\n`;
      }
    }

    if (properties.length > 0 || associations.length > 0) {
      code += '\n';
    }

    // Constructor
    if (element.type !== 'INTERFACE') {
      code += '  constructor() {\n';
      for (const prop of properties) {
        if (prop.defaultValue) {
          code += `    this.${prop.name} = ${prop.defaultValue};\n`;
        }
      }
      code += '  }\n\n';
    }

    // Methods
    for (const op of operations) {
      const visibility = this.getVisibilityModifier(op.visibility);
      const staticMod = op.isStatic ? 'static ' : '';
      const abstractMod = op.isAbstract ? 'abstract ' : '';
      const params = op.parameters.map(p => `${p.name}: ${this.mapType(p.type)}`).join(', ');
      code += `  ${visibility}${staticMod}${abstractMod}${op.name}(${params}): ${this.mapType(op.returnType)} {\n`;
      if (op.isAbstract) {
        code += '    // Abstract method\n';
      } else {
        code += '    // TODO: Implement\n';
      }
      code += '  }\n\n';
    }

    code += '}\n';
    return code;
  }

  private generateIndex(model: UMLModel): string {
    let code = '';
    for (const [id, element] of model.elements) {
      if (element.type === 'CLASS' || element.type === 'INTERFACE' || element.type === 'ENUM' || element.type === 'ABSTRACT_CLASS') {
        code += `export * from './${element.name}';\n`;
      }
    }
    return code;
  }

  private getVisibilityModifier(visibility: string): string {
    switch (visibility) {
      case 'PRIVATE': return 'private ';
      case 'PROTECTED': return 'protected ';
      case 'PACKAGE': return '';
      default: return 'public ';
    }
  }

  private mapType(type: string): string {
    const typeMap: Record<string, string> = {
      'string': 'string',
      'int': 'number',
      'integer': 'number',
      'float': 'number',
      'double': 'number',
      'boolean': 'boolean',
      'bool': 'boolean',
      'void': 'void',
      'any': 'any',
      'date': 'Date',
      'datetime': 'Date',
    };
    return typeMap[type.toLowerCase()] || type;
  }
}

export class PythonGenerator extends BaseCodeGenerator {
  async generate(model: UMLModel, config: GenerationConfig): Promise<GenerationResult> {
    const files: GeneratedFile[] = [];

    for (const [id, element] of model.elements) {
      if (element.type === 'CLASS' || element.type === 'INTERFACE' || element.type === 'ENUM' || element.type === 'ABSTRACT_CLASS') {
        const content = this.generateClass(element, model);
        const fileName = element.name.toLowerCase().replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
        files.push(this.createFile(`${config.outputPath}/${fileName}.py`, content, Language.PYTHON));
      }
    }

    // Generate __init__.py
    const initContent = this.generateInit(model);
    files.push(this.createFile(`${config.outputPath}/__init__.py`, initContent, Language.PYTHON));

    return { files, warnings: [], errors: [] };
  }

  private generateClass(element: UMLNode, model: UMLModel): string {
    const properties = Array.from(element.properties.values());
    const operations = element.operations;
    const superClass = this.getSuperClass(element.id);
    const interfaces = this.getInterfaces(element.id);

    let code = '';

    // Imports
    if (superClass || interfaces.length > 0) {
      code += 'from typing import Optional, List, Dict, Any\n\n';
    }

    // Class declaration
    let classDecl = `class ${element.name}`;
    if (superClass) {
      classDecl += `(${superClass})`;
    } else if (interfaces.length > 0) {
      classDecl += `(${interfaces.join(', ')})`;
    }
    code += classDecl + ':\n';

    // Docstring
    code += `    """${element.name} class."""\n\n`;

    // __init__ method
    code += '    def __init__(self):\n';
    for (const prop of properties) {
      const defaultVal = prop.defaultValue || 'None';
      code += `        self.${prop.name}: ${this.mapType(prop.type)} = ${defaultVal}\n`;
    }

    // Association properties
    const associations = this.getAssociations(element.id);
    for (const assoc of associations) {
      const targetName = assoc.source === element.id ? assoc.target : assoc.source;
      const propName = targetName.charAt(0).toLowerCase() + targetName.slice(1);
      code += `        self.${propName}: Optional[${targetName}] = None\n`;
    }

    if (properties.length === 0 && associations.length === 0) {
      code += '        pass\n';
    }

    code += '\n';

    // Methods
    for (const op of operations) {
      const params = op.parameters.map(p => `${p.name}: ${this.mapType(p.type)}`).join(', ');
      const paramsStr = params ? `, ${params}` : '';
      code += `    def ${op.name}(self${paramsStr}) -> ${this.mapType(op.returnType)}:\n`;
      code += '        """TODO: Implement."""\n';
      code += '        pass\n\n';
    }

    return code;
  }

  private generateInit(model: UMLModel): string {
    let code = '';
    for (const [id, element] of model.elements) {
      if (element.type === 'CLASS' || element.type === 'INTERFACE' || element.type === 'ENUM' || element.type === 'ABSTRACT_CLASS') {
        const fileName = element.name.toLowerCase().replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
        code += `from .${fileName} import ${element.name}\n`;
      }
    }
    return code;
  }

  private mapType(type: string): string {
    const typeMap: Record<string, string> = {
      'string': 'str',
      'int': 'int',
      'integer': 'int',
      'float': 'float',
      'double': 'float',
      'boolean': 'bool',
      'bool': 'bool',
      'void': 'None',
      'any': 'Any',
      'date': 'datetime',
      'datetime': 'datetime',
    };
    return typeMap[type.toLowerCase()] || type;
  }
}

export class JavaGenerator extends BaseCodeGenerator {
  async generate(model: UMLModel, config: GenerationConfig): Promise<GenerationResult> {
    const files: GeneratedFile[] = [];

    for (const [id, element] of model.elements) {
      if (element.type === 'CLASS' || element.type === 'INTERFACE' || element.type === 'ENUM' || element.type === 'ABSTRACT_CLASS') {
        const content = this.generateClass(element, model);
        files.push(this.createFile(`${config.outputPath}/${element.name}.java`, content, Language.JAVA));
      }
    }

    return { files, warnings: [], errors: [] };
  }

  private generateClass(element: UMLNode, model: UMLModel): string {
    const properties = Array.from(element.properties.values());
    const operations = element.operations;
    const superClass = this.getSuperClass(element.id);
    const interfaces = this.getInterfaces(element.id);

    let code = '';

    // Package declaration
    code += 'package com.example.model;\n\n';

    // Imports
    code += 'import java.util.*;\n\n';

    // Class declaration
    let classDecl = '';
    if (element.type === 'INTERFACE') {
      classDecl = `public interface ${element.name}`;
    } else if (element.type === 'ENUM') {
      classDecl = `public enum ${element.name}`;
    } else if (element.type === 'ABSTRACT_CLASS') {
      classDecl = `public abstract class ${element.name}`;
    } else {
      classDecl = `public class ${element.name}`;
    }

    if (superClass && element.type !== 'INTERFACE' && element.type !== 'ENUM') {
      classDecl += ` extends ${superClass}`;
    }

    if (interfaces.length > 0 && element.type !== 'INTERFACE' && element.type !== 'ENUM') {
      classDecl += ` implements ${interfaces.join(', ')}`;
    }

    code += classDecl + ' {\n';

    // Enum values
    if (element.type === 'ENUM') {
      const enumValues = properties.map(p => p.name).join(', ');
      code += `    ${enumValues};\n`;
      code += '}\n';
      return code;
    }

    // Fields
    for (const prop of properties) {
      const visibility = this.getVisibilityModifier(prop.visibility);
      const staticMod = prop.isStatic ? 'static ' : '';
      const finalMod = prop.isReadOnly ? 'final ' : '';
      code += `    ${visibility}${staticMod}${finalMod}${this.mapType(prop.type)} ${prop.name};\n`;
    }

    // Association fields
    const associations = this.getAssociations(element.id);
    for (const assoc of associations) {
      const targetName = assoc.source === element.id ? assoc.target : assoc.source;
      const propName = targetName.charAt(0).toLowerCase() + targetName.slice(1);
      code += `    private ${targetName} ${propName};\n`;
    }

    if (properties.length > 0 || associations.length > 0) {
      code += '\n';
    }

    // Constructor
    if (element.type !== 'INTERFACE') {
      code += `    public ${element.name}() {\n`;
      code += '        // Default constructor\n';
      code += '    }\n\n';
    }

    // Getters and setters
    for (const prop of properties) {
      const type = this.mapType(prop.type);
      const capitalizedName = prop.name.charAt(0).toUpperCase() + prop.name.slice(1);
      code += `    public ${type} get${capitalizedName}() {\n`;
      code += `        return ${prop.name};\n`;
      code += '    }\n\n';
      code += `    public void set${capitalizedName}(${type} ${prop.name}) {\n`;
      code += `        this.${prop.name} = ${prop.name};\n`;
      code += '    }\n\n';
    }

    // Methods
    for (const op of operations) {
      const visibility = this.getVisibilityModifier(op.visibility);
      const staticMod = op.isStatic ? 'static ' : '';
      const abstractMod = op.isAbstract ? 'abstract ' : '';
      const params = op.parameters.map(p => `${this.mapType(p.type)} ${p.name}`).join(', ');
      code += `    ${visibility}${staticMod}${abstractMod}${this.mapType(op.returnType)} ${op.name}(${params}) {\n`;
      if (op.isAbstract) {
        code += '        // Abstract method\n';
      } else {
        code += '        // TODO: Implement\n';
        if (op.returnType.toLowerCase() !== 'void') {
          code += '        return null;\n';
        }
      }
      code += '    }\n\n';
    }

    code += '}\n';
    return code;
  }

  private getVisibilityModifier(visibility: string): string {
    switch (visibility) {
      case 'PRIVATE': return 'private ';
      case 'PROTECTED': return 'protected ';
      case 'PACKAGE': return '';
      default: return 'public ';
    }
  }

  private mapType(type: string): string {
    const typeMap: Record<string, string> = {
      'string': 'String',
      'int': 'int',
      'integer': 'int',
      'float': 'float',
      'double': 'double',
      'boolean': 'boolean',
      'bool': 'boolean',
      'void': 'void',
      'any': 'Object',
      'date': 'Date',
      'datetime': 'Date',
    };
    return typeMap[type.toLowerCase()] || type;
  }
}

export class CSharpGenerator extends BaseCodeGenerator {
  async generate(model: UMLModel, config: GenerationConfig): Promise<GenerationResult> {
    const files: GeneratedFile[] = [];

    for (const [id, element] of model.elements) {
      if (element.type === 'CLASS' || element.type === 'INTERFACE' || element.type === 'ENUM' || element.type === 'ABSTRACT_CLASS') {
        const content = this.generateClass(element, model);
        files.push(this.createFile(`${config.outputPath}/${element.name}.cs`, content, Language.CSHARP));
      }
    }

    return { files, warnings: [], errors: [] };
  }

  private generateClass(element: UMLNode, model: UMLModel): string {
    const properties = Array.from(element.properties.values());
    const operations = element.operations;
    const superClass = this.getSuperClass(element.id);
    const interfaces = this.getInterfaces(element.id);

    let code = '';

    // Using statements
    code += 'using System;\n';
    code += 'using System.Collections.Generic;\n\n';

    // Namespace
    code += 'namespace Example.Models;\n\n';

    // Class declaration
    let classDecl = '';
    if (element.type === 'INTERFACE') {
      classDecl = `public interface ${element.name}`;
    } else if (element.type === 'ENUM') {
      classDecl = `public enum ${element.name}`;
    } else if (element.type === 'ABSTRACT_CLASS') {
      classDecl = `public abstract class ${element.name}`;
    } else {
      classDecl = `public class ${element.name}`;
    }

    if (superClass && element.type !== 'INTERFACE' && element.type !== 'ENUM') {
      classDecl += ` : ${superClass}`;
    }

    if (interfaces.length > 0 && element.type !== 'INTERFACE' && element.type !== 'ENUM') {
      const separator = superClass ? ', ' : ' : ';
      classDecl += `${separator}${interfaces.join(', ')}`;
    }

    code += classDecl + '\n{\n';

    // Enum values
    if (element.type === 'ENUM') {
      const enumValues = properties.map(p => `    ${p.name}`).join(',\n');
      code += `${enumValues}\n`;
      code += '}\n';
      return code;
    }

    // Properties
    for (const prop of properties) {
      const type = this.mapType(prop.type);
      code += `    public ${type} ${prop.name} { get; set; }\n`;
    }

    // Association properties
    const associations = this.getAssociations(element.id);
    for (const assoc of associations) {
      const targetName = assoc.source === element.id ? assoc.target : assoc.source;
      code += `    public ${targetName} ${targetName} { get; set; }\n`;
    }

    if (properties.length > 0 || associations.length > 0) {
      code += '\n';
    }

    // Constructor
    if (element.type !== 'INTERFACE') {
      code += `    public ${element.name}()\n`;
      code += '    {\n';
      code += '        // Default constructor\n';
      code += '    }\n\n';
    }

    // Methods
    for (const op of operations) {
      const params = op.parameters.map(p => `${this.mapType(p.type)} ${p.name}`).join(', ');
      code += `    public ${this.mapType(op.returnType)} ${op.name}(${params})\n`;
      code += '    {\n';
      code += '        // TODO: Implement\n';
      if (op.returnType.toLowerCase() !== 'void') {
        code += '        return default;\n';
      }
      code += '    }\n\n';
    }

    code += '}\n';
    return code;
  }

  private mapType(type: string): string {
    const typeMap: Record<string, string> = {
      'string': 'string',
      'int': 'int',
      'integer': 'int',
      'float': 'float',
      'double': 'double',
      'boolean': 'bool',
      'bool': 'bool',
      'void': 'void',
      'any': 'object',
      'date': 'DateTime',
      'datetime': 'DateTime',
    };
    return typeMap[type.toLowerCase()] || type;
  }
}

export function createGenerator(language: Language, model: UMLModel, config: GenerationConfig): BaseCodeGenerator {
  switch (language) {
    case Language.TYPESCRIPT:
    case Language.JAVASCRIPT:
      return new TypeScriptGenerator(model, config);
    case Language.PYTHON:
      return new PythonGenerator(model, config);
    case Language.JAVA:
      return new JavaGenerator(model, config);
    case Language.CSHARP:
      return new CSharpGenerator(model, config);
    default:
      throw new Error(`Unsupported language for code generation: ${language}`);
  }
}

export async function generateCode(model: UMLModel, config: GenerationConfig): Promise<GenerationResult> {
  return createGenerator(config.language, model, config).generate(model, config);
}