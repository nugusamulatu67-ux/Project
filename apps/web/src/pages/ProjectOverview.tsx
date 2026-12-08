import { useParams } from 'react-router-dom';

export function ProjectOverview() {
  const { id } = useParams();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Project {id}</h1>
        <p className="mt-1 text-gray-600">Project overview and management</p>
      </div>
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <p className="text-gray-500">Project details coming soon...</p>
      </div>
    </div>
  );
}