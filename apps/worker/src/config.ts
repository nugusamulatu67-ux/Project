export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  
  database: {
    url: process.env.DATABASE_URL || 'postgresql://dev:dev@localhost:5432/uml_platform?schema=public',
  },
  
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
};