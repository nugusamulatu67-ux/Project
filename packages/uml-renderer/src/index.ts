import { UMLModel, UMLNode, UMLRelationship, DiagramType, DiagramFormat, Visibility, RelationshipType } from '@uml-platform/core';
import { deflateSync } from 'node:zlib';

export interface UMLRenderer {
  render(model: UMLModel, format: DiagramFormat, diagramType: DiagramType): string;
  exportSVG(model: UMLModel, diagramType: DiagramType): string;
  exportPNG(model: UMLModel, diagramType: DiagramType): Buffer;
}

export abstract class BaseRenderer implements UMLRenderer {
  protected model: UMLModel;
  constructor(model: UMLModel) {
    this.model = model;
  }
  abstract render(model: UMLModel, format: DiagramFormat, diagramType: DiagramType): string;
  exportSVG(model: UMLModel, diagramType: DiagramType): string {
    return new SvgRenderer(model).exportSVG(model, diagramType);
  }
  exportPNG(model: UMLModel, diagramType: DiagramType): Buffer {
    return new SvgRenderer(model).exportPNG(model, diagramType);
  }
}

export function resolveElement(model: UMLModel, idOrName: string): UMLNode | undefined {
  return model.elements.get(idOrName) ?? [...model.elements.values()].find(e => e.name === idOrName);
}

export function elementName(model: UMLModel, idOrName: string): string {
  return resolveElement(model, idOrName)?.name ?? idOrName;
}

export function visibilitySymbol(v?: Visibility): string {
  switch (v) {
    case 'PRIVATE': return '-';
    case 'PROTECTED': return '#';
    case 'PACKAGE': return '~';
    default: return '+';
  }
}

export function memberLines(element: UMLNode): string[] {
  const lines: string[] = [];
  for (const prop of element.properties.values()) {
    lines.push(`${visibilitySymbol(prop.visibility)}${prop.isStatic ? '$' : ''}${prop.name} : ${prop.type}`);
  }
  for (const op of element.operations) {
    const params = op.parameters.map(p => `${p.type} ${p.name}`).join(', ');
    lines.push(`${visibilitySymbol(op.visibility)}${op.name}(${params}) : ${op.returnType}`);
  }
  return lines;
}

function isClassLike(e: UMLNode): boolean {
  return ['CLASS', 'INTERFACE', 'ABSTRACT_CLASS', 'ENUM', 'DATA_TYPE', 'PRIMITIVE_TYPE'].includes(e.type);
}

function displayElements(model: UMLModel, diagramType: DiagramType): UMLNode[] {
  const all = [...model.elements.values()];
  switch (diagramType) {
    case DiagramType.CLASS:
      return all.filter(isClassLike);
    case DiagramType.SEQUENCE:
      return all.filter(e => ['LIFELINE', 'ACTOR', 'CLASS', 'INTERFACE'].includes(e.type));
    case DiagramType.STATE:
      return all.filter(e => ['STATE', 'INITIAL_STATE', 'FINAL_STATE', 'CHOICE', 'JUNCTION', 'FORK', 'JOIN'].includes(e.type));
    case DiagramType.ACTIVITY:
      return all.filter(e => ['ACTION', 'DECISION', 'MERGE', 'FORK', 'JOIN', 'INITIAL_STATE', 'FINAL_STATE', 'PARTITION'].includes(e.type));
    default:
      return all;
  }
}

function includedRelationships(model: UMLModel, elements: UMLNode[]): UMLRelationship[] {
  const ids = new Set(elements.map(e => e.id));
  const names = new Set(elements.map(e => e.name));
  return model.relationships.filter(r => (ids.has(r.source) || names.has(r.source)) && (ids.has(r.target) || names.has(r.target)));
}

function mermaidRelOperator(type: RelationshipType): string {
  switch (type) {
    case RelationshipType.GENERALIZATION: return '<|--';
    case RelationshipType.REALIZATION: return '<|..';
    case RelationshipType.COMPOSITION: return '*--';
    case RelationshipType.AGGREGATION: return 'o--';
    case RelationshipType.DEPENDENCY: return '-->';
    case RelationshipType.MESSAGE: return '->>';
    case RelationshipType.TRANSITION: return '-->';
    default: return '--';
  }
}

function plantumlRelOperator(type: RelationshipType): string {
  switch (type) {
    case RelationshipType.GENERALIZATION: return '<|--';
    case RelationshipType.REALIZATION: return '<|..';
    case RelationshipType.COMPOSITION: return '*--';
    case RelationshipType.AGGREGATION: return 'o--';
    case RelationshipType.DEPENDENCY: return '-->';
    default: return '--';
  }
}

export class MermaidRenderer extends BaseRenderer {
  render(model: UMLModel, _format: DiagramFormat, diagramType: DiagramType): string {
    switch (diagramType) {
      case DiagramType.SEQUENCE: return this.renderSequence(model);
      case DiagramType.STATE: return this.renderState(model);
      case DiagramType.ACTIVITY: return this.renderActivity(model);
      default: return this.renderClass(model);
    }
  }

  private renderClass(model: UMLModel): string {
    const elements = displayElements(model, DiagramType.CLASS);
    let out = 'classDiagram\n';
    for (const el of elements) {
      if (el.type === 'INTERFACE') out += `  <<interface>> ${el.name}\n`;
      if (el.type === 'ABSTRACT_CLASS') out += `  <<abstract>> ${el.name}\n`;
      out += `  class ${el.name} {\n`;
      for (const line of memberLines(el)) out += `    ${line}\n`;
      out += '  }\n';
    }
    for (const rel of includedRelationships(model, elements)) {
      const label = rel.name ? ` : ${rel.name}` : '';
      out += `  ${elementName(model, rel.source)} ${mermaidRelOperator(rel.type)} ${elementName(model, rel.target)}${label}\n`;
    }
    return out;
  }

  private renderSequence(model: UMLModel): string {
    const elements = displayElements(model, DiagramType.SEQUENCE);
    let out = 'sequenceDiagram\n';
    for (const el of elements) out += `  participant ${el.name}\n`;
    for (const rel of model.relationships.filter(r => r.type === 'MESSAGE')) {
      out += `  ${elementName(model, rel.source)}->>${elementName(model, rel.target)}: ${rel.name ?? ''}\n`;
    }
    return out;
  }

  private renderState(model: UMLModel): string {
    const elements = displayElements(model, DiagramType.STATE);
    let out = 'stateDiagram-v2\n';
    for (const el of elements) {
      if (el.type === 'INITIAL_STATE') out += '  [*] --> ' + (elements.find(e => e.type === 'STATE')?.name ?? 'State') + '\n';
      else if (el.type === 'FINAL_STATE') out += `  ${el.name} --> [*]\n`;
      else out += `  state ${el.name}\n`;
    }
    for (const rel of model.relationships.filter(r => r.type === 'TRANSITION')) {
      const label = rel.name ? ` : ${rel.name}` : '';
      out += `  ${elementName(model, rel.source)} --> ${elementName(model, rel.target)}${label}\n`;
    }
    return out;
  }

  private renderActivity(model: UMLModel): string {
    const elements = displayElements(model, DiagramType.ACTIVITY);
    let out = 'flowchart TD\n';
    for (const el of elements) {
      const id = el.name.replace(/\W+/g, '_');
      out += el.type === 'DECISION' ? `  ${id}{${el.name}}\n` : el.type === 'FINAL_STATE' ? `  ${id}([${el.name}])\n` : `  ${id}[${el.name}]\n`;
    }
    for (const rel of model.relationships.filter(r => ['CONTROL_FLOW', 'TRANSITION', 'OBJECT_FLOW'].includes(r.type))) {
      const s = elementName(model, rel.source).replace(/\W+/g, '_');
      const t = elementName(model, rel.target).replace(/\W+/g, '_');
      out += `  ${s} --> ${t}\n`;
    }
    return out;
  }
}

export class PlantUMLRenderer extends BaseRenderer {
  render(model: UMLModel, _format: DiagramFormat, diagramType: DiagramType): string {
    if (diagramType === DiagramType.SEQUENCE) return this.renderSequence(model);
    if (diagramType === DiagramType.STATE) return this.renderState(model);
    if (diagramType === DiagramType.ACTIVITY) return this.renderActivity(model);
    return this.renderClass(model);
  }

  private renderClass(model: UMLModel): string {
    const elements = displayElements(model, DiagramType.CLASS);
    let out = '@startuml\n';
    for (const el of elements) {
      const keyword = el.type === 'INTERFACE' ? 'interface' : el.type === 'ENUM' ? 'enum' : el.type === 'ABSTRACT_CLASS' ? 'abstract class' : 'class';
      out += `${keyword} ${el.name} {\n`;
      for (const line of memberLines(el)) out += `  ${line}\n`;
      out += '}\n';
    }
    for (const rel of includedRelationships(model, elements)) {
      const label = rel.name ? ` : ${rel.name}` : '';
      out += `${elementName(model, rel.source)} ${plantumlRelOperator(rel.type)} ${elementName(model, rel.target)}${label}\n`;
    }
    return out + '@enduml\n';
  }

  private renderSequence(model: UMLModel): string {
    const elements = displayElements(model, DiagramType.SEQUENCE);
    let out = '@startuml\n';
    for (const el of elements) out += `participant ${el.name}\n`;
    for (const rel of model.relationships.filter(r => r.type === 'MESSAGE')) {
      out += `${elementName(model, rel.source)} -> ${elementName(model, rel.target)} : ${rel.name ?? ''}\n`;
    }
    return out + '@enduml\n';
  }

  private renderState(model: UMLModel): string {
    const elements = displayElements(model, DiagramType.STATE);
    let out = '@startuml\n';
    for (const el of elements) {
      if (el.type === 'INITIAL_STATE') out += '[*] -->\n';
      else if (el.type === 'FINAL_STATE') out += `${el.name} --> [*]\n`;
      else out += `state ${el.name}\n`;
    }
    for (const rel of model.relationships.filter(r => r.type === 'TRANSITION')) {
      const label = rel.name ? ` : ${rel.name}` : '';
      out += `${elementName(model, rel.source)} --> ${elementName(model, rel.target)}${label}\n`;
    }
    return out + '@enduml\n';
  }

  private renderActivity(model: UMLModel): string {
    const elements = displayElements(model, DiagramType.ACTIVITY);
    let out = '@startuml\n';
    for (const el of elements) out += `:${el.name};\n`;
    return out + '@enduml\n';
  }
}

export function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export class XmiRenderer extends BaseRenderer {
  render(model: UMLModel, _format: DiagramFormat, _diagramType: DiagramType): string {
    const typeMap: Record<string, string> = { CLASS: 'uml:Class', INTERFACE: 'uml:Interface', ENUM: 'uml:Enumeration', ABSTRACT_CLASS: 'uml:Class', DATA_TYPE: 'uml:DataType', PRIMITIVE_TYPE: 'uml:PrimitiveType' };
    let out = '<?xml version="1.0" encoding="UTF-8"?>\n<xmi:XMI xmlns:xmi="http://www.omg.org/spec/XMI/20131001" xmlns:uml="http://www.eclipse.org/uml2/5.0.0/UML">\n';
    out += `  <uml:Model name="${escapeXml(model.metadata.name)}">\n`;
    for (const el of model.elements.values()) {
      const xmiType = typeMap[el.type] ?? 'uml:Class';
      out += `    <packagedElement xmi:id="${escapeXml(el.id)}" xmi:type="${xmiType}" name="${escapeXml(el.name)}"${el.type === 'ABSTRACT_CLASS' ? ' isAbstract="true"' : ''}>\n`;
      for (const prop of el.properties.values()) {
        out += `      <ownedAttribute xmi:id="${escapeXml(el.id)}_${escapeXml(prop.name)}" name="${escapeXml(prop.name)}" type="${escapeXml(prop.type)}" visibility="${prop.visibility.toLowerCase()}" isStatic="${prop.isStatic}" />\n`;
      }
      for (const op of el.operations) {
        out += `      <ownedOperation xmi:id="${escapeXml(el.id)}_${escapeXml(op.name)}" name="${escapeXml(op.name)}" visibility="${op.visibility.toLowerCase()}" isStatic="${op.isStatic}" isAbstract="${op.isAbstract}" />\n`;
      }
      out += '    </packagedElement>\n';
    }
    for (const rel of model.relationships) {
      if (rel.type === RelationshipType.GENERALIZATION) {
        out += `    <packagedElement xmi:id="${escapeXml(rel.id)}" xmi:type="uml:Generalization" specific="${escapeXml(elementName(model, rel.source))}" general="${escapeXml(elementName(model, rel.target))}" />\n`;
      } else if (rel.type === RelationshipType.REALIZATION) {
        out += `    <packagedElement xmi:id="${escapeXml(rel.id)}" xmi:type="uml:InterfaceRealization" client="${escapeXml(elementName(model, rel.source))}" contract="${escapeXml(elementName(model, rel.target))}" />\n`;
      } else {
        out += `    <packagedElement xmi:id="${escapeXml(rel.id)}" xmi:type="uml:Association" name="${escapeXml(rel.name ?? '')}">\n`;
        out += `      <memberEnd xmi:id="${escapeXml(rel.id)}_src" type="${escapeXml(elementName(model, rel.source))}" />\n`;
        out += `      <memberEnd xmi:id="${escapeXml(rel.id)}_tgt" type="${escapeXml(elementName(model, rel.target))}" />\n`;
        out += '    </packagedElement>\n';
      }
    }
    out += '  </uml:Model>\n</xmi:XMI>\n';
    return out;
  }
}

export function serializeModelToJson(model: UMLModel): string {
  return JSON.stringify({
    metadata: { ...model.metadata, createdAt: model.metadata.createdAt.toISOString(), updatedAt: model.metadata.updatedAt.toISOString() },
    elements: [...model.elements.values()].map(e => ({ ...e, properties: Object.fromEntries(e.properties) })),
    relationships: model.relationships,
    diagrams: Object.fromEntries(model.diagrams),
  }, null, 2);
}

export function deserializeModelFromJson(content: string): UMLModel {
  const data = JSON.parse(content);
  const toMap = (value: unknown): Map<string, any> => {
    if (value instanceof Map) return value;
    if (Array.isArray(value)) return new Map(value.map((v: any) => [v.id ?? v.name, v]));
    if (value && typeof value === 'object') return new Map(Object.entries(value));
    return new Map();
  };
  const elements = new Map<string, any>();
  for (const [key, raw] of toMap(data.elements)) {
    const el: any = raw ?? {};
    elements.set(el.id ?? key, { ...el, properties: toMap(el.properties), operations: el.operations ?? [], annotations: el.annotations ?? [] });
  }
  return {
    metadata: {
      name: data.metadata?.name ?? 'Parsed Model',
      version: data.metadata?.version ?? '1.0.0',
      createdAt: data.metadata?.createdAt ? new Date(data.metadata.createdAt) : new Date(),
      updatedAt: data.metadata?.updatedAt ? new Date(data.metadata.updatedAt) : new Date(),
      author: data.metadata?.author,
      description: data.metadata?.description,
    },
    elements,
    relationships: (data.relationships ?? []).map((rel: any) => ({ ...rel, properties: toMap(rel.properties) })),
    diagrams: toMap(data.diagrams),
  } as UMLModel;
}

export class JsonRenderer extends BaseRenderer {
  render(model: UMLModel, _format: DiagramFormat, _diagramType: DiagramType): string {
    return serializeModelToJson(model);
  }
}

interface Box { element: UMLNode; x: number; y: number; w: number; h: number; lines: string[] }
interface Layout { boxes: Box[]; width: number; height: number; byId: Map<string, Box>; byName: Map<string, Box> }

export function layoutDiagram(model: UMLModel, diagramType: DiagramType): Layout {
  const elements = displayElements(model, diagramType);
  const cols = Math.max(1, Math.ceil(Math.sqrt(elements.length || 1)));
  const gapX = 70, gapY = 60, pad = 24;
  const boxes: Box[] = [];
  const byId = new Map<string, Box>();
  const byName = new Map<string, Box>();
  let maxRowW = 0;
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i]!;
    const lines = memberLines(el);
    const longest = Math.max(el.name.length, ...lines.map(l => l.length), 10);
    const w = Math.min(360, Math.max(170, longest * 7.4 + 24));
    const h = 34 + Math.max(1, lines.length) * 17 + 12;
    const col = i % cols, row = Math.floor(i / cols);
    const x = pad + col * (360 + gapX);
    // Use per-row max width positioning: fixed column stride keeps layout predictable.
    const y = pad + row * (260 + gapY);
    const box: Box = { element: el, x, y, w, h, lines };
    boxes.push(box);
    byId.set(el.id, box);
    byName.set(el.name, box);
    maxRowW = Math.max(maxRowW, x + w);
  }
  const rows = Math.ceil((elements.length || 1) / cols);
  return { boxes, width: Math.max(400, maxRowW + pad), height: pad * 2 + rows * (260 + gapY), byId, byName };
}

export class SvgRenderer extends BaseRenderer {
  render(model: UMLModel, format: DiagramFormat, diagramType: DiagramType): string {
    return this.exportSVG(model, diagramType);
  }

  exportSVG(model: UMLModel, diagramType: DiagramType): string {
    const layout = layoutDiagram(model, diagramType);
    const rels = includedRelationships(model, displayElements(model, diagramType));
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${layout.width}" height="${layout.height}" viewBox="0 0 ${layout.width} ${layout.height}">\n`;
    svg += `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#333"/></marker></defs>\n`;
    svg += `<rect x="0" y="0" width="${layout.width}" height="${layout.height}" fill="#ffffff"/>\n`;
    if (layout.boxes.length === 0) {
      svg += `<text x="20" y="40" font-family="monospace" font-size="14" fill="#333">${escapeXml(model.metadata.name)} (empty diagram)</text>\n</svg>\n`;
      return svg;
    }
    for (const rel of rels) {
      const s = layout.byId.get(rel.source) ?? layout.byName.get(rel.source);
      const t = layout.byId.get(rel.target) ?? layout.byName.get(rel.target);
      if (!s || !t) continue;
      const x1 = s.x + s.w / 2, y1 = s.y + s.h / 2, x2 = t.x + t.w / 2, y2 = t.y + t.h / 2;
      svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#333" stroke-width="1.5" marker-end="url(#arrow)"/>\n`;
      if (rel.name) svg += `<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 4}" font-family="monospace" font-size="11" fill="#333" text-anchor="middle">${escapeXml(rel.name)}</text>\n`;
    }
    for (const box of layout.boxes) {
      svg += `<g>\n<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="6" fill="#eef2ff" stroke="#334" stroke-width="1.5"/>\n`;
      svg += `<text x="${box.x + box.w / 2}" y="${box.y + 22}" font-family="monospace" font-size="14" font-weight="bold" fill="#111" text-anchor="middle">${escapeXml(box.element.name)}</text>\n`;
      svg += `<line x1="${box.x}" y1="${box.y + 30}" x2="${box.x + box.w}" y2="${box.y + 30}" stroke="#889"/>\n`;
      box.lines.forEach((line, idx) => {
        svg += `<text x="${box.x + 10}" y="${box.y + 48 + idx * 17}" font-family="monospace" font-size="12" fill="#222">${escapeXml(line)}</text>\n`;
      });
      svg += '</g>\n';
    }
    return svg + '</svg>\n';
  }

  exportPNG(model: UMLModel, diagramType: DiagramType): Buffer {
    return svgLayoutToPng(model, diagramType);
  }
}

export function createRenderer(model: UMLModel, format: DiagramFormat = DiagramFormat.MERMAID): BaseRenderer {
  switch (format) {
    case DiagramFormat.PLANTUML: return new PlantUMLRenderer(model);
    case DiagramFormat.XMI: return new XmiRenderer(model);
    case DiagramFormat.JSON: return new JsonRenderer(model);
    default: return new MermaidRenderer(model);
  }
}

export function renderDiagram(model: UMLModel, format: DiagramFormat, diagramType: DiagramType): string {
  if (format === DiagramFormat.JSON) return serializeModelToJson(model);
  return createRenderer(model, format).render(model, format, diagramType);
}

// ---- PNG rasterizer (pure TypeScript, no dependencies) ----

const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11], B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e], D: [0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f], F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f], H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e], J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11], L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11], N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e], P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d], R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e], T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e], V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0a], X: [0x11, 0x0a, 0x04, 0x04, 0x04, 0x0a, 0x11],
  Y: [0x11, 0x0a, 0x04, 0x04, 0x04, 0x04, 0x04], Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  '0': [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e], '1': [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  '2': [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f], '3': [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  '4': [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02], '5': [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  '6': [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e], '7': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e], '9': [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  ' ': [0, 0, 0, 0, 0, 0, 0], '+': [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0], '-': [0, 0, 0, 0x1f, 0, 0, 0],
  '*': [0, 0x15, 0x0e, 0x1f, 0x0e, 0x15, 0], '#': [0x0a, 0x0a, 0x1f, 0x0a, 0x1f, 0x0a, 0x0a],
  '(': [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02], ')': [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  ':': [0, 0x04, 0x04, 0, 0x04, 0x04, 0], ';': [0, 0x04, 0x04, 0, 0x04, 0x04, 0x08],
  ',': [0, 0, 0, 0, 0x04, 0x04, 0x08], '.': [0, 0, 0, 0, 0, 0, 0x04],
  '=': [0, 0, 0x1f, 0, 0x1f, 0, 0], '<': [0x02, 0x04, 0x08, 0x10, 0x08, 0x04, 0x02],
  '>': [0x08, 0x04, 0x02, 0x01, 0x02, 0x04, 0x08], '_': [0, 0, 0, 0, 0, 0, 0x1f],
  '/': [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10], '[': [0x0e, 0x08, 0x08, 0x08, 0x08, 0x08, 0x0e],
  ']': [0x0e, 0x02, 0x02, 0x02, 0x02, 0x02, 0x0e], '{': [0x06, 0x08, 0x08, 0x1c, 0x08, 0x08, 0x06],
  '}': [0x0c, 0x02, 0x02, 0x07, 0x02, 0x02, 0x0c], '|': [0x04, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0], '"': [0x0a, 0x0a, 0x0a, 0, 0, 0, 0],
  '!': [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04], '?': [0x0e, 0x11, 0x01, 0x06, 0x04, 0, 0x04],
  '%': [0x19, 0x1a, 0x02, 0x04, 0x08, 0x0b, 0x13], '@': [0x0e, 0x11, 0x17, 0x15, 0x16, 0x10, 0x0e],
  '$': [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04], '&': [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
};

const CRC_TABLE = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buf) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

export function encodePng(width: number, height: number, rgb: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 3 + 1);
    raw[rowStart] = 0;
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), rowStart + 1);
  }
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0))]);
}

function svgLayoutToPng(model: UMLModel, diagramType: DiagramType): Buffer {
  const layout = layoutDiagram(model, diagramType);
  const scale = 2;
  const width = Math.min(2400, Math.round(layout.width));
  const height = Math.min(2400, Math.round(layout.height));
  const rgb = new Uint8Array(width * height * 3).fill(255);
  const set = (x: number, y: number, r: number, g: number, b: number) => {
    const xi = Math.round(x), yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= width || yi >= height) return;
    const i = (yi * width + xi) * 3;
    rgb[i] = r; rgb[i + 1] = g; rgb[i + 2] = b;
  };
  const rect = (x: number, y: number, w: number, h: number, fill: boolean) => {
    for (let yy = Math.round(y); yy < y + h; yy++) {
      for (let xx = Math.round(x); xx < x + w; xx++) {
        const border = xx < x + 2 || yy < y + 2 || xx >= x + w - 2 || yy >= y + h - 2;
        if (fill && !border) set(xx, yy, 238, 242, 255);
        else if (border) set(xx, yy, 34, 34, 68);
      }
    }
  };
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    let ax = Math.round(x1), ay = Math.round(y1);
    const bx = Math.round(x2), by = Math.round(y2);
    const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
    const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
    let err = dx - dy;
    for (;;) {
      set(ax, ay, 51, 51, 51); set(ax + 1, ay, 51, 51, 51);
      if (ax === bx && ay === by) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; ax += sx; }
      if (e2 < dx) { err += dx; ay += sy; }
    }
  };
  const text = (x: number, y: number, str: string, alignCenter = false) => {
    const upper = str.toUpperCase();
    const charW = 6 * scale;
    let startX = alignCenter ? x - (upper.length * charW) / 2 : x;
    for (const ch of upper) {
      const glyph = FONT[ch] ?? FONT['?']!;
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          if ((glyph[row]! >> (4 - col)) & 1) {
            for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) set(startX + col * scale + dx, y + row * scale + dy, 17, 17, 17);
          }
        }
      }
      startX += charW;
    }
  };
  for (const rel of includedRelationships(model, displayElements(model, diagramType))) {
    const s = layout.byId.get(rel.source) ?? layout.byName.get(rel.source);
    const t = layout.byId.get(rel.target) ?? layout.byName.get(rel.target);
    if (s && t) line(s.x + s.w / 2, s.y + s.h / 2, t.x + t.w / 2, t.y + t.h / 2);
  }
  for (const box of layout.boxes) {
    rect(box.x, box.y, box.w, box.h, true);
    text(box.x + box.w / 2, box.y + 10, box.element.name, true);
    box.lines.forEach((l, idx) => text(box.x + 8, box.y + 38 + idx * 17, l.slice(0, 44)));
  }
  if (layout.boxes.length === 0) text(20, 20, model.metadata.name);
  return encodePng(width, height, rgb);
}
