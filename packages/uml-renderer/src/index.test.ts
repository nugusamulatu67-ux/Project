import { describe, it, expect } from 'vitest';
import { UMLModel, DiagramType, DiagramFormat, Visibility } from '@uml-platform/core';
import { MermaidRenderer, PlantUMLRenderer, XmiRenderer, SvgRenderer, createRenderer, renderDiagram } from './index';

function sampleModel(): UMLModel {
  const elements = new Map();
  elements.set('User', {
    id: 'User', type: 'CLASS' as const, name: 'User',
    properties: new Map([['email', { name: 'email', type: 'string', visibility: 'PRIVATE' as Visibility, isStatic: false, isReadOnly: false }]]),
    operations: [{ name: 'login', returnType: 'boolean', visibility: 'PUBLIC' as Visibility, isStatic: false, isAbstract: false, parameters: [] }],
    annotations: [],
  });
  elements.set('Project', {
    id: 'Project', type: 'CLASS' as const, name: 'Project',
    properties: new Map(), operations: [], annotations: [],
  });
  return {
    metadata: { name: 'Sample', version: '1.0.0', createdAt: new Date(), updatedAt: new Date() },
    elements,
    relationships: [{ id: 'r1', type: 'ASSOCIATION' as const, source: 'User', target: 'Project', name: 'owns', properties: new Map() }],
    diagrams: new Map(),
  };
}

describe('MermaidRenderer', () => {
  it('renders a class diagram with members and relations', () => {
    const out = new MermaidRenderer(sampleModel()).render(sampleModel(), DiagramFormat.MERMAID, DiagramType.CLASS);
    expect(out).toContain('classDiagram');
    expect(out).toContain('class User');
    expect(out).toContain('email');
    expect(out).toContain('User -- Project');
  });
});

describe('PlantUMLRenderer', () => {
  it('renders @startuml/@enduml', () => {
    const out = new PlantUMLRenderer(sampleModel()).render(sampleModel(), DiagramFormat.PLANTUML, DiagramType.CLASS);
    expect(out).toContain('@startuml');
    expect(out).toContain('@enduml');
  });
});

describe('XmiRenderer', () => {
  it('renders XMI with packaged elements', () => {
    const out = new XmiRenderer(sampleModel()).render(sampleModel(), DiagramFormat.XMI, DiagramType.CLASS);
    expect(out).toContain('xmi:XMI');
    expect(out).toContain('name="User"');
    expect(out).toContain('uml:Association');
  });
});

describe('SvgRenderer', () => {
  it('renders non-empty SVG with boxes', () => {
    const svg = new SvgRenderer(sampleModel()).exportSVG(sampleModel(), DiagramType.CLASS);
    expect(svg).toContain('<svg');
    expect(svg).toContain('User');
    expect(svg).toContain('<rect');
  });

  it('renders a valid PNG', () => {
    const png = new SvgRenderer(sampleModel()).exportPNG(sampleModel(), DiagramType.CLASS);
    expect(png.length).toBeGreaterThan(100);
    // PNG signature
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(png.toString('ascii', 12, 16)).toBe('IHDR');
  });
});

describe('renderDiagram / createRenderer', () => {
  it('dispatches by format', () => {
    const m = sampleModel();
    expect(renderDiagram(m, DiagramFormat.JSON, DiagramType.CLASS)).toContain('"User"');
    expect(createRenderer(m, DiagramFormat.PLANTUML).render(m, DiagramFormat.PLANTUML, DiagramType.CLASS)).toContain('@startuml');
  });
});
