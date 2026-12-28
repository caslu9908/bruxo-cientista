import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(input: string, maxLen = 64): string {
  return (
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, maxLen) || 'artigo'
  );
}

/**
 * Generates a safe ASCII key for Supabase Storage preserving the file extension.
 */
export function sanitizeStorageKey(filename: string): string {
  const normalized = filename.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const dotIdx = normalized.lastIndexOf('.');
  const rawBase = dotIdx > 0 ? normalized.slice(0, dotIdx) : normalized;
  const rawExt = dotIdx > 0 ? normalized.slice(dotIdx).toLowerCase() : '';
  const safeBase =
    rawBase
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 96) || 'arquivo';
  const safeExt = rawExt.replace(/[^a-z0-9.]/g, '');
  return `${safeBase}${safeExt}`;
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function evidenceLevelLabel(level: number): string {
  switch (level) {
    case 1:
      return 'Nível 1 · Síntese / Consenso';
    case 2:
      return 'Nível 2 · ECR';
    case 3:
      return 'Nível 3 · Observacional';
    default:
      return 'Nível 4 · Exploratório / Outro';
  }
}

export function evidenceLevelBadgeClass(level: number): string {
  switch (level) {
    case 1:
      return 'bg-brown-500/20 text-brown-700 dark:text-brown-200 border-brown-400/45';
    case 2:
      return 'bg-brown-600/15 text-brown-700 dark:text-brown-300 border-brown-500/35';
    case 3:
      return 'bg-amber-700/15 text-amber-800 dark:text-amber-200/90 border-amber-600/35';
    default:
      return 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border-zinc-500/30';
  }
}

export function normalizeDoi(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
  return cleaned || null;
}

export function extractDoiFromText(text: string): string | null {
  const match = text.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i);
  if (!match) return null;
  return match[0].replace(/[.,;)\]]+$/, '');
}

export function formatAuthorsShort(authors: string[]): string {
  if (!authors || authors.length === 0) return 'Autores não informados';
  if (authors.length === 1) return authors[0];
  if (authors.length === 2) return `${authors[0]} & ${authors[1]}`;
  return `${authors[0]} et al.`;
}
