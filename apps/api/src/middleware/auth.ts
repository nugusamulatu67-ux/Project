import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { config } from '../config';

export async function authMiddleware(app: FastifyInstance) {
  // Decorate request with user
  app.decorateRequest('user', null);

  // Add authenticate decorator
  app.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return reply.code(401).send({ error: 'Missing or invalid authorization header' });
    }

    try {
      const decoded = await request.jwtVerify<{ userId: string; email: string }>();
      request.user = { id: decoded.userId, email: decoded.email };
    } catch (err) {
      return reply.code(401).send({ error: 'Invalid or expired token' });
    }
  });

  // Add auth hook
  app.addHook('preHandler', async (request: FastifyRequest, reply: FastifyReply) => {
    // Skip auth for public routes
    const publicPaths = ['/health', '/docs', '/api/auth/login', '/api/auth/register', '/api/auth/me'];
    if (publicPaths.some(path => request.url.startsWith(path))) {
      return;
    }

    // Skip auth for WebSocket connections (handled separately)
    if (request.url.startsWith('/ws')) {
      return;
    }

    try {
      const authHeader = request.headers.authorization;
      if (!authHeader?.startsWith('Bearer ')) {
        return reply.code(401).send({ error: 'Missing or invalid authorization header' });
      }

      const decoded = await request.jwtVerify<{ userId: string; email: string }>();
      
      // Attach user to request
      request.user = { id: decoded.userId, email: decoded.email };
    } catch (err) {
      return reply.code(401).send({ error: 'Invalid or expired token' });
    }
  });
}

// Optional auth - doesn't fail if no token
export async function optionalAuthMiddleware(app: FastifyInstance) {
  app.addHook('preHandler', async (request: FastifyRequest, reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return;
    }

    try {
      const decoded = await request.jwtVerify<{ userId: string; email: string }>();
      request.user = { id: decoded.userId, email: decoded.email };
    } catch {
      // Ignore invalid tokens for optional auth
    }
  });
}