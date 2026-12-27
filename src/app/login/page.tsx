import { LoginForm } from '@/components/auth/LoginForm';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

export default function LoginPage() {
  const supabaseConfigured = isSupabaseConfigured();

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-obsidian-950 px-4 py-10">
      {/* Glow sutil marrom/caramelo no fundo preto */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(164,99,49,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(135,77,34,0.12),transparent_50%)]"
      />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-6">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="flex h-14 px-4 flex-row items-center justify-center gap-1 rounded-2xl border border-brown-600/40 bg-obsidian-900 text-2xl whitespace-nowrap shadow-xl shadow-black/60">
            <span>🧙🏿‍♂️</span>
            <span>🔬</span>
          </div>
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-brown-100">
              Bruxo Cientista
            </h2>
            <p className="text-xs text-brown-300/80">
              Orientação &amp; Prática Baseada em Evidências
            </p>
          </div>
        </div>

        <LoginForm supabaseConfigured={supabaseConfigured} />
      </div>
    </main>
  );
}
