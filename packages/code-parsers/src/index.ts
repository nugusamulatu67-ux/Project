import {
  UMLModel,
  UMLNode,
  UMLRelationship,
  Language,
  Visibility,
  RelationshipType,
  UMLNodeType,
  Property,
  Operation,
  Parameter,
  Annotation,
  Multiplicity,
} from '@uml-platform/core';

export interface CodeParser {
  parse(content: string, language: Language): Promise<UMLModel>;
  parseAll(files: Record<string, string>, language: Language): Promise<UMLModel>;
}

interface PendingRel {
  sourceName: string;
  targetName: string;
  type: RelationshipType;
  name?: string;
  multiplicity?: Multiplicity;
}

export abstract class BaseCodeParser implements CodeParser {
  protected errors: string[] = [];
  protected warnings: string[] = [];
  protected elements = new Map<string, UMLNode>();
  protected pending: PendingRel[] = [];
  protected counter = 0;

  abstract parse(content: string, language: Language): Promise<UMLModel>;

  async parseAll(files: Record<string, string>, language: Language): Promise<UMLModel> {
    this.reset();
    for (const content of Object.values(files)) {
      this.parseContent(content, language);
    }
    return this.finalize(language);
  }

  protected abstract parseContent(content: string, language: Language): void;
  protected abstract languageLabel(): string;

  protected reset() {
    this.errors = [];
    this.warnings = [];
    this.elements = new Map();
    this.pending = [];
    this.counter = 0;
  }

  /** Parses `content` into the in-memory element set; returns the finished model. */
  protected async parseInternal(content: string, language: Language): Promise<UMLModel> {
    this.reset();
    this.parseContent(content, language);
    return this.finalize(language);
  }

  protected finalize(language: Language): UMLModel {
    // De-duplicate: if the same class was declared twice, keep the last definition.
    const relationships: UMLRelationship[] = [];
    const seen = new Set<string>();
    for (const rel of this.pending) {
      const source = this.resolve(rel.sourceName);
      const target = this.resolve(rel.targetName);
      if (!source || !target || source === target) continue;
      const key = `${source}|${target}|${rel.type}|${rel.name ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      relationships.push({
        id: `rel_${source}_${target}_${rel.type}_${relationships.length}`,
        type: rel.type,
        source,
        target,
        name: rel.name,
        multiplicity: rel.multiplicity,
        properties: new Map(),
      });
    }
    // Association inference from typed properties referencing known types.
    for (const element of this.elements.values()) {
      for (const prop of element.properties.values()) {
        const targetName = baseTypeName(prop.type);
        if (!targetName || targetName === element.name) continue;
        const target = this.resolve(targetName);
        if (!target) continue;
        const key = `${element.id}|${target}|${RelationshipType.ASSOCIATION}|${prop.name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        relationships.push({
          id: `rel_${element.id}_${target}_assoc_${prop.name}`,
          type: RelationshipType.ASSOCIATION,
          source: element.id,
          target,
          name: prop.name,
          multiplicity: isCollectionType(prop.type) ? { lower: 0, upper: '*' } : { lower: 0, upper: 1 },
          properties: new Map(),
        });
      }
    }
    return {
      metadata: {
        name: `Parsed ${this.languageLabel()} Model`,
        version: '1.0.0',
        createdAt: new Date(),
        updatedAt: new Date(),
        description: `Reverse-engineered from ${language} source`,
      },
      elements: this.elements,
      relationships,
      diagrams: new Map(),
    };
  }

  protected resolve(name: string): string | undefined {
    if (this.elements.has(name)) return name;
    for (const el of this.elements.values()) if (el.name === name) return el.id;
    return undefined;
  }

  protected addElement(
    name: string,
    type: UMLNodeType,
    opts: { visibility?: Visibility; properties?: Property[]; operations?: Operation[]; annotations?: Annotation[] } = {},
  ): string {
    const id = name; // stable id == name so generated code round-trips
    const existing = this.elements.get(id);
    const node: UMLNode = {
      id,
      type,
      name,
      visibility: opts.visibility,
      properties: new Map(existing ? [...existing.properties, ...(opts.properties ?? []).map(p => [p.name, p] as const)] : (opts.properties ?? []).map(p => [p.name, p] as const)),
      operations: existing ? [...existing.operations, ...(opts.operations ?? [])] : (opts.operations ?? []),
      annotations: opts.annotations ?? [],
    };
    this.elements.set(id, node);
    return id;
  }

  protected prop(name: string, type: string, visibility: Visibility, o: Partial<Property> = {}): Property {
    return {
      name,
      type: type || 'any',
      visibility,
      isStatic: o.isStatic ?? false,
      isReadOnly: o.isReadOnly ?? false,
      defaultValue: o.defaultValue,
      description: o.description,
    };
  }

  protected op(name: string, returnType: string, visibility: Visibility, parameters: Parameter[] = [], o: Partial<Operation> = {}): Operation {
    return {
      name,
      returnType: returnType || 'void',
      visibility,
      isStatic: o.isStatic ?? false,
      isAbstract: o.isAbstract ?? false,
      parameters,
    };
  }

  protected param(name: string, type: string, defaultValue?: string): Parameter {
    return { name: name || 'param', type: type || 'any', defaultValue, direction: 'IN' };
  }
}

export class TypeScriptParser extends BaseCodeParser {
  protected languageLabel() { return 'TypeScript'; }

  async parse(content: string, language: Language): Promise<UMLModel> {
    return this.parseInternal(content, language);
  }

  protected parseContent(content: string): void {
    const declRe = /(export\s+)?(abstract\s+)?(class|interface|enum)\s+([A-Za-z_$][\w$]*)(?:\s+extends\s+([A-Za-z_$][\w$]*(?:<[^>]*>)?))?(?:\s+implements\s+([^{]+))?\s*\{/g;
    let m: RegExpExecArray | null;
    while ((m = declRe.exec(content)) !== null) {
      const kind = m[3]!;
      const name = m[4]!;
      const body = extractBraced(content, declRe.lastIndex - 1);
      if (!body) continue;
      const type: UMLNodeType = kind === 'interface' ? 'INTERFACE' : kind === 'enum' ? 'ENUM' : m[2] ? 'ABSTRACT_CLASS' : 'CLASS';
      const properties: Property[] = [];
      const operations: Operation[] = [];
      for (const raw of splitMembers(body)) {
        const line = raw.trim();
        if (!line || line.startsWith('//') || line.startsWith('/*') || line.startsWith('*')) continue;
        const member = parseTsMember(line);
        if (!member) continue;
        if (member.kind === 'field') properties.push(member.prop);
        else operations.push(member.op);
      }
      this.addElement(name, type, { properties, operations });
      const superName = stripGenerics(m[5]);
      if (superName) {
        this.pending.push({ sourceName: name, targetName: superName, type: type === 'INTERFACE' ? RelationshipType.GENERALIZATION : RelationshipType.GENERALIZATION });
      }
      for (const iface of splitList(m[6])) {
        this.pending.push({ sourceName: name, targetName: stripGenerics(iface), type: RelationshipType.REALIZATION });
      }
    }
  }
}

function parseTsMember(line: string): { kind: 'field'; prop: Property } | { kind: 'op'; op: Operation } | null {
  let cleaned = line.trim();
  for (;;) {
    const stripped = cleaned.replace(/^(public|private|protected|static|readonly|abstract|async)\s+/, '');
    if (stripped === cleaned) break;
    cleaned = stripped;
  }
  let visibility: Visibility = 'PUBLIC';
  if (/^\s*private\s+/.test(line) || line.trim().startsWith('#')) visibility = 'PRIVATE';
  else if (/^\s*protected\s+/.test(line)) visibility = 'PROTECTED';
  const isStatic = /\bstatic\b/.test(line);
  const isAbstract = /\babstract\b/.test(line);
  const isReadOnly = /\breadonly\b/.test(line);
  const method = cleaned.match(/^([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*(?::\s*([^;{]+))?/);
  if (method && !/^(if|for|while|switch|catch|return)$/.test(method[1]!)) {
    const paramsRaw = method[2]!.trim();
    const parameters = paramsRaw && paramsRaw !== '...' ? paramsRaw.split(',').map(p => {
      const [n, t] = p.split(':').map(s => s.trim());
      const [nm, dv] = (n ?? '').split('=').map(s => s.trim());
      return { name: nm || 'param', type: (t ?? 'any').split('=')[0]!.trim(), defaultValue: dv, direction: 'IN' as const };
    }) : [];
    return {
      kind: 'op',
      op: { name: method[1]!, returnType: (method[3] ?? 'void').trim() || 'void', visibility, isStatic, isAbstract, parameters },
    };
  }
  const field = cleaned.match(/^([A-Za-z_$][\w$]*)\s*\??\s*:\s*([^;=]+?)\s*(?:=\s*([^;]+))?;?\s*$/);
  if (field) {
    return {
      kind: 'field',
      prop: { name: field[1]!, type: field[2]!.trim(), visibility, isStatic, isReadOnly, defaultValue: field[3]?.trim() },
    };
  }
  return null;
}

export class PythonParser extends BaseCodeParser {
  protected languageLabel() { return 'Python'; }

  async parse(content: string, language: Language): Promise<UMLModel> {
    return this.parseInternal(content, language);
  }

  protected parseContent(content: string): void {
    const lines = content.split('\n');
    let current: { name: string; type: UMLNodeType } | null = null;
    const props = new Map<string, Property[]>();
    const ops = new Map<string, Operation[]>();

    const flush = () => {
      if (!current) return;
      this.addElement(current.name, current.type, { properties: props.get(current.name) ?? [], operations: ops.get(current.name) ?? [] });
    };

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i]!;
      const line = raw.trimEnd();
      const classMatch = line.match(/^class\s+([A-Za-z_]\w*)\s*(?:\(([^)]*)\))?\s*:/);
      if (classMatch) {
        flush();
        const name = classMatch[1]!;
        const bases = splitList(classMatch[2]);
        const isEnum = bases.some(b => /enum/i.test(b));
        current = { name, type: isEnum ? 'ENUM' : 'CLASS' };
        if (!props.has(name)) props.set(name, []);
        if (!ops.has(name)) ops.set(name, []);
        for (const base of bases) {
          if (!isEnum && base !== 'object') {
            this.pending.push({ sourceName: name, targetName: base.replace(/\[.*\]/, ''), type: RelationshipType.GENERALIZATION });
          }
        }
        continue;
      }
      if (!current) continue;
      if (/^\S/.test(line) && line.trim() !== '') { flush(); current = null; continue; }

      const indent = raw.length - raw.trimStart().length;
      if (indent === 0) continue;

      const selfAttr = line.match(/self\.([A-Za-z_]\w*)\s*(?::\s*([A-Za-z_][\w\[\], |]*))?\s*(?:=\s*(.+))?$/);
      if (selfAttr && current.type !== 'ENUM') {
        props.get(current.name)!.push(this.prop(selfAttr[1]!, selfAttr[2]?.trim() ?? 'any', 'PUBLIC', { defaultValue: selfAttr[3]?.trim() }));
        continue;
      }
      const annotated = line.match(/^([A-Za-z_]\w*)\s*:\s*([A-Za-z_][\w\[\], |]*?)\s*(?:=\s*(.+))?$/);
      if (annotated && !line.startsWith('def ') && current.type !== 'ENUM') {
        props.get(current.name)!.push(this.prop(annotated[1]!, annotated[2]!.trim(), 'PUBLIC', { defaultValue: annotated[3]?.trim() }));
        continue;
      }
      const method = line.match(/^def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:->\s*([^:]+))?\s*:/);
      if (method) {
        const mname = method[1]!;
        if (mname === '__init__') continue;
        const paramsRaw = method[2]!.trim();
        const parameters = paramsRaw ? paramsRaw.split(',').map(p => p.trim()).filter(p => p && p !== 'self' && p !== 'cls').map(p => {
          const [n, t] = p.split(':').map(s => s.trim());
          const [nm, dv] = (n ?? '').split('=').map(s => s.trim());
          return this.param(nm || 'param', t?.split('=')[0] ?? 'any', dv);
        }) : [];
        const visibility: Visibility = mname.startsWith('__') ? 'PRIVATE' : mname.startsWith('_') ? 'PROTECTED' : 'PUBLIC';
        ops.get(current.name)!.push(this.op(mname, method[3]?.trim() ?? 'None', visibility, parameters));
        continue;
      }
      if (current.type === 'ENUM') {
        const enumVal = line.match(/^([A-Z][A-Z0-9_]*)\s*=/);
        if (enumVal) props.get(current.name)!.push(this.prop(enumVal[1]!, 'string', 'PUBLIC', { isStatic: true, isReadOnly: true }));
      }
    }
    flush();
  }
}

export class JavaParser extends BaseCodeParser {
  protected languageLabel() { return 'Java'; }

  async parse(content: string, language: Language): Promise<UMLModel> {
    return this.parseInternal(content, language);
  }

  protected parseContent(content: string): void {
    const declRe = /(?:public\s+|protected\s+|private\s+)?(abstract\s+)?(final\s+)?(class|interface|enum)\s+([A-Za-z_]\w*)(?:\s+extends\s+([A-Za-z_][\w<>., ]*?))?(?:\s+implements\s+([^{]+?))?\s*\{/g;
    let m: RegExpExecArray | null;
    while ((m = declRe.exec(content)) !== null) {
      const kind = m[3]!;
      const name = m[4]!;
      const body = extractBraced(content, declRe.lastIndex - 1);
      if (body === null) continue;
      const type: UMLNodeType = kind === 'interface' ? 'INTERFACE' : kind === 'enum' ? 'ENUM' : m[1] ? 'ABSTRACT_CLASS' : 'CLASS';
      const properties: Property[] = [];
      const operations: Operation[] = [];
      for (const raw of splitMembers(body)) {
        const line = raw.trim();
        if (!line || line.startsWith('//') || line.startsWith('@')) continue;
        const member = parseJavaMember(line, name);
        if (!member) continue;
        if (member.kind === 'field') properties.push(member.prop);
        else operations.push(member.op);
      }
      this.addElement(name, type, { properties, operations });
      for (const sup of splitList(m[5])) {
        this.pending.push({ sourceName: name, targetName: stripGenerics(sup), type: RelationshipType.GENERALIZATION });
      }
      for (const iface of splitList(m[6])) {
        this.pending.push({ sourceName: name, targetName: stripGenerics(iface), type: RelationshipType.REALIZATION });
      }
    }
  }
}

function parseJavaMember(line: string, className: string): { kind: 'field'; prop: Property } | { kind: 'op'; op: Operation } | null {
  const isStatic = /\bstatic\b/.test(line);
  const isAbstract = /\babstract\b/.test(line);
  const isFinal = /\bfinal\b/.test(line);
  let visibility: Visibility = 'PACKAGE';
  if (/\bpublic\b/.test(line)) visibility = 'PUBLIC';
  else if (/\bprivate\b/.test(line)) visibility = 'PRIVATE';
  else if (/\bprotected\b/.test(line)) visibility = 'PROTECTED';
  const noMods = line.replace(/\b(public|private|protected|static|final|abstract|synchronized|native|transient|volatile)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const method = noMods.match(/^([\w<>\[\], ]+?)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:throws\s+[\w, ]+)?(?:\{|;)/);
  if (method) {
    if (method[2] === className) return null; // constructor
    const paramsRaw = method[3]!.trim();
    const parameters = paramsRaw ? paramsRaw.split(',').map(p => {
      const parts = p.trim().split(/\s+/);
      const type = parts.length >= 2 ? parts.slice(0, -1).join(' ') : 'any';
      return { name: parts[parts.length - 1] ?? 'param', type, direction: 'IN' as const };
    }) : [];
    return { kind: 'op', op: { name: method[2]!, returnType: method[1]!.trim(), visibility, isStatic, isAbstract, parameters } };
  }
  const field = noMods.match(/^([\w<>\[\], ]+?)\s+([A-Za-z_]\w*)\s*(?:=\s*([^;]+))?;$/);
  if (field) {
    return { kind: 'field', prop: { name: field[2]!, type: field[1]!.trim(), visibility, isStatic, isReadOnly: isFinal, defaultValue: field[3]?.trim() } };
  }
  return null;
}

export class CSharpParser extends BaseCodeParser {
  protected languageLabel() { return 'C#'; }

  async parse(content: string, language: Language): Promise<UMLModel> {
    return this.parseInternal(content, language);
  }

  protected parseContent(content: string): void {
    const declRe = /(?:public\s+|private\s+|protected\s+|internal\s+)?(abstract\s+|sealed\s+)?(class|interface|enum|record)\s+([A-Za-z_]\w*)(?:<[^>]*>)?\s*(?::\s*([^{]+?))?\s*\{/g;
    let m: RegExpExecArray | null;
    while ((m = declRe.exec(content)) !== null) {
      const kind = m[2]!;
      const name = m[3]!;
      const body = extractBraced(content, declRe.lastIndex - 1);
      if (body === null) continue;
      const type: UMLNodeType = kind === 'interface' ? 'INTERFACE' : kind === 'enum' ? 'ENUM' : m[1]?.includes('abstract') ? 'ABSTRACT_CLASS' : 'CLASS';
      const properties: Property[] = [];
      const operations: Operation[] = [];
      for (const raw of splitMembers(body)) {
        const line = raw.trim();
        if (!line || line.startsWith('//')) continue;
        const member = parseCSharpMember(line, name);
        if (!member) continue;
        if (member.kind === 'field') properties.push(member.prop);
        else operations.push(member.op);
      }
      this.addElement(name, type, { properties, operations });
      const bases = splitList(m[4]);
      bases.forEach((base, idx) => {
        const baseName = stripGenerics(base);
        const isInterface = kind !== 'interface' && idx === 0 && type === 'CLASS' && /^[A-Z]/.test(baseName) && this.guessInterface(baseName, content);
        this.pending.push({
          sourceName: name,
          targetName: baseName,
          type: kind === 'interface' || (!isInterface && idx === 0 && bases.length === 1) ? RelationshipType.GENERALIZATION : isInterface ? RelationshipType.REALIZATION : idx === 0 ? RelationshipType.GENERALIZATION : RelationshipType.REALIZATION,
        });
      });
    }
  }

  private guessInterface(name: string, content: string): boolean {
    return new RegExp(`interface\\s+${name}\\b`).test(content);
  }
}

function parseCSharpMember(line: string, className: string): { kind: 'field'; prop: Property } | { kind: 'op'; op: Operation } | null {
  const isStatic = /\bstatic\b/.test(line);
  const isAbstract = /\babstract\b/.test(line);
  let visibility: Visibility = 'PRIVATE';
  if (/\bpublic\b/.test(line)) visibility = 'PUBLIC';
  else if (/\bprotected\b/.test(line)) visibility = 'PROTECTED';
  else if (/\binternal\b/.test(line)) visibility = 'PACKAGE';
  const noMods = line.replace(/\b(public|private|protected|internal|static|abstract|virtual|override|sealed|async|extern|readonly)\b/g, ' ').replace(/\s+/g, ' ').trim();
  // Auto-property: Type Name { get; set; }
  const autoProp = noMods.match(/^([\w<>\[\]?, ]+?)\s+([A-Za-z_]\w*)\s*\{/);
  if (autoProp && !noMods.includes('(')) {
    return { kind: 'field', prop: { name: autoProp[2]!, type: autoProp[1]!.trim(), visibility, isStatic, isReadOnly: /\bget;\s*private set;/.test(line) } };
  }
  const method = noMods.match(/^([\w<>\[\]?, ]+?)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:\{|=>|;)/);
  if (method) {
    if (method[2] === className) return null;
    const paramsRaw = method[3]!.trim();
    const parameters = paramsRaw ? paramsRaw.split(',').map(p => {
      const parts = p.trim().split(/\s+/);
      return { name: parts[parts.length - 1] ?? 'param', type: parts.length >= 2 ? parts.slice(0, -1).join(' ') : 'any', direction: 'IN' as const };
    }) : [];
    return { kind: 'op', op: { name: method[2]!, returnType: method[1]!.trim(), visibility, isStatic, isAbstract, parameters } };
  }
  const field = noMods.match(/^([\w<>\[\]?, ]+?)\s+([A-Za-z_]\w*)\s*(?:=\s*([^;]+))?;$/);
  if (field) {
    return { kind: 'field', prop: { name: field[2]!, type: field[1]!.trim(), visibility, isStatic, isReadOnly: /\breadonly\b/.test(line), defaultValue: field[3]?.trim() } };
  }
  return null;
}

/** Extract the braced body starting at the `{` at `openIdx`; returns inner text or null. */
function extractBraced(content: string, openIdx: number): string | null {
  let depth = 0;
  for (let i = openIdx; i < content.length; i++) {
    const ch = content[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return content.slice(openIdx + 1, i);
    }
  }
  return null;
}

/** Split a class body into member chunks, keeping method bodies attached to their signature. */
function splitMembers(body: string): string[] {
  const members: string[] = [];
  let current = '';
  let depth = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!;
    current += ch;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        members.push(current);
        current = '';
      }
    } else if (ch === ';' && depth === 0) {
      members.push(current);
      current = '';
    } else if (ch === '\n' && depth === 0) {
      const trimmed = current.trim();
      // A signature line without a body (interface method ending in ';') is handled above;
      // flush completed single-line members that are not method signatures.
      if (trimmed && !trimmed.includes('(')) {
        members.push(current);
        current = '';
      }
    }
  }
  if (current.trim()) members.push(current);
  return members;
}

function splitList(raw?: string): string[] {
  if (!raw) return [];
  return raw.split(',').map(s => s.trim()).filter(Boolean);
}

function stripGenerics(type?: string): string {
  if (!type) return '';
  return type.trim().replace(/<.*>/s, '').trim();
}

function baseTypeName(type: string): string {
  let t = type.trim().replace(/\?$/, '').replace(/\[\]$/, '');
  const generic = t.match(/^(?:List|IList|IEnumerable|Array|Collection|HashSet|Set)<(.+)>$/i);
  if (generic) t = generic[1]!;
  return t.trim().split(/[\s|]/)[0] ?? '';
}

function isCollectionType(type: string): boolean {
  return /\[\]\s*$/.test(type.trim()) || /^(List|IList|IEnumerable|Array|Collection|HashSet|Set)</i.test(type.trim());
}

export function createParser(language: Language): BaseCodeParser {
  switch (language) {
    case Language.TYPESCRIPT:
    case Language.JAVASCRIPT:
      return new TypeScriptParser();
    case Language.PYTHON:
      return new PythonParser();
    case Language.JAVA:
      return new JavaParser();
    case Language.CSHARP:
      return new CSharpParser();
    default:
      throw new Error(`Unsupported language: ${language}`);
  }
}

export async function parseCode(content: string, language: Language): Promise<UMLModel> {
  return createParser(language).parse(content, language);
}
