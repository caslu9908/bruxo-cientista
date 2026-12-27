import type { ScientificSearchResult } from '@/types';
import { classifyStudyEvidence, detectConsensusOrg } from './ranker';

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, '')
    .trim();
}

function getTagText(xml: string, tag: string): string | null {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = xml.match(re);
  return m ? decodeXmlEntities(m[1]) : null;
}

function getAllTagTexts(xml: string, tag: string): string[] {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi');
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const t = decodeXmlEntities(m[1]);
    if (t) out.push(t);
  }
  return out;
}

export async function searchPubMed(params: {
  query: string;
  limit?: number;
  yearFrom?: number | null;
  yearTo?: number | null;
  highQualityOnly?: boolean;
}): Promise<Array<Omit<ScientificSearchResult, 'qualityScore' | 'key'>>> {
  const limit = Math.min(params.limit ?? 15, 25);
  let term = params.query.trim();
  if (params.highQualityOnly) {
    term = `(${term}) AND ("systematic review"[pt] OR "meta-analysis"[pt] OR "randomized controlled trial"[pt] OR "practice guideline"[pt] OR "consensus development conference"[pt])`;
  }
  if (params.yearFrom || params.yearTo) {
    const from = params.yearFrom || 1950;
    const to = params.yearTo || 2030;
    term = `(${term}) AND ("${from}"[PDAT] : "${to}"[PDAT])`;
  }

  const esearchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=${limit}&sort=relevance&term=${encodeURIComponent(term)}`;
  const searchRes = await fetch(esearchUrl, { signal: AbortSignal.timeout(9000) });
  if (!searchRes.ok) return [];
  const searchData = (await searchRes.json()) as {
    esearchresult?: { idlist?: string[] };
  };
  const ids = searchData.esearchresult?.idlist || [];
  if (ids.length === 0) return [];

  const efetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&retmode=xml&id=${ids.join(',')}`;
  const fetchRes = await fetch(efetchUrl, { signal: AbortSignal.timeout(12000) });
  if (!fetchRes.ok) return [];
  const xml = await fetchRes.text();

  const articleBlocks = xml.match(/<PubmedArticle>[\s\S]*?<\/PubmedArticle>/gi) || [];
  const results: Array<Omit<ScientificSearchResult, 'qualityScore' | 'key'>> = [];

  for (const block of articleBlocks) {
    const title = getTagText(block, 'ArticleTitle');
    if (!title) continue;

    const pmid = getTagText(block, 'PMID');
    const abstractParts = getAllTagTexts(block, 'AbstractText');
    const abstract = abstractParts.length > 0 ? abstractParts.join(' ') : null;
    const journal =
      getTagText(block, 'ISOAbbreviation') || getTagText(block, 'Title');

    const pubDateBlock = block.match(/<PubDate>[\s\S]*?<\/PubDate>/i)?.[0] || '';
    const yearMatch = pubDateBlock.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? Number(yearMatch[0]) : null;

    const authorMatches = block.match(/<Author[^>]*>[\s\S]*?<\/Author>/gi) || [];
    const authors: string[] = [];
    for (const a of authorMatches.slice(0, 12)) {
      const last = getTagText(a, 'LastName');
      const fore = getTagText(a, 'ForeName') || getTagText(a, 'Initials');
      if (last) authors.push(fore ? `${fore} ${last}` : last);
    }

    const doiMatch = block.match(/<ArticleId IdType="doi">([^<]+)<\/ArticleId>/i);
    const doi = doiMatch ? decodeXmlEntities(doiMatch[1]) : null;

    const pmcMatch = block.match(/<ArticleId IdType="pmc">([^<]+)<\/ArticleId>/i);
    const pmcid = pmcMatch ? decodeXmlEntities(pmcMatch[1]) : null;

    const pubTypes = getAllTagTexts(block, 'PublicationType');
    const { studyType, evidenceLevel } = classifyStudyEvidence(title, abstract, pubTypes);
    const consensusOrg = detectConsensusOrg(title, abstract);

    const oaPdfUrl = pmcid
      ? `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/pdf/`
      : null;

    results.push({
      sources: ['pubmed'],
      title,
      authors,
      year,
      journal,
      doi,
      pmid,
      pmcid,
      openalexId: null,
      abstract,
      studyType,
      evidenceLevel,
      isHighImpact: false,
      consensusOrg,
      citationCount: null,
      isOpenAccess: Boolean(pmcid),
      oaPdfUrl,
      sourceUrl: pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : null,
      concepts: [],
    });
  }

  return results;
}
