import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DiagramType, DiagramFormat, UMLModel } from '@uml-platform/core';
import { UMLEditor, EditorState, modelToEditorState, editorStateToModel } from '@uml-platform/sketch-editor';
import { UMLParser } from '@uml-platform/uml-parser';
import { getDiagram, createDiagram, updateDiagram, exportDiagram, apiErrorMessage, DiagramRecord } from '../lib/api';

// Local copies of the renderer's JSON (de)serialization so the browser bundle
// does not pull in the renderer's node:zlib PNG encoder. Format-compatible
// with @uml-platform/uml-renderer's serializeModelToJson/deserializeModelFromJson.
function serializeModelToJson(model: UMLModel): string {
  return JSON.stringify({
    metadata: { ...model.metadata, createdAt: model.metadata.createdAt.toISOString(), updatedAt: model.metadata.updatedAt.toISOString() },
    elements: [...model.elements.values()].map(e => ({ ...e, properties: Object.fromEntries(e.properties) })),
    relationships: model.relationships.map(r => ({ ...r, properties: Object.fromEntries(r.properties) })),
    diagrams: Object.fromEntries(model.diagrams),
  }, null, 2);
}

function deserializeModelFromJson(content: string): UMLModel {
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

const EXPORT_FORMATS: DiagramFormat[] = [
  DiagramFormat.MERMAID,
  DiagramFormat.PLANTUML,
  DiagramFormat.XMI,
  DiagramFormat.JSON,
];

function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function extFor(format: DiagramFormat): string {
  switch (format) {
    case DiagramFormat.PLANTUML: return 'puml';
    case DiagramFormat.XMI: return 'xmi';
    case DiagramFormat.JSON: return 'json';
    default: return 'mmd';
  }
}

export function EditorPage() {
  const { id: projectId, diagramId } = useParams();
  const [diagram, setDiagram] = useState<DiagramRecord | null>(null);
  const [diagramType, setDiagramType] = useState<DiagramType>(DiagramType.CLASS);
  const [initialState, setInitialState] = useState<Partial<EditorState> | undefined>(undefined);
  const [editorState, setEditorState] = useState<EditorState | null>(null);
  const [loading, setLoading] = useState(!!diagramId && diagramId !== 'new');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const modelNameRef = useRef('Untitled Diagram');

  useEffect(() => {
    if (!diagramId || diagramId === 'new') return;
    let cancelled = false;
    (async () => {
      try {
        const record = await getDiagram(diagramId);
        if (cancelled) return;
        setDiagram(record);
        modelNameRef.current = record.name;
        const type = (Object.values(DiagramType) as string[]).includes(record.type)
          ? (record.type as DiagramType)
          : DiagramType.CLASS;
        setDiagramType(type);

        let model: UMLModel | null = null;
        const trimmed = record.content.trim();
        if (trimmed.startsWith('{')) {
          model = deserializeModelFromJson(record.content);
        } else if (trimmed) {
          const parsed = await new UMLParser().parse(record.content, record.format as DiagramFormat);
          model = parsed.model;
          if (parsed.errors.length > 0 && !cancelled) {
            setError(`Diagram loaded with parse errors: ${parsed.errors.map(e => e.message).join('; ')}`);
          }
        }
        if (model && !cancelled) {
          setInitialState(modelToEditorState(model, type));
        }
      } catch (err) {
        if (!cancelled) {
          setError(`Could not load diagram from server (${apiErrorMessage(err, 'unknown error')}). You can still edit and save a new diagram.`);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [diagramId]);

  const handleChange = useCallback((state: EditorState) => {
    setEditorState(state);
    setDirty(true);
  }, []);

  const currentModel = useCallback((): UMLModel | null => {
    if (!editorState) return null;
    return editorStateToModel(editorState, { name: modelNameRef.current, diagramType });
  }, [editorState, diagramType]);

  const handleSave = async () => {
    const model = currentModel();
    if (!model) return;
    setSaving(true);
    setError('');
    try {
      const content = serializeModelToJson(model);
      if (diagram) {
        const updated = await updateDiagram(diagram.id, { content, format: DiagramFormat.JSON });
        setDiagram(updated);
      } else {
        const created = await createDiagram({
          name: modelNameRef.current,
          type: diagramType,
          format: DiagramFormat.JSON,
          content,
          projectId: projectId && projectId !== 'new' ? projectId : undefined,
        });
        setDiagram(created);
      }
      setDirty(false);
      setSavedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setError(`Save failed: ${apiErrorMessage(err, 'unknown error')}`);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async (format: DiagramFormat) => {
    setError('');
    try {
      if (diagram && !dirty) {
        const result = await exportDiagram(diagram.id, format);
        downloadText(result.filename, result.content);
        return;
      }
      const model = currentModel();
      if (!model) return;
      if (format === DiagramFormat.JSON) {
        downloadText(`${modelNameRef.current}.json`, serializeModelToJson(model));
      } else if (diagram) {
        downloadText(`${modelNameRef.current}.${extFor(format)}`, serializeModelToJson(model));
        setError('Saved JSON downloaded. Save the diagram first, then export to convert formats (or use the API export).');
      } else {
        setError('Save the diagram first, then export to other formats.');
      }
    } catch (err) {
      setError(`Export failed: ${apiErrorMessage(err, 'unknown error')}`);
    }
  };

  return (
    <div className="h-[calc(100vh-160px)] bg-white rounded-lg shadow-sm border border-gray-200 flex flex-col">
      <div className="p-4 border-b border-gray-200 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[200px]">
          <h1 className="text-xl font-bold text-gray-900">{diagram?.name ?? 'New Diagram'}</h1>
          <p className="text-sm text-gray-600">
            Project: {projectId} · Type: {diagramType}
            {dirty ? ' · Unsaved changes' : savedAt ? ` · Saved at ${savedAt}` : ''}
          </p>
        </div>
        <select
          className="border rounded px-2 py-1 text-sm"
          value={diagramType}
          onChange={(e) => setDiagramType(e.target.value as DiagramType)}
          aria-label="Diagram type"
        >
          {Object.values(DiagramType).slice(0, 4).map(t => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <button
          className="px-4 py-2 bg-primary-600 text-white rounded text-sm disabled:opacity-50"
          onClick={handleSave}
          disabled={saving || loading}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <div className="flex gap-1">
          {EXPORT_FORMATS.map(format => (
            <button
              key={format}
              className="px-2 py-2 border rounded text-sm hover:bg-gray-50"
              onClick={() => handleExport(format)}
            >
              {format}
            </button>
          ))}
        </div>
        {projectId && (
          <Link to={`/projects/${projectId}/generate`} className="px-3 py-2 border rounded text-sm hover:bg-gray-50">
            Generate code
          </Link>
        )}
      </div>

      {error && (
        <div className="mx-4 mt-3 p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">{error}</div>
      )}

      <div className="flex-1 min-h-0">
        {loading ? (
          <div className="h-full flex items-center justify-center text-gray-500">Loading diagram…</div>
        ) : (
          <UMLEditor
            key={`${diagramType}-${diagram?.id ?? 'new'}`}
            diagramType={diagramType}
            initialState={initialState}
            onChange={handleChange}
          />
        )}
      </div>
    </div>
  );
}
