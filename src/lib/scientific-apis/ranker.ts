import { DEFAULT_HIGH_IMPACT_JOURNALS } from '@/lib/db/defaults';
import { matchesHighImpactJournal } from '@/lib/db/queries';
import { normalizeDoi } from '@/lib/utils';
import type { ScientificSearchResult } from '@/types';

const CONSENSUS_PATTERNS: Array<{ org: string; regex: RegExp }> = [
  { org: 'ISSN', regex: /\b(ISSN|International Society of Sports Nutrition)\b/i },
  { org: 'ACSM', regex: /\b(ACSM|American College of Sports Medicine)\b/i },
  { org: 'WHO', regex: /\b(WHO|World Health Organization|OMS)\b/i },
  { org: 'AHA', regex: /\b(AHA|American Heart Association)\b/i },
  { org: 'ABESO', regex: /\b(ABESO|Associação Brasileira para o Estudo da Obesidade)\b/i },
  { org: 'ADA', regex: /\b(ADA|American Diabetes Association)\b/i },
  { org: 'EASO', regex: /\b(EASO|European Association for the Study of Obesity)\b/i },
  { org: 'ESC', regex: /\b(ESC|European Society of Cardiology)\b/i },
  { org: 'IOC', regex: /\b(IOC|International Olympic Committee)\b/i },
];

export function detectConsensusOrg(title: string, abstract: string | null): string | null {
  const hay = `${title} ${abstract || ''}`;
  for (const p of CONSENSUS_PATTERNS) {
    if (p.regex.test(hay)) return p.org;
  }
  return null;
}

export function classifyStudyEvidence(
  title: string,
  abstract: string | null,
  pubTypes: string[] = []
): { studyType: string; evidenceLevel: number } {
  const combined = `${pubTypes.join(' ')} ${title} ${(abstract || '').slice(0, 600)}`.toLowerCase();

  if (/\b(umbrella review|meta-analysis|meta analysis|network meta-analysis|cochrane)\b/.test(combined)) {
    return { studyType: 'Meta-análise', evidenceLevel: 1 };
  }
  if (/\b(systematic review|revisão sistemática)\b/.test(combined)) {
    return { studyType: 'Revisão Sistemática', evidenceLevel: 1 };
  }
  if (/\b(position stand|consensus statement|practice guideline|clinical guideline|guideline|diretriz|consenso)\b/.test(combined)) {
    return { studyType: 'Consenso / Diretriz', evidenceLevel: 1 };
  }
  if (/\b(randomized controlled trial|randomised controlled trial|double-blind|double blind|placebo-controlled|\brct\b)\b/.test(combined)) {
    return { studyType: 'Ensaio Clínico Randomizado (ECR)', evidenceLevel: 2 };
  }
  if (/\b(clinical trial|crossover trial|controlled trial)\b/.test(combined)) {
    return { studyType: 'Ensaio Clínico', evidenceLevel: 2 };
  }
  if (/\b(cohort|prospective|retrospective|case-control|cross-sectional|observational|longitudinal)\b/.test(combined)) {
    return { studyType: 'Estudo Observacional', evidenceLevel: 3 };
  }
  if (/\b(narrative review|scoping review|review)\b/.test(combined)) {
    return { studyType: 'Revisão', evidenceLevel: 4 };
  }
  return { studyType: 'Artigo Científico', evidenceLevel: 4 };
}

function titleFingerprint(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 64);
}

export function computeQualityScore(
  item: Omit<ScientificSearchResult, 'qualityScore' | 'key'>
): number {
  let score = 0;
  if (item.evidenceLevel === 1) score += 45;
  else if (item.evidenceLevel === 2) score += 32;
  else if (item.evidenceLevel === 3) score += 16;
  else score += 6;

  if (item.isHighImpact) score += 28;
  if (item.consensusOrg) score += 18;
  if (item.isOpenAccess) score += 6;
  if (item.citationCount && item.citationCount > 0) {
    score += Math.min(20, Math.log10(item.citationCount + 1) * 7);
  }
  if (item.year && item.year >= 2020) score += 8;
  else if (item.year && item.year >= 2015) score += 4;
  if (item.sources.length > 1) score += 6;

  return Math.round(score);
}

export function deduplicateAndRank(
  rawResults: Array<Omit<ScientificSearchResult, 'qualityScore' | 'key'>>,
  highImpactJournals: string[] = DEFAULT_HIGH_IMPACT_JOURNALS
): ScientificSearchResult[] {
  const byKey = new Map<string, Omit<ScientificSearchResult, 'qualityScore' | 'key'>>();

  for (const r of rawResults) {
    const doi = normalizeDoi(r.doi)?.toLowerCase();
    const dedupKey = doi ? `doi:${doi}` : `ttl:${titleFingerprint(r.title)}`;
    if (!dedupKey || dedupKey === 'ttl:') continue;

    const existing = byKey.get(dedupKey);
    if (!existing) {
      byKey.set(dedupKey, {
        ...r,
        doi: normalizeDoi(r.doi),
        isHighImpact: r.isHighImpact || matchesHighImpactJournal(r.journal, highImpactJournals),
      });
    } else {
      const mergedSources = Array.from(new Set([...existing.sources, ...r.sources]));
      const bestEvidence = Math.min(existing.evidenceLevel, r.evidenceLevel);
      const bestStudyType =
        r.evidenceLevel < existing.evidenceLevel ? r.studyType : existing.studyType;
      byKey.set(dedupKey, {
        ...existing,
        sources: mergedSources,
        authors: existing.authors.length >= r.authors.length ? existing.authors : r.authors,
        abstract: existing.abstract || r.abstract,
        journal: existing.journal || r.journal,
        doi: existing.doi || normalizeDoi(r.doi),
        pmid: existing.pmid || r.pmid,
        pmcid: existing.pmcid || r.pmcid,
        openalexId: existing.openalexId || r.openalexId,
        evidenceLevel: bestEvidence,
        studyType: bestStudyType,
        isHighImpact:
          existing.isHighImpact ||
          r.isHighImpact ||
          matchesHighImpactJournal(r.journal, highImpactJournals),
        consensusOrg: existing.consensusOrg || r.consensusOrg,
        citationCount: Math.max(existing.citationCount ?? 0, r.citationCount ?? 0) || null,
        isOpenAccess: existing.isOpenAccess || r.isOpenAccess,
        oaPdfUrl: existing.oaPdfUrl || r.oaPdfUrl,
        sourceUrl: existing.sourceUrl || r.sourceUrl,
        concepts: Array.from(new Set([...existing.concepts, ...r.concepts])).slice(0, 8),
      });
    }
  }

  const ranked: ScientificSearchResult[] = [];
  for (const [key, item] of byKey.entries()) {
    ranked.push({
      ...item,
      key,
      qualityScore: computeQualityScore(item),
    });
  }

  ranked.sort((a, b) => b.qualityScore - a.qualityScore);
  return ranked;
}
