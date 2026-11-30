import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import Modal, { Msg } from './Modal';
import Field from './Field';
import PasswordInput from './PasswordInput';

export default function ChangePassword({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (p1.length < 8) { setMsg({ ok: false, text: t('login.passwordShort') }); return; }
    if (p1 !== p2) { setMsg({ ok: false, text: t('account.mismatch') }); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: p1 });
    setBusy(false);
    setMsg(error ? { ok: false, text: t('common.error') } : { ok: true, text: t('account.changed') });
    if (!error) { setP1(''); setP2(''); }
  }

  return (
    <Modal title={t('account.changePassword')} onClose={onClose}>
      <div className="space-y-3">
        <Field label={t('account.newPassword')} required><PasswordInput value={p1} onChange={setP1} /></Field>
        <Field label={t('account.repeatPassword')} required><PasswordInput value={p2} onChange={setP2} /></Field>
        <Msg msg={msg} />
        <div className="flex justify-end gap-2">
          <button className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
          <button className="btn-primary" onClick={save} disabled={busy}>{t('common.save')}</button>
        </div>
      </div>
    </Modal>
  );
}
