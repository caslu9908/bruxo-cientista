'use client';

import {
  ChevronDown,
  ChevronRight,
  FileCheck2,
  FileText,
  FolderPlus,
  Library,
  Plus,
  Search,
  Star,
  Tag as TagIcon,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { cn, evidenceLevelBadgeClass, formatAuthorsShort } from '@/lib/utils';
import type { Article, Folder, Tag } from '@/types';

interface LibrarySidebarProps {
  folders: Folder[];
  tags: Tag[];
  articles: Article[];
  selectedFolderId: string;
  selectedTagId: string | null;
  selectedArticleId: string | null;
  searchQuery: string;
  onSelectFolder: (folderId: string) => void;
  onSelectTag: (tagId: string | null) => void;
  onSelectArticle: (article: Article) => void;
  onSearchChange: (q: string) => void;
  onUploadPdf: (file: File, folderId: string | null) => Promise<void>;
  onCreateFolder: (name: string, areaGroup: string) => Promise<unknown>;
  onCreateTag: (name: string) => Promise<void>;
  uploading: boolean;
}

const AREA_ORDER = [
  'Saúde, Metabolismo e Clínica',
  'Mente, Comportamento e Sociedade',
  'Esportes e Performance',
  'Outros Temas',
];

export function LibrarySidebar({
  folders,
  tags,
  articles,
  selectedFolderId,
  selectedTagId,
  selectedArticleId,
  searchQuery,
  onSelectFolder,
  onSelectTag,
  onSelectArticle,
  onSearchChange,
  onUploadPdf,
  onCreateFolder,
  onCreateTag,
  uploading,
}: LibrarySidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    'Saúde, Metabolismo e Clínica': true,
    'Mente, Comportamento e Sociedade': true,
    'Esportes e Performance': true,
    'Outros Temas': true,
  });
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderGroup, setNewFolderGroup] = useState('Saúde, Metabolismo e Clínica');
  const [showNewTag, setShowNewTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');

  const groupedFolders = useMemo(() => {
    const map = new Map<string, Folder[]>();
    for (const f of folders) {
      const list = map.get(f.areaGroup) || [];
      list.push(f);
      map.set(f.areaGroup, list);
    }
    const keys = Array.from(map.keys()).sort((a, b) => {
      const ia = AREA_ORDER.indexOf(a);
      const ib = AREA_ORDER.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return keys.map((k) => ({ group: k, items: map.get(k) || [] }));
  }, [folders]);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type === 'application/pdf') {
      await onUploadPdf(file, selectedFolderId !== 'all' ? selectedFolderId : null);
    }
  };

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await onCreateFolder(newFolderName.trim(), newFolderGroup);
    setNewFolderName('');
    setShowNewFolder(false);
  };

  const handleCreateTagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    await onCreateTag(newTagName.trim());
    setNewTagName('');
    setShowNewTag(false);
  };

  return (
    <aside
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={handleDrop}
      className={cn(
        'h-full flex flex-col bg-zinc-50 dark:bg-obsidian-900 border-r border-zinc-200 dark:border-obsidian-700/80 overflow-hidden transition-colors',
        dragActive && 'ring-2 ring-inset ring-brown-500 bg-brown-500/5'
      )}
    >
      {/* Top Search & Upload */}
      <div className="p-2.5 space-y-2 border-b border-zinc-200 dark:border-obsidian-700/70">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar na biblioteca..."
              className="w-full pl-8 pr-7 py-1.5 text-xs rounded-md bg-white dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700 focus:outline-none focus:ring-1 focus:ring-brown-500 placeholder:text-zinc-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                await onUploadPdf(f, selectedFolderId !== 'all' ? selectedFolderId : null);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            title="Importar PDF do computador (ou arraste aqui)"
            className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-brown-600 hover:bg-brown-500 text-white disabled:opacity-50 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? '...' : 'PDF'}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body: Folders + Tags + Articles */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-3">
        {/* All Articles button */}
        <div>
          <div className="flex items-center justify-between px-1.5 mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Pastas Temáticas
            </span>
            <button
              type="button"
              onClick={() => setShowNewFolder((v) => !v)}
              title="Adicionar nova pasta temática"
              className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-obsidian-800 text-zinc-500 dark:text-zinc-400"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          {showNewFolder && (
            <form
              onSubmit={handleCreateFolderSubmit}
              className="mb-2 p-2 rounded-md bg-white dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700 space-y-1.5"
            >
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Ex: Longevidade, Bioética..."
                className="w-full px-2 py-1 text-xs rounded bg-zinc-50 dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 focus:outline-none focus:ring-1 focus:ring-brown-500"
                autoFocus
              />
              <select
                value={newFolderGroup}
                onChange={(e) => setNewFolderGroup(e.target.value)}
                className="w-full px-2 py-1 text-[11px] rounded bg-zinc-50 dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700"
              >
                {AREA_ORDER.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-1">
                <button
                  type="button"
                  onClick={() => setShowNewFolder(false)}
                  className="px-2 py-0.5 text-[11px] text-zinc-500"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-2 py-0.5 text-[11px] rounded bg-brown-600 text-white"
                >
                  Criar
                </button>
              </div>
            </form>
          )}

          <button
            type="button"
            onClick={() => {
              onSelectFolder('all');
              onSelectTag(null);
            }}
            className={cn(
              'w-full flex items-center justify-between px-2 py-1.5 rounded-md text-xs transition-colors',
              selectedFolderId === 'all' && !selectedTagId
                ? 'bg-brown-500/15 text-brown-700 dark:text-brown-300 font-medium'
                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-obsidian-800'
            )}
          >
            <span className="flex items-center gap-1.5">
              <Library className="w-3.5 h-3.5" />
              Todos os Artigos
            </span>
            <span className="text-[10px] font-mono opacity-70">{articles.length}</span>
          </button>

          {/* Grouped tree */}
          <div className="mt-1 space-y-1">
            {groupedFolders.map(({ group, items }) => {
              const isOpen = expandedGroups[group] ?? true;
              const groupColor = items[0]?.color || '#10B981';
              return (
                <div key={group}>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedGroups((prev) => ({ ...prev, [group]: !isOpen }))
                    }
                    className="w-full flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                  >
                    {isOpen ? (
                      <ChevronDown className="w-3 h-3 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3 h-3 shrink-0" />
                    )}
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: groupColor }}
                    />
                    <span className="truncate">{group}</span>
                  </button>
                  {isOpen && (
                    <div className="ml-3 pl-2 border-l border-zinc-200 dark:border-obsidian-700/70 space-y-0.5">
                      {items.map((folder) => {
                        const active = selectedFolderId === folder.id;
                        return (
                          <button
                            key={folder.id}
                            type="button"
                            onClick={() => onSelectFolder(folder.id)}
                            className={cn(
                              'w-full flex items-center justify-between px-2 py-1 rounded text-[11px] transition-colors',
                              active
                                ? 'bg-brown-500/15 text-brown-700 dark:text-brown-300 font-medium'
                                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-obsidian-800 hover:text-zinc-900 dark:hover:text-zinc-100'
                            )}
                          >
                            <span className="truncate">{folder.name}</span>
                            {(folder.articleCount ?? 0) > 0 && (
                              <span className="text-[10px] font-mono opacity-75 ml-1">
                                {folder.articleCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Tags */}
        <div className="pt-2 border-t border-zinc-200 dark:border-obsidian-700/70">
          <div className="flex items-center justify-between px-1.5 mb-1.5">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <TagIcon className="w-3 h-3" />
              Tags Transversais
            </span>
            <button
              type="button"
              onClick={() => setShowNewTag((v) => !v)}
              title="Criar nova tag"
              className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-obsidian-800 text-zinc-500"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          {showNewTag && (
            <form onSubmit={handleCreateTagSubmit} className="mb-1.5 flex gap-1">
              <input
                type="text"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="Nova tag..."
                className="flex-1 px-2 py-1 text-[11px] rounded bg-white dark:bg-obsidian-850 border border-zinc-200 dark:border-obsidian-700"
                autoFocus
              />
              <button
                type="submit"
                className="px-2 py-1 text-[11px] rounded bg-brown-600 text-white"
              >
                OK
              </button>
            </form>
          )}
          <div className="flex flex-wrap gap-1 px-1">
            {tags.length === 0 ? (
              <span className="text-[11px] text-zinc-400 italic">
                Sem tags ainda — adicione em qualquer artigo.
              </span>
            ) : (
              tags.map((t) => {
                const active = selectedTagId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTag(active ? null : t.id)}
                    className={cn(
                      'px-1.5 py-0.5 rounded text-[10px] border transition-colors',
                      active
                        ? 'bg-brown-500/20 border-brown-500/50 text-brown-700 dark:text-brown-300 font-medium'
                        : 'bg-white dark:bg-obsidian-850 border-zinc-200 dark:border-obsidian-700 text-zinc-600 dark:text-zinc-400 hover:border-brown-500/40'
                    )}
                  >
                    #{t.name}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Articles List */}
        <div className="pt-2 border-t border-zinc-200 dark:border-obsidian-700/70">
          <div className="px-1.5 mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Artigos ({articles.length})
            </span>
          </div>

          {articles.length === 0 ? (
            <div className="p-3 rounded-lg border border-dashed border-zinc-300 dark:border-obsidian-700 text-center space-y-1">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Nenhum artigo aqui ainda.
              </p>
              <p className="text-[10px] text-zinc-400">
                Arraste um PDF para esta barra ou use o <strong>Buscador Científico</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {articles.map((a) => {
                const active = selectedArticleId === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onSelectArticle(a)}
                    className={cn(
                      'w-full text-left p-2 rounded-lg border transition-colors space-y-1',
                      active
                        ? 'bg-white dark:bg-obsidian-800 border-brown-500/50 shadow-sm'
                        : 'bg-transparent border-transparent hover:bg-white/70 dark:hover:bg-obsidian-850 hover:border-zinc-200 dark:hover:border-obsidian-700'
                    )}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-xs font-medium leading-snug line-clamp-2 text-zinc-900 dark:text-zinc-100">
                        {a.title}
                      </span>
                      {a.isHighImpact && (
                        <Star className="w-3 h-3 shrink-0 fill-alchemy-400 text-alchemy-400 mt-0.5" />
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                      <span className="truncate">
                        {a.year ? `${a.year} · ` : ''}
                        {formatAuthorsShort(a.authors)}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {a.hasPdf && (
                          <span title="PDF local disponível">
                            <FileText className="w-3 h-3 text-brown-500" />
                          </span>
                        )}
                        {a.analysis && (
                          <span title="Ficha Crítica gerada">
                            <FileCheck2 className="w-3 h-3 text-brown-400" />
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {a.studyType && (
                        <span
                          className={cn(
                            'px-1.5 py-0 rounded border text-[9px] font-medium',
                            evidenceLevelBadgeClass(a.evidenceLevel)
                          )}
                        >
                          {a.studyType}
                        </span>
                      )}
                      {a.tags.slice(0, 2).map((t) => (
                        <span
                          key={t.id}
                          className="px-1 py-0 rounded bg-zinc-200/70 dark:bg-obsidian-700/70 text-[9px] text-zinc-600 dark:text-zinc-300"
                        >
                          #{t.name}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {dragActive && (
        <div className="p-2 bg-brown-600 text-white text-center text-xs font-medium">
          Solte o PDF para importar na biblioteca
        </div>
      )}
    </aside>
  );
}
