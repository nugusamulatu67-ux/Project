import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../services/prisma';
import { Language } from '@uml-platform/core';

const createFileSchema = z.object({
  path: z.string().min(1).max(500),
  content: z.string(),
  language: z.nativeEnum(Language),
});

const updateFileSchema = z.object({
  content: z.string(),
});

export async function fileRoutes(app: FastifyInstance) {
  // List project files
  app.get('/:projectId', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { projectId } = request.params as { projectId: string };

    const project = await prisma.project.findFirst({
      where: { id: projectId, ownerId: request.user!.id },
    });

    if (!project) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    const files = await prisma.projectFile.findMany({
      where: { projectId },
      orderBy: { path: 'asc' },
    });

    return reply.send({ files });
  });

  // Create file
  app.post('/:projectId', {
    preHandler: [app.authenticate],
    schema: {
      body: {
        type: 'object',
        required: ['path', 'content', 'language'],
        properties: {
          path: { type: 'string', minLength: 1, maxLength: 500 },
          content: { type: 'string' },
          language: { type: 'string', enum: Object.values(Language) },
        },
      },
    },
  }, async (request, reply) => {
    const { projectId } = request.params as { projectId: string };
    const data = createFileSchema.parse(request.body);

    const project = await prisma.project.findFirst({
      where: { id: projectId, ownerId: request.user!.id },
    });

    if (!project) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    // Check if file already exists
    const existing = await prisma.projectFile.findUnique({
      where: { projectId_path: { projectId, path: data.path } },
    });

    if (existing) {
      return reply.code(409).send({ error: 'File already exists at this path' });
    }

    const file = await prisma.projectFile.create({
      data: {
        ...data,
        projectId,
      },
    });

    return reply.code(201).send({ file });
  });

  // Get file content
  app.get('/:projectId/:path(*)', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { projectId, path } = request.params as { projectId: string; path: string };

    const project = await prisma.project.findFirst({
      where: { id: projectId, ownerId: request.user!.id },
    });

    if (!project) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    const file = await prisma.projectFile.findUnique({
      where: { projectId_path: { projectId, path } },
    });

    if (!file) {
      return reply.code(404).send({ error: 'File not found' });
    }

    return reply.send({ file });
  });

  // Update file
  app.patch('/:projectId/:path(*)', {
    preHandler: [app.authenticate],
    schema: {
      body: {
        type: 'object',
        required: ['content'],
        properties: {
          content: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    const { projectId, path } = request.params as { projectId: string; path: string };
    const data = updateFileSchema.parse(request.body);

    const project = await prisma.project.findFirst({
      where: { id: projectId, ownerId: request.user!.id },
    });

    if (!project) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    const file = await prisma.projectFile.findUnique({
      where: { projectId_path: { projectId, path } },
    });

    if (!file) {
      return reply.code(404).send({ error: 'File not found' });
    }

    const updated = await prisma.projectFile.update({
      where: { id: file.id },
      data: { content: data.content },
    });

    return reply.send({ file: updated });
  });

  // Delete file
  app.delete('/:projectId/:path(*)', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { projectId, path } = request.params as { projectId: string; path: string };

    const project = await prisma.project.findFirst({
      where: { id: projectId, ownerId: request.user!.id },
    });

    if (!project) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    const file = await prisma.projectFile.findUnique({
      where: { projectId_path: { projectId, path } },
    });

    if (!file) {
      return reply.code(404).send({ error: 'File not found' });
    }

    await prisma.projectFile.delete({ where: { id: file.id } });

    return reply.send({ message: 'File deleted successfully' });
  });
}