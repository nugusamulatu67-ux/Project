# Contributing to UML-Code Platform

Thank you for your interest in contributing! This document provides guidelines for contributing to the project.

## Getting Started

### Prerequisites
- Node.js 18.17+
- Docker & Docker Compose
- Git

### Development Setup
```bash
# Fork and clone the repository
git clone https://github.com/your-username/Project.git
cd Project

# Install dependencies
npm install

# Start infrastructure
docker-compose up -d postgres redis

# Copy environment variables
cp .env.example .env

# Generate Prisma client
npm run db:generate

# Run database migrations
npm run db:push

# Start development servers
npm run dev
```

## Development Workflow

### Branch Naming
- Feature: `feature/description`
- Bug fix: `fix/description`
- Documentation: `docs/description`
- Refactor: `refactor/description`

### Commit Messages
We follow [Conventional Commits](https://www.conventionalcommits.org/):
- `feat:` New feature
- `fix:` Bug fix
- `docs:` Documentation changes
- `style:` Formatting changes
- `refactor:` Code refactoring
- `test:` Test changes
- `chore:` Maintenance tasks

### Pull Request Process
1. Create a feature branch from `main`
2. Make your changes
3. Run tests: `npm run test`
4. Run linting: `npm run lint`
5. Run type checking: `npm run typecheck`
6. Push your branch
7. Create a Pull Request using the PR template

## Code Style

### TypeScript
- Use strict mode
- Prefer interfaces over types for object shapes
- Use meaningful variable names
- Avoid `any` - use proper types

### React
- Use functional components with hooks
- Follow React best practices
- Use proper component composition

### API
- Follow REST conventions
- Use proper HTTP status codes
- Validate input with Zod schemas
- Handle errors gracefully

## Testing

### Unit Tests
```bash
npm run test
```

### Integration Tests
```bash
npm run test:integration
```

### E2E Tests
```bash
npm run test:e2e
```

## Documentation

Update documentation for:
- New features
- API changes
- Breaking changes
- Configuration changes

## Release Process

1. Create a changeset: `npm run changeset`
2. Version bump: `npm run version`
3. Create release: `npm run release`

## Code of Conduct

Please read and follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Questions?

Open a [discussion](https://github.com/nugusamulatu67-ux/Project/discussions) or ask in the PR.