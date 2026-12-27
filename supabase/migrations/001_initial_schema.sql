-- Bruxo Cientista — Migration Inicial (Supabase Postgres + Storage + RLS)
-- Execute este arquivo completo no SQL Editor do seu novo projeto Supabase.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Pastas temáticas (isoladas por usuário)
CREATE TABLE IF NOT EXISTS public.folders (
  id text NOT NULL,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  parent_id text,
  area_group text NOT NULL,
  color text NOT NULL DEFAULT '#C2854E',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);

-- 2. Tags transversais
CREATE TABLE IF NOT EXISTS public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#A46331',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

-- 3. Artigos científicos
CREATE TABLE IF NOT EXISTS public.articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  folder_id text,
  title text NOT NULL,
  authors_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  year integer,
  journal text,
  doi text,
  pmid text,
  pmcid text,
  openalex_id text,
  study_type text,
  evidence_level integer NOT NULL DEFAULT 4,
  is_high_impact boolean NOT NULL DEFAULT false,
  abstract text,
  pdf_path text,
  full_text text,
  concepts_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  source_url text,
  oa_status text,
  notes_md text NOT NULL DEFAULT '',
  analysis_json jsonb,
  divulgacao_md text,
  embedding_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_articles_user_updated ON public.articles(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_user_folder ON public.articles(user_id, folder_id);
CREATE INDEX IF NOT EXISTS idx_articles_user_doi ON public.articles(user_id, doi);

-- 4. Relacionamento Artigos <-> Tags
CREATE TABLE IF NOT EXISTS public.article_tags (
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, tag_id)
);

-- 5. Grifos / Highlights no PDF
CREATE TABLE IF NOT EXISTS public.highlights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  page_number integer NOT NULL,
  quote text NOT NULL,
  note text,
  color text NOT NULL DEFAULT 'yellow',
  rects_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_highlights_article ON public.highlights(article_id);

-- 6. Constituição Metodológica (documentos indexados)
CREATE TABLE IF NOT EXISTS public.methodology_docs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  filename text NOT NULL,
  storage_path text,
  file_hash text NOT NULL,
  char_count integer NOT NULL DEFAULT 0,
  chunk_count integer NOT NULL DEFAULT 0,
  indexed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, filename)
);

-- 7. Chunks da Metodologia com Full-Text Search (Português) + Embeddings
CREATE TABLE IF NOT EXISTS public.methodology_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  doc_id uuid NOT NULL REFERENCES public.methodology_docs(id) ON DELETE CASCADE,
  filename text NOT NULL,
  chunk_index integer NOT NULL,
  page_hint text,
  content text NOT NULL,
  embedding_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  fts tsvector GENERATED ALWAYS AS (
    to_tsvector('portuguese', coalesce(content, '') || ' ' || coalesce(filename, ''))
  ) STORED
);

CREATE INDEX IF NOT EXISTS idx_methodology_chunks_doc ON public.methodology_chunks(doc_id);
CREATE INDEX IF NOT EXISTS idx_methodology_chunks_user ON public.methodology_chunks(user_id);
CREATE INDEX IF NOT EXISTS idx_methodology_chunks_fts ON public.methodology_chunks USING GIN (fts);

-- 8. Histórico do Chat com o Bruxo Cientista
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  article_id uuid REFERENCES public.articles(id) ON DELETE CASCADE,
  role text NOT NULL,
  content text NOT NULL,
  cited_methodology_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  highlight_quote text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_user_article ON public.chat_messages(user_id, article_id, created_at);

-- 9. Configurações por usuário
CREATE TABLE IF NOT EXISTS public.settings (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  key text NOT NULL,
  value text NOT NULL,
  PRIMARY KEY (user_id, key)
);

-- Row Level Security (RLS)
ALTER TABLE public.folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.article_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.highlights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.methodology_docs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.methodology_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "folders_owner" ON public.folders;
CREATE POLICY "folders_owner" ON public.folders FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "tags_owner" ON public.tags;
CREATE POLICY "tags_owner" ON public.tags FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "articles_owner" ON public.articles;
CREATE POLICY "articles_owner" ON public.articles FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "article_tags_owner" ON public.article_tags;
CREATE POLICY "article_tags_owner" ON public.article_tags FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "highlights_owner" ON public.highlights;
CREATE POLICY "highlights_owner" ON public.highlights FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "methodology_docs_owner" ON public.methodology_docs;
CREATE POLICY "methodology_docs_owner" ON public.methodology_docs FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "methodology_chunks_owner" ON public.methodology_chunks;
CREATE POLICY "methodology_chunks_owner" ON public.methodology_chunks FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "chat_messages_owner" ON public.chat_messages;
CREATE POLICY "chat_messages_owner" ON public.chat_messages FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "settings_owner" ON public.settings;
CREATE POLICY "settings_owner" ON public.settings FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Permissões para usuários autenticados
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Buckets privados no Supabase Storage (PDFs de artigos e arquivos de metodologia)
INSERT INTO storage.buckets (id, name, public)
VALUES ('article-pdfs', 'article-pdfs', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('methodology-files', 'methodology-files', false)
ON CONFLICT (id) DO NOTHING;

-- Policies de Storage isoladas por pasta {user_id}/...
DROP POLICY IF EXISTS "article_pdfs_owner_select" ON storage.objects;
CREATE POLICY "article_pdfs_owner_select" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'article-pdfs' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "article_pdfs_owner_insert" ON storage.objects;
CREATE POLICY "article_pdfs_owner_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'article-pdfs' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "article_pdfs_owner_update" ON storage.objects;
CREATE POLICY "article_pdfs_owner_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'article-pdfs' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'article-pdfs' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "article_pdfs_owner_delete" ON storage.objects;
CREATE POLICY "article_pdfs_owner_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'article-pdfs' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "methodology_files_owner_select" ON storage.objects;
CREATE POLICY "methodology_files_owner_select" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'methodology-files' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "methodology_files_owner_insert" ON storage.objects;
CREATE POLICY "methodology_files_owner_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'methodology-files' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "methodology_files_owner_update" ON storage.objects;
CREATE POLICY "methodology_files_owner_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'methodology-files' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'methodology-files' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "methodology_files_owner_delete" ON storage.objects;
CREATE POLICY "methodology_files_owner_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'methodology-files' AND (storage.foldername(name))[1] = auth.uid()::text);
