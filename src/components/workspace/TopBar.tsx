'use client';

import {
  BookOpen,
  LogOut,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  ScrollText,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { BruxoIcon } from '@/components/ui/BruxoIcon';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import type { AppSettings, CenterView } from '@/types';

interface TopBarProps {
  centerView: CenterView;
  onChangeView: (view: CenterView) => void;
  settings: AppSettings | null;
  onOpenSettings: () => void;
  methodologyCount: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}

const PROVIDER_LABELS: Record<string, string> = {
  anthropic: 'Claude',
  gemini: 'Gemini',
  openai: 'OpenAI',
  ollama: 'Ollama',
};

export function TopBar({
  centerView,
  onChangeView,
  settings,
  onOpenSettings,
  methodologyCount,
  leftCollapsed,
  rightCollapsed,
  onToggleLeft,
  onToggleRight,
}: TopBarProps) {
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  const handleLogout = async () => {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } finally {
      router.push('/login');
      router.refresh();
    }
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  const hasActiveKey = settings
    ? settings.aiProvider === 'ollama'
      ? true
      : settings.aiProvider === 'anthropic'
        ? settings.hasAnthropicKey
        : settings.aiProvider === 'openai'
          ? settings.hasOpenaiKey
          : settings.hasGeminiKey
    : false;

  const navItems: Array<{ id: CenterView; label: string; icon: React.ReactNode; badge?: string }> = [
    { id: 'reader', label: 'Leitor & Notas', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'discover', label: 'Buscador Científico', icon: <Search className="w-3.5 h-3.5" /> },
    { id: 'graph', label: 'Smart Connections', icon: <Network className="w-3.5 h-3.5" /> },
    {
      id: 'methodology',
      label: 'Metodologia',
      icon: <ScrollText className="w-3.5 h-3.5" />,
      badge: methodologyCount > 0 ? String(methodologyCount) : undefined,
    },
  ];

  return (
    <header className="h-12 shrink-0 flex items-center justify-between px-3 border-b border-zinc-200 dark:border-obsidian-700/80 bg-white dark:bg-obsidian-900 select-none">
      {/* Brand + Left sidebar toggle */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleLeft}
          title={leftCollapsed ? 'Mostrar pastas temáticas' : 'Recolher pastas temáticas'}
          aria-label={leftCollapsed ? 'Mostrar pastas temáticas' : 'Recolher pastas temáticas'}
          className={cn(
            'p-1.5 rounded-md transition-colors',
            leftCollapsed
              ? 'bg-brown-500/15 text-brown-700 dark:text-brown-300 hover:bg-brown-500/25'
              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-obsidian-800 hover:text-zinc-900 dark:hover:text-zinc-100'
          )}
        >
          {leftCollapsed ? (
            <PanelLeftOpen className="w-4 h-4" />
          ) : (
            <PanelLeftClose className="w-4 h-4" />
          )}
        </button>
        <BruxoIcon size="sm" />
        <div className="flex flex-col leading-tight">
          <span className="font-semibold text-sm tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
            Bruxo Cientista
          </span>
          <span className="text-[10px] text-zinc-500 dark:text-zinc-400 hidden xl:block whitespace-nowrap">
            Workspace Científico · Prática Baseada em Evidências
          </span>
        </div>
      </div>

      {/* Center View Tabs */}
      <nav className="flex items-center gap-1 bg-zinc-100 dark:bg-obsidian-850 p-1 rounded-lg border border-zinc-200 dark:border-obsidian-700/60">
        {navItems.map((item) => {
          const active = centerView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap',
                active
                  ? 'bg-white dark:bg-obsidian-700 text-brown-700 dark:text-brown-300 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              )}
            >
              {item.icon}
              <span className="hidden md:inline">{item.label}</span>
              {item.badge && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-brown-500/20 text-brown-600 dark:text-brown-300 font-mono">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right actions */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenSettings}
          title="Configurações de IA, Embeddings e Periódicos"
          className={cn(
            'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors',
            hasActiveKey
              ? 'border-brown-500/30 bg-brown-500/10 text-brown-700 dark:text-brown-300 hover:bg-brown-500/20'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
          )}
        >
          <span
            className={cn(
              'w-1.5 h-1.5 rounded-full',
              hasActiveKey ? 'bg-brown-500' : 'bg-amber-500 animate-pulse'
            )}
          />
          <span className="hidden sm:inline">
            {PROVIDER_LABELS[settings?.aiProvider || 'anthropic'] || 'IA'}
          </span>
          <Settings className="w-3.5 h-3.5 opacity-80" />
        </button>

        <button
          type="button"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          title={mounted && theme === 'dark' ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro'}
          className="p-1.5 rounded-md text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-obsidian-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
        >
          {mounted && theme === 'dark' ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>

        <button
          type="button"
          onClick={handleLogout}
          title="Sair da conta"
          className="p-1.5 rounded-md text-zinc-600 dark:text-zinc-400 hover:bg-red-500/10 hover:text-red-500 transition-colors"
        >
          <LogOut className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-zinc-200 dark:bg-obsidian-700/80 mx-0.5" />

        <button
          type="button"
          onClick={onToggleRight}
          title={rightCollapsed ? 'Mostrar chat do Bruxo Cientista' : 'Recolher chat do Bruxo Cientista'}
          aria-label={rightCollapsed ? 'Mostrar chat do Bruxo Cientista' : 'Recolher chat do Bruxo Cientista'}
          className={cn(
            'p-1.5 rounded-md transition-colors',
            rightCollapsed
              ? 'bg-brown-500/15 text-brown-700 dark:text-brown-300 hover:bg-brown-500/25'
              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-obsidian-800 hover:text-zinc-900 dark:hover:text-zinc-100'
          )}
        >
          {rightCollapsed ? (
            <PanelRightOpen className="w-4 h-4" />
          ) : (
            <PanelRightClose className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
}
