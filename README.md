# منصة أ/ شريف الدمرداش — نسخة السيرفر

سيرفر Node.js واحد (بدون أي إطار عمل) يخدم نفس واجهة المنصة، ويضيف: حسابات طلاب ومعلمين، مزامنة التقدم بين الأجهزة، لوحة معلم، مجتمع صف مشترك، ومحفظة وباقات.

## التشغيل
```
npm install
node server.js        # http://localhost:3000
```
- بدون `DATABASE_URL` يخزّن في `data/store.json` (للتجربة المحلية).
- مع `DATABASE_URL` (Postgres) يخزّن في جدول `kv` (جاهز لـ Render).

## متغيرات البيئة
- `PORT` — المنفذ (Render يضبطه تلقائيًا).
- `DATABASE_URL` — رابط Postgres.
- `TEACHER_CODE` — كود إنشاء حساب معلم (الافتراضي `SHERIF-TEACHER`، غيّره قبل النشر).
- `PUBLIC_URL` — رابط المنصة الكامل (اختياري، يُستخدم في روابط الاستعادة لو السيرفر خلف بروكسي).
- `RESEND_API_KEY` — مفتاح Resend لإرسال رسائل استعادة كلمة السر.
- `BREVO_API_KEY` — بديل: مفتاح Brevo (لو موجود يُستخدم لو مفيش Resend).
- `MAIL_FROM` — المُرسل، مثال: `منصة أ/ شريف الدمرداش <hmdysnh@gmail.com>`. بدون مفتاح بريد، الطلب يُسجَّل في لوحة المعلم مع الرابط ليُرسله الأستاذ بنفسه.

## استعادة كلمة السر
- الطالب يكتب إيميله في «حسابي ← نسيت كلمة السر؟» فيوصله رابط صالح ٣٠ دقيقة ولمرة واحدة.
- الرابط: `/#/reset?token=...`، وفيه يكتب كلمة السر الجديدة مرتين، وتُلغى كل الجلسات القديمة.
- الإيميل اختياري في التسجيل، ويُضاف أو يُغيَّر من صفحة «حسابي».
- لو مفيش خدمة بريد متصلة، تظهر الطلبات في لوحة المعلم بجانب الرابط لإرساله يدويًا.
- حد الإرسال: ٤ طلبات لكل إيميل في الساعة، والرد واحد سواء الإيميل مسجل أو لا.

## النشر على Render (مجاني)
1. ارفع هذا المجلد إلى مستودع GitHub عام.
2. في Render: New ← Blueprint، واختر المستودع. ملف `render.yaml` ينشئ خدمة ويب + قاعدة Postgres مجانية.
3. بعد النشر: الرابط `https://<name>.onrender.com`.
4. أنشئ حساب المعلم من `#/account` ← «حساب معلم» وبالكود.

## واجهات API
- `POST /api/auth/register` — {name, username, password, email?, role, teacherCode, cls}
- `POST /api/auth/login` — {username, password} (يقبل الإيميل مكان اسم المستخدم)
- `POST /api/auth/forgot` — {email}
- `POST /api/auth/reset` — {token, password}
- `POST /api/me/email` — {email} (تسجيل الدخول مطلوب)
- `GET /api/me`, `POST /api/logout`
- `GET /api/progress`, `POST /api/attempt`
- `GET|POST /api/posts`, `POST /api/posts/:id/reply`
- `GET|POST /api/assignments`, `POST /api/submissions`, `GET /api/leaderboard`
- `GET /api/teacher/overview`
- `GET /api/wallet`, `POST /api/wallet/topup`, `POST /api/wallet/purchase`, `GET /api/wallet/orders`, `POST /api/wallet/confirm`, `POST /api/wallet/credit`
- `GET /api/health`

كل المسارات المحمية تستخدم `Authorization: Bearer <token>`.
