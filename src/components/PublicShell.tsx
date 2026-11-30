import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from './LanguageSwitcher';
import { bgStyle, textStyle, useSettings } from '../lib/settings';
import type { Lang } from '../lib/types';

export function Logo() {
  const { t } = useTranslation();
  const { design } = useSettings();
  return design.logoUrl
    ? <img src={design.logoUrl} alt={t('app.name')} style={{ height: design.logoHeight }} className="w-auto" />
    : <span className="text-lg font-bold text-brand">{t('app.name')}</span>;
}

export function Announcement() {
  const { i18n } = useTranslation();
  const { design } = useSettings();
  const a = design.announcement;
  const text = a[i18n.language as Lang] || a.uz;
  if (!text?.trim()) return null;
  return (
    <div className="mx-auto mb-5 max-w-3xl rounded-xl border border-white/60 bg-white/85 px-5 py-4 shadow-sm backdrop-blur"
         style={textStyle(a)}>
      <p className="whitespace-pre-line">{text}</p>
    </div>
  );
}

/** Talabalar ko'radigan sahifalar uchun umumiy qobiq: fon, logotip, til tanlagich */
export default function PublicShell({ children }: { children: ReactNode }) {
  const { design } = useSettings();
  return (
    <div className="min-h-screen" style={bgStyle(design.public)}>
      <header className="flex items-center justify-between px-4 py-3">
        <Logo />
        <LanguageSwitcher />
      </header>
      <div className="mx-auto max-w-3xl px-4 pb-16">{children}</div>
    </div>
  );
}
