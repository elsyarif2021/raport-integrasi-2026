import { timingSafeEqual } from 'node:crypto';
import { createOwnerAuthHandler, hashOwnerPassword, issueLegacyDataSession, ownerJson } from '../server/ownerAuth.js';
import { ownerStore } from '../server/ownerVault.js';
const handler=createOwnerAuthHandler({
  store:ownerStore,
  secret:()=>process.env.RAPORT_OWNER_SESSION_KEY??'',
  dataSession:record=>issueLegacyDataSession(record,process.env.RAPORT_PROXY_KEY??''),
  configured:()=>Boolean(process.env.RAPORT_OWNER_VAULT_URL&&process.env.RAPORT_OWNER_PRIVATE_KEY&&process.env.RAPORT_OWNER_SESSION_KEY&&process.env.RAPORT_PROXY_KEY),
});

// Temporary, operator-authorized recovery. The compare-and-swap makes it single use.
const recovery = {
  origin: 'https://raport-integrasi-2026.vercel.app',
  version: 9,
  expires: 1796835568212,
  digest: 'fa7e40416899633b3ed41fd119b9d9963c809735fe3cbc6bc924a192c50fe77e',
} as const;
async function recover(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const hidden = () => ownerJson({error:'Operasi tidak tersedia.'},404);
  if (request.method !== 'POST' || url.origin !== recovery.origin ||
      request.headers.get('origin') !== recovery.origin ||
      Date.now() >= recovery.expires) return hidden();
  const token = request.headers.get('authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
  if (!token || !request.headers.get('content-type')?.startsWith('application/json')) return hidden();
  const digest = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  if (!timingSafeEqual(digest, Buffer.from(recovery.digest, 'hex'))) return hidden();
  try {
    const raw = await request.text();
    if (raw.length > 512) return ownerJson({error:'Permintaan tidak valid.'},400);
    const {password} = JSON.parse(raw);
    if (typeof password !== 'string' || password.length < 20 || password.length > 128)
      return ownerJson({error:'Permintaan tidak valid.'},400);
    const entry = await ownerStore.read('lionxmumtaz');
    if (!entry || entry.version !== recovery.version) return hidden();
    const passwordSalt = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex');
    const passwordHash = await hashOwnerPassword(password,passwordSalt);
    await ownerStore.write({...entry.record,passwordSalt,passwordHash,
      attemptCount:0,attemptResetAt:0,requirePasswordChange:true,sessionVersion:crypto.randomUUID()},entry.version);
    return ownerJson({ok:true});
  } catch {
    return ownerJson({error:'Pemulihan tidak dapat diselesaikan.'},409);
  }
}
export const GET=handler;
export const POST=(request: Request) => new URL(request.url).searchParams.get('action') === 'one-time-recovery'
  ? recover(request) : handler(request);
