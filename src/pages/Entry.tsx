import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Briefcase, GraduationCap } from 'lucide-react';
import PublicShell, { Announcement } from '../components/PublicShell';
import Register from './Register';
import LoginForm from './Login';

/** Saytning bosh sahifasi: Talaba / HR yorliqlari */
export default function Entry() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'hr' ? 'hr' : 'student';
  const go = (v: 'student' | 'hr') => setParams(v === 'hr' ? { tab: 'hr' } : {}, { replace: true });

  const tabBtn = (v: 'student' | 'hr', label: string, Icon: typeof Briefcase) => (
    <button
      type="button" onClick={() => go(v)}
      className={`relative flex flex-1 items-center justify-center gap-2 px-4 py-3 text-base font-semibold transition ${
        tab === v ? 'bg-[var(--brand)] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
    >
      <Icon size={20} /> {label}
      {tab === v && <span className="absolute -bottom-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 bg-[var(--brand)]" />}
    </button>
  );

  return (
    <PublicShell>
      <Announcement />
      <div className="card p-0">
        <div className="flex overflow-visible rounded-t-xl">
          {tabBtn('student', t('entry.student'), GraduationCap)}
          {tabBtn('hr', t('entry.hr'), Briefcase)}
        </div>
        <div className="p-5 pt-7">
          {tab === 'student' ? (
            <Register embedded />
          ) : (
            <div className="mx-auto max-w-sm">
              <h2 className="mb-4 text-center text-xl font-bold">{t('login.title')}</h2>
              <LoginForm />
            </div>
          )}
        </div>
      </div>
    </PublicShell>
  );
}
