export function GenerationWizard() {
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Generation Wizard</h1>
        <p className="mt-1 text-gray-600">Generate code from UML or create UML from code</p>
      </div>
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-4 border-2 border-gray-200 rounded-lg hover:border-primary-500 transition-colors cursor-pointer">
            <h3 className="text-lg font-semibold text-gray-900">Forward Engineering</h3>
            <p className="mt-2 text-gray-600">UML Diagrams → Code</p>
            <p className="mt-4 text-sm text-primary-600">Select diagrams and target language</p>
          </div>
          <div className="p-4 border-2 border-gray-200 rounded-lg hover:border-primary-500 transition-colors cursor-pointer">
            <h3 className="text-lg font-semibold text-gray-900">Reverse Engineering</h3>
            <p className="mt-2 text-gray-600">Code → UML Diagrams</p>
            <p className="mt-4 text-sm text-primary-600">Upload code files or connect repository</p>
          </div>
        </div>
      </div>
    </div>
  );
}