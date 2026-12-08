import { FastifyInstance } from 'fastify';
import { authRoutes } from './auth';
import { projectRoutes } from './projects';
import { diagramRoutes } from './diagrams';
import { generationRoutes } from './generation';
import { templateRoutes } from './templates';
import { fileRoutes } from './files';

export async function registerRoutes(app: FastifyInstance) {
  // API version prefix
  await app.register(async function (api) {
    api.register(authRoutes, { prefix: '/auth' });
    api.register(projectRoutes, { prefix: '/projects' });
    api.register(diagramRoutes, { prefix: '/diagrams' });
    api.register(generationRoutes, { prefix: '/generation' });
    api.register(templateRoutes, { prefix: '/templates' });
    api.register(fileRoutes, { prefix: '/files' });
  }, { prefix: '/api' });
}