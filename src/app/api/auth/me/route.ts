import { NextResponse } from 'next/server';
import { getCurrentUser, createServiceClient } from '@/lib/supabase/server';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null, profile: null }, { status: 200 });
  }

  const service = createServiceClient();
  const { data: profile } = await service
    .from('players')
    .select('id, username, display_name')
    .eq('id', user.id)
    .maybeSingle();

  return NextResponse.json({
    // pending_email: a change waiting for its confirmation link to be clicked.
    user: { id: user.id, email: user.email ?? null, pending_email: user.new_email ?? null },
    profile: profile ?? null,
  });
}
