'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type ImperativePanelHandle,
  Panel,
  PanelGroup,
  PanelResizeHandle,
} from 'react-resizable-panels';
import { BruxoChat } from '@/components/chat/BruxoChat';
import { DiscoverView } from '@/components/discover/DiscoverView';
import { SmartConnectionsView } from '@/components/graph/SmartConnectionsView';
import { MethodologyView } from '@/components/methodology/MethodologyView';
import { ArticleWorkspace } from '@/components/reader/ArticleWorkspace';
import { SettingsModal } from '@/components/settings/SettingsModal';
import { LibrarySidebar } from '@/components/sidebar/LibrarySidebar';
import { createClient } from '@/lib/supabase/client';
import type {
  AppSettings,
  Article,
  CenterView,
  Folder,
  MethodologyDoc,
  Tag,
} from '@/types';
import { TopBar } from './TopBar';

export function BruxoWorkspace() {
  const [centerView, setCenterView] = useState<CenterView>('reader');
  const [folders, setFolders] = useState<Folder[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState('all');
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [uploading, setUploading] = useState(false);

  const [methodologyDocs, setMethodologyDocs] = useState<MethodologyDoc[]>([]);
  const [methodologyDir, setMethodologyDir] = useState('');

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [pendingQuote, setPendingQuote] = useState<{
    quote: string;
    question?: string;
  } | null>(null);

  const leftPanelRef = useRef<ImperativePanelHandle>(null);
  const rightPanelRef = useRef<ImperativePanelHandle>(null);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  const toggleLeftPanel = useCallback(() => {
    const panel = leftPanelRef.current;
    if (!panel) return;
    if (panel.isCollapsed()) {
      panel.expand();
    } else {
      panel.collapse();
    }
  }, []);

  const toggleRightPanel = useCallback(() => {
    const panel = rightPanelRef.current;
    if (!panel) return;
    if (panel.isCollapsed()) {
      panel.expand();
    } else {
      panel.collapse();
    }
  }, []);

  const ensureRightPanelOpen = useCallback(() => {
    const panel = rightPanelRef.current;
    if (panel?.isCollapsed()) {
      panel.expand();
    }
  }, []);

  const refreshFoldersAndTags = useCallback(async () => {
    const [fRes, tRes] = await Promise.all([fetch('/api/folders'), fetch('/api/tags')]);
    if (fRes.ok) {
      const fd = (await fRes.json()) as { folders: Folder[] };
      setFolders(fd.folders || []);
    }
    if (tRes.ok) {
      const td = (await tRes.json()) as { tags: Tag[] };
      setTags(td.tags || []);
    }
  }, []);

  const refreshArticles = useCallback(
    async (fId = selectedFolderId, tId = selectedTagId, q = searchQuery) => {
      const params = new URLSearchParams();
      if (fId && fId !== 'all') params.set('folderId', fId);
      if (tId) params.set('tagId', tId);
      if (q.trim()) params.set('search', q.trim());
      const res = await fetch(`/api/articles?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as { articles: Article[] };
        setArticles(data.articles || []);
      }
    },
    [selectedFolderId, selectedTagId, searchQuery]
  );

  // Initial load
  useEffect(() => {
    refreshFoldersAndTags();
    fetch('/api/settings')
      .then((r) => r.json())
      .then((d: { settings?: AppSettings }) => setSettings(d.settings || null))
      .catch(() => {});
    fetch('/api/methodology')
      .then((r) => r.json())
      .then((d: { docs?: MethodologyDoc[]; directory?: string }) => {
        setMethodologyDocs(d.docs || []);
        setMethodologyDir(d.directory || '');
        if ((d.docs || []).length === 0) {
          fetch('/api/methodology/reindex', { method: 'POST' })
            .then((r2) => r2.json())
            .then((d2: { docs?: MethodologyDoc[] }) => setMethodologyDocs(d2.docs || []))
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, [refreshFoldersAndTags]);

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshArticles(selectedFolderId, selectedTagId, searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [selectedFolderId, selectedTagId, searchQuery, refreshArticles]);

  const handleUploadPdf = async (file: File, folderId: string | null) => {
    setUploading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        window.alert('Sua sessão expirou. Faça login novamente.');
        return;
      }

      const articleId = crypto.randomUUID();
      const storagePath = `${user.id}/${articleId}.pdf`;
      const { error: uploadErr } = await supabase.storage
        .from('article-pdfs')
        .upload(storagePath, file, {
          contentType: 'application/pdf',
          upsert: true,
        });

      if (uploadErr) {
        window.alert(`Erro ao enviar PDF: ${uploadErr.message}`);
        return;
      }

      const res = await fetch('/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleId,
          storagePath,
          filename: file.name,
          folderId: folderId || null,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { article: Article };
        await Promise.all([refreshArticles(), refreshFoldersAndTags()]);
        setSelectedArticle(data.article);
        setCenterView('reader');
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        window.alert(err.error || 'Erro ao indexar artigo.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleCreateFolder = async (
    name: string,
    areaGroup: string
  ): Promise<Folder | null> => {
    const res = await fetch('/api/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, areaGroup }),
    });
    if (res.ok) {
      const data = (await res.json()) as { folder?: Folder };
      await refreshFoldersAndTags();
      return data.folder ?? null;
    }
    return null;
  };

  const handleCreateTag = async (name: string) => {
    const res = await fetch('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (res.ok) await refreshFoldersAndTags();
  };

  const handleArticleUpdated = (updated: Article) => {
    setSelectedArticle(updated);
    setArticles((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    refreshFoldersAndTags();
  };

  const handleArticleDeleted = (articleId: string) => {
    setSelectedArticle((prev) => (prev?.id === articleId ? null : prev));
    setArticles((prev) => prev.filter((a) => a.id !== articleId));
    refreshFoldersAndTags();
  };

  const handleSelectArticleById = async (articleId: string) => {
    const existing = articles.find((a) => a.id === articleId);
    if (existing) {
      setSelectedArticle(existing);
      setCenterView('reader');
      return;
    }
    const res = await fetch(`/api/articles/${articleId}`);
    if (res.ok) {
      const data = (await res.json()) as { article: Article };
      setSelectedArticle(data.article);
      setCenterView('reader');
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#FAF7F4] dark:bg-obsidian-950">
      <TopBar
        centerView={centerView}
        onChangeView={setCenterView}
        settings={settings}
        onOpenSettings={() => setSettingsOpen(true)}
        methodologyCount={methodologyDocs.length}
        leftCollapsed={leftCollapsed}
        rightCollapsed={rightCollapsed}
        onToggleLeft={toggleLeftPanel}
        onToggleRight={toggleRightPanel}
      />

      <main className="flex-1 overflow-hidden">
        <PanelGroup direction="horizontal" autoSaveId="bruxo-cientista-layout">
          {/* Coluna Esquerda: Biblioteca Temática */}
          <Panel
            ref={leftPanelRef}
            id="left-sidebar"
            order={1}
            defaultSize={22}
            minSize={15}
            maxSize={36}
            collapsible
            collapsedSize={0}
            onCollapse={() => setLeftCollapsed(true)}
            onExpand={() => setLeftCollapsed(false)}
          >
            <LibrarySidebar
              folders={folders}
              tags={tags}
              articles={articles}
              selectedFolderId={selectedFolderId}
              selectedTagId={selectedTagId}
              selectedArticleId={selectedArticle?.id || null}
              searchQuery={searchQuery}
              onSelectFolder={(fid) => {
                setSelectedFolderId(fid);
              }}
              onSelectTag={setSelectedTagId}
              onSelectArticle={(a) => {
                setSelectedArticle(a);
                setCenterView('reader');
              }}
              onSearchChange={setSearchQuery}
              onUploadPdf={handleUploadPdf}
              onCreateFolder={handleCreateFolder}
              onCreateTag={handleCreateTag}
              uploading={uploading}
            />
          </Panel>

          <PanelResizeHandle className="w-1 bg-zinc-200 dark:bg-obsidian-800 cursor-col-resize" />

          {/* Coluna Central: Leitor / Buscador / Smart Connections / Metodologia */}
          <Panel id="center-pane" order={2} defaultSize={50} minSize={32}>
            {centerView === 'reader' && (
              <ArticleWorkspace
                article={selectedArticle}
                folders={folders}
                onArticleUpdated={handleArticleUpdated}
                onArticleDeleted={handleArticleDeleted}
                onCreateFolder={handleCreateFolder}
                onSendToChat={(quote, question) => {
                  setPendingQuote({ quote, question });
                  ensureRightPanelOpen();
                }}
                onOpenDiscover={() => setCenterView('discover')}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}
            {centerView === 'discover' && (
              <DiscoverView
                folders={folders}
                defaultFolderId={selectedFolderId}
                onCreateFolder={handleCreateFolder}
                onImported={async (article) => {
                  await Promise.all([refreshArticles(), refreshFoldersAndTags()]);
                  setSelectedArticle(article);
                  setCenterView('reader');
                }}
              />
            )}
            {centerView === 'graph' && (
              <SmartConnectionsView
                onSelectArticleId={handleSelectArticleById}
                onExploreConnection={(prompt) => {
                  setPendingQuote({ quote: '', question: prompt });
                  ensureRightPanelOpen();
                }}
              />
            )}
            {centerView === 'methodology' && (
              <MethodologyView
                directory={methodologyDir}
                docs={methodologyDocs}
                onUpdated={setMethodologyDocs}
              />
            )}
          </Panel>

          <PanelResizeHandle className="w-1 bg-zinc-200 dark:bg-obsidian-800 cursor-col-resize" />

          {/* Coluna Direita: Chat do Bruxo Cientista */}
          <Panel
            ref={rightPanelRef}
            id="right-chat"
            order={3}
            defaultSize={28}
            minSize={20}
            maxSize={45}
            collapsible
            collapsedSize={0}
            onCollapse={() => setRightCollapsed(true)}
            onExpand={() => setRightCollapsed(false)}
          >
            <BruxoChat
              article={selectedArticle}
              pendingQuote={pendingQuote}
              onClearPendingQuote={() => setPendingQuote(null)}
              onOpenSettings={() => setSettingsOpen(true)}
              onSelectArticleId={handleSelectArticleById}
            />
          </Panel>
        </PanelGroup>
      </main>

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSaved={(s) => setSettings(s)}
      />
    </div>
  );
}
