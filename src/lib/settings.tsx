import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { supabase } from './supabase';
import i18n, { BASE } from '../i18n';
import { LANGS } from '../i18n';

export interface Bg { color: string; image: string | null; size: 'cover' | 'contain' | 'zoom'; zoom: number; position: string; overlay: number }
export interface TextStyle { size: 'sm' | 'md' | 'lg' | 'xl'; bold: boolean; italic: boolean; color: string; align?: 'left' | 'center' | 'right' }
export interface Design {
  primary: string;
  fontScale: 'sm' | 'md' | 'lg';
  logoUrl: string | null;
  logoHeight: number;
  public: Bg;
  admin: Bg;
  title: TextStyle;
  announcement: TextStyle & { uz: string; ru: string; en: string };
  /** Ariza formasida rezyume yuklash maydoni ko'rinadimi */
  cvEnabled: boolean;
}

export const DEFAULT_DESIGN: Design = {
  primary: '#1d4ed8',
  fontScale: 'md',
  logoUrl: null,
  logoHeight: 36,
  public: { color: '#eff6ff', image: null, size: 'cover', zoom: 100, position: 'center', overlay: 0 },
  admin: { color: '#f8fafc', image: null, size: 'cover', zoom: 100, position: 'center', overlay: 0 },
  title: { size: 'lg', bold: true, italic: false, color: '#0f172a', align: 'center' },
  announcement: { uz: '', ru: '', en: '', size: 'md', bold: false, italic: false, color: '#1e293b', align: 'center' },
  cvEnabled: true,
};

export function mergeDesign(d: Partial<Design> | null | undefined): Design {
  const x = d ?? {};
  return {
    ...DEFAULT_DESIGN, ...x,
    public: { ...DEFAULT_DESIGN.public, ...(x.public ?? {}) },
    admin: { ...DEFAULT_DESIGN.admin, ...(x.admin ?? {}) },
    title: { ...DEFAULT_DESIGN.title, ...(x.title ?? {}) },
    announcement: { ...DEFAULT_DESIGN.announcement, ...(x.announcement ?? {}) },
    cvEnabled: x.cvEnabled !== false,
  };
}

const SIZE_PX = { sm: 14, md: 16, lg: 18, xl: 22 } as const;
const TITLE_PX = { sm: 20, md: 24, lg: 30, xl: 38 } as const;
const ROOT_PX = { sm: 14, md: 16, lg: 18 } as const;

export const textStyle = (s: TextStyle, title = false): CSSProperties => ({
  fontSize: (title ? TITLE_PX : SIZE_PX)[s.size] ?? 16,
  fontWeight: s.bold ? 700 : 400,
  fontStyle: s.italic ? 'italic' : 'normal',
  color: s.color,
  textAlign: s.align ?? 'center',
});

export const bgStyle = (b: Bg): CSSProperties => ({
  backgroundColor: b.color,
  backgroundImage: b.image
    ? `linear-gradient(rgba(0,0,0,${b.overlay}), rgba(0,0,0,${b.overlay})), url("${b.image}")`
    : undefined,
  backgroundSize: b.image ? (b.size === 'zoom' ? `${b.zoom}%` : b.size) : undefined,
  backgroundPosition: b.position,
  backgroundRepeat: 'no-repeat',
  backgroundAttachment: 'fixed',
});

export function applyDesign(d: Design) {
  const root = document.documentElement;
  root.style.setProperty('--brand', d.primary);
  root.style.fontSize = `${ROOT_PX[d.fontScale] ?? 16}px`;
}

/* ---------- Matnlar (tarjimalar) ustidan yozilgan o'zgarishlar ---------- */
export interface TextRow { key: string; uz: string | null; ru: string | null; en: string | null }

function setPath(obj: Record<string, unknown>, path: string, value: string) {
  const parts = path.split('.');
  let o = obj;
  parts.slice(0, -1).forEach((p) => { o[p] = (o[p] as Record<string, unknown>) ?? {}; o = o[p] as Record<string, unknown>; });
  o[parts.at(-1)!] = value;
}

export function applyTexts(rows: TextRow[]) {
  LANGS.forEach((l) => {
    const merged = JSON.parse(JSON.stringify(BASE[l]));
    rows.forEach((r) => { const v = r[l]; if (v) setPath(merged, r.key, v); });
    i18n.addResourceBundle(l, 'translation', merged, true, true);
  });
  i18n.changeLanguage(i18n.language);
}

/* ---------- Context ---------- */
interface Ctx { design: Design; saved: Design; reload: () => Promise<void>; setPreview: (d: Design | null) => void }
const SettingsCtx = createContext<Ctx>({ design: DEFAULT_DESIGN, saved: DEFAULT_DESIGN, reload: async () => {}, setPreview: () => {} });

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<Design>(DEFAULT_DESIGN);
  const [preview, setPreview] = useState<Design | null>(null);

  async function reload() {
    const [s, t] = await Promise.all([
      supabase.from('app_settings').select('data').eq('id', 1).maybeSingle(),
      supabase.from('app_texts').select('key, uz, ru, en'),
    ]);
    const d = mergeDesign((s.data as { data: Partial<Design> } | null)?.data);
    setSaved(d);
    applyTexts((t.data as TextRow[]) ?? []);
  }

  useEffect(() => { reload(); }, []);
  const design = preview ?? saved;
  useEffect(() => { applyDesign(design); }, [design]);

  return <SettingsCtx.Provider value={{ design, saved, reload, setPreview }}>{children}</SettingsCtx.Provider>;
}

export const useSettings = () => useContext(SettingsCtx);
