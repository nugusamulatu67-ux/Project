import bcrypt from 'bcryptjs';
import { FastifyInstance } from 'fastify';

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generateToken(app: FastifyInstance, payload: { userId: string; email: string }): string {
  return app.jwt.sign(payload);
}

export function verifyToken(app: FastifyInstance, token: string): { userId: string; email: string } | null {
  try {
    return app.jwt.verify<{ userId: string; email: string }>(token);
  } catch {
    return null;
  }
}