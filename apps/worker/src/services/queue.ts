import { Queue, Worker, Job } from 'bullmq';
import { config } from '../config';
import { prisma } from './prisma';
import { JobStatus, JobType, Language } from '@uml-platform/core';
import { forwardGenerate, reverseGenerate, diagramFileExtension, normalizeLanguage } from './generation';

const connection = {
  host: new URL(config.redis.url).hostname,
  port: parseInt(new URL(config.redis.url).port || '6379', 10),
  password: new URL(config.redis.url).password || undefined,
};

export const generationQueue = new Queue('generation', { connection });

export interface GenerationJobData {
  jobId: string;
  type: JobType;
  inputDiagramId?: string;
  inputFileId?: string;
  projectId: string;
  language: Language;
  config: Record<string, unknown>;
}

async function setStep(jobId: string, progress: number, step: string) {
  await prisma.generationJob.update({
    where: { id: jobId },
    data: { status: JobStatus.RUNNING, progress, currentStep: step },
  });
}

export const generationWorker = new Worker<GenerationJobData>(
  'generation',
  async (job: Job<GenerationJobData>) => {
    const { jobId, type, inputDiagramId, inputFileId, projectId, language, config: jobConfig } = job.data;

    await prisma.generationJob.update({
      where: { id: jobId },
      data: { status: JobStatus.RUNNING, startedAt: new Date(), currentStep: 'Initializing' },
    });

    try {
      const jobRecord = await prisma.generationJob.findUnique({ where: { id: jobId } });
      if (!jobRecord) throw new Error('Generation job not found');

      await job.updateProgress(10);
      await setStep(jobId, 10, type === JobType.FORWARD ? 'Loading diagram' : 'Loading source files');

      const outputFileIds: string[] = [];

      if (type === JobType.FORWARD) {
        if (!inputDiagramId) throw new Error('inputDiagramId is required for forward generation');
        const diagram = await prisma.diagram.findUnique({ where: { id: inputDiagramId } });
        if (!diagram) throw new Error('Diagram not found');

        await job.updateProgress(30);
        await setStep(jobId, 30, 'Parsing diagram');

        const result = await forwardGenerate({
          diagramContent: diagram.content,
          diagramFormat: diagram.format,
          language,
          config: jobConfig ?? {},
        });

        await job.updateProgress(70);
        await setStep(jobId, 70, 'Saving generated files');

        for (const file of result.files) {
          const saved = await prisma.projectFile.upsert({
            where: { projectId_path: { projectId, path: file.path } },
            create: { projectId, path: file.path, content: file.content, language: file.language },
            update: { content: file.content, language: file.language },
          });
          outputFileIds.push(saved.id);
        }
      } else {
        const lang = normalizeLanguage(language);

        await job.updateProgress(30);
        await setStep(jobId, 30, 'Parsing source files');

        // Reverse-engineer every source file of this language in the project;
        // fall back to the single input file if the project query finds nothing.
        const projectFiles = await prisma.projectFile.findMany({
          where: { projectId, language: lang },
        });
        const files: Record<string, string> = {};
        for (const f of projectFiles) files[f.path] = f.content;

        if (Object.keys(files).length === 0 && inputFileId) {
          const file = await prisma.projectFile.findUnique({ where: { id: inputFileId } });
          if (!file) throw new Error('Input file not found');
          files[file.path] = file.content;
        }
        if (Object.keys(files).length === 0) {
          throw new Error(`No ${lang} source files found in project to reverse-engineer`);
        }

        const { content, format, diagramType } = await reverseGenerate({
          files,
          language: lang,
          format: typeof jobConfig?.format === 'string' ? (jobConfig.format as string) : undefined,
          diagramType: typeof jobConfig?.diagramType === 'string' ? (jobConfig.diagramType as string) : undefined,
        });

        await job.updateProgress(70);
        await setStep(jobId, 70, 'Saving diagram');

        const diagram = await prisma.diagram.create({
          data: {
            name: `Generated ${lang} Diagram`,
            type: diagramType,
            format,
            content,
            projectId,
            ownerId: jobRecord.ownerId,
          },
        });

        const savedDiagramFile = await prisma.projectFile.upsert({
          where: { projectId_path: { projectId, path: `diagrams/${diagram.name}.${diagramFileExtension(format)}` } },
          create: {
            projectId,
            path: `diagrams/${diagram.name}.${diagramFileExtension(format)}`,
            content,
            language: lang,
          },
          update: { content, language: lang },
        });
        outputFileIds.push(savedDiagramFile.id);
      }

      await job.updateProgress(90);
      await prisma.generationJob.update({
        where: { id: jobId },
        data: {
          status: JobStatus.COMPLETED,
          progress: 100,
          currentStep: 'Completed',
          completedAt: new Date(),
          outputFiles: { connect: outputFileIds.map(id => ({ id })) },
        },
      });

      return { success: true, outputFiles: outputFileIds };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      await prisma.generationJob.update({
        where: { id: jobId },
        data: { status: JobStatus.FAILED, error: errorMessage, completedAt: new Date() },
      }).catch(() => undefined);
      throw error;
    }
  },
  { connection }
);

process.on('SIGTERM', async () => {
  await generationWorker.close();
  await generationQueue.close();
  process.exit(0);
});
