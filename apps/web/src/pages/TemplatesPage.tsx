export function TemplatesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Templates</h1>
        <p className="mt-1 text-gray-600">Browse and use diagram templates</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[
          { name: 'Clean Architecture', type: 'Class', description: 'Layered architecture with domain, application, and infrastructure layers' },
          { name: 'DDD Aggregate', type: 'Class', description: 'Domain-driven design aggregate pattern with entities and value objects' },
          { name: 'Microservices', type: 'Component', description: 'Service decomposition with API gateway and service mesh' },
          { name: 'MVC Pattern', type: 'Class', description: 'Model-View-Controller architecture pattern' },
          { name: 'User Authentication', type: 'Sequence', description: 'Login, registration, and token refresh flows' },
          { name: 'Order Processing', typeName: 'Activity', description: 'End-to-end order fulfillment workflow' },
        ].map((template) => (
          <div key={template.name} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow">
            <h3 className="font-semibold text-gray-900">{template.name}</h3>
            <span className="inline-block mt-1 px-2 py-1 text-xs bg-primary-100 text-primary-700 rounded">{template.type}</span>
            <p className="mt-2 text-sm text-gray-600">{template.description}</p>
            <button className="mt-4 w-full px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 transition-colors">
              Use Template
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}