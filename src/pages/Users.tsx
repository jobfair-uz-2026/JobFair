import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { adminUsers } from '../lib/api';
import { ml, ROLES, type Department, type Profile, type Role } from '../lib/types';
import Modal, { Msg } from '../components/Modal';
import PasswordInput from '../components/PasswordInput';

type Form = { full_name: string; email: string; password: string; role: Role; department_id: string; is_active: boolean };
const EMPTY: Form = { full_name: '', email: '', password: '', role: 'hr_manager', department_id: '', is_active: true };

export default function UsersPage() {
  const { t, i18n } = useTranslation();
  const { profile: me } = useAuth();
  const [rows, setRows] = useState<Profile[]>([]);
  const [deps, setDeps] = useState<Department[]>([]);
  const [mode, setMode] = useState<{ kind: 'new' | 'edit' | 'password'; p?: Profile } | null>(null);
  const [f, setF] = useState<Form>(EMPTY);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const [p, d] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at'),
      supabase.from('departments').select('*'),
    ]);
    setRows((p.data as Profile[]) ?? []);
    setDeps((d.data as Department[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  const errText = (code?: string) => t(`users.errors.${code ?? 'generic'}`, { defaultValue: t('common.error') });

  function open(kind: 'new' | 'edit' | 'password', p?: Profile) {
    setMsg(null);
    setF(p ? { full_name: p.full_name, email: p.email ?? '', password: '', role: p.role ?? 'hr_manager',
      department_id: p.department_id ?? '', is_active: p.is_active } : EMPTY);
    setMode({ kind, p });
  }

  async function submit() {
    if (!mode) return;
    setMsg(null);
    if (f.role === 'dept_rep' && !f.department_id && mode.kind !== 'password') { setMsg({ ok: false, text: t('users.deptRequired') }); return; }
    setBusy(true);
    let err: string | undefined;
    if (mode.kind === 'new') {
      const r = await adminUsers({ action: 'create', ...f, department_id: f.department_id || null });
      err = r.ok ? undefined : r.error ?? 'generic';
    } else if (mode.kind === 'password') {
      const r = await adminUsers({ action: 'set_password', id: mode.p!.id, password: f.password });
      err = r.ok ? undefined : r.error ?? 'generic';
    } else {
      const { error } = await supabase.rpc('admin_update_profile', {
        target: mode.p!.id, p_full_name: f.full_name, p_role: f.role, p_dept: f.department_id || null, p_active: f.is_active,
      });
      err = error ? (/SELF_LOCKOUT/.test(error.message) ? 'SELF_LOCKOUT' : 'generic') : undefined;
    }
    setBusy(false);
    if (err) { setMsg({ ok: false, text: errText(err) }); return; }
    setMode(null);
    load();
  }

  async function toggleActive(p: Profile) {
    const { error } = await supabase.rpc('admin_update_profile', {
      target: p.id, p_full_name: p.full_name, p_role: p.role, p_dept: p.department_id, p_active: !p.is_active,
    });
    if (error) alert(errText(/SELF_LOCKOUT/.test(error.message) ? 'SELF_LOCKOUT' : 'generic'));
    load();
  }

  async function remove(p: Profile) {
    if (!confirm(t('users.confirmDelete', { name: p.full_name || p.email }))) return;
    const r = await adminUsers({ action: 'delete', id: p.id });
    if (!r.ok) alert(errText(r.error));
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('users.title')}</h1>
        <button className="btn-primary" onClick={() => open('new')}><Plus size={16} /> {t('users.add')}</button>
      </div>
      <p className="text-sm text-slate-600">{t('users.hint2')}</p>
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              <th className="th">{t('users.name')}</th>
              <th className="th">{t('users.email')}</th>
              <th className="th">{t('users.role')}</th>
              <th className="th">{t('users.department')}</th>
              <th className="th">{t('users.status')}</th>
              <th className="th">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-slate-100">
                <td className="td">{p.full_name || '—'}{p.id === me?.id && <span className="ml-1 text-xs text-slate-400">({t('users.you')})</span>}</td>
                <td className="td">{p.email}</td>
                <td className="td">{t(`roles.${p.role ?? 'none'}`)}</td>
                <td className="td">{p.role === 'dept_rep' ? ml(deps.find((d) => d.id === p.department_id)?.name, i18n.language) || '—' : '—'}</td>
                <td className="td">
                  <button onClick={() => toggleActive(p)} disabled={p.id === me?.id}
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${p.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'}`}>
                    {p.is_active ? t('users.active') : t('users.blocked')}
                  </button>
                </td>
                <td className="td">
                  <div className="flex gap-3">
                    <button className="text-slate-600 hover:text-slate-900" title={t('common.edit')} onClick={() => open('edit', p)}><Pencil size={16} /></button>
                    <button className="text-slate-600 hover:text-slate-900" title={t('users.setPassword')} onClick={() => open('password', p)}><KeyRound size={16} /></button>
                    {p.id !== me?.id && <button className="text-red-600 hover:text-red-800" title={t('common.delete')} onClick={() => remove(p)}><Trash2 size={16} /></button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {mode && (
        <Modal title={mode.kind === 'new' ? t('users.add') : mode.kind === 'password' ? `${t('users.setPassword')}: ${mode.p?.email}` : t('common.edit')}
               onClose={() => setMode(null)}>
          <div className="space-y-3">
            {mode.kind !== 'password' && (
              <>
                <label className="block"><span className="label">{t('users.name')} *</span>
                  <input className="input" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></label>
                {mode.kind === 'new' && (
                  <label className="block"><span className="label">{t('users.emailLogin')} *</span>
                    <input className="input" type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
                )}
                <label className="block"><span className="label">{t('users.role')} *</span>
                  <select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
                    {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
                  </select></label>
                {f.role === 'dept_rep' && (
                  <label className="block"><span className="label">{t('users.department')} *</span>
                    <select className="input" value={f.department_id} onChange={(e) => setF({ ...f, department_id: e.target.value })}>
                      <option value="">—</option>
                      {deps.map((d) => <option key={d.id} value={d.id}>{ml(d.name, i18n.language)}</option>)}
                    </select></label>
                )}
                {mode.kind === 'edit' && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} />
                    {t('users.active')}</label>
                )}
              </>
            )}
            {mode.kind !== 'edit' && (
              <label className="block"><span className="label">{mode.kind === 'new' ? t('login.password') : t('account.newPassword')} *</span>
                <PasswordInput value={f.password} onChange={(v) => setF({ ...f, password: v })} />
                <span className="mt-1 block text-xs text-slate-500">{t('users.passwordHint')}</span></label>
            )}
            <Msg msg={msg} />
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setMode(null)}>{t('common.cancel')}</button>
              <button className="btn-primary" onClick={submit} disabled={busy}>{t('common.save')}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
