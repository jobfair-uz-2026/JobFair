import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { removeFiles } from '../lib/api';
import { allFiles, STATUSES, type Candidate } from '../lib/types';
import Modal, { Msg } from './Modal';

type Row = Pick<Candidate, 'id' | 'cv_path' | 'certificate_paths'>;

/** Eski nomzodlarning CV va sertifikatlarini ommaviy o'chirish (faqat Super admin) */
export default function Cleanup({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState('rejected');
  const [months, setMonths] = useState(3);
  const [preview, setPreview] = useState<{ rows: Row[]; paths: string[]; bytes: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function check() {
    setMsg(null); setBusy(true);
    const before = new Date();
    before.setMonth(before.getMonth() - months);
    let q = supabase.from('candidates').select('id, cv_path, certificate_paths').lt('created_at', before.toISOString());
    if (status) q = q.eq('status', status);
    const { data } = await q;
    const rows = ((data as Row[]) ?? []).filter((r) => allFiles(r).length);
    const paths = rows.flatMap(allFiles);
    const { data: size } = paths.length ? await supabase.rpc('storage_size_of', { paths }) : { data: 0 };
    setPreview({ rows, paths, bytes: Number(size ?? 0) });
    setBusy(false);
  }

  async function run() {
    if (!preview || !preview.paths.length) return;
    if (!confirm(t('storage.confirm', { n: preview.paths.length }))) return;
    setBusy(true);
    try {
      await removeFiles(preview.paths);
      const ids = preview.rows.map((r) => r.id);
      for (let i = 0; i < ids.length; i += 100) {
        await supabase.from('candidates').update({ cv_path: null, certificate_paths: [] }).in('id', ids.slice(i, i + 100));
      }
      setMsg({ ok: true, text: t('storage.done', { n: preview.paths.length }) });
      setPreview(null);
      onDone();
    } catch {
      setMsg({ ok: false, text: t('common.error') });
    }
    setBusy(false);
  }

  return (
    <Modal title={t('storage.cleanup')} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">{t('storage.cleanupHint')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className="label">{t('candidates.status')}</span>
            <select className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPreview(null); }}>
              <option value="">{t('common.all')}</option>
              {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
            </select></label>
          <label><span className="label">{t('storage.olderThan')}</span>
            <select className="input" value={months} onChange={(e) => { setMonths(Number(e.target.value)); setPreview(null); }}>
              {[1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>{t('storage.months', { n: m })}</option>)}
            </select></label>
        </div>
        {preview && (
          <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
            {t('storage.preview', { c: preview.rows.length, f: preview.paths.length, mb: (preview.bytes / 1024 / 1024).toFixed(1) })}
          </div>
        )}
        <Msg msg={msg} />
        <div className="flex justify-end gap-2">
          <button className="btn-secondary" onClick={check} disabled={busy}>{t('storage.check')}</button>
          <button className="btn-danger" onClick={run} disabled={busy || !preview?.paths.length}>{t('storage.delete')}</button>
        </div>
      </div>
    </Modal>
  );
}
