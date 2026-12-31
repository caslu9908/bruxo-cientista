export type AreaGroup =
  | 'Saúde, Metabolismo e Clínica'
  | 'Mente, Comportamento e Sociedade'
  | 'Esportes e Performance'
  | 'Outros Temas';

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  areaGroup: string;
  color: string;
  sortOrder: number;
  articleCount?: number;
  createdAt: string;
}

export interface FolderSuggestionResult {
  matchedFolders: Array<{
    folderId: string;
    folderName: string;
    areaGroup: string;
    confidence: 'alta' | 'media';
    reason: string;
  }>;
  shouldCreateNew: boolean;
  newFolderSuggestion: {
    name: string;
    areaGroup: string;
    reason: string;
  } | null;
  suggestedTags: string[];
  source: 'ai' | 'local';
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  articleCount?: number;
  createdAt: string;
}

export interface CriticalAnalysis {
  picoPeco: {
    tipo: 'PICO' | 'PECO' | 'Descritivo';
    populacao: string;
    intervencaoOuExposicao: string;
    comparador: string;
    desfechos: string;
    sintese: string;
  };
  hierarquiaEvidencia: {
    tipoEstudo: string;
    nivelPiramide: string;
    certezaQualitativa: 'Alta' | 'Moderada' | 'Baixa' | 'Muito Baixa' | 'Indeterminada';
    justificativa: string;
    consensosEMetaAnalises: string;
  };
  publicoAmostra: {
    tamanhoAmostral: string;
    criteriosInclusaoExclusao: string;
    poderEstatistico: string;
    validadeExterna: string;
  };
  metodologiaEstatistica: {
    desenhoResumo: string;
    metodosEstatisticos: string;
    adequacao: string;
  };
  riscoDeVies: {
    classificacaoGeral: 'Baixo' | 'Algumas Preocupações' | 'Alto' | 'Crítico' | 'Não Avaliável';
    conflitosEFinanciamento: string;
    randomizacaoECegamento: string;
    perdasESeguimento: string;
    phackingESpin: string;
    sintese: string;
  };
  resultadosPrincipais: {
    achadosChave: string;
    significanciaEstatisticaVsClinica: string;
    tamanhosDeEfeitoEIC: string;
  };
  limitacoesELacunas: {
    limitacoesPrincipais: string[];
    perguntasNaoRespondidas: string[];
  };
  vereditoCritico: {
    pontosPositivos: string[];
    pontosNegativos: string[];
    sinteseHonesta: string;
    referenciasMetodologia: string[];
  };
  conceitosChave: string[];
  generatedAt: string;
  providerUsed: string;
  modelUsed: string;
}

export interface Article {
  id: string;
  folderId: string | null;
  title: string;
  authors: string[];
  year: number | null;
  journal: string | null;
  doi: string | null;
  pmid: string | null;
  pmcid: string | null;
  openalexId: string | null;
  studyType: string | null;
  evidenceLevel: number;
  isHighImpact: boolean;
  abstract: string | null;
  hasPdf: boolean;
  pdfPath: string | null;
  hasFullText: boolean;
  concepts: string[];
  sourceUrl: string | null;
  oaStatus: string | null;
  notesMd: string;
  notesMdPath: string | null;
  analysis: CriticalAnalysis | null;
  analysisMdPath: string | null;
  divulgacaoMd: string | null;
  tags: Tag[];
  highlightCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface HighlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Highlight {
  id: string;
  articleId: string;
  pageNumber: number;
  quote: string;
  note: string | null;
  color: 'yellow' | 'green' | 'blue' | 'pink';
  rects: HighlightRect[];
  createdAt: string;
}

export interface MethodologyDoc {
  id: string;
  filename: string;
  filepath: string;
  fileHash: string;
  mtimeMs: number;
  charCount: number;
  chunkCount: number;
  indexedAt: string;
}

export interface MethodologyChunkHit {
  chunkId: string;
  filename: string;
  chunkIndex: number;
  pageHint: string | null;
  content: string;
  score: number;
}

export interface ChatMessage {
  id: string;
  articleId: string | null;
  role: 'user' | 'assistant';
  content: string;
  citedMethodology: Array<{
    filename: string;
    pageHint: string | null;
    excerpt: string;
  }>;
  highlightQuote: string | null;
  createdAt: string;
}

export type AiProvider = 'anthropic' | 'gemini' | 'openai' | 'ollama';
export type EmbeddingMode = 'local' | 'api';

export interface AppSettings {
  aiProvider: AiProvider;
  aiModel: string;
  embeddingMode: EmbeddingMode;
  embeddingApiProvider: 'openai' | 'gemini';
  ollamaBaseUrl: string;
  unpaywallEmail: string;
  highImpactJournals: string[];
  hasAnthropicKey: boolean;
  hasOpenaiKey: boolean;
  hasGeminiKey: boolean;
  envHasAnthropicKey: boolean;
  envHasOpenaiKey: boolean;
  envHasGeminiKey: boolean;
}

export interface ScientificSearchResult {
  key: string;
  sources: Array<'pubmed' | 'openalex' | 'semantic_scholar'>;
  title: string;
  authors: string[];
  year: number | null;
  journal: string | null;
  doi: string | null;
  pmid: string | null;
  pmcid: string | null;
  openalexId: string | null;
  abstract: string | null;
  studyType: string;
  evidenceLevel: number;
  isHighImpact: boolean;
  consensusOrg: string | null;
  citationCount: number | null;
  isOpenAccess: boolean;
  oaPdfUrl: string | null;
  sourceUrl: string | null;
  qualityScore: number;
  concepts: string[];
  alreadyInLibrary?: boolean;
  libraryArticleId?: string | null;
}

export interface SearchHistoryEntry {
  id: string;
  query: string;
  evidenceFilter: 'all' | 'synthesis' | 'rct' | 'consensus';
  highImpactOnly: boolean;
  openAccessOnly: boolean;
  yearFrom: number | null;
  resultCount: number;
  searchedAt: string;
}

export interface GraphNode {
  id: string;
  label: string;
  type: 'article' | 'author' | 'concept' | 'theme';
  articleId?: string;
  folderId?: string | null;
  areaGroup?: string;
  val: number;
  color: string;
  meta?: Record<string, string | number | boolean | null>;
}

export interface GraphLink {
  source: string;
  target: string;
  type: 'authored_by' | 'has_concept' | 'in_theme' | 'semantic_link';
  weight: number;
  interdisciplinary?: boolean;
}

export interface HiddenConnection {
  sourceArticleId: string;
  sourceTitle: string;
  sourceTheme: string;
  targetArticleId: string;
  targetTitle: string;
  targetTheme: string;
  similarity: number;
  interdisciplinary: boolean;
  sharedConcepts: string[];
}

export interface GraphPayload {
  nodes: GraphNode[];
  links: GraphLink[];
  hiddenConnections: HiddenConnection[];
  stats: {
    articles: number;
    authors: number;
    concepts: number;
    themes: number;
    semanticLinks: number;
  };
}

export type CenterView = 'reader' | 'discover' | 'graph' | 'methodology';
