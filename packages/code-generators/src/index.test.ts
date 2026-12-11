import { describe, it, expect } from 'vitest';
import { UMLModel, Language, GenerationConfig, Visibility } from '@uml-platform/core';
import { createGenerator, generateCode, TypeScriptGenerator, PythonGenerator, JavaGenerator, CSharpGenerator } from './index';

function sampleModel(): UMLModel {
  const elements = new Map();
  elements.set('Named', {
    id: 'Named', type: 'INTERFACE', name: 'Named',
    properties: new Map([['name', { name: 'name', type: 'string', visibility: 'PUBLIC' as Visibility, isStatic: false, isReadOnly: false }]]),
    operations: [], annotations: [],
  });
  elements.set('Base', {
    id: 'Base', type: 'ABSTRACT_CLASS', name: 'Base',
    properties: new Map([['id', { name: 'id', type: 'string', visibility: 'PROTECTED' as Visibility, isStatic: false, isReadOnly: false }]]),
    operations: [], annotations: [],
  });
  elements.set('User', {
    id: 'User', type: 'CLASS', name: 'User',
    properties: new Map([
      ['email', { name: 'email', type: 'string', visibility: 'PRIVATE' as Visibility, isStatic: false, isReadOnly: false }],
      ['age', { name: 'age', type: 'number', visibility: 'PRIVATE' as Visibility, isStatic: false, isReadOnly: false }],
    ]),
    operations: [{ name: 'login', returnType: 'boolean', visibility: 'PUBLIC' as Visibility, isStatic: false, isAbstract: false, parameters: [] }],
    annotations: [],
  });
  return {
    metadata: { name: 'Sample', version: '1.0.0', createdAt: new Date(), updatedAt: new Date() },
    elements,
    relationships: [
      { id: 'r1', type: 'GENERALIZATION' as const, source: 'User', target: 'Base', properties: new Map() },
      { id: 'r2', type: 'REALIZATION' as const, source: 'User', target: 'Named', properties: new Map() },
    ],
    diagrams: new Map(),
  };
}

function config(language: Language): GenerationConfig {
  return { language, outputPath: 'src', options: {} };
}

function fileFor(result: Awaited<ReturnType<typeof generateCode>>, name: string) {
  return result.files.find(f => f.path.endsWith(name));
}

describe('TypeScriptGenerator', () => {
  it('generates class with extends/implements and members', async () => {
    const model = sampleModel();
    const result = await new TypeScriptGenerator(model, config(Language.TYPESCRIPT)).generate(model, config(Language.TYPESCRIPT));
    const user = fileFor(result, 'User.ts');
    expect(user?.content).toContain('export class User');
    expect(user?.content).toContain('extends Base');
    expect(user?.content).toContain('implements Named');
    expect(user?.content).toContain('email');
    expect(user?.content).toContain('login');
    expect(fileFor(result, 'index.ts')).toBeDefined();
  });

  it('generates interface file', async () => {
    const model = sampleModel();
    const result = await generateCode(model, config(Language.TYPESCRIPT));
    expect(fileFor(result, 'Named.ts')?.content).toContain('export interface Named');
  });
});

describe('PythonGenerator', () => {
  it('generates classes with inheritance', async () => {
    const model = sampleModel();
    const result = await generateCode(model, config(Language.PYTHON));
    const user = fileFor(result, 'user.py') ?? result.files.find(f => f.content.includes('class User'));
    expect(user?.content).toContain('class User');
    expect(user?.content).toContain('Base');
    expect(user?.content).toContain('email');
  });
});

describe('JavaGenerator', () => {
  it('generates class with getters/setters and extends', async () => {
    const model = sampleModel();
    const result = await generateCode(model, config(Language.JAVA));
    const user = result.files.find(f => f.path.endsWith('User.java'));
    expect(user?.content).toContain('class User');
    expect(user?.content).toContain('extends Base');
    expect(user?.content).toContain('getEmail');
    expect(user?.content).toContain('setEmail');
  });
});

describe('CSharpGenerator', () => {
  it('generates class with properties', async () => {
    const model = sampleModel();
    const result = await generateCode(model, config(Language.CSHARP));
    const user = result.files.find(f => f.path.endsWith('User.cs'));
    expect(user?.content).toContain('class User');
    expect(user?.content).toContain('email');
  });
});

describe('createGenerator factory', () => {
  it('returns the right generator per language', () => {
    const model = sampleModel();
    expect(createGenerator(Language.TYPESCRIPT, model, config(Language.TYPESCRIPT))).toBeInstanceOf(TypeScriptGenerator);
    expect(createGenerator(Language.PYTHON, model, config(Language.PYTHON))).toBeInstanceOf(PythonGenerator);
    expect(createGenerator(Language.JAVA, model, config(Language.JAVA))).toBeInstanceOf(JavaGenerator);
    expect(createGenerator(Language.CSHARP, model, config(Language.CSHARP))).toBeInstanceOf(CSharpGenerator);
  });

  it('throws for unsupported languages', () => {
    const model = sampleModel();
    expect(() => createGenerator(Language.GO, model, config(Language.GO))).toThrow(/Unsupported language/);
  });
});
