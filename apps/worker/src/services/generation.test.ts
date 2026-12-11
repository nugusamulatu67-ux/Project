import { describe, it, expect } from 'vitest';
import { Language } from '@uml-platform/core';
import { forwardGenerate, reverseGenerate, normalizeLanguage } from './generation';

const MERMAID = `
classDiagram
  class User {
    +String id
    +String email
    +login(): boolean
  }
  class Project {
    +String name
  }
  User "1" -- "many" Project : owns
`;

describe('forwardGenerate (worker integration)', () => {
  it('parses Mermaid and generates TypeScript files', async () => {
    const result = await forwardGenerate({
      diagramContent: MERMAID,
      diagramFormat: 'MERMAID',
      language: Language.TYPESCRIPT,
    });
    const user = result.files.find(f => f.path.endsWith('User.ts'));
    expect(user?.content).toContain('class User');
    expect(user?.content).toContain('email');
    expect(result.files.some(f => f.path.endsWith('Project.ts'))).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('generates Python from JSON-stored diagrams (reader-free hydration)', async () => {
    const json = JSON.stringify({
      metadata: { name: 'Stored', version: '1.0.0', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      elements: [{
        id: 'Account', type: 'CLASS', name: 'Account',
        properties: { balance: { name: 'balance', type: 'number', visibility: 'PRIVATE', isStatic: false, isReadOnly: false } },
        operations: [], annotations: [],
      }],
      relationships: [],
      diagrams: {},
    });
    const result = await forwardGenerate({ diagramContent: json, diagramFormat: 'JSON', language: Language.PYTHON });
    expect(result.files.some(f => f.content.includes('class Account'))).toBe(true);
  });

  it('throws on empty diagram and unsupported language', async () => {
    await expect(forwardGenerate({ diagramContent: 'classDiagram\n', diagramFormat: 'MERMAID', language: Language.TYPESCRIPT }))
      .rejects.toThrow(/no elements/i);
    await expect(forwardGenerate({ diagramContent: MERMAID, diagramFormat: 'MERMAID', language: Language.GO }))
      .rejects.toThrow(/Unsupported language/);
  });
});

describe('reverseGenerate (worker integration)', () => {
  it('parses TypeScript sources and renders a Mermaid class diagram', async () => {
    const out = await reverseGenerate({
      files: {
        'src/user.ts': `
          export class User {
            private email: string;
            public login(): boolean { return true; }
          }
        `,
        'src/project.ts': `
          export class Project {
            public owner: User;
            public name: string;
          }
        `,
      },
      language: Language.TYPESCRIPT,
      format: 'MERMAID',
    });
    expect(out.content).toContain('classDiagram');
    expect(out.content).toContain('class User');
    expect(out.content).toContain('class Project');
    expect(out.model.elements.get('User')?.operations.some(o => o.name === 'login')).toBe(true);
    // Association inferred from typed property owner: User
    expect(out.model.relationships.some(r => r.type === 'ASSOCIATION')).toBe(true);
  });

  it('renders PlantUML for Java sources', async () => {
    const out = await reverseGenerate({
      files: {
        'User.java': 'public class User { private String email; public String getEmail() { return email; } }',
      },
      language: Language.JAVA,
      format: 'PLANTUML',
    });
    expect(out.content).toContain('@startuml');
    expect(out.content).toContain('class User');
  });

  it('throws when no files are provided', async () => {
    await expect(reverseGenerate({ files: {}, language: Language.TYPESCRIPT }))
      .rejects.toThrow(/No input files/);
  });
});

describe('normalizeLanguage', () => {
  it('accepts supported languages case-insensitively', () => {
    expect(normalizeLanguage('typescript')).toBe(Language.TYPESCRIPT);
    expect(() => normalizeLanguage('GO')).toThrow(/Unsupported/);
  });
});
