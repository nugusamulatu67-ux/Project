import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../services/prisma';
import { DiagramType, DiagramFormat } from '@uml-platform/core';
import { UMLParser } from '@uml-platform/uml-parser';
import { renderDiagram } from '@uml-platform/uml-renderer';

const createDiagramSchema = z.object({
  name: z.string().min(1).max(100),
  type: z.nativeEnum(DiagramType),
  format: z.nativeEnum(DiagramFormat).default(DiagramFormat.MERMAID),
  content: z.string(),
  projectId: z.string().optional(),
  isTemplate: z.boolean().default(false),
});

const updateDiagramSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  content: z.string().optional(),
  format: z.nativeEnum(DiagramFormat).optional(),
});

export async function diagramRoutes(app: FastifyInstance) {
  // List diagrams
  app.get('/', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { projectId, type } = request.query as { projectId?: string; type?: DiagramType };

    const where: any = { ownerId: request.user!.id };
    if (projectId) where.projectId = projectId;
    if (type) where.type = type;

    const diagrams = await prisma.diagram.findMany({
      where,
      include: { project: { select: { id: true, name: true } } },
      orderBy: { updatedAt: 'desc' },
    });

    return reply.send({ diagrams });
  });

  // Create diagram
  app.post('/', {
    preHandler: [app.authenticate],
    schema: {
      body: {
        type: 'object',
        required: ['name', 'type', 'content'],
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 100 },
          type: { type: 'string', enum: Object.values(DiagramType) },
          format: { type: 'string', enum: Object.values(DiagramFormat) },
          content: { type: 'string' },
          projectId: { type: 'string' },
          isTemplate: { type: 'boolean' },
        },
      },
    },
  }, async (request, reply) => {
    const data = createDiagramSchema.parse(request.body);

    // Verify project ownership if projectId provided
    if (data.projectId) {
      const project = await prisma.project.findFirst({
        where: { id: data.projectId, ownerId: request.user!.id },
      });
      if (!project) {
        return reply.code(404).send({ error: 'Project not found' });
      }
    }

    const diagram = await prisma.diagram.create({
      data: {
        ...data,
        ownerId: request.user!.id,
      },
    });

    return reply.code(201).send({ diagram });
  });

  // Get diagram
  app.get('/:id', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const diagram = await prisma.diagram.findFirst({
      where: { id, ownerId: request.user!.id },
      include: { project: { select: { id: true, name: true, language: true } } },
    });

    if (!diagram) {
      return reply.code(404).send({ error: 'Diagram not found' });
    }

    return reply.send({ diagram });
  });

  // Update diagram
  app.patch('/:id', {
    preHandler: [app.authenticate],
    schema: {
      body: {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 100 },
          content: { type: 'string' },
          format: { type: 'string', enum: Object.values(DiagramFormat) },
        },
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const data = updateDiagramSchema.parse(request.body);

    const diagram = await prisma.diagram.findFirst({
      where: { id, ownerId: request.user!.id },
    });

    if (!diagram) {
      return reply.code(404).send({ error: 'Diagram not found' });
    }

    const updated = await prisma.diagram.update({
      where: { id },
      data,
    });

    return reply.send({ diagram: updated });
  });

  // Delete diagram
  app.delete('/:id', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const diagram = await prisma.diagram.findFirst({
      where: { id, ownerId: request.user!.id },
    });

    if (!diagram) {
      return reply.code(404).send({ error: 'Diagram not found' });
    }

    await prisma.diagram.delete({ where: { id } });

    return reply.send({ message: 'Diagram deleted successfully' });
  });

  // Export diagram
  app.post('/:id/export', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { format } = (request.body ?? {}) as { format: DiagramFormat };

    const diagram = await prisma.diagram.findFirst({
      where: { id, ownerId: request.user!.id },
    });

    if (!diagram) {
      return reply.code(404).send({ error: 'Diagram not found' });
    }

    const validFormats = Object.values(DiagramFormat) as string[];
    if (!format || !validFormats.includes(format)) {
      return reply.code(400).send({ error: `Unsupported export format: ${format}. Supported: ${validFormats.join(', ')}` });
    }

    const parsed = await new UMLParser().parse(diagram.content, diagram.format as DiagramFormat);
    if (parsed.errors.length > 0) {
      return reply.code(400).send({ error: `Failed to parse stored diagram: ${parsed.errors.map(e => e.message).join('; ')}` });
    }

    const content = renderDiagram(parsed.model, format, diagram.type as DiagramType);
    const extensions: Record<string, string> = { MERMAID: 'mmd', PLANTUML: 'puml', XMI: 'xmi', JSON: 'json' };

    return reply.send({
      content,
      format,
      filename: `${diagram.name}.${extensions[format] ?? format.toLowerCase()}`,
    });
  });
}