export function Dashboard() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-gray-600">Overview of your projects and diagrams</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">Recent Projects</h3>
          <p className="mt-2 text-gray-500">No projects yet. Create your first project!</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">Recent Diagrams</h3>
          <p className="mt-2 text-gray-500">No diagrams yet.</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">Quick Actions</h3>
          <div className="mt-4 space-y-2">
            <a href="/projects/new" className="block px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 transition-colors">
              Create New Project
            </a>
            <a href="/templates" className="block px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition-colors">
              Browse Templates
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}