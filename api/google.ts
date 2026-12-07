import { APP_ORIGIN, configuredGoogle, cookieValue, exchangeGoogleCode, flowCookie, readGoogleFlow, startGoogle, isGoogleAppOrigin, type GoogleConfig, type GoogleProfile } from '../server/googleOAuth.js';
import { GOOGLE_COOKIE, googleSessionCookie } from '../server/googleAdmin.js';
import { signGoogleRpc } from '../server/googleRpc.js';
import type { JWTVerifyGetKey } from 'jose';

const backend = 'https://raport-pondok.abumumtaz.chatgpt.site/api/google-admin';
const privateHeaders = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };
function redirect(location: string, cookies: string[] = []) {
  const headers = new Headers({ ...privateHeaders, Location: location });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers });
}
export function createGoogleHandler({ configuration, fetcher = fetch, keys }: {
  configuration: () => Partial<GoogleConfig>; fetcher?: typeof fetch; keys?: JWTVerifyGetKey;
}) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url), origin = isGoogleAppOrigin(url.origin) ? url.origin : APP_ORIGIN, action = url.pathname === '/auth/google/callback' ? 'callback' : url.searchParams.get('action');
    if (request.method !== 'GET') return Response.json({ error: 'Metode tidak tersedia.' }, { status: 405, headers: privateHeaders });
    const config = configuration(), configured = configuredGoogle(config);
    if (action === 'status') return Response.json({ configured: configured && isGoogleAppOrigin(url.origin) }, { headers: privateHeaders });
    if (action !== 'start' && action !== 'callback') return Response.json({ error: 'Operasi tidak tersedia.' }, { status: 404, headers: privateHeaders });
    if (!configured) return redirect(origin + '/?google=unavailable', [flowCookie('', 0)]);
    if (!isGoogleAppOrigin(url.origin)) return redirect(APP_ORIGIN + '/?google=restart', [flowCookie('', 0)]);
    if (action === 'start') {
      if (request.headers.get('sec-fetch-site') === 'cross-site') return redirect(origin + '/?google=restart');
      const intent = url.searchParams.get('intent');
      if (intent !== 'login' && intent !== 'register') return redirect(origin + '/?google=restart');
      const flow = await startGoogle(config, intent, origin);
      return redirect(flow.url, [flow.cookie]);
    }
    let profile: GoogleProfile, intent: 'register' | 'login';
    try {
      const flow = await readGoogleFlow(request, config, origin); intent = flow.intent;
      if (url.searchParams.has('error')) return redirect(origin + '/?google=cancelled', [flowCookie('', 0)]);
      const codes = url.searchParams.getAll('code');
      if (codes.length !== 1 || !codes[0] || codes[0].length > 4096) throw new Error('Invalid authorization code');
      profile = await exchangeGoogleCode(codes[0], flow, config, fetcher, keys, origin);
    } catch {
      return redirect(origin + '/?google=denied', [flowCookie('', 0)]);
    }
    try {
      const previousSession = cookieValue(request, GOOGLE_COOKIE), previousPinSession = cookieValue(request, 'raport_pin_session');
      const body = JSON.stringify({ intent, profile, ...(previousSession && /^[a-f0-9]{64}$/.test(previousSession) ? { previousSession } : {}),
        ...(previousPinSession && /^[a-f0-9]{64}$/.test(previousPinSession) ? { previousPinSession } : {}) });
      const time = String(Date.now()), id = crypto.randomUUID();
      const signature = await signGoogleRpc('POST', backend, time, id, body, config.proxyKey);
      const response = await fetcher(backend, { method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { 'Content-Type': 'application/json', 'x-raport-rpc-time': time, 'x-raport-rpc-id': id, 'x-raport-rpc-signature': signature } });
      const result = await response.json() as { code?: string; token?: string; ok?: boolean };
      if (!response.ok || !result.ok) return redirect(origin + '/?google=' + (result.code === 'not_registered' ? 'not_registered' : 'unavailable'), [flowCookie('', 0)]);
      if (intent === 'register') return redirect(origin + '/?google=registered', [flowCookie('', 0)]);
      if (typeof result.token !== 'string' || !/^[a-f0-9]{64}$/.test(result.token)) throw new Error('Invalid session response');
      return redirect(origin + '/', [flowCookie('', 0), googleSessionCookie(result.token), 'raport_pin_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0']);
    } catch {
      return redirect(origin + '/?google=unavailable', [flowCookie('', 0)]);
    }
  };
}

// Production routes: Google OAuth is retired; Super Admin uses username/password with a backend-resolved owner identity.
async function emailPasswordHandler(request: Request): Promise<Response> {
 const url=new URL(request.url);
 if(!isGoogleAppOrigin(url.origin))return Response.json({error:'Origin tidak diizinkan.'},{status:403,headers:privateHeaders});
 if(request.method==='GET'){
  if(url.searchParams.get('action')==='status')return Response.json({configured:false,method:'email-password'},{headers:privateHeaders});
  return Response.json({error:'Login Google dinonaktifkan. Gunakan email dan password.'},{status:410,headers:privateHeaders});
 }
 if(request.method!=='POST')return Response.json({error:'Metode tidak tersedia.'},{status:405,headers:privateHeaders});
 const requestOrigin=request.headers.get('origin');
 if(!requestOrigin||requestOrigin!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')
  return Response.json({error:'Permintaan lintas situs ditolak.'},{status:403,headers:privateHeaders});
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return Response.json({error:'Format data tidak valid.'},{status:415,headers:privateHeaders});
 const proxyKey=process.env.RAPORT_PROXY_KEY;
 if(typeof proxyKey!=='string'||proxyKey.length<32)return Response.json({error:'Layanan autentikasi belum dikonfigurasi.'},{status:503,headers:privateHeaders});
 const action=url.searchParams.get('action');if(action!=='register'&&action!=='login')return Response.json({error:'Operasi tidak tersedia.'},{status:400,headers:privateHeaders});
 let input:any;try{const raw=await request.text();if(raw.length>2048)return Response.json({error:'Permintaan terlalu besar.'},{status:413,headers:privateHeaders});input=JSON.parse(raw);}catch{return Response.json({error:'Data autentikasi tidak valid.'},{status:400,headers:privateHeaders});}
 if(typeof input.name!=='string'||typeof input.password!=='string')return Response.json({error:'Nama akun dan password wajib diisi.'},{status:400,headers:privateHeaders});
 const ownerAccounts:Record<string,string>={'lionxmumtaz':'lionxmumtaz@gmail.com','liyazsyarifuddin':'liyazsyarifuddin@gmail.com'};
 const username=input.name.trim().toLowerCase();
 const ownerEmail=ownerAccounts[username];
 if(!ownerEmail)return Response.json({error:'Nama akun ini tidak termasuk daftar pemilik yang diizinkan.'},{status:403,headers:privateHeaders});
 const previousSession=cookieValue(request,GOOGLE_COOKIE),previousPinSession=cookieValue(request,'raport_pin_session');
 const body=JSON.stringify({intent:action,username,name:username,password:input.password,
  ...(previousSession&&/^[a-f0-9]{64}$/.test(previousSession)?{previousSession}:{}),
  ...(previousPinSession&&/^[a-f0-9]{64}$/.test(previousPinSession)?{previousPinSession}:{})});
 try{
  const time=String(Date.now()),id=crypto.randomUUID(),signature=await signGoogleRpc('POST',backend,time,id,body,proxyKey);
  const response=await fetch(backend,{method:'POST',body,redirect:'error',signal:AbortSignal.timeout(12000),headers:{'Content-Type':'application/json','x-raport-rpc-time':time,'x-raport-rpc-id':id,'x-raport-rpc-signature':signature}});
  const result=await response.json() as {ok?:boolean;token?:string;error?:string;code?:string};
  if(!response.ok||!result.ok)return Response.json({error:result.error||'Autentikasi gagal.',code:result.code},{status:response.status,headers:privateHeaders});
  if(action==='register')return Response.json({ok:true,registered:true},{headers:privateHeaders});
  if(typeof result.token!=='string'||!/^[a-f0-9]{64}$/.test(result.token))return Response.json({error:'Token sesi tidak valid.'},{status:502,headers:privateHeaders});
  const out=Response.json({ok:true},{headers:privateHeaders});out.headers.append('Set-Cookie',googleSessionCookie(result.token));out.headers.append('Set-Cookie','raport_pin_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');return out;
 }catch{return Response.json({error:'Backend autentikasi tidak dapat dihubungi.'},{status:502,headers:privateHeaders});}
}
export const GET=emailPasswordHandler;
export const POST=emailPasswordHandler;
