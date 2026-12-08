import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../services/prisma';
import { DiagramType } from '@uml-platform/core';

const createTemplateSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  type: z.nativeEnum(DiagramType),
  format: z.enum(['MERMAID', 'PLANTUML', 'XMI', 'JSON']).default('MERMAID'),
  content: z.string(),
  tags: z.array(z.string()).default([]),
});

export async function templateRoutes(app: FastifyInstance) {
  // List templates
  app.get('/', async (request, reply) => {
    const { type, search } = request.query as { type?: DiagramType; search?: string };

    const where: any = { isTemplate: true };
    if (type) where.type = type;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const templates = await prisma.diagram.findMany({
      where,
      include: { owner: { select: { id: true, name: true, avatarUrl: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return reply.send({ templates });
  });

  // Get template
  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };

    const template = await prisma.diagram.findFirst({
      where: { id, isTemplate: true },
      include: { owner: { select: { id: true, name: true, avatarUrl: true } } },
    });

    if (!template) {
      return reply.code(404).send({ error: 'Template not found' });
    }

    return reply.send({ template });
  });

  // Create template (admin only for now)
  app.post('/', {
    preHandler: [app.authenticate],
    schema: {
      body: {
        type: 'object',
        required: ['name', 'type', 'content'],
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 100 },
          description: { type: 'string', maxLength: 500 },
          type: { type: 'string', enum: Object.values(DiagramType) },
          format: { type: 'string', enum: ['MERMAID', 'PLANTUML', 'XMI', 'JSON'] },
          content: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  }, async (request, reply) => {
    const data = createTemplateSchema.parse(request.body);

    const template = await prisma.diagram.create({
      data: {
        ...data,
        ownerId: request.user!.id,
        isTemplate: true,
      },
    });

    return reply.code(201).send({ template });
  });
}