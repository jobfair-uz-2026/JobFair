import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { LANGS } from '../i18n';

const FLAGS: Record<string, string> = { uz: '🇺🇿', ru: '🇷🇺', en: '🇬🇧' };

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const { profile } = useAuth();

  async function change(l: string) {
    await i18n.changeLanguage(l);
    if (profile) await supabase.from('profiles').update({ language: l }).eq('id', profile.id);
  }

  return (
    <select
      aria-label="Language"
      className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
      value={i18n.language}
      onChange={(e) => change(e.target.value)}
    >
      {LANGS.map((l) => (
        <option key={l} value={l}>{FLAGS[l]} {t(`lang.${l}`)}</option>
      ))}
    </select>
  );
}
