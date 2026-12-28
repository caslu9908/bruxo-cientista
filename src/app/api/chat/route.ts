import { NextResponse } from 'next/server';
import { buildBruxoSystemPrompt } from '@/lib/ai/persona';
import { generateCompletion, MissingApiKeyError } from '@/lib/ai/providers';
import {
  getArticleById,
  getArticleRawText,
  getRawSettings,
  listChatMessages,
} from '@/lib/db/queries';
import { retrieveLibraryContext } from '@/lib/rag/library-retriever';
import { retrieveMethodologyContext } from '@/lib/rag/retriever';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const url = new URL(request.url);
    const articleId = url.searchParams.get('articleId') || null;
    const messages = await listChatMessages(auth.supabase, auth.user.id, articleId);
    return NextResponse.json({ messages });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao buscar histórico do chat' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const { supabase, user } = auth;
    const body = (await request.json()) as {
      articleId?: string | null;
      message?: string;
      highlightQuote?: string | null;
    };

    const messageText = body.message?.trim();
    if (!messageText) {
      return NextResponse.json({ error: 'Mensagem vazia.' }, { status: 400 });
    }

    const articleId = body.articleId || null;
    const highlightQuote = body.highlightQuote?.trim() || null;

    const [rawSettings, article, rawTextObj, history] = await Promise.all([
      getRawSettings(supabase, user.id),
      articleId ? getArticleById(supabase, user.id, articleId) : Promise.resolve(null),
      articleId
        ? getArticleRawText(supabase, user.id, articleId)
        : Promise.resolve({ fullText: null }),
      listChatMessages(supabase, user.id, articleId),
    ]);

    const ragQuery = `${messageText} ${highlightQuote || ''} ${article?.title || ''} ${article?.studyType || ''}`;
    const [methodologyHits, libraryContext] = await Promise.all([
      retrieveMethodologyContext(supabase, user.id, ragQuery, 4),
      retrieveLibraryContext(supabase, user.id, ragQuery, articleId, 4),
    ]);

    const composedUserContent = highlightQuote
      ? `> Trecho grifado do artigo:\n> "${highlightQuote}"\n\n${messageText}`
      : messageText;

    const system = buildBruxoSystemPrompt({
      methodologyHits,
      article,
      articleFullTextSnippet: rawTextObj.fullText
        ? rawTextObj.fullText.slice(0, 6000)
        : null,
      libraryContext,
    });

    const result = await generateCompletion({
      rawSettings,
      system,
      messages: [
        ...history.slice(-6).map((m) => ({
          role: m.role,
          content: m.highlightQuote
            ? `> "${m.highlightQuote}"\n\n${m.content}`
            : m.content,
        })),
        { role: 'user', content: composedUserContent },
      ],
      maxTokens: 2200,
      temperature: 0.35,
    });

    const cited = methodologyHits.slice(0, 4).map((h) => ({
      filename: h.filename,
      pageHint: h.pageHint,
      excerpt: h.content.slice(0, 180) + (h.content.length > 180 ? '…' : ''),
    }));

    const nowUser = new Date().toISOString();
    const nowAssistant = new Date(Date.now() + 5).toISOString();

    await supabase.from('chat_messages').insert([
      {
        user_id: user.id,
        article_id: articleId,
        role: 'user',
        content: messageText,
        cited_methodology_json: [],
        highlight_quote: highlightQuote,
        created_at: nowUser,
      },
      {
        user_id: user.id,
        article_id: articleId,
        role: 'assistant',
        content: result.text,
        cited_methodology_json: cited,
        highlight_quote: null,
        created_at: nowAssistant,
      },
    ]);

    const updatedMessages = await listChatMessages(supabase, user.id, articleId);
    return NextResponse.json({
      messages: updatedMessages,
      provider: result.provider,
      model: result.model,
    });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json(
        { error: err.message, code: 'MISSING_API_KEY' },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro no chat do Bruxo Cientista' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const url = new URL(request.url);
    const articleId = url.searchParams.get('articleId') || null;
    if (articleId) {
      await auth.supabase
        .from('chat_messages')
        .delete()
        .eq('user_id', auth.user.id)
        .eq('article_id', articleId);
    } else {
      await auth.supabase
        .from('chat_messages')
        .delete()
        .eq('user_id', auth.user.id)
        .is('article_id', null);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao limpar histórico' },
      { status: 500 }
    );
  }
}
