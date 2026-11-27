/**
 * API Route: GET /api/stats
 * Every finished game, for the public stats dashboard (/stats). No sign-in:
 * the games are over and their roles revealed; no email or account is in it.
 */

import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { loadStats } from '@/lib/stats/load';
import { handleError } from '@/lib/utils/errors';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { stats } = await loadStats(createServiceClient());
    return NextResponse.json({ data: stats }, { headers: { 'Cache-Control': 'public, max-age=30' } });
  } catch (error) {
    return handleError(error);
  }
}
