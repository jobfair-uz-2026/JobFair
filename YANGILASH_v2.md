# JOB FAIR v2: yangilash yo'riqnomasi

Uchta ish qilinadi: fayllarni almashtirish, Supabase'da bitta SQL va Vercel'ga bitta kalit. Taxminan 15 daqiqa.

## 1. Fayllarni almashtirish

1. `jobfair_v2.zip` ni o'ng tugma → **Extract All** bilan chiqaring.
2. Ichidagi `jobfair` papkasining **barcha** fayllarini nusxalab, kompyuteringizdagi `D:\111. Loixalarim o'chirilmasin\jobfair` ga qo'ying.
   "Fayllar mavjud" deb so'rasa: **Replace the files in the destination** (Заменить).
   `.env` va `node_modules` ga tegilmaydi.
3. VS Code terminalida (ixtiyoriy, kompyuterda sinash uchun):
   ```
   npm.cmd install
   ```

## 2. Supabase: ma'lumotlar bazasini yangilash

1. Supabase → **SQL Editor** → **+** (yangi oyna).
2. `supabase/002_v2.sql` faylidagi hamma matnni qo'yib, **Run** bosing.
3. "Success" chiqishi kerak. Bu SQL faqat **bir marta** ishga tushiriladi.

Eski baholar yangi tuzilmaga avtomatik ko'chadi, hech narsa yo'qolmaydi.

## 3. Vercel: maxfiy kalitni qo'shish

Foydalanuvchi qo'shish, parol berish va o'chirish shu kalit bilan ishlaydi.

1. Supabase → **Project Settings → API Keys**. U yerda **secret** (`sb_secret_...`) yoki eski
   ko'rinishda **service_role** kalitini toping va nusxalang.
   ⚠️ Bu kalit hamma narsaga ruxsat beradi: uni hech kimga bermang, chatga yozmang, `.env` ga ham qo'ymang.
2. Vercel → loyihangiz → **Settings → Environment Variables**.
3. **Key:** `SUPABASE_SERVICE_ROLE_KEY`, **Value:** nusxalangan kalit → **Save**.

## 4. GitHub'ga yuklash

1. https://github.com/jobfair-uz-2026/JobFair/upload ni oching.
2. `jobfair` papkasidan quyidagilarni sudrab tashlang: `src`, `api`, `supabase` papkalari va
   `package.json`, `package-lock.json`, `vercel.json`, `README.md`, `YANGILASH_v2.md` fayllari.
   **`node_modules` va `.env` ni yuklamang.**
3. **Commit changes** bosing. Vercel 1–2 daqiqada saytni o'zi yangilaydi.
4. Kalit 3-qadamda deploy'dan keyin qo'shilgan bo'lsa: Vercel → **Deployments** → oxirgisi → **⋯ → Redeploy**.

## 5. Tekshirish

- Bosh sahifa: **Talaba / HR** yorliqlari chiqadi.
- HR yorlig'idan kiring → chapda yangi bo'limlar: **Baholash yo'nalishlari**, **Matnlarni tahrirlash**, **Dizayn**.
- **Foydalanuvchilar → Foydalanuvchi qo'shish** bilan sinov xodim yarating. "Server sozlanmagan" xabari chiqsa, 3-qadamni tekshiring.

## Eslatmalar

- `npm.cmd run dev` bilan kompyuterda ishlatganda foydalanuvchi qo'shish ishlamaydi (server qismi faqat Vercel'da ishlaydi). Qolgan hammasi ishlaydi.
- **PDF** tugmalari chop etish oynasini ochadi: printer o'rniga **"Сохранить как PDF" / "Save as PDF"** ni tanlang.
