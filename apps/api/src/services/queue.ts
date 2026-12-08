import { Queue, Worker, Job } from 'bullmq';
import { config } from '../config';
import { prisma } from './prisma';
import { JobStatus, JobType, Language } from '@uml-platform/core';

// Connection
const connection = {
  host: new URL(config.redis.url).hostname,
  port: parseInt(new URL(config.redis.url).port || '6379', 10),
  password: new URL(config.redis.url).password || undefined,
};

// Generation queue
export const generationQueue = new Queue('generation', { connection });

// Job data types
export interface GenerationJobData {
  jobId: string;
  type: JobType;
  inputDiagramId?: string;
  inputFileId?: string;
  projectId: string;
  language: Language;
  config: Record<string, unknown>;
}

// Process generation jobs
export const generationWorker = new Worker<GenerationJobData>(
  'generation',
  async (job: Job<GenerationJobData>) => {
    const { jobId, type, inputDiagramId, inputFileId, projectId, language, config: jobConfig } = job.data;

    // Update job status to RUNNING
    await prisma.generationJob.update({
      where: { id: jobId },
      data: { status: JobStatus.RUNNING, startedAt: new Date(), currentStep: 'Initializing' },
    });

    try {
      // Update progress
      await job.updateProgress(10);
      await prisma.generationJob.update({
        where: { id: jobId },
        data: { progress: 10, currentStep: 'Loading input' },
      });

      let inputContent = '';
      let inputModel: any = null;

      if (type === JobType.FORWARD && inputDiagramId) {
        // Load diagram for forward engineering
        const diagram = await prisma.diagram.findUnique({ where: { id: inputDiagramId } });
        if (!diagram) throw new Error('Diagram not found');
        inputContent = diagram.content;
        // TODO: Parse diagram to UML model
      } else if (type === JobType.REVERSE && inputFileId) {
        // Load file for reverse engineering
        const file = await prisma.projectFile.findUnique({ where: { id: inputFileId } });
        if (!file) throw new Error('File not found');
        inputContent = file.content;
        // TODO: Parse code to UML model
      }

      await job.updateProgress(30);
      await prisma.generationJob.update({
        where: { id: jobId },
        data: { progress: 30, currentStep: 'Parsing input' },
      });

      // TODO: Implement actual generation logic
      // For now, create placeholder output files
      const outputFiles = [];

      if (type === JobType.FORWARD) {
        // Generate code files
        const generatedFiles = generatePlaceholderCode(language, jobConfig);
        
        for (const [path, content] of Object.entries(generatedFiles)) {
          const outputFile = await prisma.projectFile.create({
            data: {
              projectId,
              path,
              content,
              language,
            },
          });
          outputFiles.push(outputFile.id);
        }
      } else {
        // Generate diagram
        const diagram = await prisma.diagram.create({
          data: {
            name: `Generated ${language} Diagram`,
            type: 'CLASS',
            format: 'MERMAID',
            content: generatePlaceholderDiagram(),
            projectId,
            ownerId: (await prisma.generationJob.findUnique({ where: { id: jobId } }))!.ownerId,
          },
        });
        outputFiles.push(diagram.id);
      }

      await job.updateProgress(80);
      await prisma.generationJob.update({
        where: { id: jobId },
        data: { progress: 80, currentStep: 'Saving output' },
      });

      // Complete job
      await prisma.generationJob.update({
        where: { id: jobId },
        data: {
          status: JobStatus.COMPLETED,
          progress: 100,
          currentStep: 'Completed',
          completedAt: new Date(),
          outputFiles: { connect: outputFiles.map(id => ({ id })) },
        },
      });

      return { success: true, outputFiles };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      await prisma.generationJob.update({
        where: { id: jobId },
        data: {
          status: JobStatus.FAILED,
          error: errorMessage,
          completedAt: new Date(),
        },
      });

      throw error;
    }
  },
  { connection }
);

// Placeholder code generation
function generatePlaceholderCode(language: Language, config: Record<string, unknown>): Record<string, string> {
  const files: Record<string, string> = {};
  
  switch (language) {
    case Language.TYPESCRIPT:
      files['src/models/User.ts'] = `export interface User {\n  id: string;\n  email: string;\n  name?: string;\n  createdAt: Date;\n}`;
      files['src/services/userService.ts'] = `import { User } from '../models/User';\n\nexport class UserService {\n  async findById(id: string): Promise<User | null> {\n    // Implementation\n    return null;\n  }\n}`;
      break;
    case Language.PYTHON:
      files['models/user.py'] = `from dataclasses import dataclass\nfrom datetime import datetime\n\n@dataclass\nclass User:\n    id: str\n    email: str\n    name: str | None = None\n    created_at: datetime`;
      break;
    case Language.JAVA:
      files['src/main/java/com/example/model/User.java'] = `package com.example.model;\n\nimport java.time.LocalDateTime;\n\npublic class User {\n    private String id;\n    private String email;\n    private String name;\n    private LocalDateTime createdAt;\n    \n    // Getters and setters\n}`;
      break;
    case Language.CSHARP:
      files['Models/User.cs'] = `namespace Example.Models;\n\npublic class User {\n    public string Id { get; set; } = string.Empty;\n    public string Email { get; set; } = string.Empty;\n    public string? Name { get; set; }\n    public DateTime CreatedAt { get; set; }\n}`;
      break;
  }
  
  return files;
}

function generatePlaceholderDiagram(): string {
  return `classDiagram
    class User {
      +String id
      +String email
      +String name
      +DateTime createdAt
    }
    
    class Project {
      +String id
      +String name
      +String description
      +Language language
    }
    
    User "1" -- "many" Project : owns`;
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  await generationWorker.close();
  await generationQueue.close();
  process.exit(0);
});