import { useTranslation } from 'react-i18next';
import { Clock } from 'lucide-react';
import { useAuth } from '../lib/auth';
import LanguageSwitcher from '../components/LanguageSwitcher';

export default function Pending() {
  const { t } = useTranslation();
  const { refresh, signOut, profile } = useAuth();
  const blocked = profile && profile.role && !profile.is_active;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <LanguageSwitcher />
      <Clock size={48} className="text-amber-500" />
      <h1 className="text-xl font-bold">{blocked ? t('users.blockedTitle') : t('login.pendingTitle')}</h1>
      <p className="max-w-md text-slate-600">{blocked ? t('users.blockedText') : t('login.pendingText')}</p>
      <div className="flex gap-2">
        <button className="btn-primary" onClick={refresh}>{t('login.refresh')}</button>
        <button className="btn-secondary" onClick={signOut}>{t('common.logout')}</button>
      </div>
    </div>
  );
}
