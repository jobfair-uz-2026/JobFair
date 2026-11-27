import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QRCodeCanvas } from 'qrcode.react';
import { Copy, Download, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import type { Campaign } from '../lib/types';

const linkFor = (code: string) => `${window.location.origin}/register?c=${encodeURIComponent(code)}`;

function QrCard({ c, count }: { c: Campaign; count: number }) {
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
    <div className="card flex flex-col items-center text-center">
      <div ref={wrap} className="rounded-lg bg-white p-2">
        <QRCodeCanvas value={linkFor(c.code)} size={180} marginSize={2} level="M" />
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

export default function Campaigns() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const [rows, setRows] = useState<Campaign[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [show, setShow] = useState(false);
  const [f, setF] = useState({ code: '', name: '', university: '', event_date: '' });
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

  async function save() {
    setErr('');
    const code = f.code.trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,40}$/.test(code)) { setErr(t('campaigns.codeHint')); return; }
    if (!f.name.trim()) { setErr(t('register.errors.required')); return; }
    const { error } = await supabase.from('qr_campaigns').insert({
      code, name: f.name.trim(), university: f.university.trim() || null,
      event_date: f.event_date || null, created_by: profile!.id,
    });
    if (error) { setErr(t('common.error')); return; }
    setF({ code: '', name: '', university: '', event_date: '' }); setShow(false); load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('campaigns.title')}</h1>
        <button className="btn-primary" onClick={() => setShow(!show)}><Plus size={16} /> {t('campaigns.add')}</button>
      </div>
      {show && (
        <div className="card grid gap-3 sm:grid-cols-2">
          <label><span className="label">{t('campaigns.code')} *</span>
            <input className="input font-mono uppercase" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
            <span className="mt-1 block text-xs text-slate-500">{t('campaigns.codeHint')}</span>
          </label>
          <label><span className="label">{t('campaigns.name')} *</span>
            <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </label>
          <label><span className="label">{t('campaigns.university')}</span>
            <input className="input" value={f.university} onChange={(e) => setF({ ...f, university: e.target.value })} />
          </label>
          <label><span className="label">{t('campaigns.date')}</span>
            <input className="input" type="date" value={f.event_date} onChange={(e) => setF({ ...f, event_date: e.target.value })} />
          </label>
          {err && <p className="text-sm text-red-600 sm:col-span-2">{err}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <button className="btn-primary" onClick={save}>{t('common.save')}</button>
            <button className="btn-secondary" onClick={() => setShow(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((c) => <QrCard key={c.id} c={c} count={counts[c.id] ?? 0} />)}
      </div>
      {!rows.length && <p className="text-sm text-slate-500">{t('common.noData')}</p>}
    </div>
  );
}
