import type { Article, CriticalAnalysis, Highlight } from '@/types';
import { slugify } from './utils';

function buildFrontmatter(
  meta: Record<string, string | number | null | undefined>
): string {
  const lines = ['---'];
  for (const [k, v] of Object.entries(meta)) {
    if (v === null || v === undefined) continue;
    const escaped = String(v).replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
    lines.push(`${k}: "${escaped}"`);
  }
  lines.push('---', '');
  return lines.join('\n');
}

export function buildArticleNotesMarkdown(
  article: Article,
  notesMd: string,
  highlights: Highlight[] = []
): string {
  const fm = buildFrontmatter({
    id: article.id,
    titulo: article.title,
    autores: article.authors.join('; '),
    ano: article.year,
    periodico: article.journal,
    doi: article.doi,
    tipo: 'notas',
    atualizado_em: new Date().toISOString(),
  });

  const parts = [`# ${article.title}`, '', notesMd || '_Sem anotações ainda._'];

  if (highlights.length > 0) {
    parts.push('', '## Grifos do PDF', '');
    for (const h of highlights) {
      parts.push(`> "${h.quote}"`);
      parts.push(`> — **Página ${h.pageNumber}**`);
      if (h.note) parts.push('', `**Nota:** ${h.note}`);
      parts.push('', '---', '');
    }
  }

  return `${fm}${parts.join('\n')}\n`;
}

export function renderCriticalAnalysisMarkdown(
  article: Article,
  analysis: CriticalAnalysis,
  divulgacaoMd?: string | null
): string {
  const fm = buildFrontmatter({
    id: article.id,
    titulo: article.title,
    autores: article.authors.join('; '),
    ano: article.year,
    periodico: article.journal,
    doi: article.doi,
    tipo: 'ficha-critica',
    certeza: analysis.hierarquiaEvidencia.certezaQualitativa,
    risco_vies: analysis.riscoDeVies.classificacaoGeral,
    atualizado_em: new Date().toISOString(),
  });

  const lines: string[] = [
    `# Ficha Técnica de Análise Crítica — ${article.title}`,
    '',
    `- **Autores:** ${article.authors.join(', ') || 'Não informados'}`,
    `- **Ano / Periódico:** ${article.year ?? 's/d'} · ${article.journal ?? 'Não informado'}`,
    article.doi ? `- **DOI:** ${article.doi}` : '',
    `- **Gerado por:** Bruxo Cientista (${analysis.providerUsed} / ${analysis.modelUsed})`,
    `- **Data:** ${new Date(analysis.generatedAt).toLocaleString('pt-BR')}`,
    '',
    `## 1. Pergunta Norteadora (${analysis.picoPeco.tipo})`,
    `- **População (P):** ${analysis.picoPeco.populacao}`,
    `- **Intervenção / Exposição (I/E):** ${analysis.picoPeco.intervencaoOuExposicao}`,
    `- **Comparador (C):** ${analysis.picoPeco.comparador}`,
    `- **Desfechos (O):** ${analysis.picoPeco.desfechos}`,
    '',
    analysis.picoPeco.sintese,
    '',
    '## 2. Hierarquia da Evidência e Desenho do Estudo',
    `- **Tipo de estudo:** ${analysis.hierarquiaEvidencia.tipoEstudo}`,
    `- **Posição na pirâmide:** ${analysis.hierarquiaEvidencia.nivelPiramide}`,
    `- **Certeza qualitativa:** ${analysis.hierarquiaEvidencia.certezaQualitativa}`,
    '',
    analysis.hierarquiaEvidencia.justificativa,
    '',
    `**Consensos e meta-análises relacionadas:** ${analysis.hierarquiaEvidencia.consensosEMetaAnalises}`,
    '',
    '## 3. Público / Amostra',
    `- **Tamanho amostral:** ${analysis.publicoAmostra.tamanhoAmostral}`,
    `- **Critérios de inclusão/exclusão:** ${analysis.publicoAmostra.criteriosInclusaoExclusao}`,
    `- **Poder estatístico:** ${analysis.publicoAmostra.poderEstatistico}`,
    `- **Validade externa:** ${analysis.publicoAmostra.validadeExterna}`,
    '',
    '## 4. Metodologia e Estatística',
    `**Desenho:** ${analysis.metodologiaEstatistica.desenhoResumo}`,
    '',
    `**Métodos estatísticos:** ${analysis.metodologiaEstatistica.metodosEstatisticos}`,
    '',
    `**Adequação:** ${analysis.metodologiaEstatistica.adequacao}`,
    '',
    `## 5. Avaliação de Risco de Viés (${analysis.riscoDeVies.classificacaoGeral})`,
    `- **Conflitos de interesse e financiamento:** ${analysis.riscoDeVies.conflitosEFinanciamento}`,
    `- **Randomização e cegamento:** ${analysis.riscoDeVies.randomizacaoECegamento}`,
    `- **Perdas de seguimento:** ${analysis.riscoDeVies.perdasESeguimento}`,
    `- **P-hacking e spin:** ${analysis.riscoDeVies.phackingESpin}`,
    '',
    analysis.riscoDeVies.sintese,
    '',
    '## 6. Resultados Principais',
    analysis.resultadosPrincipais.achadosChave,
    '',
    `**Significância estatística vs. relevância clínica:** ${analysis.resultadosPrincipais.significanciaEstatisticaVsClinica}`,
    '',
    `**Tamanhos de efeito e IC:** ${analysis.resultadosPrincipais.tamanhosDeEfeitoEIC}`,
    '',
    '## 7. Limitações e Perguntas Não Respondidas',
    '### Limitações',
    ...analysis.limitacoesELacunas.limitacoesPrincipais.map((l) => `- ${l}`),
    '',
    '### Perguntas em aberto',
    ...analysis.limitacoesELacunas.perguntasNaoRespondidas.map((q) => `- ${q}`),
    '',
    '## 8. Veredito Crítico',
    '### Pontos Positivos',
    ...analysis.vereditoCritico.pontosPositivos.map((p) => `- ✅ ${p}`),
    '',
    '### Pontos Negativos',
    ...analysis.vereditoCritico.pontosNegativos.map((p) => `- ⚠️ ${p}`),
    '',
    analysis.vereditoCritico.sinteseHonesta,
    '',
    analysis.vereditoCritico.referenciasMetodologia.length
      ? `**Fontes consultadas na Base Metodológica:** ${analysis.vereditoCritico.referenciasMetodologia.join(', ')}`
      : '',
  ];

  if (divulgacaoMd) {
    lines.push('', '## 9. Modo Divulgação (Redes Sociais)', '', divulgacaoMd);
  }

  if (analysis.conceitosChave.length > 0) {
    lines.push('', '---', `**Conceitos-chave:** ${analysis.conceitosChave.join(' · ')}`);
  }

  return `${fm}${lines.filter((l) => l !== undefined).join('\n')}\n`;
}

export function triggerMarkdownDownload(filenameBase: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugify(filenameBase, 60)}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
