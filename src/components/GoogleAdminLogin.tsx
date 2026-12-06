import { useState } from 'react';
import { Loader2, ShieldCheck, UserPlus, LogIn } from 'lucide-react';

type Mode = 'register' | 'login';
const messages: Record<string, string> = {
  registered: 'Akun Super Admin berhasil dibuat. Silakan masuk.',
  not_registered: 'Email belum terdaftar sebagai Super Admin.',
  unavailable: 'Layanan autentikasi belum tersedia. Coba kembali beberapa saat lagi.',
  denied: 'Email ini tidak termasuk daftar pemilik yang diizinkan.',
};
export function GoogleAdminLogin({ result }: { result: string | null }) {
  const [mode, setMode] = useState<Mode>(result === 'registered' ? 'login' : 'register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(result && messages[result] ? messages[result] : '');
  const [error, setError] = useState('');
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/google?action=' + mode, {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email: email.trim().toLowerCase(), password }),
      });
      const data = await response.json().catch(() => null) as { error?: string; ok?: boolean } | null;
      if (!response.ok || !data?.ok) throw new Error(data?.error || 'Autentikasi gagal. Periksa data lalu coba lagi.');
      if (mode === 'register') {
        setMode('login'); setPassword(''); setMessage('Pendaftaran berhasil. Silakan masuk menggunakan email dan password yang baru dibuat.'); return;
      }
      window.location.assign('/');
    } catch (err) { setError(err instanceof Error ? err.message : 'Tidak dapat menghubungi server.'); }
    finally { setBusy(false); }
  }
  return <div className="mt-6 space-y-4 text-left">
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
      <h2 className="flex items-center gap-2 font-bold text-emerald-950"><ShieldCheck size={20}/>Login khusus Super Admin</h2>
      <p className="mt-2 text-sm leading-relaxed text-emerald-900">Gunakan nama, email, dan password. Akses ini hanya untuk email pemilik yang diizinkan; akun admin dan guru dibuat oleh Super Admin di dalam aplikasi.</p>
    </div>
    <div className="grid grid-cols-2 rounded-xl bg-stone-100 p-1">
      <button type="button" onClick={() => {setMode('register');setError('');}} aria-pressed={mode==='register'} className={`rounded-lg px-3 py-2.5 text-sm font-semibold ${mode==='register'?'bg-white text-emerald-900 shadow-sm':'text-stone-600'}`}><UserPlus size={16} className="mr-1 inline"/>Daftar</button>
      <button type="button" onClick={() => {setMode('login');setError('');}} aria-pressed={mode==='login'} className={`rounded-lg px-3 py-2.5 text-sm font-semibold ${mode==='login'?'bg-white text-emerald-900 shadow-sm':'text-stone-600'}`}><LogIn size={16} className="mr-1 inline"/>Masuk</button>
    </div>
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{message}</p>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    <form onSubmit={submit} className="space-y-4">
      {mode==='register' && <label className="block text-sm font-semibold text-slate-700">Nama lengkap<input required autoComplete="name" maxLength={100} value={name} onChange={e=>setName(e.target.value)} className="mt-1.5 block w-full rounded-xl border border-slate-300 px-4 py-3 text-base" placeholder="Nama Super Admin"/></label>}
      <label className="block text-sm font-semibold text-slate-700">Email<input required type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} className="mt-1.5 block w-full rounded-xl border border-slate-300 px-4 py-3 text-base" placeholder="Email pemilik"/></label>
      <label className="block text-sm font-semibold text-slate-700">Password<input required type="password" autoComplete={mode==='register'?'new-password':'current-password'} minLength={mode==='register'?12:1} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} className="mt-1.5 block w-full rounded-xl border border-slate-300 px-4 py-3 text-base" placeholder={mode==='register'?'Minimal 12 karakter':'Password Super Admin'}/></label>
      <button disabled={busy} type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3.5 font-semibold text-white hover:bg-emerald-900 disabled:opacity-60">{busy?<Loader2 size={20} className="animate-spin"/>:<ShieldCheck size={20}/>} {busy?'Memproses…':mode==='register'?'Daftarkan Super Admin':'Masuk Super Admin'}</button>
    </form>
  </div>;
}
