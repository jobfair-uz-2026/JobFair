import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { ml, type Department, type Profile, type Role } from '../lib/types';

const ROLES: Role[] = ['super_admin', 'hr_manager', 'dept_rep', 'registration_officer'];

export default function UsersPage() {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<Profile[]>([]);
  const [deps, setDeps] = useState<Department[]>([]);
  const [msg, setMsg] = useState('');

  async function load() {
    const [p, d] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at'),
      supabase.from('departments').select('*'),
    ]);
    setRows((p.data as Profile[]) ?? []);
    setDeps((d.data as Department[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  async function setRole(p: Profile, role: string, dept: string | null) {
    setMsg('');
    if (role === 'dept_rep' && !dept) {
      // Bo'lim tanlanmaguncha faqat lokal holatda saqlaymiz
      setRows((r) => r.map((x) => (x.id === p.id ? { ...x, role: 'dept_rep', department_id: null } : x)));
      setMsg(t('users.deptRequired'));
      return;
    }
    const { error } = await supabase.rpc('set_user_role', {
      target: p.id, new_role: role || null, dept: role === 'dept_rep' ? dept : null,
    });
    setMsg(error ? t('common.error') : t('common.saved'));
    load();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('users.title')}</h1>
      <p className="text-sm text-slate-600">{t('users.hint')}</p>
      {msg && <p className="text-sm text-blue-800">{msg}</p>}
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              <th className="th">{t('users.name')}</th>
              <th className="th">{t('users.email')}</th>
              <th className="th">{t('users.role')}</th>
              <th className="th">{t('users.department')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-slate-100">
                <td className="td">{p.full_name || '—'}</td>
                <td className="td">{p.email}</td>
                <td className="td">
                  <select className="input w-auto" value={p.role ?? ''}
                          onChange={(e) => setRole(p, e.target.value, p.department_id)}>
                    <option value="">{t('roles.none')}</option>
                    {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
                  </select>
                </td>
                <td className="td">
                  {p.role === 'dept_rep' ? (
                    <select className="input w-auto" value={p.department_id ?? ''}
                            onChange={(e) => setRole(p, 'dept_rep', e.target.value || null)}>
                      <option value="">—</option>
                      {deps.map((d) => <option key={d.id} value={d.id}>{ml(d.name, i18n.language)}</option>)}
                    </select>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
