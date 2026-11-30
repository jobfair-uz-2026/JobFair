# JOB FAIR — Nomzodlarni boshqarish tizimi

> **v2 ga yangilash:** `YANGILASH_v2.md` faylini o'qing.

React + TypeScript + Tailwind + Supabase. Interfeys 3 tilda: o'zbekcha (standart), ruscha, inglizcha.

## Ishga tushirish (bir marta)

### 1. Node.js
nodejs.org saytidan **LTS** versiyasini o'rnating. Terminalda `node -v` versiya ko'rsatsa, tayyor.

### 2. Supabase loyihasi
1. supabase.com saytida ro'yxatdan o'ting, **New project** tugmasini bosing.
2. Chap menyudagi **SQL Editor** bo'limiga `supabase/001_schema.sql` faylidagi hamma matnni qo'yib, **Run** bosing.
3. **Project Settings → API** bo'limidan `Project URL` va `anon public` kalitni nusxalang.

### 3. Kalitlarni ulash
Loyiha papkasida `.env.example` faylidan nusxa olib, nomini `.env` qiling va ikkita qiymatni kiriting:

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

### 4. O'rnatish va ishga tushirish
VS Code terminalida loyiha papkasida:

```
npm install
npm run dev
```

Brauzerda `http://localhost:5173` ni oching.

### 5. Birinchi administrator
1. `http://localhost:5173/login` sahifasida **Ro'yxatdan o'tish** orqali o'zingizga akkaunt oching.
   (Supabase tasdiqlash xati yuboradi. Sinov paytida buni o'chirib qo'yish mumkin: **Authentication → Sign In / Providers → Email → Confirm email**.)
2. Supabase **SQL Editor**da bir marta ishga tushiring (emailni o'zingiznikiga almashtiring):

```sql
update profiles set role = 'super_admin' where email = 'sizning@email.uz';
```

3. Sahifani yangilang. Endi boshqa xodimlar ro'yxatdan o'tgach, ularga rolni **Foydalanuvchilar** sahifasidan berasiz.

## Sahifalar

| Manzil | Kim uchun | Nima qiladi |
|---|---|---|
| `/` | Hamma | Bosh sahifa: Talaba (ariza) / HR (kirish) yorliqlari |
| `/register?c=KOD` | Talabalar (akkauntsiz) | QR orqali to'g'ridan-to'g'ri ariza formasi |
| `/admin/criteria` | Super admin, HR | Baholash yo'nalishlari |
| `/admin/texts` | Super admin | Saytdagi yozuvlarni tahrirlash |
| `/admin/design` | Super admin | Fon, logotip, ranglar, e'lon |
| `/admin` | Barcha xodimlar | Statistika va grafiklar |
| `/admin/candidates` | Barcha xodimlar | Qidiruv, filtr, Excelga eksport |
| `/admin/candidates/:id` | Barcha xodimlar | Profil, CV, 8 mezonli baholash, mos vakansiyalar, izohlar |
| `/admin/vacancies` | Super admin, HR | Vakansiyalar (3 tilda) |
| `/admin/campaigns` | Super admin, HR | QR kampaniyalar, QR kodni PNG qilib yuklab olish |
| `/admin/users` | Super admin | Rollarni berish |

## Rollar
- **Super admin:** hamma narsa, rollarni beradi.
- **HR menejer:** nomzodlar, baholash, vakansiyalar, QR, eksport.
- **Bo'lim vakili:** faqat o'z bo'limiga biriktirilgan nomzodlarni ko'radi va baholaydi.
- **Ro'yxatga oluvchi:** talabalarni ro'yxatga oladi va ro'yxatni ko'radi. Baho qo'ya olmaydi (bu ma'lumotlar bazasi darajasida ham bloklangan).

## Internetga joylash (Vercel)
1. Loyihani GitHub'ga yuklang, vercel.com'da **Import** qiling.
2. **Environment Variables** bo'limiga `.env` dagi ikkita qiymatni qo'shing.
3. SPA marshrutlari ishlashi uchun `vercel.json` allaqachon qo'shilgan.
4. Supabase **Authentication → URL Configuration → Site URL** maydoniga Vercel manzilingizni yozing.
5. QR kodlarni Vercel manzili orqali yarating: QR havola sayt qaysi manzilda ochilgan bo'lsa, o'shani oladi.

## Yangi tarjima qo'shish
Barcha matnlar `src/i18n/uz.json`, `ru.json`, `en.json` fayllarida. Kalitlar uchala faylda bir xil bo'lishi shart.
