'use client';

import {
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';

interface LoginFormProps {
  supabaseConfigured: boolean;
}

export function LoginForm({ supabaseConfigured }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!supabaseConfigured) {
      setError(
        'Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no .env.local (ou na Vercel) para ativar o login.'
      );
      return;
    }

    if (!email.trim() || !password) {
      setError('Informe seu e-mail e sua senha.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        if (authError.message.toLowerCase().includes('invalid login')) {
          setError('E-mail ou senha incorretos. Verifique seus dados e tente novamente.');
        } else {
          setError(authError.message);
        }
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setError('Não foi possível conectar ao serviço de autenticação.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full rounded-2xl border border-obsidian-700 bg-obsidian-900/95 p-6 shadow-2xl shadow-black/75 backdrop-blur-sm sm:p-8">
      <div className="mb-6">
        <h1 className="text-xl font-bold tracking-tight text-white">
          Acessar laboratório
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Workspace Científico Privado · Protegido por autenticação.
        </p>
      </div>

      {!supabaseConfigured && (
        <div className="mb-5 flex gap-3 rounded-xl border border-brown-600/60 bg-brown-900/60 p-3.5 text-xs leading-relaxed text-brown-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brown-300" />
          <div>
            <p className="font-semibold text-brown-200">
              Banco de dados aguardando configuração
            </p>
            <p className="mt-1 text-brown-100/85">
              Preencha{' '}
              <code className="rounded bg-black/50 px-1 py-0.5 text-brown-200">
                NEXT_PUBLIC_SUPABASE_URL
              </code>{' '}
              e{' '}
              <code className="rounded bg-black/50 px-1 py-0.5 text-brown-200">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>{' '}
              no arquivo{' '}
              <code className="rounded bg-black/50 px-1 py-0.5 text-brown-200">
                .env.local
              </code>{' '}
              (ou na Vercel) e execute{' '}
              <code className="rounded bg-black/50 px-1 py-0.5 text-brown-200">
                supabase/migrations/001_initial_schema.sql
              </code>{' '}
              no SQL Editor do Supabase.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="email"
            className="block text-xs font-medium uppercase tracking-wider text-zinc-400"
          >
            E-mail
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="seu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              className="w-full rounded-xl border border-obsidian-700 bg-obsidian-800 py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 transition focus:border-brown-400 focus:outline-none focus:ring-2 focus:ring-brown-500/25 disabled:opacity-60"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="password"
            className="block text-xs font-medium uppercase tracking-wider text-zinc-400"
          >
            Senha
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              className="w-full rounded-xl border border-obsidian-700 bg-obsidian-800 py-2.5 pl-10 pr-11 text-sm text-white placeholder:text-zinc-500 transition focus:border-brown-400 focus:outline-none focus:ring-2 focus:ring-brown-500/25 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 transition hover:text-brown-300"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brown-500 px-4 py-2.5 text-sm font-bold text-brown-50 shadow-lg shadow-brown-900/50 transition hover:bg-brown-400 active:bg-brown-600 disabled:cursor-not-allowed disabled:opacity-65"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Entrando...
            </>
          ) : (
            'Entrar no Bruxo Cientista'
          )}
        </button>
      </form>

      <div className="mt-6 flex items-center justify-center gap-2 border-t border-obsidian-700/80 pt-4 text-[11px] text-zinc-500">
        <ShieldCheck className="h-3.5 w-3.5 text-brown-400" />
        <span>Autenticação e Row Level Security via Supabase</span>
      </div>
    </div>
  );
}
