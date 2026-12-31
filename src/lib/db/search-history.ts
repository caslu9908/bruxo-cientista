import type { SupabaseClient } from '@supabase/supabase-js';
import { getRawSettings, setSetting } from '@/lib/db/queries';
import { safeJsonParse } from '@/lib/utils';
import type { SearchHistoryEntry } from '@/types';

const SETTING_KEY = 'search_history';
const MAX_HISTORY = 30;

export async function listSearchHistory(
  supabase: SupabaseClient,
  userId: string
): Promise<SearchHistoryEntry[]> {
  const raw = await getRawSettings(supabase, userId);
  const parsed = safeJsonParse<SearchHistoryEntry[]>(raw[SETTING_KEY], []);
  return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY) : [];
}

export async function recordSearchHistory(
  supabase: SupabaseClient,
  userId: string,
  entry: Omit<SearchHistoryEntry, 'id' | 'searchedAt'>
): Promise<SearchHistoryEntry[]> {
  const current = await listSearchHistory(supabase, userId);
  const normalizedQuery = entry.query.trim().toLowerCase();

  const filtered = current.filter(
    (item) =>
      !(
        item.query.trim().toLowerCase() === normalizedQuery &&
        item.evidenceFilter === entry.evidenceFilter &&
        item.highImpactOnly === entry.highImpactOnly &&
        item.openAccessOnly === entry.openAccessOnly &&
        (item.yearFrom ?? null) === (entry.yearFrom ?? null)
      )
  );

  const nextEntry: SearchHistoryEntry = {
    id: crypto.randomUUID(),
    query: entry.query.trim(),
    evidenceFilter: entry.evidenceFilter,
    highImpactOnly: entry.highImpactOnly,
    openAccessOnly: entry.openAccessOnly,
    yearFrom: entry.yearFrom ?? null,
    resultCount: entry.resultCount,
    searchedAt: new Date().toISOString(),
  };

  const next = [nextEntry, ...filtered].slice(0, MAX_HISTORY);
  await setSetting(supabase, userId, SETTING_KEY, JSON.stringify(next));
  return next;
}

export async function deleteSearchHistoryEntry(
  supabase: SupabaseClient,
  userId: string,
  id?: string | null
): Promise<SearchHistoryEntry[]> {
  if (!id) {
    await setSetting(supabase, userId, SETTING_KEY, JSON.stringify([]));
    return [];
  }
  const current = await listSearchHistory(supabase, userId);
  const next = current.filter((item) => item.id !== id);
  await setSetting(supabase, userId, SETTING_KEY, JSON.stringify(next));
  return next;
}
