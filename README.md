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

## عقد التطبيق (App contract)
- `#/manage` — شاشة الإدارة (محمية بدور المعلم، والطالب يترفض).
- `GET /api/app-config` — `{"manageRoute":"/manage","manageLabel":"إدارة المنصة","teacherRoles":["teacher"]}`.
- `GET /api/sections` — أقسام شريط التنقل (اسم، أيقونة، مسار، ترتيب، ظهور، صفوف).
- `POST /api/sections` — إنشاء قسم (اسم + أيقونة + ترتيب + صفوف + محتوى صفحة اختياري).
- `PATCH /api/sections/:id` — تعديل (اسم/أيقونة/ظهور/صفوف/ترتيب/محتوى).
- `DELETE /api/sections/:id` — حذف.
- `POST /api/sections/reorder` — `{"ids":[...]}` لإعادة الترتيب.
- كل مسارات `/sections` و`/admin` بتوكن المعلم فقط (الطالب ٤٠٣)، والنشر فوري.
- أي قسم جديد يظهر في `#nav` كرابط فيه `data-route`.

## لوحة التحكم (للمعلم)
من `#/admin` بحساب المعلم:
- **الأقسام والتبويبات**: إضافة تبويب لصفحة موجودة أو صفحة جديدة بمحتوى، تغيير الاسم، إظهار/إخفاء، ترتيب (↑ ↓)، حذف.
- **الدروس**: إضافة درس (عنوان، صف، وحدة، وصف، فيديو) ويظهر فورًا في صفحة الدروس والامتحانات لكل الصفوف.
- **الأسئلة**: إضافة سؤال (نص + إجابة صحيحة + اختيارين خاطئين على الأقل + شرح) لأي درس مضاف.
- **الطلاب**: إنشاء حساب طالب، تغيير كلمة السر، حذف الحساب مع بياناته.
- **السنتر**: مجموعات (اسم + صف + موعد + اشتراك شهري)، ضم الطلاب للمجموعات، تسجيل حضور كل حصة، تسجيل الاشتراك الشهري، كشف شهري قابل للطباعة، والطالب يشوف مجموعته وحضوره ومدفوعاته من صفحته.
- **الواجبات**: إنشاء واجب (عنوان + صف + درس + عدد أسئلة + موعد + امتحان/تدريب)، والمنصة تولّد كود واجب ولينك للنشر مع أزرار نسخ وحذف، والطالب يشوف واجبات صفه في تبويب «واجب الصف» تحت «واجبات الأستاذ».
- **المحفظة**: طلبات الشحن المعلقة تظهر للمعلم بزر «أكّد التحويل وأضف الرصيد»، والرصيد يُضاف فورًا ويتحول الطلب إلى «مؤكد».
- **الباقات**: إضافة/تعديل/حذف باقات الشحن من اللوحة (الاسم، الرصيد، السعر، المدة، المزايا)، وتظهر فورًا للطلاب في صفحة المحفظة.
- **الاقتراحات**: الطلاب يرسلون اقتراحاتهم من `#/suggest`، والمعلم يوافق أو يرفض.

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
- `POST /api/me/password` — {current, password} تغيير كلمة السر الشخصية
- `GET/POST /api/assignments` — قائمة الواجبات (المعلم: واجباته، الطالب: واجبات صفه) / إنشاء واجب (للمعلم)
- `DELETE /api/assignments/:id` — حذف واجب (للمعلم، صاحبه فقط)
- `GET /api/admin/submissions` — تسليمات واجبات المعلم بدرجاتها (للمعلم)
- `DELETE /api/admin/submission/:id` — حذف تسليم (للمعلم)
- `GET /api/admin/packages` — الباقات (للمعلم)
- `POST /api/admin/package` — إضافة باقة أو تعديلها بنفس المعرّف (للمعلم)
- `DELETE /api/admin/package/:id` — حذف باقة (للمعلم)
- `DELETE /api/admin/order/:id` — حذف طلب شحن (للمعلم)
- `POST /api/wallet/confirm` — {orderId} تأكيد تحويل شحن المحفظة وإضافة الرصيد (للمعلم)
- `POST /api/me/password` — {current, password} (تغيير كلمة السر من داخل الحساب)
- `POST /api/admin/student/reset-link` — {id} يرجع رابط استعادة جاهز يبعته المعلم للطالب
- `GET /api/me`, `POST /api/logout`
- `GET /api/progress`, `POST /api/attempt`
- `GET|POST /api/posts`, `POST /api/posts/:id/reply`
- `GET|POST /api/assignments`, `POST /api/submissions`, `GET /api/leaderboard`
- `GET /api/teacher/overview`
- `GET /api/wallet`, `POST /api/wallet/topup`, `POST /api/wallet/purchase`, `GET /api/wallet/orders`, `POST /api/wallet/confirm`, `POST /api/wallet/credit`
- `GET /api/ui`, `GET /api/content`, `GET /api/page/:id` (عام)
- `GET|POST /api/suggestions`
- `GET /api/admin/overview`, `POST /api/admin/nav`, `POST /api/admin/nav/update|move|delete`, `POST /api/admin/lesson`, `POST /api/admin/lesson/delete`, `POST /api/admin/question`, `POST /api/admin/question/delete`, `POST /api/admin/student`, `POST /api/admin/student/password`, `POST /api/admin/student/delete`, `POST /api/admin/suggestion`
- `GET /api/me/center` (بيانات مجموعة الطالب وحضوره ومدفوعاته)
- `GET /api/admin/statement?month=YYYY-MM` (كشف الشهر)
- `GET /api/health`

كل المسارات المحمية تستخدم `Authorization: Bearer <token>`.

<!-- auto-deploy check 2026-12-11T02:23 -->

<!-- auto-deploy check 2 2026-12-11T02:26 -->
