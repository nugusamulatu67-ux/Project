import { describe, it, expect } from 'vitest';
import { UMLParser } from './index';

describe('UMLParser', () => {
  const parser = new UMLParser();

  describe('Mermaid Class Diagram', () => {
    it('should parse a simple class diagram', async () => {
      const mermaid = `
classDiagram
    class User {
      +String id
      +String email
      +String name
      +Date createdAt
      +login()
      +logout()
    }
    class Project {
      +String id
      +String name
      +String description
    }
    User "1" -- "many" Project : owns
`;

      const result = await parser.parse(mermaid, 'MERMAID');
      
      expect(result.errors).toHaveLength(0);
      expect(result.model.elements.size).toBeGreaterThan(0);
      expect(result.model.relationships.length).toBeGreaterThan(0);
    });

    it('should parse class with interface', async () => {
      const mermaid = `
classDiagram
    interface UserService {
      +findById(id: String): User
      +save(user: User): void
    }
    class UserServiceImpl {
      -UserRepository repository
      +findById(id: String): User
      +save(user: User): void
    }
    UserService <|.. UserServiceImpl : implements
`;

      const result = await parser.parse(mermaid, 'MERMAID');
      
      expect(result.errors).toHaveLength(0);
      expect(result.model.elements.size).toBeGreaterThanOrEqual(2);
    });

    it('should parse enum', async () => {
      const mermaid = `
classDiagram
    enum UserRole {
      ADMIN
      USER
      GUEST
    }
`;

      const result = await parser.parse(mermaid, 'MERMAID');
      
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('PlantUML Class Diagram', () => {
    it('should parse a simple PlantUML class diagram', async () => {
      const plantuml = `
@startuml
class User {
  +id: String
  +email: String
  +name: String
  +createdAt: Date
  +login(): void
  +logout(): void
}

class Project {
  +id: String
  +name: String
  +description: String
}

User "1" -- "many" Project : owns
@enduml
`;

      const result = await parser.parse(plantuml, 'PLANTUML');
      
      expect(result.errors).toHaveLength(0);
      expect(result.model.elements.size).toBeGreaterThan(0);
    });

    it('should parse interface with stereotype', async () => {
      const plantuml = `
@startuml
interface UserRepository {
  +findById(id: String): User
  +save(user: User): User
}

class UserRepositoryImpl {
  -dataSource: DataSource
  +findById(id: String): User
  +save(user: User): User
}

UserRepository <|.. UserRepositoryImpl
@enduml
`;

      const result = await parser.parse(plantuml, 'PLANTUML');
      
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('XMI Parser', () => {
    it('should parse simple XMI', async () => {
      const xmi = `<?xml version="1.0" encoding="UTF-8"?>
<xmi:XMI xmi:version="2.1" xmlns:uml="http://schema.omg.org/spec/UML/2.1">
  <uml:Model xmi:id="model1" name="TestModel">
    <packagedElement xmi:type="uml:Class" xmi:id="class1" name="User">
      <ownedAttribute xmi:id="attr1" name="id" type="String" visibility="public"/>
      <ownedAttribute xmi:id="attr2" name="email" type="String" visibility="public"/>
      <ownedOperation xmi:id="op1" name="login" visibility="public">
        <ownedParameter xmi:id="param1" name="return" type="void" direction="return"/>
      </ownedOperation>
    </packagedElement>
    <packagedElement xmi:type="uml:Class" xmi:id="class2" name="Project">
      <ownedAttribute xmi:id="attr3" name="id" type="String" visibility="public"/>
      <ownedAttribute xmi:id="attr4" name="name" type="String" visibility="public"/>
    </packagedElement>
  </uml:Model>
</xmi:XMI>
`;

      const result = await parser.parse(xmi, 'XMI');
      
      expect(result.errors).toHaveLength(0);
      expect(result.model.elements.size).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Format Detection', () => {
    it('should detect Mermaid format', async () => {
      const content = 'classDiagram\n  class User';
      const result = await parser.parse(content);
      expect(result.errors).toHaveLength(0);
    });

    it('should detect PlantUML format', async () => {
      const content = '@startuml\nclass User\n@enduml';
      const result = await parser.parse(content);
      expect(result.errors).toHaveLength(0);
    });

    it('should detect XMI format', async () => {
      const content = '<?xml version="1.0"?><xmi:XMI></xmi:XMI>';
      const result = await parser.parse(content);
      expect(result.errors).toHaveLength(0);
    });

    it('should detect JSON format', async () => {
      const content = '{"metadata":{"name":"test"},"elements":{},"relationships":[]}';
      const result = await parser.parse(content);
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('Mermaid Sequence Diagram', () => {
    it('should parse participants and messages', async () => {
      const result = await parser.parse(`
sequenceDiagram
  actor User
  participant API
  participant DB
  User->>API: login()
  API->>DB: query user
  DB-->>API: user record
  API-->>User: OK
`, 'MERMAID');
      expect(result.errors).toHaveLength(0);
      const types = [...result.model.elements.values()].map(e => e.type);
      expect(types).toContain('ACTOR');
      expect(types.filter(t => t === 'LIFELINE').length).toBeGreaterThanOrEqual(2);
      expect(result.model.relationships.filter(r => r.type === 'MESSAGE')).toHaveLength(4);
      expect(result.model.relationships[0]?.name).toBe('login()');
    });
  });

  describe('Mermaid State Diagram', () => {
    it('should parse states and transitions', async () => {
      const result = await parser.parse(`
stateDiagram-v2
  [*] --> Idle
  Idle --> Running : start
  Running --> Idle : stop
  Running --> [*]
`, 'MERMAID');
      expect(result.errors).toHaveLength(0);
      const types = [...result.model.elements.values()].map(e => e.type);
      expect(types).toContain('INITIAL_STATE');
      expect(types).toContain('FINAL_STATE');
      expect(types.filter(t => t === 'STATE').length).toBe(2);
      expect(result.model.relationships.filter(r => r.type === 'TRANSITION')).toHaveLength(4);
    });
  });

  describe('Mermaid Activity Diagram', () => {
    it('should parse flowchart nodes and edges', async () => {
      const result = await parser.parse(`
flowchart TD
  A([Start]) --> B[Review request]
  B --> C{Approved?}
  C -->|yes| D[Publish]
  C -->|no| E[Reject]
`, 'MERMAID');
      expect(result.errors).toHaveLength(0);
      expect(result.model.elements.size).toBeGreaterThanOrEqual(5);
      const decision = [...result.model.elements.values()].find(e => e.type === 'DECISION');
      expect(decision?.name).toBe('Approved?');
      expect(result.model.relationships.filter(r => r.type === 'CONTROL_FLOW').length).toBeGreaterThanOrEqual(4);
    });
  });

  describe('PlantUML Sequence Diagram', () => {
    it('should parse participants and messages without a keyword line', async () => {
      const result = await parser.parse(`
@startuml
actor Customer
participant Shop
Customer -> Shop : place order
Shop --> Customer : confirmation
@enduml
`, 'PLANTUML');
      expect(result.errors).toHaveLength(0);
      const types = [...result.model.elements.values()].map(e => e.type);
      expect(types).toContain('ACTOR');
      expect(result.model.relationships.filter(r => r.type === 'MESSAGE')).toHaveLength(2);
    });
  });

  describe('PlantUML State Diagram', () => {
    it('should parse states and transitions', async () => {
      const result = await parser.parse(`
@startuml
state Idle
state Running
[*] --> Idle
Idle --> Running : start
Running --> [*]
@enduml
`, 'PLANTUML');
      expect(result.errors).toHaveLength(0);
      const types = [...result.model.elements.values()].map(e => e.type);
      expect(types).toContain('STATE');
      expect(types).toContain('INITIAL_STATE');
      expect(result.model.relationships.filter(r => r.type === 'TRANSITION').length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('PlantUML Activity Diagram', () => {
    it('should parse actions, decision and control flow', async () => {
      const result = await parser.parse(`
@startuml
start
:Receive request;
if (valid?) then
  :Process request;
else
  :Reject request;
endif
stop
@enduml
`, 'PLANTUML');
      expect(result.errors).toHaveLength(0);
      const types = [...result.model.elements.values()].map(e => e.type);
      expect(types).toContain('INITIAL_STATE');
      expect(types).toContain('FINAL_STATE');
      expect(types).toContain('ACTION');
      expect(types).toContain('DECISION');
      expect(result.model.relationships.filter(r => r.type === 'CONTROL_FLOW').length).toBeGreaterThanOrEqual(4);
    });
  });

  describe('JSON round-trip hydration', () => {
    it('should hydrate elements/properties into Maps', async () => {
      const json = JSON.stringify({
        metadata: { name: 'RoundTrip', version: '1.0.0', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        elements: [{
          id: 'User', type: 'CLASS', name: 'User',
          properties: { email: { name: 'email', type: 'string', visibility: 'PRIVATE', isStatic: false, isReadOnly: false } },
          operations: [], annotations: [],
        }],
        relationships: [],
        diagrams: {},
      });
      const result = await parser.parse(json, 'JSON');
      expect(result.errors).toHaveLength(0);
      const user = result.model.elements.get('User');
      expect(user).toBeDefined();
      expect(user!.properties instanceof Map).toBe(true);
      expect(user!.properties.get('email')?.type).toBe('string');
      expect(result.model.metadata.createdAt instanceof Date).toBe(true);
    });
  });
});