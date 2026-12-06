import { APP_ORIGIN, isGoogleAppOrigin, type GoogleConfig } from '../server/googleOAuth.js';
import { GOOGLE_COOKIE, googleSessionCookie } from '../server/googleAdmin.js';
import { signGoogleRpc } from '../server/googleRpc.js';

const backend = 'https://raport-pondok.abumumtaz.chatgpt.site/api/google-admin';
const privateHeaders = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };
const json = (body: unknown, status = 200, extra?: HeadersInit) => Response.json(body, { status, headers: { ...privateHeaders, ...Object.fromEntries(new Headers(extra).entries()) } });

export async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (!isGoogleAppOrigin(url.origin)) return json({ error: 'Origin tidak diizinkan.' }, 403);
  if (request.method === 'GET') {
    // Google OAuth is intentionally disabled for Super Admin authentication.
    if (url.searchParams.get('action') === 'status') return json({ configured: false, method: 'email-password' });
    return json({ error: 'Login Google telah dinonaktifkan. Gunakan email dan password Super Admin.' }, 410);
  }
  if (request.method !== 'POST') return json({ error: 'Metode tidak tersedia.' }, 405);
  const requestOrigin = request.headers.get('origin');
  if (!requestOrigin || requestOrigin !== url.origin || request.headers.get('sec-fetch-site') === 'cross-site')
    return json({ error: 'Permintaan lintas situs ditolak.' }, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return json({ error: 'Format data tidak valid.' }, 415);
  const config: Partial<GoogleConfig> = { proxyKey: process.env.RAPORT_PROXY_KEY };
  if (typeof config.proxyKey !== 'string' || config.proxyKey.length < 32) return json({ error: 'Layanan autentikasi belum dikonfigurasi.' }, 503);
  let input: { name?: unknown; email?: unknown; password?: unknown };
  try {
    const raw = await request.text();
    if (raw.length > 2048) return json({ error: 'Permintaan terlalu besar.' }, 413);
    input = JSON.parse(raw);
  } catch { return json({ error: 'Data autentikasi tidak valid.' }, 400); }
  const action = url.searchParams.get('action');
  if (action !== 'register' && action !== 'login') return json({ error: 'Operasi tidak tersedia.' }, 400);
  if (typeof input.email !== 'string' || typeof input.password !== 'string' ||
      (action === 'register' && typeof input.name !== 'string')) return json({ error: 'Nama, email, dan password wajib diisi.' }, 400);
  const previousSession = request.headers.get('cookie')?.split(';').map(v => v.trim()).find(v => v.startsWith(GOOGLE_COOKIE + '='))?.slice(GOOGLE_COOKIE.length + 1);
  const previousPinSession = request.headers.get('cookie')?.split(';').map(v => v.trim()).find(v => v.startsWith('raport_pin_session='))?.slice('raport_pin_session='.length);
  const body = JSON.stringify({ intent: action, name: input.name, email: input.email.trim().toLowerCase(), password: input.password,
    ...(previousSession && /^[a-f0-9]{64}$/.test(previousSession) ? { previousSession } : {}),
    ...(previousPinSession && /^[a-f0-9]{64}$/.test(previousPinSession) ? { previousPinSession } : {}) });
  try {
    const time = String(Date.now()), id = crypto.randomUUID();
    const signature = await signGoogleRpc('POST', backend, time, id, body, config.proxyKey);
    const response = await fetch(backend, { method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: { 'Content-Type': 'application/json', 'x-raport-rpc-time': time, 'x-raport-rpc-id': id, 'x-raport-rpc-signature': signature } });
    const result = await response.json() as { ok?: boolean; token?: string; error?: string; code?: string };
    if (!response.ok || !result.ok) return json({ error: result.error || 'Autentikasi gagal.', code: result.code }, response.status);
    if (action === 'register') return json({ ok: true, registered: true });
    if (typeof result.token !== 'string' || !/^[a-f0-9]{64}$/.test(result.token)) return json({ error: 'Token sesi tidak valid.' }, 502);
    const response = json({ ok: true });
    response.headers.append('Set-Cookie', googleSessionCookie(result.token));
    response.headers.append('Set-Cookie', 'raport_pin_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
    return response;
  } catch {
    return json({ error: 'Backend autentikasi tidak dapat dihubungi.' }, 502);
  }
}
export const GET = handler;
export const POST = handler;
