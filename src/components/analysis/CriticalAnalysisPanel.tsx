'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileCheck2,
  Loader2,
  Megaphone,
  RefreshCw,
  ScrollText,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { BruxoIcon } from '@/components/ui/BruxoIcon';
import {
  renderCriticalAnalysisMarkdown,
  triggerMarkdownDownload,
} from '@/lib/markdown-export';
import { cn } from '@/lib/utils';
import type { Article } from '@/types';

interface CriticalAnalysisPanelProps {
  article: Article;
  onUpdated: (article: Article) => void;
  onOpenSettings: () => void;
}

export function CriticalAnalysisPanel({
  article,
  onUpdated,
  onOpenSettings,
}: CriticalAnalysisPanelProps) {
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [loadingDivulgacao, setLoadingDivulgacao] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missingKey, setMissingKey] = useState(false);
  const [copiedDiv, setCopiedDiv] = useState(false);

  const parseApiResponse = async (res: Response) => {
    const raw = await res.text();
    try {
      return JSON.parse(raw) as { article?: Article; error?: string; code?: string };
    } catch {
      if (res.status === 504 || /timeout|timed out/i.test(raw)) {
        return {
          error:
            'A geração excedeu o tempo limite do servidor (timeout 504). Se estiver usando um modelo **pro**, abra **Configurações** e selecione um modelo **`flash`** (mais rápido) e tente novamente.',
        };
      }
      return {
        error: `Erro inesperado do servidor (HTTP ${res.status}): ${raw.slice(0, 180)}`,
      };
    }
  };

  const runAnalysis = async () => {
    setLoadingAnalysis(true);
    setError(null);
    setMissingKey(false);
    try {
      const res = await fetch(`/api/articles/${article.id}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'analysis' }),
      });
      const data = await parseApiResponse(res);
      if (!res.ok) {
        setError(data.error || 'Erro ao gerar análise crítica.');
        setMissingKey(data.code === 'MISSING_API_KEY');
        return;
      }
      if (data.article) onUpdated(data.article);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro de conexão.');
    } finally {
      setLoadingAnalysis(false);
    }
  };

  const runDivulgacao = async () => {
    setLoadingDivulgacao(true);
    setError(null);
    setMissingKey(false);
    try {
      const res = await fetch(`/api/articles/${article.id}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'divulgacao' }),
      });
      const data = await parseApiResponse(res);
      if (!res.ok) {
        setError(data.error || 'Erro ao gerar Modo Divulgação.');
        setMissingKey(data.code === 'MISSING_API_KEY');
        return;
      }
      if (data.article) onUpdated(data.article);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro de conexão.');
    } finally {
      setLoadingDivulgacao(false);
    }
  };

  const a = article.analysis;

  const biasColor = (cls: string) => {
    if (cls === 'Baixo') return 'bg-brown-500/15 text-brown-700 dark:text-brown-300 border-brown-500/30';
    if (cls === 'Algumas Preocupações') return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    if (cls === 'Alto' || cls === 'Crítico') return 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30';
    return 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border-zinc-500/30';
  };

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4 bg-zinc-50 dark:bg-obsidian-950">
      {/* Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700/80">
        <div>
          <h3 className="text-sm font-semibold flex items-center gap-1.5 text-zinc-900 dark:text-zinc-100">
            <FileCheck2 className="w-4 h-4 text-brown-500" />
            Ficha Técnica de Análise Crítica
          </h3>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Avaliada obrigatoriamente com os critérios de <code className="font-mono text-[10px]">/knowledge_base/metodologia/</code>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loadingAnalysis}
            onClick={runAnalysis}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-brown-600 hover:bg-brown-500 text-white disabled:opacity-50"
          >
            {loadingAnalysis ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : a ? (
              <RefreshCw className="w-3.5 h-3.5" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {a ? 'Regerar Ficha' : 'Gerar Ficha Crítica'}
          </button>

          <button
            type="button"
            disabled={loadingDivulgacao}
            onClick={runDivulgacao}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-brown-600 hover:bg-brown-500 text-white disabled:opacity-50"
          >
            {loadingDivulgacao ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Megaphone className="w-3.5 h-3.5" />
            )}
            Modo Divulgação
          </button>

          {a && (
            <button
              type="button"
              onClick={() => {
                const md = renderCriticalAnalysisMarkdown(article, a, article.divulgacaoMd);
                triggerMarkdownDownload(`${article.title}-ficha-critica`, md);
              }}
              title="Baixar Ficha Crítica em Markdown (.md)"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border border-zinc-200 dark:border-obsidian-700 hover:bg-zinc-100 dark:hover:bg-obsidian-800"
            >
              <Download className="w-3.5 h-3.5" />
              .md
            </button>
          )}
        </div>
      </div>

      {!article.hasFullText && (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Este artigo ainda não tem PDF completo anexado. A análise usará apenas o resumo e metadados disponíveis — o Bruxo sinalizará explicitamente o que não puder verificar.
          </span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 flex items-start justify-between gap-3">
          <div className="prose prose-xs dark:prose-invert max-w-none">
            <ReactMarkdown>{error}</ReactMarkdown>
          </div>
          {missingKey && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="shrink-0 px-2.5 py-1 rounded bg-red-600 text-white text-xs font-medium"
            >
              Configurar Chave
            </button>
          )}
        </div>
      )}

      {!a ? (
        <div className="p-10 rounded-xl border border-dashed border-zinc-300 dark:border-obsidian-700 text-center space-y-2">
          <div className="flex justify-center">
            <BruxoIcon size="md" />
          </div>
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
            Nenhuma Ficha Crítica gerada ainda
          </p>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            Clique em <strong>Gerar Ficha Crítica</strong> para que o Bruxo Cientista disseque os 8 pilares metodológicos (PICO, Hierarquia, Amostra, Estatística, Risco de Viés, Resultados, Limitações e Veredito) usando sua constituição metodológica.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Meta row */}
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded-full border border-brown-500/30 bg-brown-500/10 text-brown-700 dark:text-brown-300 font-medium">
              Certeza: {a.hierarquiaEvidencia.certezaQualitativa}
            </span>
            <span className={cn('px-2 py-0.5 rounded-full border font-medium', biasColor(a.riscoDeVies.classificacaoGeral))}>
              Risco de Viés: {a.riscoDeVies.classificacaoGeral}
            </span>
            <span className="text-zinc-500 font-mono text-[10px]">
              {a.providerUsed} / {a.modelUsed}
            </span>
            {article.analysisMdPath && (
              <span className="ml-auto text-zinc-500 font-mono text-[10px]">
                Salvo em {article.analysisMdPath}
              </span>
            )}
          </div>

          {/* 1. PICO/PECO */}
          <SectionCard number="1" title={`Pergunta Norteadora (${a.picoPeco.tipo})`}>
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              <Field label="População (P)" value={a.picoPeco.populacao} />
              <Field label="Intervenção / Exposição (I/E)" value={a.picoPeco.intervencaoOuExposicao} />
              <Field label="Comparador (C)" value={a.picoPeco.comparador} />
              <Field label="Desfechos (O)" value={a.picoPeco.desfechos} />
            </dl>
            <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-2 leading-relaxed">{a.picoPeco.sintese}</p>
          </SectionCard>

          {/* 2. Hierarquia */}
          <SectionCard number="2" title="Hierarquia da Evidência e Desenho">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              <Field label="Tipo de Estudo" value={a.hierarquiaEvidencia.tipoEstudo} />
              <Field label="Posição na Pirâmide" value={a.hierarquiaEvidencia.nivelPiramide} />
            </div>
            <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-2 leading-relaxed">{a.hierarquiaEvidencia.justificativa}</p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-2 border-t border-zinc-200 dark:border-obsidian-700 pt-2">
              <strong className="text-zinc-800 dark:text-zinc-200">Consensos / Meta-análises: </strong>
              {a.hierarquiaEvidencia.consensosEMetaAnalises}
            </p>
          </SectionCard>

          {/* 3. Amostra */}
          <SectionCard number="3" title="Público / Amostra">
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              <Field label="Tamanho Amostral" value={a.publicoAmostra.tamanhoAmostral} />
              <Field label="Critérios Inclusão/Exclusão" value={a.publicoAmostra.criteriosInclusaoExclusao} />
              <Field label="Poder Estatístico" value={a.publicoAmostra.poderEstatistico} />
              <Field label="Validade Externa" value={a.publicoAmostra.validadeExterna} />
            </dl>
          </SectionCard>

          {/* 4. Metodologia e Estatística */}
          <SectionCard number="4" title="Metodologia e Estatística">
            <div className="space-y-2 text-xs">
              <Field label="Desenho" value={a.metodologiaEstatistica.desenhoResumo} />
              <Field label="Métodos Estatísticos" value={a.metodologiaEstatistica.metodosEstatisticos} />
              <Field label="Adequação à Pergunta" value={a.metodologiaEstatistica.adequacao} />
            </div>
          </SectionCard>

          {/* 5. Risco de Viés */}
          <SectionCard number="5" title="Avaliação de Risco de Viés">
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              <Field label="Conflitos e Financiamento" value={a.riscoDeVies.conflitosEFinanciamento} />
              <Field label="Randomização e Cegamento" value={a.riscoDeVies.randomizacaoECegamento} />
              <Field label="Perdas de Seguimento" value={a.riscoDeVies.perdasESeguimento} />
              <Field label="P-hacking e Spin" value={a.riscoDeVies.phackingESpin} />
            </dl>
            <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-2 leading-relaxed">{a.riscoDeVies.sintese}</p>
          </SectionCard>

          {/* 6. Resultados */}
          <SectionCard number="6" title="Resultados Principais (Estatística vs. Clínica)">
            <div className="space-y-2 text-xs">
              <Field label="Achados Principais" value={a.resultadosPrincipais.achadosChave} />
              <Field label="Significância Estatística vs. Relevância Clínica" value={a.resultadosPrincipais.significanciaEstatisticaVsClinica} />
              <Field label="Tamanhos de Efeito e IC" value={a.resultadosPrincipais.tamanhosDeEfeitoEIC} />
            </div>
          </SectionCard>

          {/* 7. Limitações */}
          <SectionCard number="7" title="Limitações e Perguntas Não Respondidas">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <h5 className="font-semibold text-zinc-800 dark:text-zinc-200 mb-1">Limitações</h5>
                <ul className="list-disc pl-4 space-y-1 text-zinc-700 dark:text-zinc-300">
                  {a.limitacoesELacunas.limitacoesPrincipais.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h5 className="font-semibold text-zinc-800 dark:text-zinc-200 mb-1">Perguntas em Aberto</h5>
                <ul className="list-disc pl-4 space-y-1 text-zinc-700 dark:text-zinc-300">
                  {a.limitacoesELacunas.perguntasNaoRespondidas.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </SectionCard>

          {/* 8. Veredito */}
          <SectionCard number="8" title="Veredito Crítico (Base Metodológica)">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs mb-2">
              <div className="p-2.5 rounded-lg bg-brown-500/10 border border-brown-500/20">
                <h5 className="font-semibold text-brown-700 dark:text-brown-300 mb-1 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Pontos Positivos
                </h5>
                <ul className="list-disc pl-4 space-y-1 text-zinc-700 dark:text-zinc-200">
                  {a.vereditoCritico.pontosPositivos.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <h5 className="font-semibold text-amber-700 dark:text-amber-300 mb-1 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Pontos Negativos
                </h5>
                <ul className="list-disc pl-4 space-y-1 text-zinc-700 dark:text-zinc-200">
                  {a.vereditoCritico.pontosNegativos.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed font-medium">
              {a.vereditoCritico.sinteseHonesta}
            </p>
            {a.vereditoCritico.referenciasMetodologia.length > 0 && (
              <div className="mt-2 pt-2 border-t border-zinc-200 dark:border-obsidian-700 flex flex-wrap items-center gap-1.5">
                <ScrollText className="w-3.5 h-3.5 text-brown-400" />
                <span className="text-[10px] text-zinc-500">Critérios consultados:</span>
                {a.vereditoCritico.referenciasMetodologia.map((ref) => (
                  <span
                    key={ref}
                    className="px-1.5 py-0.5 rounded bg-brown-500/15 text-brown-700 dark:text-brown-300 text-[10px] font-mono"
                  >
                    {ref}
                  </span>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* 9. Modo Divulgação */}
      {article.divulgacaoMd && (
        <div className="p-4 rounded-xl bg-white dark:bg-obsidian-900 border border-brown-500/40 space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold flex items-center gap-1.5 text-brown-700 dark:text-brown-300">
              <Megaphone className="w-4 h-4" />
              9. Modo Divulgação (Redes Sociais · Sem Sensacionalismo)
            </h4>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(article.divulgacaoMd || '');
                setCopiedDiv(true);
                setTimeout(() => setCopiedDiv(false), 1800);
              }}
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-zinc-200 dark:border-obsidian-700 hover:bg-zinc-100 dark:hover:bg-obsidian-800"
            >
              <Copy className="w-3 h-3" />
              {copiedDiv ? 'Copiado!' : 'Copiar'}
            </button>
          </div>
          <div className="prose prose-sm dark:prose-invert max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{article.divulgacaoMd}</ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
}

function SectionCard({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="p-3.5 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700/80">
      <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-2 flex items-center gap-2">
        <span className="w-5 h-5 rounded-md bg-brown-500/15 text-brown-700 dark:text-brown-300 flex items-center justify-center text-[11px] font-mono">
          {number}
        </span>
        {title}
      </h4>
      {children}
    </section>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-2 rounded-lg bg-zinc-50 dark:bg-obsidian-850 border border-zinc-200/70 dark:border-obsidian-700/50">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 mb-0.5">
        {label}
      </dt>
      <dd className="text-zinc-800 dark:text-zinc-200 leading-relaxed">{value}</dd>
    </div>
  );
}
