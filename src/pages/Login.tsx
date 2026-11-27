import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import LanguageSwitcher from '../components/LanguageSwitcher';
import Field from '../components/Field';

export default function Login() {
  const { t, i18n } = useTranslation();
  const { session } = useAuth();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);

  if (session) return <Navigate to="/admin" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (password.length < 8) { setMsg({ ok: false, text: t('login.passwordShort') }); return; }
    setBusy(true);
    if (mode === 'in') {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        const unconfirmed = /not confirmed/i.test(error.message);
        setMsg({ ok: false, text: t(unconfirmed ? 'login.notConfirmed' : 'login.invalid') });
      }
    } else {
      const { data, error } = await supabase.auth.signUp({
        email, password, options: { data: { full_name: name } },
      });
      if (error) setMsg({ ok: false, text: error.message });
      else {
        if (data.user) await supabase.from('profiles').update({ language: i18n.language }).eq('id', data.user.id);
        if (!data.session) setMsg({ ok: true, text: t('login.checkEmail') });
      }
    }
    setBusy(false);
  }

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-blue-50 to-slate-50">
      <header className="flex items-center justify-between px-4 py-3">
        <span className="text-lg font-bold text-blue-800">{t('app.name')}</span>
        <LanguageSwitcher />
      </header>
      <div className="flex flex-1 items-center justify-center px-4">
        <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
          <h1 className="text-xl font-bold">{mode === 'in' ? t('login.title') : t('login.signUp')}</h1>
          {mode === 'up' && (
            <Field label={t('login.fullName')} required>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
          )}
          <Field label={t('login.email')} required>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label={t('login.password')} required>
            <div className="relative">
              <input className="input pr-10" type={showPw ? 'text' : 'password'} value={password}
                     onChange={(e) => setPassword(e.target.value)} required />
              <button type="button" onClick={() => setShowPw(!showPw)} aria-label="password"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800">
                {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </Field>
          {msg && (
            <div className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>{msg.text}</div>
          )}
          <button className="btn-primary w-full" disabled={busy}>
            {mode === 'in' ? t('login.signIn') : t('login.signUp')}
          </button>
          <button type="button" className="w-full text-sm text-blue-700 hover:underline"
                  onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null); }}>
            {mode === 'in' ? t('login.noAccount') : t('login.haveAccount')}
          </button>
        </form>
      </div>
    </div>
  );
}
