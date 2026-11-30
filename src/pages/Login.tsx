import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import Field from '../components/Field';
import PasswordInput from '../components/PasswordInput';
import { Msg } from '../components/Modal';

/** Xodimlar uchun kirish formasi (HR yorlig'i). Akkauntlarni Super admin yaratadi. */
export default function LoginForm() {
  const { t } = useTranslation();
  const { session, profile } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (session) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-slate-700">{profile?.full_name || profile?.email}</p>
        <Link to="/admin" className="btn-primary w-full">{t('entry.goToPanel')}</Link>
      </div>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (!error) { nav('/admin'); return; }
    {
      const unconfirmed = /not confirmed/i.test(error.message);
      setMsg({ ok: false, text: t(unconfirmed ? 'login.notConfirmed' : 'login.invalid') });
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={t('login.email')} required>
        <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </Field>
      <Field label={t('login.password')} required>
        <PasswordInput value={password} onChange={setPassword} autoComplete="current-password" />
      </Field>
      <Msg msg={msg} />
      <button className="btn-primary w-full" disabled={busy}>{t('login.signIn')}</button>
      <p className="text-center text-xs text-slate-500">{t('entry.noAccountHint')}</p>
    </form>
  );
}
