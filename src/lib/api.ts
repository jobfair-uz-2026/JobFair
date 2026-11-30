import { supabase } from './supabase';

/** Super admin uchun server amallari (Vercel /api/admin-users) */
export async function adminUsers(body: Record<string, unknown>): Promise<{ ok?: boolean; error?: string; detail?: string }> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  try {
    const r = await fetch('/api/admin-users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? ''}` },
      body: JSON.stringify(body),
    });
    const text = await r.text();
    try { return JSON.parse(text); } catch { return { error: 'SERVER_NOT_CONFIGURED' }; }
  } catch {
    return { error: 'NETWORK' };
  }
}

/** Fayllarni bo'laklab o'chirish */
export async function removeFiles(paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await supabase.storage.from('candidate-docs').remove(paths.slice(i, i + 100));
    if (error) throw error;
  }
}

/** Rasmni siqib (eng ko'pi 1920 px, JPEG) sayt rasmlari bucket'iga yuklaydi, ochiq havolasini qaytaradi */
export async function uploadSiteImage(file: File, maxW = 1920): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, maxW / bmp.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const isPng = file.type === 'image/png';
  const blob: Blob = await new Promise((res) =>
    canvas.toBlob((b) => res(b!), isPng ? 'image/png' : 'image/jpeg', 0.82));
  const path = `${crypto.randomUUID()}.${isPng ? 'png' : 'jpg'}`;
  const { error } = await supabase.storage.from('site-assets').upload(path, blob, { contentType: blob.type });
  if (error) throw error;
  return supabase.storage.from('site-assets').getPublicUrl(path).data.publicUrl;
}
