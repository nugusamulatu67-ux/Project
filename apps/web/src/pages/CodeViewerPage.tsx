import { useParams } from 'react-router-dom';

export function CodeViewerPage() {
  const { id } = useParams();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Code Viewer</h1>
        <p className="mt-1 text-gray-600">Project: {id}</p>
      </div>
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <p className="text-gray-500">Monaco Editor integration coming soon...</p>
      </div>
    </div>
  );
}