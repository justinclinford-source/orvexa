import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host || new URL(origin).host !== host) return json({ error: 'Invalid request origin.' }, 403);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !serviceRole) return json({ error: 'Server integration is not configured.' }, 503);
  const store = await cookies();
  const authClient = createServerClient(url, anon, {
    cookies: { getAll: () => store.getAll(), setAll: (items: { name: string; value: string; options: CookieOptions }[]) => { for (const { name, value, options } of items) store.set(name, value, options); } },
  });
  const { data: { user }, error: authError } = await authClient.auth.getUser();
  if (authError || !user) return json({ error: 'Sign in required.' }, 401);
  const admin = createClient(url, serviceRole, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: role } = await admin.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle();
  if (!role) return json({ error: 'Administrator access required.' }, 403);
  const { id: targetId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId) || targetId === user.id) return json({ error: 'Invalid target account.' }, 400);
  let input: { action?: string; reason?: string };
  try { input = await request.json(); } catch { return json({ error: 'Invalid JSON.' }, 400); }
  const action = input.action;
  const reason = (input.reason ?? '').trim();
  if (!['suspend', 'remove', 'restore'].includes(action ?? '')) return json({ error: 'Unsupported account action.' }, 400);
  if (reason.length < 10 || reason.length > 500) return json({ error: 'Provide a reason between 10 and 500 characters.' }, 400);
  const { data: target, error: targetError } = await admin.auth.admin.getUserById(targetId);
  if (targetError || !target.user) return json({ error: 'Account not found.' }, 404);
  if (action === 'restore') {
    const { data: restriction } = await admin.from('account_restrictions').select('status').eq('user_id', targetId).maybeSingle();
    if (!restriction) return json({ error: 'No Orvexa restriction exists for this account.' }, 409);
    const { error: authUpdateError } = await admin.auth.admin.updateUserById(targetId, { ban_duration: 'none' });
    if (authUpdateError) return json({ error: 'Could not restore account access.' }, 502);
    const { error: restrictionError } = await admin.from('account_restrictions').delete().eq('user_id', targetId);
    if (restrictionError) return json({ error: 'Access was restored but restriction cleanup failed; contact operations.' }, 500);
  } else {
    const status = action === 'suspend' ? 'suspended' : 'removed';
    const duration = action === 'suspend' ? '720h' : '876000h';
    const expiresAt = action === 'suspend' ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() : null;
    const { error: authUpdateError } = await admin.auth.admin.updateUserById(targetId, { ban_duration: duration });
    if (authUpdateError) return json({ error: 'Could not disable sign-in for this account.' }, 502);
    const { error: restrictionError } = await admin.from('account_restrictions').upsert({ user_id: targetId, status, reason, expires_at: expiresAt, created_by: user.id });
    if (restrictionError) return json({ error: 'Sign-in was blocked but the restriction record failed; contact operations.' }, 500);
  }
  const { error: auditError } = await admin.from('admin_audit_log').insert({ actor_id: user.id, action, target_user_id: targetId, reason });
  if (auditError) return json({ error: 'Action applied, but audit logging failed; contact operations immediately.' }, 500);
  return json({ ok: true, action, userId: targetId });
}
