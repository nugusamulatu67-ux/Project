import {
  UMLModel,
  Language,
  DiagramFormat,
  DiagramType,
  GenerationConfig,
  GenerationResult,
} from '@uml-platform/core';
import { UMLParser } from '@uml-platform/uml-parser';
import { createGenerator } from '@uml-platform/code-generators';
import { createParser } from '@uml-platform/code-parsers';
import { renderDiagram } from '@uml-platform/uml-renderer';

export interface ForwardInput {
  diagramContent: string;
  diagramFormat?: string;
  language: Language;
  config?: Record<string, unknown>;
}

export interface ReverseInput {
  files: Record<string, string>;
  language: Language;
  format?: string;
  diagramType?: string;
}

export interface ReverseOutput {
  model: UMLModel;
  content: string;
  format: DiagramFormat;
  diagramType: DiagramType;
}

const SUPPORTED_LANGUAGES: string[] = [
  Language.TYPESCRIPT,
  Language.JAVASCRIPT,
  Language.PYTHON,
  Language.JAVA,
  Language.CSHARP,
];

export function normalizeLanguage(language: string): Language {
  const upper = String(language).toUpperCase();
  if (!SUPPORTED_LANGUAGES.includes(upper)) {
    throw new Error(`Unsupported language: ${language}. Supported: ${SUPPORTED_LANGUAGES.join(', ')}`);
  }
  return upper as Language;
}

export function normalizeFormat(format?: string): DiagramFormat {
  const upper = String(format ?? DiagramFormat.MERMAID).toUpperCase();
  const valid: string[] = Object.values(DiagramFormat);
  return (valid.includes(upper) ? upper : DiagramFormat.MERMAID) as DiagramFormat;
}

export function normalizeDiagramType(type?: string): DiagramType {
  const upper = String(type ?? DiagramType.CLASS).toUpperCase();
  const valid: string[] = Object.values(DiagramType);
  return (valid.includes(upper) ? upper : DiagramType.CLASS) as DiagramType;
}

function buildGenerationConfig(language: Language, config: Record<string, unknown> = {}): GenerationConfig {
  const str = (key: string): string | undefined => (typeof config[key] === 'string' ? (config[key] as string) : undefined);
  return {
    language,
    framework: str('framework'),
    orm: str('orm'),
    validation: str('validation'),
    testFramework: str('testFramework'),
    outputPath: str('outputPath') ?? 'src',
    options: config,
  };
}

/** Forward engineering: parse a stored diagram (Mermaid/PlantUML/XMI/JSON) and generate code. */
export async function forwardGenerate(input: ForwardInput): Promise<GenerationResult> {
  const language = normalizeLanguage(input.language);
  const format = input.diagramFormat ? normalizeFormat(input.diagramFormat) : undefined;

  const parser = new UMLParser();
  const parsed = await parser.parse(input.diagramContent, format);
  if (parsed.errors.length > 0) {
    throw new Error(`Failed to parse diagram: ${parsed.errors.map(e => e.message).join('; ')}`);
  }
  if (parsed.model.elements.size === 0) {
    throw new Error('Diagram contains no elements to generate code from');
  }

  const config = buildGenerationConfig(language, input.config ?? {});
  const generator = createGenerator(config.language, parsed.model, config);
  const result = await generator.generate(parsed.model, config);
  if (result.errors.length > 0) {
    throw new Error(`Code generation failed: ${result.errors.map(e => e.message).join('; ')}`);
  }
  return result;
}

/** Reverse engineering: parse source files into a UML model and render it as a diagram. */
export async function reverseGenerate(input: ReverseInput): Promise<ReverseOutput> {
  const language = normalizeLanguage(input.language);
  const format = normalizeFormat(input.format);
  const diagramType = normalizeDiagramType(input.diagramType);

  const files = Object.fromEntries(Object.entries(input.files ?? {}).filter(([, c]) => typeof c === 'string' && c.trim() !== ''));
  if (Object.keys(files).length === 0) {
    throw new Error('No input files provided for reverse engineering');
  }

  const parser = createParser(language);
  const model = await parser.parseAll(files, language);
  if (model.elements.size === 0) {
    throw new Error(`No classes found in ${language} source files`);
  }

  const content = renderDiagram(model, format, diagramType);
  return { model, content, format, diagramType };
}

export function diagramFileExtension(format: DiagramFormat): string {
  switch (format) {
    case DiagramFormat.PLANTUML: return 'puml';
    case DiagramFormat.XMI: return 'xmi';
    case DiagramFormat.JSON: return 'json';
    default: return 'mmd';
  }
}
