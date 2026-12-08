import { useParams } from 'react-router-dom';

export function EditorPage() {
  const { id, diagramId } = useParams();

  return (
    <div className="h-[calc(100vh-200px)] bg-white rounded-lg shadow-sm border border-gray-200">
      <div className="p-4 border-b border-gray-200">
        <h1 className="text-2xl font-bold text-gray-900">Editor - Diagram {diagramId}</h1>
        <p className="text-gray-600">Project: {id}</p>
      </div>
      <div className="flex h-[calc(100%-80px)]">
        <div className="w-64 border-r border-gray-200 p-4 bg-gray-50">
          <h3 className="font-semibold text-gray-900 mb-4">Palette</h3>
          <div className="space-y-2 text-sm text-gray-600">
            <div className="p-2 bg-white rounded border">Class</div>
            <div className="p-2 bg-white rounded border">Interface</div>
            <div className="p-2 bg-white rounded border">Association</div>
            <div className="p-2 bg-white rounded border">Generalization</div>
          </div>
        </div>
        <div className="flex-1 p-8 flex items-center justify-center">
          <div className="text-center text-gray-500">
            <p className="text-lg">UML Editor Canvas</p>
            <p className="mt-2">JointJS-based visual editor coming soon...</p>
          </div>
        </div>
        <div className="w-64 border-l border-gray-200 p-4 bg-gray-50">
          <h3 className="font-semibold text-gray-900 mb-4">Properties</h3>
          <p className="text-sm text-gray-500">Select an element to edit properties</p>
        </div>
      </div>
    </div>
  );
}