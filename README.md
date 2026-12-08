# UML-Code Platform

> A modern web-based platform for **forward engineering** (UML → Code) and **reverse engineering** (Code → UML) supporting multiple programming languages and UML diagram types, with a built-in visual UML sketching editor.

## 🎯 Vision

Bridge the gap between software design and implementation. Enable developers to seamlessly move between visual UML models and production-ready code across multiple languages.

## ✨ Features

### 🔄 Bidirectional Engineering
- **Forward Engineering**: Transform UML diagrams into clean, idiomatic code
- **Reverse Engineering**: Parse existing codebases into UML diagrams
- **Round-trip**: Maintain synchronization between diagrams and code

### 🌐 Multi-Language Support (MVP: 4 languages)
| Language | Class | Sequence | State | Activity | Component |
|----------|-------|----------|-------|----------|-----------|
| TypeScript | ✅ | ✅ | ✅ | ✅ | ✅ |
| Python | ✅ | ✅ | ✅ | ✅ | ✅ |
| Java | ✅ | ✅ | ✅ | ✅ | ✅ |
| C# | ✅ | ✅ | ✅ | ✅ | ✅ |

*Planned: Go, Rust, C++, PHP, Ruby, Swift, Kotlin, Dart*

### 📊 UML Diagram Types (MVP: 4 types)
- **Class Diagrams** - Static structure, relationships, inheritance
- **Sequence Diagrams** - Interaction flows, message passing
- **State Machine Diagrams** - State transitions, events
- **Activity Diagrams** - Workflows, control/data flow

*Planned: Use Case, Component, Deployment, Object, Package, Profile, Timing, Interaction Overview, Composite Structure*

### ✏️ Visual UML Editor
- Drag-and-drop diagram creation
- Real-time Mermaid/PlantUML/XMI import/export
- Properties panel with full UML element customization
- Grid, snap-to-grid, infinite canvas

### 🏗️ Code Generation Features
- Framework-aware templates (NestJS, FastAPI, Spring Boot, ASP.NET Core)
- ORM integration (Prisma, TypeORM, SQLAlchemy, Hibernate, EF Core)
- Design patterns (Repository, Factory, Builder, Observer, Strategy)
- Validation libraries (Zod, Pydantic, Jakarta Validation, FluentValidation)
- Documentation generation (JSDoc, Sphinx, JavaDoc, XML Doc Comments)
- Test stubs (Jest, Pytest, JUnit, xUnit)

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Turborepo Monorepo                     │
├──────────────┬──────────────┬──────────────┬────────────────┤
│   apps/web   │   apps/api   │ apps/worker  │  packages/*    │
│  (React 18)  │  (Fastify)   │ (BullMQ)     │  Shared Libs   │
└──────────────┴──────────────┴──────────────┴────────────────┘
```

### Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, JointJS, Monaco Editor |
| **Backend** | Node.js, Fastify, TypeScript, Prisma ORM, PostgreSQL |
| **Queue** | BullMQ, Redis |
| **Parsing** | Tree-sitter (multi-language AST) |
| **Auth** | Auth.js (NextAuth) - GitHub, Google, Email |
| **Deployment** | Docker, Vercel (web), Railway/Render (API) |
| **CI/CD** | GitHub Actions |

## 🚀 Quick Start

### Prerequisites
- Node.js 18.17+
- Docker & Docker Compose
- PostgreSQL 16 (or use Docker)
- Redis 7 (or use Docker)

### Local Development

```bash
# Clone the repository
git clone https://github.com/nugusamulatu67-ux/Project.git
cd Project

# Install dependencies
npm install

# Start infrastructure (PostgreSQL + Redis)
docker-compose up -d postgres redis

# Copy environment variables
cp .env.example .env
# Edit .env with your configuration

# Generate Prisma client
npm run db:generate

# Run database migrations
npm run db:push

# Start all development servers
npm run dev
```

This starts:
- **Web**: http://localhost:3000
- **API**: http://localhost:3001
- **Worker**: Background job processor

### Docker Development

```bash
# Start everything in containers
docker-compose up -d

# View logs
docker-compose logs -f
```

## 📁 Project Structure

```
uml-code-platform/
├── apps/
│   ├── web/          # React frontend application
│   ├── api/          # Fastify REST API + WebSocket
│   └── worker/       # Background job processors
├── packages/
│   ├── core/              # Shared types, utilities, constants
│   ├── uml-parser/        # UML parsing (Mermaid, PlantUML, XMI)
│   ├── code-generators/   # Language-specific code generators
│   ├── code-parsers/      # Tree-sitter wrappers per language
│   ├── uml-renderer/      # Diagram rendering (SVG, PNG, Mermaid)
│   ├── sketch-editor/     # Visual UML editor (JointJS)
│   └── shared-ui/         # Shared React components
├── tools/
│   ├── cli/         # CLI for local development
│   └── scripts/     # Build, deploy, migration scripts
├── docs/            # Documentation
├── .github/         # GitHub Actions, issue templates
├── docker-compose.yml
├── turbo.json
└── package.json
```

## 🛠️ Development Commands

```bash
# Build all packages
npm run build

# Run all tests
npm run test

# Type checking
npm run typecheck

# Linting
npm run lint

# Format code
npm run format

# Database operations
npm run db:generate   # Generate Prisma client
npm run db:push       # Push schema changes
npm run db:studio     # Open Prisma Studio

# Clean build artifacts
npm run clean
```

## 🧪 Testing

```bash
# Unit tests
npm run test

# Watch mode
npm run test:watch

# E2E tests (requires running services)
npm run test:e2e
```

## 📦 Deployment

### Production Build
```bash
npm run build
docker-compose -f docker-compose.yml -f docker-compose.prod.yml build
```

### Environment Variables (Production)
See `.env.example` for all required variables. Key production variables:
- `DATABASE_URL` - Managed PostgreSQL (Railway/Render/Neon)
- `REDIS_URL` - Managed Redis
- `JWT_SECRET` - Strong random string (32+ chars)
- `NEXTAUTH_SECRET` - Strong random string (32+ chars)
- `NEXTAUTH_URL` - Your production domain
- OAuth credentials for GitHub/Google

### Deploy Targets
- **Frontend**: Vercel (recommended) or Netlify
- **Backend**: Railway, Render, or Fly.io
- **Database**: Neon, Railway, or Supabase
- **Redis**: Upstash, Railway, or Redis Cloud

## 📚 Documentation

- [Architecture Overview](docs/architecture/overview.md)
- [API Reference](docs/api/endpoints.md)
- [Getting Started Guide](docs/guides/getting-started.md)
- [Creating Diagrams](docs/guides/creating-diagrams.md)
- [Generating Code](docs/guides/generating-code.md)
- [Reverse Engineering](docs/guides/reverse-engineering.md)
- [Deployment Guide](docs/guides/deployment.md)

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'feat: add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

See [Contributing Guide](docs/contributing/development-setup.md) for details.

## 📄 License

MIT License - see [LICENSE](LICENSE) for details.

## 🙏 Acknowledgments

- [JointJS](https://www.jointjs.com/) - Visual diagramming
- [Mermaid](https://mermaid.js.org/) - Text-based diagrams
- [Tree-sitter](https://tree-sitter.github.io/) - Incremental parsing
- [Prisma](https://www.prisma.io/) - Database ORM
- [Auth.js](https://authjs.dev/) - Authentication
- [Turborepo](https://turbo.build/) - Monorepo build system

---

**Built with ❤️ for software engineers who think in diagrams**