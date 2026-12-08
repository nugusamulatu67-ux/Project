import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../services/prisma';
import { JobType, JobStatus, Language } from '@uml-platform/core';
import { generationQueue } from '../services/queue';

const startGenerationSchema = z.object({
  type: z.nativeEnum(JobType),
  inputDiagramId: z.string().optional(),
  inputFileId: z.string().optional(),
  projectId: z.string(),
  language: z.nativeEnum(Language),
  config: z.record(z.unknown()).default({}),
});

export async function generationRoutes(app: FastifyInstance) {
  // Start generation job
  app.post('/', {
    preHandler: [app.authenticate],
    schema: {
      body: {
        type: 'object',
        required: ['type', 'projectId', 'language'],
        properties: {
          type: { type: 'string', enum: Object.values(JobType) },
          inputDiagramId: { type: 'string' },
          inputFileId: { type: 'string' },
          projectId: { type: 'string' },
          language: { type: 'string', enum: Object.values(Language) },
          config: { type: 'object' },
        },
      },
    },
  }, async (request, reply) => {
    const data = startGenerationSchema.parse(request.body);

    // Verify project ownership
    const project = await prisma.project.findFirst({
      where: { id: data.projectId, ownerId: request.user!.id },
    });

    if (!project) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    // Verify input ownership
    if (data.inputDiagramId) {
      const diagram = await prisma.diagram.findFirst({
        where: { id: data.inputDiagramId, ownerId: request.user!.id },
      });
      if (!diagram) {
        return reply.code(404).send({ error: 'Input diagram not found' });
      }
    }

    if (data.inputFileId) {
      const file = await prisma.projectFile.findFirst({
        where: { id: data.inputFileId, project: { ownerId: request.user!.id } },
      });
      if (!file) {
        return reply.code(404).send({ error: 'Input file not found' });
      }
    }

    // Create job
    const job = await prisma.generationJob.create({
      data: {
        type: data.type,
        status: JobStatus.PENDING,
        inputDiagramId: data.inputDiagramId,
        inputFileId: data.inputFileId,
        projectId: data.projectId,
        ownerId: request.user!.id,
      },
    });

    // Add to queue
    await generationQueue.add('generate', {
      jobId: job.id,
      type: data.type,
      inputDiagramId: data.inputDiagramId,
      inputFileId: data.inputFileId,
      projectId: data.projectId,
      language: data.language,
      config: data.config,
    });

    return reply.code(201).send({ job });
  });

  // Get job status
  app.get('/jobs/:id', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const job = await prisma.generationJob.findFirst({
      where: { id, ownerId: request.user!.id },
      include: { outputFiles: true },
    });

    if (!job) {
      return reply.code(404).send({ error: 'Job not found' });
    }

    return reply.send({ job });
  });

  // Get job result (generated files)
  app.get('/jobs/:id/result', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const job = await prisma.generationJob.findFirst({
      where: { id, ownerId: request.user!.id },
      include: { outputFiles: true },
    });

    if (!job) {
      return reply.code(404).send({ error: 'Job not found' });
    }

    if (job.status !== JobStatus.COMPLETED) {
      return reply.code(400).send({ error: 'Job not completed yet' });
    }

    return reply.send({ files: job.outputFiles });
  });

  // List jobs for project
  app.get('/jobs', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { projectId, status } = request.query as { projectId?: string; status?: JobStatus };

    const where: any = { ownerId: request.user!.id };
    if (projectId) where.projectId = projectId;
    if (status) where.status = status;

    const jobs = await prisma.generationJob.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return reply.send({ jobs });
  });
}