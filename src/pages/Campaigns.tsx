import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QRCodeCanvas } from 'qrcode.react';
import { Copy, Download, FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { useSettings } from '../lib/settings';
import type { Campaign } from '../lib/types';
import Modal from '../components/Modal';

const linkFor = (code: string) => `${window.location.origin}/register?c=${encodeURIComponent(code)}`;

function QrCard({ c, count, onEdit, onToggle, onDelete }: {
  c: Campaign; count: number; onEdit: () => void; onToggle: () => void; onDelete: () => void;
}) {
  const { t, i18n } = useTranslation();
  const wrap = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  function download() {
    const canvas = wrap.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `QR_${c.code}.png`;
    a.click();
  }

  return (
    <div className={`card flex flex-col items-center text-center ${c.is_active ? '' : 'opacity-60'}`}>
      <div className="flex w-full justify-between">
        <button onClick={onToggle}
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${c.is_active ? 'bg-green-100 text-green-800' : 'bg-slate-200 text-slate-600'}`}>
          {c.is_active ? t('common.active') : t('campaigns.closed')}
        </button>
        <div className="flex gap-2">
          <button className="text-slate-600 hover:text-slate-900" title={t('common.edit')} onClick={onEdit}><Pencil size={16} /></button>
          <button className="text-red-600 hover:text-red-800" title={t('common.delete')} onClick={onDelete}><Trash2 size={16} /></button>
        </div>
      </div>
      <div ref={wrap} className="mt-2 rounded-lg bg-white p-2">
        <QRCodeCanvas value={linkFor(c.code)} size={512} marginSize={2} level="M" style={{ width: 180, height: 180 }} />
      </div>
      <div className="mt-3 font-semibold">{c.name}</div>
      <div className="font-mono text-xs text-slate-500">{c.code}</div>
      {c.university && <div className="text-sm text-slate-600">{c.university}</div>}
      {c.event_date && <div className="text-xs text-slate-500">{new Date(c.event_date).toLocaleDateString(i18n.language)}</div>}
      <div className="mt-2 text-sm">{t('campaigns.registrations')}: <b>{count}</b></div>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button className="btn-secondary px-3 py-1.5" onClick={download}><Download size={14} /> {t('campaigns.downloadQr')}</button>
        <button className="btn-secondary px-3 py-1.5" onClick={async () => {
          await navigator.clipboard.writeText(linkFor(c.code)); setCopied(true); setTimeout(() => setCopied(false), 1500);
        }}><Copy size={14} /> {copied ? t('campaigns.copied') : t('campaigns.copy')}</button>
      </div>
    </div>
  );
}

const EMPTY = { code: '', name: '', university: '', event_date: '' };

export default function Campaigns() {
  const { t } = useTranslation();
  const { profile, can } = useAuth();
  const { saved, reload } = useSettings();
  const [cvBusy, setCvBusy] = useState(false);
  const [rows, setRows] = useState<Campaign[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState<Campaign | 'new' | null>(null);
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState('');

  async function load() {
    const [c, cand] = await Promise.all([
      supabase.from('qr_campaigns').select('*').order('created_at', { ascending: false }),
      supabase.from('candidates').select('campaign_id'),
    ]);
    setRows((c.data as Campaign[]) ?? []);
    const m: Record<string, number> = {};
    ((cand.data as { campaign_id: string | null }[]) ?? []).forEach((x) => {
      if (x.campaign_id) m[x.campaign_id] = (m[x.campaign_id] ?? 0) + 1;
    });
    setCounts(m);
  }
  useEffect(() => { load(); }, []);

  function open(c: Campaign | 'new') {
    setErr('');
    setF(c === 'new' ? EMPTY : { code: c.code, name: c.name, university: c.university ?? '', event_date: c.event_date ?? '' });
    setEditing(c);
  }

  async function save() {
    setErr('');
    if (!f.name.trim()) { setErr(t('register.errors.required')); return; }
    const base = { name: f.name.trim(), university: f.university.trim() || null, event_date: f.event_date || null };
    let error;
    if (editing === 'new') {
      const code = f.code.trim().toUpperCase();
      if (!/^[A-Z0-9-]{2,40}$/.test(code)) { setErr(t('campaigns.codeHint')); return; }
      ({ error } = await supabase.from('qr_campaigns').insert({ ...base, code, created_by: profile!.id }));
      if (error && /duplicate|unique/i.test(error.message)) { setErr(t('campaigns.codeTaken')); return; }
    } else if (editing) {
      ({ error } = await supabase.from('qr_campaigns').update(base).eq('id', editing.id));
    }
    if (error) { setErr(t('common.error')); return; }
    setEditing(null); load();
  }

  async function toggleCv() {
    setCvBusy(true);
    const { error } = await supabase.from('app_settings')
      .update({ data: { ...saved, cvEnabled: !saved.cvEnabled }, updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) alert(t('common.error'));
    await reload();
    setCvBusy(false);
  }

  async function toggle(c: Campaign) {
    await supabase.from('qr_campaigns').update({ is_active: !c.is_active }).eq('id', c.id);
    load();
  }

  async function remove(c: Campaign) {
    if (!confirm(t('campaigns.confirmDelete', { name: c.name, n: counts[c.id] ?? 0 }))) return;
    const { error } = await supabase.from('qr_campaigns').delete().eq('id', c.id);
    if (error) alert(t('common.error'));
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('campaigns.title')}</h1>
        <button className="btn-primary" onClick={() => open('new')}><Plus size={16} /> {t('campaigns.add')}</button>
      </div>
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <FileText size={20} className="text-slate-500" />
          <div>
            <div className="font-medium">{t('campaigns.cvTitle')}</div>
            <div className="text-xs text-slate-500">{saved.cvEnabled ? t('campaigns.cvOnHint') : t('campaigns.cvOffHint')}</div>
          </div>
        </div>
        {can('super_admin') ? (
          <button type="button" role="switch" aria-checked={saved.cvEnabled} onClick={toggleCv} disabled={cvBusy}
                  className="flex items-center gap-3 disabled:opacity-50">
            <span className={`text-sm font-semibold ${saved.cvEnabled ? 'text-green-700' : 'text-slate-500'}`}>
              {saved.cvEnabled ? t('campaigns.cvOn') : t('campaigns.cvOff')}
            </span>
            <span className={`relative h-7 w-12 rounded-full transition ${saved.cvEnabled ? 'bg-green-600' : 'bg-slate-300'}`}>
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${saved.cvEnabled ? 'left-6' : 'left-1'}`} />
            </span>
          </button>
        ) : (
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${saved.cvEnabled ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}>
            {saved.cvEnabled ? t('campaigns.cvOn') : t('campaigns.cvOff')}
          </span>
        )}
      </div>
      {editing && (
        <Modal title={editing === 'new' ? t('campaigns.add') : t('common.edit')} onClose={() => setEditing(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className="label">{t('campaigns.code')} *</span>
              <input className="input font-mono uppercase" value={f.code} disabled={editing !== 'new'}
                     onChange={(e) => setF({ ...f, code: e.target.value })} />
              <span className="mt-1 block text-xs text-slate-500">{editing === 'new' ? t('campaigns.codeHint') : t('campaigns.codeLocked')}</span>
            </label>
            <label><span className="label">{t('campaigns.name')} *</span>
              <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            <label><span className="label">{t('campaigns.university')}</span>
              <input className="input" value={f.university} onChange={(e) => setF({ ...f, university: e.target.value })} /></label>
            <label><span className="label">{t('campaigns.date')}</span>
              <input className="input" type="date" value={f.event_date} onChange={(e) => setF({ ...f, event_date: e.target.value })} /></label>
            {err && <p className="text-sm text-red-600 sm:col-span-2">{err}</p>}
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button className="btn-secondary" onClick={() => setEditing(null)}>{t('common.cancel')}</button>
              <button className="btn-primary" onClick={save}>{t('common.save')}</button>
            </div>
          </div>
        </Modal>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((c) => (
          <QrCard key={c.id} c={c} count={counts[c.id] ?? 0}
                  onEdit={() => open(c)} onToggle={() => toggle(c)} onDelete={() => remove(c)} />
        ))}
      </div>
      {!rows.length && <p className="text-sm text-slate-500">{t('common.noData')}</p>}
    </div>
  );
}
