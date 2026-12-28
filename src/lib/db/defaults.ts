export const DEFAULT_HIGH_IMPACT_JOURNALS = [
  'Nature',
  'Science',
  'JAMA',
  'New England Journal of Medicine',
  'N Engl J Med',
  'NEJM',
  'The Lancet',
  'Lancet',
  'BMJ',
  'The Journal of Neuroscience',
  'J Neurosci',
  'Sports Medicine',
  'American Journal of Clinical Nutrition',
  'Am J Clin Nutr',
  'AJCN',
  'Cochrane Database of Systematic Reviews',
  'Nature Medicine',
  'Cell Metabolism',
  'Lancet Diabetes & Endocrinology',
  'Circulation',
  'British Journal of Sports Medicine',
  'Br J Sports Med',
  'Medicine & Science in Sports & Exercise',
  'Med Sci Sports Exerc',
  'Obesity Reviews',
  'Trends in Cognitive Sciences',
  'Psychological Bulletin',
  'European Heart Journal',
  'Diabetes Care',
  'Journal of the International Society of Sports Nutrition',
];

export const DEFAULT_FOLDERS: Array<{
  id: string;
  name: string;
  areaGroup: string;
  color: string;
  sortOrder: number;
}> = [
  // Saúde, Metabolismo e Clínica (Caramelo)
  { id: 'saude-nutricao', name: 'Nutrição', areaGroup: 'Saúde, Metabolismo e Clínica', color: '#C2854E', sortOrder: 10 },
  { id: 'saude-fisiologia', name: 'Fisiologia Humana e do Exercício', areaGroup: 'Saúde, Metabolismo e Clínica', color: '#C2854E', sortOrder: 20 },
  { id: 'saude-obesidade', name: 'Obesidade', areaGroup: 'Saúde, Metabolismo e Clínica', color: '#C2854E', sortOrder: 30 },
  { id: 'saude-glp1', name: 'Medicamentos para Obesidade (GLP-1/GIP)', areaGroup: 'Saúde, Metabolismo e Clínica', color: '#C2854E', sortOrder: 40 },
  { id: 'saude-transtornos', name: 'Transtornos Alimentares', areaGroup: 'Saúde, Metabolismo e Clínica', color: '#C2854E', sortOrder: 50 },

  // Mente, Comportamento e Sociedade (Areia / Dourado fosco)
  { id: 'mente-neurociencia', name: 'Neurociência', areaGroup: 'Mente, Comportamento e Sociedade', color: '#D4A574', sortOrder: 110 },
  { id: 'mente-neuro-evolutiva', name: 'Neurociência Evolutiva', areaGroup: 'Mente, Comportamento e Sociedade', color: '#D4A574', sortOrder: 120 },
  { id: 'mente-comportamento', name: 'Análise do Comportamento', areaGroup: 'Mente, Comportamento e Sociedade', color: '#D4A574', sortOrder: 130 },
  { id: 'mente-psico-social', name: 'Psicologia Social', areaGroup: 'Mente, Comportamento e Sociedade', color: '#D4A574', sortOrder: 140 },
  { id: 'mente-redes-sociais', name: 'Redes Sociais e Saúde Mental', areaGroup: 'Mente, Comportamento e Sociedade', color: '#D4A574', sortOrder: 150 },
  { id: 'mente-filosofia', name: 'Filosofia (Epistemologia & Mente)', areaGroup: 'Mente, Comportamento e Sociedade', color: '#D4A574', sortOrder: 160 },

  // Esportes e Performance (Cobre / Bronze)
  { id: 'esportes-endurance', name: 'Endurance', areaGroup: 'Esportes e Performance', color: '#A46331', sortOrder: 210 },
  { id: 'esportes-suplementacao', name: 'Suplementação Esportiva', areaGroup: 'Esportes e Performance', color: '#A46331', sortOrder: 220 },
  { id: 'esportes-musculacao', name: 'Musculação', areaGroup: 'Esportes e Performance', color: '#A46331', sortOrder: 230 },
  { id: 'esportes-corrida', name: 'Corrida', areaGroup: 'Esportes e Performance', color: '#A46331', sortOrder: 240 },
  { id: 'esportes-hyrox', name: 'Hyrox', areaGroup: 'Esportes e Performance', color: '#A46331', sortOrder: 250 },
  { id: 'esportes-triathlon', name: 'Triathlon', areaGroup: 'Esportes e Performance', color: '#A46331', sortOrder: 260 },
  { id: 'esportes-ciclismo', name: 'Ciclismo', areaGroup: 'Esportes e Performance', color: '#A46331', sortOrder: 270 },
];

const preferGemini = Boolean(process.env.GEMINI_API_KEY && !process.env.ANTHROPIC_API_KEY);

export const DEFAULT_SETTINGS: Record<string, string> = {
  ai_provider: preferGemini ? 'gemini' : 'anthropic',
  ai_model: preferGemini ? 'gemini-3.5-flash' : 'claude-sonnet-4-20250514',
  embedding_mode: 'local',
  embedding_api_provider: 'openai',
  ollama_base_url: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
  unpaywall_email: process.env.UNPAYWALL_EMAIL || 'bruxo.cientista@local.app',
  high_impact_journals: JSON.stringify(DEFAULT_HIGH_IMPACT_JOURNALS),
  anthropic_api_key: '',
  openai_api_key: '',
  gemini_api_key: '',
};
