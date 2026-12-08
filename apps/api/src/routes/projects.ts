import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../services/prisma';
import { Language, DiagramType } from '@uml-platform/core';

const createProjectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  language: z.nativeEnum(Language).default(Language.TYPESCRIPT),
});

const updateProjectSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional().nullable(),
  language: z.nativeEnum(Language).optional(),
});

export async function projectRoutes(app: FastifyInstance) {
  // List projects
  app.get('/', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const projects = await prisma.project.findMany({
      where: { ownerId: request.user!.id },
      include: {
        _count: {
          select: { files: true, diagrams: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return reply.send({ projects });
  });

  // Create project
  app.post('/', {
    preHandler: [app.authenticate],
    schema: {
      body: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 100 },
          description: { type: 'string', maxLength: 500 },
          language: { type: 'string', enum: Object.values(Language) },
        },
      },
    },
  }, async (request, reply) => {
    const data = createProjectSchema.parse(request.body);

    const project = await prisma.project.create({
      data: {
        ...data,
        ownerId: request.user!.id,
      },
    });

    return reply.code(201).send({ project });
  });

  // Get project
  app.get('/:id', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const project = await prisma.project.findFirst({
      where: { id, ownerId: request.user!.id },
      include: {
        files: { orderBy: { path: 'asc' } },
        diagrams: { orderBy: { updatedAt: 'desc' } },
        _count: { select: { files: true, diagrams: true, generationJobs: true } },
      },
    });

    if (!project) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    return reply.send({ project });
  });

  // Update project
  app.patch('/:id', {
    preHandler: [app.authenticate],
    schema: {
      body: {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 100 },
          description: { type: 'string', maxLength: 500, nullable: true },
          language: { type: 'string', enum: Object.values(Language) },
        },
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const data = updateProjectSchema.parse(request.body);

    const project = await prisma.project.findFirst({
      where: { id, ownerId: request.user!.id },
    });

    if (!project) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    const updated = await prisma.project.update({
      where: { id },
      data,
    });

    return reply.send({ project: updated });
  });

  // Delete project
  app.delete('/:id', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const project = await prisma.project.findFirst({
      where: { id, ownerId: request.user!.id },
    });

    if (!project) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    await prisma.project.delete({ where: { id } });

    return reply.send({ message: 'Project deleted successfully' });
  });
}