import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import uz from './uz.json';
import ru from './ru.json';
import en from './en.json';

export const LANGS = ['uz', 'ru', 'en'] as const;
/** Asl (standart) matnlar: Super admin o'zgartirsa ham bular saqlanadi */
export const BASE = { uz, ru, en } as const;

const saved = localStorage.getItem('lang');
const initial = saved && (LANGS as readonly string[]).includes(saved) ? saved : 'uz';

i18n.use(initReactI18next).init({
  resources: {
    uz: { translation: JSON.parse(JSON.stringify(uz)) },
    ru: { translation: JSON.parse(JSON.stringify(ru)) },
    en: { translation: JSON.parse(JSON.stringify(en)) },
  },
  lng: initial,
  fallbackLng: 'uz',
  interpolation: { escapeValue: false },
});

i18n.on('languageChanged', (l) => {
  localStorage.setItem('lang', l);
  document.documentElement.lang = l;
});
document.documentElement.lang = initial;

export default i18n;
