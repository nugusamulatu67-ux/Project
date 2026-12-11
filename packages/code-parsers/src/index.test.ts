import { describe, it, expect } from 'vitest';
import { Language } from '@uml-platform/core';
import { TypeScriptParser, PythonParser, JavaParser, CSharpParser, parseCode } from './index';

describe('TypeScriptParser', () => {
  it('parses class, interface, members and inheritance', async () => {
    const parser = new TypeScriptParser();
    const model = await parser.parse(`
      export interface Shape { area(): number; }
      export abstract class Base { protected id: string; abstract describe(): string; }
      export class Circle extends Base implements Shape {
        private radius: number = 0;
        public area(): number { return 0; }
      }
    `, Language.TYPESCRIPT);
    const circle = model.elements.get('Circle');
    expect(circle?.type).toBe('CLASS');
    expect(circle?.properties.get('radius')?.visibility).toBe('PRIVATE');
    expect(circle?.operations.some(o => o.name === 'area')).toBe(true);
    expect(model.elements.get('Shape')?.type).toBe('INTERFACE');
    expect(model.relationships.some(r => r.type === 'GENERALIZATION')).toBe(true);
    expect(model.relationships.some(r => r.type === 'REALIZATION')).toBe(true);
  });
});

describe('PythonParser', () => {
  it('parses dataclass-style class with inheritance', async () => {
    const model = await new PythonParser().parse(`
class Animal:
    def __init__(self):
        self.name: str = ""
    def speak(self) -> str:
        pass

class Dog(Animal):
    def bark(self) -> str:
        pass
`, Language.PYTHON);
    expect(model.elements.get('Dog')).toBeDefined();
    expect(model.elements.get('Animal')?.properties.get('name')?.type).toBe('str');
    expect(model.relationships.some(r => r.type === 'GENERALIZATION')).toBe(true);
  });
});

describe('JavaParser', () => {
  it('parses fields, methods and implemented interface', async () => {
    const model = await new JavaParser().parse(`
public interface Drawable { void draw(); }
public class Canvas implements Drawable {
    private int width;
    public void draw() { }
    public int getWidth() { return width; }
}
`, Language.JAVA);
    const canvas = model.elements.get('Canvas');
    expect(canvas?.properties.get('width')?.visibility).toBe('PRIVATE');
    expect(canvas?.operations.map(o => o.name)).toContain('draw');
    expect(model.relationships.some(r => r.type === 'REALIZATION')).toBe(true);
  });
});

describe('CSharpParser', () => {
  it('parses auto-properties and methods', async () => {
    const model = await new CSharpParser().parse(`
public class User
{
    public string Name { get; set; }
    public int GetAge() { return 0; }
}
`, Language.CSHARP);
    const user = model.elements.get('User');
    expect(user?.properties.get('Name')?.type).toBe('string');
    expect(user?.operations.some(o => o.name === 'GetAge')).toBe(true);
  });
});

describe('parseCode factory', () => {
  it('routes by language', async () => {
    const model = await parseCode('class Foo { }', Language.TYPESCRIPT);
    expect(model.elements.has('Foo')).toBe(true);
  });
});
