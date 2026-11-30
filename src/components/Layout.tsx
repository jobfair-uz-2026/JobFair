import { NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Briefcase, KeyRound, LayoutDashboard, ListChecks, LogOut, Palette, QrCode, Type, UserPlus, Users, UsersRound,
} from 'lucide-react';
import { useState } from 'react';
import LanguageSwitcher from './LanguageSwitcher';
import ChangePassword from './ChangePassword';
import { Logo } from './PublicShell';
import { useAuth } from '../lib/auth';
import { bgStyle, useSettings } from '../lib/settings';
import type { Role } from '../lib/types';

const NAV: { to: string; key: string; icon: typeof Users; roles?: Role[]; external?: boolean }[] = [
  { to: '/admin', key: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/admin/candidates', key: 'nav.candidates', icon: UsersRound },
  { to: '/admin/vacancies', key: 'nav.vacancies', icon: Briefcase, roles: ['super_admin', 'hr_manager'] },
  { to: '/admin/campaigns', key: 'nav.campaigns', icon: QrCode, roles: ['super_admin', 'hr_manager'] },
  { to: '/admin/criteria', key: 'nav.criteria', icon: ListChecks, roles: ['super_admin', 'hr_manager'] },
  { to: '/admin/users', key: 'nav.users', icon: Users, roles: ['super_admin'] },
  { to: '/admin/texts', key: 'nav.texts', icon: Type, roles: ['super_admin'] },
  { to: '/admin/design', key: 'nav.design', icon: Palette, roles: ['super_admin'] },
  { to: '/register', key: 'nav.register', icon: UserPlus, roles: ['super_admin', 'hr_manager', 'registration_officer'], external: true },
];

export default function Layout() {
  const { t } = useTranslation();
  const { profile, signOut, can } = useAuth();
  const { design } = useSettings();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState(false);

  const items = NAV.filter((n) => !n.roles || can(...n.roles));

  return (
    <div className="min-h-screen" style={bgStyle(design.admin)}>
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-3">
          <button className="btn-secondary px-2 py-1 md:hidden" onClick={() => setOpen(!open)}>☰</button>
          <div>
            <Logo />
            <div className="hidden text-xs text-slate-500 sm:block">{t('app.tagline')}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <div className="hidden text-right text-sm sm:block">
            <div className="font-medium">{profile?.full_name || profile?.email}</div>
            <div className="text-xs text-slate-500">{t(`roles.${profile?.role ?? 'none'}`)}</div>
          </div>
          <button className="btn-secondary px-2.5" onClick={() => setPw(true)} title={t('account.changePassword')}>
            <KeyRound size={16} />
          </button>
          <button className="btn-secondary px-2.5" onClick={signOut} title={t('common.logout')}>
            <LogOut size={16} />
          </button>
        </div>
      </header>
      <div className="flex">
        <nav className={`${open ? 'block' : 'hidden'} fixed inset-y-0 top-[61px] z-10 w-60 border-r border-slate-200 bg-white p-3 md:static md:block md:min-h-[calc(100vh-61px)]`}>
          {items.map(({ to, key, icon: Icon, external }) => external ? (
            <a key={to} href={to} target="_blank" rel="noreferrer"
               className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100">
              <Icon size={18} /> {t(key)}
            </a>
          ) : (
            <NavLink
              key={to} to={to} end={to === '/admin'} onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-blue-50 font-medium text-brand' : 'text-slate-700 hover:bg-slate-100'}`}
            >
              <Icon size={18} /> {t(key)}
            </NavLink>
          ))}
        </nav>
        <main className="min-w-0 flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
      {pw && <ChangePassword onClose={() => setPw(false)} />}
    </div>
  );
}
