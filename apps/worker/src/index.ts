import { config } from './config';
import { generationWorker, generationQueue } from './services/queue';
import { prisma } from './services/prisma';

console.log('Starting UML-Code Platform Worker...');
console.log('Environment:', config.nodeEnv);
console.log('Redis URL:', config.redis.url);

// Worker is already initialized in queue.ts
// This process just keeps the worker alive

// Handle graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully...');
  await generationWorker.close();
  await generationQueue.close();
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully...');
  await generationWorker.close();
  await generationQueue.close();
  await prisma.$disconnect();
  process.exit(0);
});

console.log('Worker is running and processing jobs...');