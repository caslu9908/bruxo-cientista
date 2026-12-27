import { NextResponse } from 'next/server';
import { listFolders } from '@/lib/db/queries';
import { requireAuth } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET() {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const folders = await listFolders(auth.supabase, auth.user.id);
    return NextResponse.json({ folders });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao listar pastas' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  try {
    const body = (await request.json()) as {
      name?: string;
      areaGroup?: string;
      color?: string;
      parentId?: string | null;
    };
    const name = body.name?.trim();
    if (!name) {
      return NextResponse.json({ error: 'Nome da pasta é obrigatório.' }, { status: 400 });
    }
    const id = crypto.randomUUID();
    const areaGroup = body.areaGroup?.trim() || 'Outros Temas';
    const color =
      body.color ||
      (areaGroup.startsWith('Saúde')
        ? '#C2854E'
        : areaGroup.startsWith('Mente')
          ? '#D4A574'
          : areaGroup.startsWith('Esportes')
            ? '#A46331'
            : '#874D22');

    const { data, error } = await auth.supabase
      .from('folders')
      .insert({
        id,
        user_id: auth.user.id,
        name,
        parent_id: body.parentId ?? null,
        area_group: areaGroup,
        color,
        sort_order: 900,
      })
      .select('*')
      .single();

    if (error) throw error;

    return NextResponse.json({
      folder: {
        id: String(data.id),
        name: String(data.name),
        parentId: data.parent_id ? String(data.parent_id) : null,
        areaGroup: String(data.area_group),
        color: String(data.color),
        sortOrder: Number(data.sort_order),
        articleCount: 0,
        createdAt: String(data.created_at),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao criar pasta' },
      { status: 500 }
    );
  }
}
