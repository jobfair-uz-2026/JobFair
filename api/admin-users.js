// Vercel server funksiyasi: foydalanuvchi yaratish, parol berish, o'chirish.
// Maxfiy kalit (SUPABASE_SERVICE_ROLE_KEY) faqat shu yerda, serverda ishlatiladi.
import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ROLES = ['super_admin', 'hr_manager', 'dept_rep', 'registration_officer'];

function send(res, status, body) {
  res.status(status).setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'METHOD' });
  if (!url || !serviceKey) return send(res, 500, { error: 'SERVER_NOT_CONFIGURED' });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // So'rov yuborgan odam haqiqatan faol Super admin ekanini tekshirish
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return send(res, 401, { error: 'UNAUTHORIZED' });
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  if (whoErr || !who?.user) return send(res, 401, { error: 'UNAUTHORIZED' });
  const { data: me } = await admin.from('profiles').select('role, is_active').eq('id', who.user.id).single();
  if (!me || me.role !== 'super_admin' || !me.is_active) return send(res, 403, { error: 'FORBIDDEN' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const { action } = body;

  try {
    if (action === 'create') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const fullName = String(body.full_name || '').trim();
      const role = body.role;
      if (!email || !fullName) return send(res, 400, { error: 'REQUIRED' });
      if (password.length < 8) return send(res, 400, { error: 'PASSWORD_SHORT' });
      if (!ROLES.includes(role)) return send(res, 400, { error: 'ROLE' });
      if (role === 'dept_rep' && !body.department_id) return send(res, 400, { error: 'DEPT_REQUIRED' });

      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { full_name: fullName },
      });
      if (error) {
        const exists = /already|registered|exists/i.test(error.message);
        return send(res, 400, { error: exists ? 'EMAIL_EXISTS' : 'CREATE_FAILED', detail: error.message });
      }
      // Profil trigger orqali yaratiladi; rol va bo'limni beramiz
      const { error: pErr } = await admin.from('profiles').update({
        full_name: fullName, email, role,
        department_id: role === 'dept_rep' ? body.department_id : null, is_active: true,
      }).eq('id', data.user.id);
      if (pErr) return send(res, 500, { error: 'PROFILE_FAILED', detail: pErr.message });
      return send(res, 200, { ok: true, id: data.user.id });
    }

    if (action === 'set_password') {
      const password = String(body.password || '');
      if (!body.id) return send(res, 400, { error: 'REQUIRED' });
      if (password.length < 8) return send(res, 400, { error: 'PASSWORD_SHORT' });
      const { error } = await admin.auth.admin.updateUserById(body.id, { password });
      if (error) return send(res, 400, { error: 'UPDATE_FAILED', detail: error.message });
      return send(res, 200, { ok: true });
    }

    if (action === 'delete') {
      if (!body.id) return send(res, 400, { error: 'REQUIRED' });
      if (body.id === who.user.id) return send(res, 400, { error: 'SELF_LOCKOUT' });
      const { error } = await admin.auth.admin.deleteUser(body.id);
      if (error) return send(res, 400, { error: 'DELETE_FAILED', detail: error.message });
      return send(res, 200, { ok: true });
    }

    return send(res, 400, { error: 'ACTION' });
  } catch (e) {
    return send(res, 500, { error: 'SERVER_ERROR', detail: String(e?.message || e) });
  }
}
