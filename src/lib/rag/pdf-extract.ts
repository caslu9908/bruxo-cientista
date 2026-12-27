import { extractDoiFromText } from '@/lib/utils';

export interface ExtractedPdfInfo {
  fullText: string;
  pages: string[];
  pageCount: number;
  inferredTitle: string | null;
  inferredDoi: string | null;
  inferredYear: number | null;
}

export async function extractTextFromPdfBuffer(buffer: Buffer): Promise<ExtractedPdfInfo> {
  try {
    const { extractText } = await import('unpdf');
    const uint8 = new Uint8Array(buffer);
    const result = await extractText(uint8, { mergePages: false });
    const rawPages = Array.isArray(result.text)
      ? result.text.map((p) => String(p || '').replace(/\s+\n/g, '\n').trim())
      : [String(result.text || '').trim()];
    const fullText = rawPages
      .map((p, idx) => (p ? `[Página ${idx + 1}]\n${p}` : ''))
      .filter(Boolean)
      .join('\n\n');

    const firstPage = rawPages[0] || '';
    const firstLines = firstPage
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 8 && l.length < 180);

    const inferredTitle = firstLines[0] || null;
    const inferredDoi = extractDoiFromText(fullText.slice(0, 6000));
    const yearMatch = fullText.slice(0, 3000).match(/\b(199\d|20[0-2]\d)\b/);
    const inferredYear = yearMatch ? Number(yearMatch[1]) : null;

    return {
      fullText,
      pages: rawPages,
      pageCount: rawPages.length || result.totalPages || 0,
      inferredTitle,
      inferredDoi,
      inferredYear,
    };
  } catch (err) {
    console.warn('[pdf-extract] Falha ao extrair texto do PDF:', err);
    return {
      fullText: '',
      pages: [],
      pageCount: 0,
      inferredTitle: null,
      inferredDoi: null,
      inferredYear: null,
    };
  }
}
