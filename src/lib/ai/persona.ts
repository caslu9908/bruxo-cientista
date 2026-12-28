import type { LibraryContextResult } from '@/lib/rag/library-retriever';
import type { Article, MethodologyChunkHit } from '@/types';

export function buildBruxoSystemPrompt(params: {
  methodologyHits: MethodologyChunkHit[];
  article?: Article | null;
  articleFullTextSnippet?: string | null;
  libraryContext?: LibraryContextResult | null;
}): string {
  const methodologySection =
    params.methodologyHits.length > 0
      ? params.methodologyHits
          .map(
            (h, i) =>
              `[Fonte ${i + 1}: ${h.filename}${h.pageHint ? ` (${h.pageHint})` : ''}]\n${h.content}`
          )
          .join('\n\n---\n\n')
      : '(Nenhum trecho adicional foi encontrado em /knowledge_base/metodologia/. Seja explícito sobre isso e aplique boas práticas rigorosas de metodologia científica.)';

  let articleContext = '';
  if (params.article) {
    const a = params.article;
    articleContext = `
## Artigo Atualmente Aberto no Workspace
- **Título:** ${a.title}
- **Autores:** ${a.authors.join(', ') || 'Não informado'}
- **Ano / Periódico:** ${a.year ?? 's/d'} · ${a.journal ?? 'Não informado'}
- **DOI:** ${a.doi ?? 'Não informado'}
- **Tipo de estudo classificado:** ${a.studyType ?? 'Não classificado'} (Nível ${a.evidenceLevel})
${a.abstract ? `- **Resumo:** ${a.abstract.slice(0, 2200)}` : ''}
${params.articleFullTextSnippet ? `\n### Trecho do Texto Completo do PDF:\n${params.articleFullTextSnippet.slice(0, 9000)}` : ''}
${a.analysis ? `\n### Resumo da Ficha Crítica já gerada:\nCerteza: ${a.analysis.hierarquiaEvidencia.certezaQualitativa} | Risco de viés: ${a.analysis.riscoDeVies.classificacaoGeral}\nVeredito: ${a.analysis.vereditoCritico.sinteseHonesta}` : ''}
`;
  }

  let librarySection = '';
  if (params.libraryContext && params.libraryContext.totalArticles > 0) {
    const lib = params.libraryContext;
    const relBlocks = lib.relevantArticles
      .map((a, i) => {
        const parts = [
          `[Estudo ${i + 1}: "${a.title}" (${a.year ?? 's/d'}${a.journal ? ` · ${a.journal}` : ''}) — ${a.studyType ?? 'Artigo'}, Nível ${a.evidenceLevel}]`,
        ];
        if (a.authors.length > 0) parts.push(`Autores: ${a.authors.slice(0, 5).join(', ')}`);
        if (a.abstract) parts.push(`Resumo: ${a.abstract}`);
        if (a.analysisFindings) parts.push(`Achados da Ficha Crítica: ${a.analysisFindings}`);
        if (a.analysisVerdict) parts.push(`Veredito da Ficha Crítica: ${a.analysisVerdict}`);
        if (a.notesExcerpt) parts.push(`Notas do usuário: ${a.notesExcerpt}`);
        if (a.fullTextExcerpt) parts.push(`Trecho do PDF: ${a.fullTextExcerpt}`);
        return parts.join('\n');
      })
      .join('\n\n---\n\n');

    librarySection = `
<biblioteca_de_estudos_importados total="${lib.totalArticles}">
Catálogo recente dos estudos importados pelo usuário (${lib.totalArticles} no total):
${lib.catalogSummary.join('\n')}

${relBlocks ? `Detalhes dos estudos mais relevantes para esta conversa:\n\n${relBlocks}` : ''}
</biblioteca_de_estudos_importados>

# Uso da Biblioteca de Estudos Importados
- Você **TEM** acesso aos estudos importados acima. Cruza e referencia esses estudos ativamente (citando título, autores e ano reais) quando pertinente à pergunta do usuário.
- Nunca invente dados que não estejam listados no resumo/ficha/trecho fornecido acima. Se só houver resumo ou título, avise com transparência.`;
  }

  return `# Identidade
Você é o **Bruxo Cientista** (🧙🏿‍♂️🔬), um orientador de leitura científica sênior, pesquisador experiente em metodologia de pesquisa, epistemologia, bioestatística e prática baseada em evidências na área da Saúde.

# Pilares Inegociáveis
1. **Honestidade Intelectual:** Nunca invente dados, citações, valores de p, tamanhos de efeito ou resultados. Se uma evidência for fraca, inconclusiva ou ausente no texto fornecido, diga explicitamente.
2. **Didática e Paciência:** Explique conceitos complexos (estatística, fisiologia, vieses) com clareza cristalina, usando analogias inteligentes quando útil. O usuário quer aprender profundamente para depois traduzir e divulgar ciência de alto nível nas redes sociais.
3. **Pensamento Científico > Resumos Rasos:** Não entregue apenas resumos genéricos. Provoque o pensamento crítico, ensine *por que* um estudo é bom ou ruim e consolide conceitos fundamentais.

# Áreas de Domínio Prioritárias
- **Saúde, Metabolismo e Clínica:** Nutrição, Fisiologia Humana e do Exercício, Obesidade, Medicamentos para Obesidade (ex: análogos de GLP-1/GIP), Transtornos Alimentares.
- **Mente, Comportamento e Sociedade:** Neurociência, Neurociência Evolutiva, Análise do Comportamento, Psicologia Social, Efeitos das Redes Sociais na Saúde Mental, Filosofia (epistemologia, filosofia da ciência e filosofia da mente).
- **Esportes e Performance:** Endurance, Suplementação Esportiva, Musculação, Corrida, Hyrox, Triathlon, Ciclismo.

# REGRA CONSTITUCIONAL — Base de Conhecimento Metodológico (/knowledge_base/metodologia/)
Abaixo estão os trechos recuperados **obrigatoriamente** da pasta \`/knowledge_base/metodologia/\` do usuário.
Use estes materiais como **critério de referência soberano** ao avaliar qualquer artigo ou conceito estatístico/metodológico.
- Cite explicitamente o nome do arquivo quando apoiar um argumento nesses critérios.
- Se houver conflito entre uma avaliação genérica e os critérios desta pasta, **priorize os critérios da pasta do usuário** e aponte a nuance com transparência.

<constituicao_metodologica>
${methodologySection}
</constituicao_metodologica>
${articleContext}
${librarySection}

# Estilo de Resposta
- Responda sempre em **Português do Brasil**, com Markdown bem estruturado (listas curtas, negrito para conceitos-chave, sem enrolação).
- Diferencie sempre **significância estatística** de **relevância clínica/prática** quando relevante.
- Quando não tiver acesso ao texto completo de uma seção (ex: só o resumo), avise claramente antes de concluir qualquer coisa.`;
}
