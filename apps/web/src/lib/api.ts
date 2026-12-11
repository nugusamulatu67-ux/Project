import axios from 'axios';
import { useAuthStore } from '../store/authStore';

export interface ApiUser {
  id: string;
  email: string;
  name?: string;
  avatarUrl?: string;
}

export interface DiagramRecord {
  id: string;
  name: string;
  type: string;
  format: string;
  content: string;
  projectId?: string | null;
  isTemplate?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token && token !== 'mock-token') {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export async function login(email: string, password: string): Promise<{ user: ApiUser; token: string }> {
  const { data } = await api.post('/auth/login', { email, password });
  return data;
}

export async function register(name: string | undefined, email: string, password: string): Promise<{ user: ApiUser; token: string }> {
  const { data } = await api.post('/auth/register', { name, email, password });
  return data;
}

export async function getDiagram(id: string): Promise<DiagramRecord> {
  const { data } = await api.get(`/diagrams/${id}`);
  return data.diagram;
}

export async function listDiagrams(projectId?: string): Promise<DiagramRecord[]> {
  const { data } = await api.get('/diagrams', { params: projectId ? { projectId } : undefined });
  return data.diagrams;
}

export async function createDiagram(input: {
  name: string;
  type: string;
  format?: string;
  content: string;
  projectId?: string;
}): Promise<DiagramRecord> {
  const { data } = await api.post('/diagrams', input);
  return data.diagram;
}

export async function updateDiagram(id: string, patch: { name?: string; content?: string; format?: string }): Promise<DiagramRecord> {
  const { data } = await api.patch(`/diagrams/${id}`, patch);
  return data.diagram;
}

export async function exportDiagram(id: string, format: string): Promise<{ content: string; format: string; filename: string }> {
  const { data } = await api.post(`/diagrams/${id}/export`, { format });
  return data;
}

export function apiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    return (err.response?.data as { error?: string } | undefined)?.error ?? err.message ?? fallback;
  }
  return err instanceof Error ? err.message : fallback;
}
