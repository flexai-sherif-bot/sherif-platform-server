'use strict';

/* طبقة السيرفر: حسابات، مزامنة، لوحة معلم، محفظة، مجتمع مشترك */

var CLOUD = {
    token: localStorage.getItem('sf.token') || '',
    user: null,
    posts: [],
    wallet: null,
    teacher: null,
    error: '',
    notice: '',
    mode: 'login',
    loading: false,
    lastSync: 0
};

function cloudApi(path, options) {
    var opts = options || {};
    var headers = { 'Content-Type': 'application/json' };
    if (CLOUD.token) headers.Authorization = 'Bearer ' + CLOUD.token;
    return fetch('/api' + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
            if (!response.ok) throw new Error(data.error || 'تعذر تنفيذ الطلب');
            return data;
        });
    });
}

function cloudSetUser(token, user) {
    CLOUD.token = token || '';
    CLOUD.user = user || null;
    if (token) localStorage.setItem('sf.token', token);
    else localStorage.removeItem('sf.token');
}

function cloudBoot() {
    if (!CLOUD.token) { render(); return; }
    cloudApi('/me').then(function (data) {
        CLOUD.user = data.user;
        if (CLOUD.user && CLOUD.user.name && !S.student) { S.student = CLOUD.user.name; save('sf.student', S.student); }
        return cloudPull();
    }).then(function () { render(); }).catch(function () {
        cloudSetUser('', null);
        render();
    });
}

function cloudPull() {
    if (!CLOUD.token) return Promise.resolve();
    return cloudApi('/progress').then(function (data) {
        CLOUD.lastSync = Date.now();
        var attempts = data.attempts.map(function (a) {
            return { at: a.at, label: a.label, mode: a.mode === 'practice' ? 'واجب' : 'امتحان', total: a.total, correct: a.correct, kind: a.kind };
        });
        S.stats.attempts = attempts;
        S.stats.asked = data.stats.asked;
        S.stats.correct = data.stats.correct;
        save('sf.stats', S.stats);
        return data;
    });
}

function cloudPushAttempt(exam) {
    if (!CLOUD.token || !exam) return;
    var items = exam.items.map(function (item, index) {
        return { qid: item.qid, ok: exam.answers[index] === item.correct, q: item.q, slug: item.slug, cat: item.cat, lvl: item.lvl };
    });
    var correct = exam.answers.reduce(function (sum, answer, index) { return sum + (answer === exam.items[index].correct ? 1 : 0); }, 0);
    cloudApi('/attempt', { method: 'POST', body: {
        label: exam.label, mode: exam.mode, kind: exam.kind, total: exam.items.length, correct: correct, items: items
    } }).then(function () {
        if (exam.kind === 'class') {
            return cloudApi('/submissions', { method: 'POST', body: {
                assignmentId: exam.classId || '', title: exam.label, correct: correct, total: exam.items.length
            } });
        }
    }).then(function () { CLOUD.notice = 'تم رفع نتيجتك إلى حسابك.'; })
        .catch(function (error) { CLOUD.notice = 'تعذر رفع النتيجة: ' + error.message; })
        .then(function () { render(); });
}

/* ربط صفحة النتيجة بالسيرفر */
(function patchFinish() {
    var original = window.finishExam;
    window.finishExam = function () {
        var exam = S.exam;
        var snapshot = exam ? { items: exam.items, answers: exam.answers.slice(), mode: exam.mode, kind: exam.kind, label: exam.label } : null;
        original.apply(null, arguments);
        if (snapshot) cloudPushAttempt(snapshot);
    };
})();

function cloudNav() {
    var nav = document.getElementById('nav');
    if (!nav || nav.getAttribute('data-cloud') === 'on') return;
    nav.setAttribute('data-cloud', 'on');
    nav.insertAdjacentHTML('beforeend',
        '<a href="#/account" data-route="/account">حسابي</a>' +
        '<a href="#/wallet" data-route="/wallet">المحفظة</a>' +
        (CLOUD.user && CLOUD.user.role === 'teacher' ? '<a href="#/teacher" data-route="/teacher">لوحة المعلم</a>' : ''));
}

/* ---------- صفحة الحساب ---------- */

function viewAccount() {
    if (CLOUD.user && CLOUD.user.role === 'student' && !CLOUD.center) {
        cloudApi('/me/center').then(function (data) { CLOUD.center = data; render(); }).catch(function () { CLOUD.center = { group: null, payments: [], sessions: [] }; render(); });
    }
    if (CLOUD.user) {
        var u = CLOUD.user;
        var centerCard = '';
        if (u.role === 'student' && CLOUD.center) {
            var c = CLOUD.center;
            centerCard = group('السنتر', c.group ? c.group.name : 'غير مسجل في مجموعة',
                (c.group ? facts([
                    { label: 'المجموعة', value: c.group.name },
                    { label: 'الموعد', value: c.group.schedule || 'غير محدد' },
                    { label: 'الاشتراك الشهري', value: num(c.group.fee) + ' ر.س' },
                    { label: 'آخر حصة', value: (c.sessions && c.sessions.length) ? (c.sessions[0].present ? 'حاضر ' + c.sessions[0].date : 'غائب ' + c.sessions[0].date) : 'لم تُسجل بعد' }
                ]) : '<p class="caption">المجموعة تُحدد من الأستاذ. لو لسه ما ضافك، كلّم الأستاذ.</p>') +
                ((c.payments && c.payments.length) ? rows(c.payments.map(function (pay) {
                    return { name: 'اشتراك ' + pay.month, detail: pay.note || '', value: num(pay.amount) + ' ر.س' };
                })) : '<p class="caption">لا توجد مدفوعات مسجلة.</p>'));
        }
        return centerCard + group('حسابي', u.name,
            facts([
                { label: 'نوع الحساب', value: u.role === 'teacher' ? 'معلم' : 'طالب' },
                { label: 'اسم المستخدم', value: u.username },
                { label: 'الإيميل', value: u.email || 'غير مضاف' },
                { label: 'الصف', value: u.cls || 'غير محدد' },
                { label: 'الرصيد', value: num(u.credits || 0) + ' نقطة' },
                { label: 'آخر مزامنة', value: CLOUD.lastSync ? fmtDate(CLOUD.lastSync) : 'لم تتم بعد' }
            ]) +
            '<div class="actions">' +
            '<button type="button" class="btn btn-2 btn-sm" data-act="cloud-pull">اسحب تقدمي من السيرفر</button>' +
            '<button type="button" class="btn btn-2 btn-sm" data-act="cloud-push-local">ارفع نتائج هذا الجهاز</button>' +
            '<button type="button" class="btn btn-3 btn-sm" data-act="cloud-logout">تسجيل الخروج</button></div>' +
            '<label class="field"><span>تغيير كلمة السر: كلمة السر الحالية</span><input id="acc-cur" type="password"></label>' +
            '<label class="field"><span>كلمة السر الجديدة</span><input id="acc-new" type="password"></label>' +
            '<div class="actions"><button type="button" class="btn btn-2 btn-sm" data-act="cloud-change-pass">غيّر كلمة السر</button></div>' +
            '<div class="actions" style="align-items:flex-end"><label class="field" style="flex:1"><span>إضافة أو تغيير الإيميل (لاستعادة كلمة السر)</span>' +
            '<input id="acc-email" type="email" dir="ltr" value="' + esc(u.email || '') + '" placeholder="name@example.com"></label>' +
            '<button type="button" class="btn btn-2 btn-sm" data-act="cloud-set-email">حفظ الإيميل</button></div>' +
            (CLOUD.notice ? callout('ملاحظة', esc(CLOUD.notice)) : '') +
            '<p class="caption">تقدمك الآن محفوظ على السيرفر، ويظهر على أي جهاز تسجّل الدخول منه بنفس الحساب.</p>');
    }

    var isTeacher = CLOUD.mode === 'teacher';
    var form = '<label class="field"><span>الاسم</span><input id="acc-name" type="text" placeholder="الاسم الكامل"></label>' +
        '<label class="field"><span>اسم المستخدم</span><input id="acc-user" type="text" placeholder="حروف إنجليزية أو أرقام" dir="ltr"></label>' +
        '<label class="field"><span>كلمة المرور</span><input id="acc-pass" type="password" placeholder="٦ أحرف على الأقل"></label>' +
        '<label class="field"><span>الإيميل (اختياري، لاستعادة كلمة السر)</span><input id="acc-email" type="email" dir="ltr" placeholder="name@example.com"></label>' +
        '<label class="field"><span>الصف (للطلاب)</span><input id="acc-cls" type="text" placeholder="مثال: ثالث أ"></label>' +
        (isTeacher ? '<label class="field"><span>كود المعلم</span><input id="acc-teacher" type="text" placeholder="كود الأستاذ"></label>' : '');

    var login = group('حسابي', 'تسجيل الدخول',
        '<p>سجّل الدخول لتُحفظ نتائجك على السيرفر وتظهر على أي جهاز، ولتظهر لك لوحة الصف والمجتمع والمحفظة.</p>' +
        '<label class="field"><span>اسم المستخدم</span><input id="acc-user" type="text" dir="ltr"></label>' +
        '<label class="field"><span>كلمة المرور</span><input id="acc-pass" type="password"></label>' +
        '<div class="actions"><button type="button" class="btn" data-act="cloud-login">دخول</button>' +
        '<button type="button" class="btn btn-2" data-act="cloud-mode" data-value="register">حساب جديد</button>' +
        '<button type="button" class="btn btn-3" data-act="cloud-mode" data-value="forgot">نسيت كلمة السر؟</button></div>' +
        (CLOUD.error ? callout('تعذر الدخول', esc(CLOUD.error), 'bad') : '') +
        (CLOUD.notice ? callout('ملاحظة', esc(CLOUD.notice)) : ''));

    var register = group('حساب جديد', CLOUD.mode === 'register' ? 'إنشاء حساب' : 'حساب جديد',
        '<p>الحساب يحفظ تقدمك على السيرفر، ويعرض نتيجتك للأستاذ في لوحة الصف.</p>' + form +
        '<div class="actions"><button type="button" class="btn" data-act="cloud-register">أنشئ الحساب</button>' +
        '<button type="button" class="btn btn-2" data-act="cloud-mode" data-value="login">عندي حساب</button>' +
        '<button type="button" class="btn btn-3" data-act="cloud-mode" data-value="teacher">حساب معلم</button></div>' +
        (CLOUD.error ? callout('تعذر إنشاء الحساب', esc(CLOUD.error), 'bad') : ''));

    var forgot = group('استعادة كلمة السر', 'نسيت كلمة السر',
        '<p>اكتب الإيميل المسجل في حسابك، ويوصلك عليه رابط تغيّر منه كلمة السر بنفسك. الرابط صالح ٣٠ دقيقة ولمرة واحدة.</p>' +
        '<label class="field"><span>الإيميل</span><input id="acc-email" type="email" dir="ltr" placeholder="name@example.com"></label>' +
        '<div class="actions"><button type="button" class="btn" data-act="cloud-forgot">أرسل رابط الاستعادة</button>' +
        '<button type="button" class="btn btn-3" data-act="cloud-mode" data-value="login">رجوع لتسجيل الدخول</button></div>' +
        (CLOUD.error ? callout('ملاحظة', esc(CLOUD.error), 'bad') : '') +
        (CLOUD.notice ? callout('تم', esc(CLOUD.notice)) : ''));

    if (CLOUD.mode === 'forgot') return forgot;
    return CLOUD.mode === 'register' || CLOUD.mode === 'teacher' ? register : login;
}

/* ---------- لوحة المعلم ---------- */

function viewTeacher() {
    if (!CLOUD.user) return group('لوحة المعلم', 'تسجيل الدخول', '<p>سجّل الدخول بحساب معلم لعرض اللوحة.</p><a class="btn" href="#/account">اذهب إلى حسابي</a>');
    if (CLOUD.user.role !== 'teacher') return group('لوحة المعلم', 'هذه الصفحة للمعلم', '<p>حسابك حساب طالب، ولوحة المعلم تظهر لحساب الأستاذ فقط.</p>');
    if (!CLOUD.teacher) {
        cloudApi('/teacher/overview').then(function (data) { CLOUD.teacher = data; render(); }).catch(function (error) { CLOUD.error = error.message; render(); });
        return group('لوحة المعلم', 'جارٍ التحميل', '<p>يتم تحميل بيانات الطلاب…</p>');
    }
    var t = CLOUD.teacher;
    var out = group('لوحة المعلم', 'نظرة عامة', facts([
        { label: 'الطلاب', value: num(t.totals.students) },
        { label: 'المحاولات', value: num(t.totals.attempts) },
        { label: 'الأسئلة المحلولة', value: num(t.totals.questions) },
        { label: 'متوسط الدقة', value: num(t.totals.accuracy) + '٪' }
    ]) + '<div class="actions"><button type="button" class="btn btn-2 btn-sm" data-act="cloud-teacher-refresh">تحديث</button></div>');

    out += group('الطلاب', 'متابعة كل طالب', t.students.length
        ? '<div class="table"><div class="table-row"><span>الطالب</span><span>الصف</span><span>محاولات</span><span>أسئلة</span><span>الدقة</span></div>' +
            t.students.map(function (s) {
                return '<div class="table-row"><span>' + esc(s.name) + '</span><span>' + esc(s.cls || '—') + '</span>' +
                    '<span>' + num(s.attempts) + '</span><span>' + num(s.questions) + '</span><span>' + num(s.accuracy) + '٪</span></div>';
            }).join('') + '</div>'
        : '<p class="caption">لا يوجد طلاب مسجلون بعد.</p>');

    out += group('أكثر الأسئلة خطأً', 'أين يتعثر الطلاب', t.missed.length
        ? '<div class="bank">' + t.missed.map(function (m) {
            return '<div class="bank-item"><div class="bank-q"><span class="bank-cat">' + esc(m.cat || 'سؤال') + '</span>' +
                '<span class="bank-text">' + esc(m.q) + '</span><span class="lvl lvl-3">' + num(m.wrong) + ' خطأ</span></div></div>';
        }).join('') + '</div>'
        : '<p class="caption">لا توجد أخطاء مسجلة بعد.</p>');

    out += group('التسليمات', 'آخر ما وصلك', t.submissions && t.submissions.length
        ? rows(t.submissions.slice(0, 15).map(function (s) {
            return { name: s.name, detail: s.title + '، ' + fmtDay(s.at), value: num(s.correct) + ' من ' + num(s.total) };
        }))
        : '<p class="caption">لا توجد تسليمات بعد.</p>');

    out += group('المحفظة', 'طلبات الشحن', '<button type="button" class="btn btn-2 btn-sm" data-act="cloud-orders">اعرض الطلبات المعلقة</button>' +
        (CLOUD.orders ? (CLOUD.orders.length ? CLOUD.orders.map(function (o) {
            return '<div class="post"><p>' + esc(o.name) + '، ' + esc(o.title) + '</p>' +
                '<p class="caption">' + esc(o.reference) + '، ' + esc(fmtDay(o.at)) + '، ' + (o.status === 'paid' ? 'مؤكد' : 'قيد المراجعة') + '، ' + esc(o.price) + '</p>' +
                (o.status === 'paid' ? '' : '<div class="actions"><button type="button" class="btn btn-sm" data-act="cloud-order-confirm" data-value="' + esc(o.id) + '">أكّد التحويل وأضف الرصيد</button></div>') +
                '</div>';
        }).join('') : '<p class="caption">لا توجد طلبات معلقة.</p>') : ''));

    out += group('استعادة كلمة السر', 'طلبات الاستعادة', (t.resets && t.resets.length)
        ? '<p class="caption">الطلاب اللي طلبوا تغيير كلمة السر. لو الإيميل متظبط، وصلك الرابط تلقائيًا. لو لأ، ابعت الرابط أو الكود للطالب بنفسك.</p>' +
            rows(t.resets.map(function (r) {
                return { name: r.name + '، ' + r.email, detail: fmtDay(r.at) + '، ' + (r.sent ? 'أُرسل بالإيميل' : 'لم يُرسل: ' + (r.reason || 'الإيميل غير متظبط')), value: r.link || '—' };
            }))
        : '<p class="caption">لا توجد طلبات استعادة حالية.</p>' +
            '<p class="caption">حالة الإرسال: ' + (t.mail && t.mail.configured ? 'متصل عبر ' + esc(t.mail.provider) : 'غير متصل بعد (يحتاج مفتاح خدمة بريد)') + '</p>');
    return out;
}

/* ---------- المحفظة ---------- */

function viewWallet() {
    if (!CLOUD.user) return group('المحفظة', 'تسجيل الدخول', '<p>سجّل الدخول لعرض رصيدك وباقاتك.</p><a class="btn" href="#/account">اذهب إلى حسابي</a>');
    if (!CLOUD.wallet) {
        cloudApi('/wallet').then(function (data) { CLOUD.wallet = data; render(); }).catch(function (error) { CLOUD.error = error.message; render(); });
        return group('المحفظة', 'جارٍ التحميل', '<p>يتم تحميل الرصيد والباقات…</p>');
    }
    var w = CLOUD.wallet;
    var out = group('المحفظة', 'رصيدك', facts([
        { label: 'الرصيد', value: num(w.balance) + ' نقطة' },
        { label: 'الاشتراكات النشطة', value: num(w.subs.length) },
        { label: 'الطلبات', value: num(w.orders.length) }
    ]) + (w.subs.length ? rows(w.subs.map(function (s) {
        return { name: s.title, detail: 'ينتهي ' + fmtDay(s.until), value: 'نشط' };
    })) : '<p class="caption">لا يوجد اشتراك نشط.</p>'));

    out += group('الباقات', 'اختر باقة', '<div class="tiles">' + w.packages.map(function (p) {
        return '<div class="tile"><span class="tile-icon">' + num(p.credits) + '</span>' +
            '<span class="tile-title">' + esc(p.title) + '</span>' +
            '<span class="tile-note">' + esc(p.price) + '، ' + num(p.days) + ' يومًا</span>' +
            '<span class="tile-note">' + esc(p.perks.join('، ')) + '</span>' +
            '<div class="actions"><button type="button" class="btn btn-sm" data-act="cloud-topup" data-value="' + esc(p.id) + '">اطلب الشحن</button>' +
            '<button type="button" class="btn btn-2 btn-sm" data-act="cloud-buy" data-value="' + esc(p.id) + '">اشترِ بالرصيد</button></div></div>';
    }).join('') + '</div>' +
        '<p class="caption">الدفع حاليًا تحويل يدوي: تطلب الباقة، تحوّل المبلغ، والأستاذ يؤكد الطلب فيضاف الرصيد. الباقات هنا لخدمات إضافية (تصحيح وتقارير ومتابعة)، والدروس والتدريب في المنصة مجانية.</p>');

    if (w.orders.length) {
        out += group('طلباتي', 'سجل الطلبات', rows(w.orders.slice().reverse().map(function (o) {
            return { name: o.title, detail: o.reference + '، ' + fmtDay(o.at), value: o.status === 'paid' ? 'مؤكد' : 'قيد المراجعة' };
        })));
    }
    return out;
}

/* ---------- المجتمع المشترك ---------- */

function viewCloudCommunity() {
    if (!CLOUD.user) {
        return group('المجتمع', 'لوحة الصف المشتركة', '<p>سجّل الدخول لتشارك في مجتمع صفك: أسئلة ومناقشات يراها الأستاذ والزملاء.</p><a class="btn" href="#/account">تسجيل الدخول</a>') +
            group('على هذا الجهاز', 'ملاحظاتك', S.board.length ? rows(S.board.map(function (p) { return { name: p.text, detail: fmtDate(p.at) }; })) : '<p class="caption">لا توجد ملاحظات.</p>');
    }
    if (!CLOUD.postsLoaded) {
        cloudApi('/posts').then(function (data) { CLOUD.posts = data.posts; CLOUD.postsLoaded = true; render(); }).catch(function (error) { CLOUD.error = error.message; render(); });
        return group('المجتمع', 'جارٍ التحميل', '<p>يتم تحميل مشاركات الصف…</p>');
    }
    var out = group('المجتمع', 'لوحة صف ' + (CLOUD.user.cls || 'المدرسة'),
        '<p>اسأل، وأجب زملاءك، والأستاذ يرى المشاركات كلها.</p>' +
        '<label class="field"><span>سؤالك أو ملاحظتك</span><input id="cloud-post" type="text" placeholder="اكتب هنا"></label>' +
        '<button type="button" class="btn" data-act="cloud-post-add">انشر</button>' +
        (CLOUD.notice ? callout('ملاحظة', esc(CLOUD.notice)) : ''));

    out += CLOUD.posts.length ? CLOUD.posts.map(function (post) {
        return '<div class="post"><p>' + esc(post.text) + '</p>' +
            '<p class="caption">' + esc(post.name) + '، ' + esc(fmtDate(post.at)) + '</p>' +
            (post.replies || []).map(function (reply) {
                return '<div class="example" style="margin-top:8px"><p class="caption">' + esc(reply.name) + '</p><p>' + esc(reply.text) + '</p></div>';
            }).join('') +
            '<div class="actions"><label class="field" style="flex:1"><span>رد</span><input id="reply-' + esc(post.id) + '" type="text" placeholder="اكتب ردًا"></label>' +
            '<button type="button" class="btn btn-2 btn-sm" data-act="cloud-reply" data-value="' + esc(post.id) + '">أرسل الرد</button>' +
            (CLOUD.user && (CLOUD.user.role === 'teacher' || post.userId === CLOUD.user.id) ? '<button type="button" class="btn btn-3 btn-sm" data-act="cloud-post-del" data-value="' + esc(post.id) + '">حذف المنشور</button>' : '') +
            '</div>' +
            (CLOUD.user && CLOUD.user.role === 'teacher' && (post.replies || []).length ? '<div class="actions">' + post.replies.map(function (reply) {
                return '<button type="button" class="btn btn-3 btn-sm" data-act="cloud-reply-del" data-value="' + esc(post.id + '|' + reply.id) + '">حذف رد ' + esc(reply.name) + '</button>';
            }).join('') + '</div>' : '') +
            '</div>';
    }).join('') : callout('لا مشاركات بعد', 'كن أول من يسأل.');
    return out;
}

/* ---------- الأحداث ---------- */

document.addEventListener('click', function (event) {
    var target = event.target.closest('[data-act]');
    if (!target) return;
    var act = target.getAttribute('data-act');
    var value = target.getAttribute('data-value');
    if (!act || act.indexOf('cloud-') !== 0) return;

    if (act === 'cloud-mode') { CLOUD.mode = value === 'register' ? 'register' : value === 'teacher' ? 'teacher' : value === 'forgot' ? 'forgot' : 'login'; CLOUD.error = ''; CLOUD.notice = ''; CLOUD.resetDone = false; render(); return; }

    if (act === 'cloud-login' || act === 'cloud-register') {
        var username = (document.getElementById('acc-user') || {}).value || '';
        var password = (document.getElementById('acc-pass') || {}).value || '';
        var body = { username: username.trim(), password: password };
        var path = '/auth/login';
        if (act === 'cloud-register') {
            path = '/auth/register';
            body.name = ((document.getElementById('acc-name') || {}).value || '').trim();
            body.cls = ((document.getElementById('acc-cls') || {}).value || '').trim();
            body.email = ((document.getElementById('acc-email') || {}).value || '').trim();
            body.role = CLOUD.mode === 'teacher' ? 'teacher' : 'student';
            body.teacherCode = ((document.getElementById('acc-teacher') || {}).value || '').trim();
        }
        target.textContent = 'جارٍ…';
        cloudApi(path, { method: 'POST', body: body }).then(function (data) {
            cloudSetUser(data.token, data.user);
            if (!S.student && data.user.name) { S.student = data.user.name; save('sf.student', S.student); }
            CLOUD.error = ''; CLOUD.notice = 'تم تسجيل الدخول.';
            return cloudPull();
        }).then(function () { render(); }).catch(function (error) { CLOUD.error = error.message; render(); });
        return;
    }

    if (act === 'cloud-change-pass') {
        var cur = (document.getElementById('acc-cur') || {}).value || '';
        var nxt = (document.getElementById('acc-new') || {}).value || '';
        CLOUD.notice = '';
        if (nxt.length < 6) { CLOUD.notice = 'كلمة السر الجديدة أقل من ٦ أحرف'; render(); return; }
        cloudApi('/me/password', { method: 'POST', body: { current: cur, password: nxt } }).then(function () {
            CLOUD.notice = 'تم تغيير كلمة السر.';
            render();
        }).catch(function (error) { CLOUD.notice = 'تعذر: ' + error.message; render(); });
        return;
    }
    if (act === 'cloud-forgot') {
        var mailTo = ((document.getElementById('acc-email') || {}).value || '').trim();
        CLOUD.error = ''; CLOUD.notice = '';
        if (!mailTo) { CLOUD.error = 'اكتب الإيميل أولًا'; render(); return; }
        target.textContent = 'جارٍ الإرسال…';
        cloudApi('/auth/forgot', { method: 'POST', body: { email: mailTo } }).then(function () {
            CLOUD.notice = 'لو الإيميل مسجل عندنا، وصلك رابط تغيير كلمة السر. راجع الوارد والسبام.';
            render();
        }).catch(function (error) { CLOUD.error = error.message; render(); });
        return;
    }
    if (act === 'cloud-reset') {
        var pass1 = (document.getElementById('acc-pass') || {}).value || '';
        var pass2 = (document.getElementById('acc-pass2') || {}).value || '';
        CLOUD.error = '';
        if (pass1.length < 6) { CLOUD.error = 'كلمة السر أقل من ٦ أحرف'; render(); return; }
        if (pass1 !== pass2) { CLOUD.error = 'كلمتا السر غير متطابقتين'; render(); return; }
        target.textContent = 'جارٍ الحفظ…';
        cloudApi('/auth/reset', { method: 'POST', body: { token: value, password: pass1 } }).then(function (data) {
            CLOUD.resetDone = true; CLOUD.mode = 'login'; CLOUD.notice = 'تم تغيير كلمة السر للحساب ' + data.username + '. سجّل الدخول بالكلمة الجديدة.';
            render();
        }).catch(function (error) { CLOUD.error = error.message; render(); });
        return;
    }
    if (act === 'cloud-set-email') {
        var savedMail = ((document.getElementById('acc-email') || {}).value || '').trim();
        cloudApi('/me/email', { method: 'POST', body: { email: savedMail } }).then(function (data) {
            CLOUD.user = data.user; CLOUD.notice = 'تم حفظ الإيميل: ' + data.user.email; render();
        }).catch(function (error) { CLOUD.notice = 'تعذر الحفظ: ' + error.message; render(); });
        return;
    }
    if (act === 'cloud-logout') { cloudSetUser('', null); CLOUD.teacher = null; CLOUD.wallet = null; CLOUD.postsLoaded = false; CLOUD.notice = ''; CLOUD.mode = 'login'; CLOUD.resetDone = false; render(); return; }
    if (act === 'cloud-pull') { cloudPull().then(function () { CLOUD.notice = 'تم سحب تقدمك من السيرفر.'; render(); }); return; }
    if (act === 'cloud-push-local') {
        var pending = (S.stats.attempts || []).slice(-20);
        Promise.all(pending.map(function (a) {
            return cloudApi('/attempt', { method: 'POST', body: { label: a.label, mode: a.mode === 'واجب' ? 'practice' : 'test', kind: a.kind || 'exam', total: a.total, correct: a.correct, items: [] } });
        })).then(function () { CLOUD.notice = 'تم رفع ' + num(pending.length) + ' محاولة.'; return cloudPull(); }).then(function () { render(); })
            .catch(function (error) { CLOUD.notice = error.message; render(); });
        return;
    }
    if (act === 'cloud-teacher-refresh') { CLOUD.teacher = null; CLOUD.orders = null; render(); return; }
    if (act === 'cloud-orders') {
        cloudApi('/wallet/orders').then(function (data) { CLOUD.orders = data.orders; render(); }).catch(function (error) { CLOUD.notice = error.message; render(); });
        return;
    }
    if (act === 'cloud-order-confirm') {
        cloudApi('/wallet/confirm', { method: 'POST', body: { orderId: value } }).then(function (data) {
            CLOUD.orders = null; CLOUD.teacher = null; CLOUD.notice = 'تم تأكيد الطلب وإضافة الرصيد.';
            render();
        }).catch(function (error) { CLOUD.notice = 'تعذر التأكيد: ' + error.message; render(); });
        return;
    }
    if (act === 'cloud-topup') {
        cloudApi('/wallet/topup', { method: 'POST', body: { packageId: value } }).then(function (data) {
            CLOUD.notice = 'تم إنشاء الطلب ' + data.order.reference + '. ' + data.instructions;
            CLOUD.wallet = null; render();
        }).catch(function (error) { CLOUD.notice = error.message; render(); });
        return;
    }
    if (act === 'cloud-buy') {
        cloudApi('/wallet/purchase', { method: 'POST', body: { packageId: value } }).then(function (data) {
            CLOUD.notice = 'تم تفعيل ' + data.subscription.title + '، رصيدك ' + data.balance + ' نقطة.';
            CLOUD.wallet = null; render();
        }).catch(function (error) { CLOUD.notice = error.message; render(); });
        return;
    }
    if (act === 'cloud-post-add') {
        var input = document.getElementById('cloud-post');
        var text = input && input.value ? input.value.trim() : '';
        if (text.length < 3) return;
        cloudApi('/posts', { method: 'POST', body: { text: text } }).then(function () { CLOUD.postsLoaded = false; render(); })
            .catch(function (error) { CLOUD.notice = error.message; render(); });
        return;
    }
    if (act === 'cloud-post-del') {
        cloudApi('/posts/' + value + '/delete', { method: 'POST' }).then(function () { CLOUD.postsLoaded = false; render(); })
            .catch(function (error) { CLOUD.notice = error.message; render(); });
        return;
    }
    if (act === 'cloud-reply-del') {
        var parts = value.split('|');
        cloudApi('/posts/' + parts[0] + '/reply/' + parts[1] + '/delete', { method: 'POST' }).then(function () { CLOUD.postsLoaded = false; render(); })
            .catch(function (error) { CLOUD.notice = error.message; render(); });
        return;
    }
    if (act === 'cloud-reply') {
        var box = document.getElementById('reply-' + value);
        var reply = box && box.value ? box.value.trim() : '';
        if (reply.length < 2) return;
        cloudApi('/posts/' + value + '/reply', { method: 'POST', body: { text: reply } }).then(function () { CLOUD.postsLoaded = false; render(); })
            .catch(function (error) { CLOUD.notice = error.message; render(); });
        return;
    }
});

/* ---------- استعادة كلمة السر ---------- */

function viewReset() {
    var token = (S.params && S.params.token) || (S.routeQuery && S.routeQuery.token) || '';
    if (!token) {
        return group('استعادة كلمة السر', 'الرابط غير صالح',
            '<p>الرابط ناقص أو غير صحيح. اطلب رابطًا جديدًا من صفحة الحساب.</p><a class="btn" href="#/account">اطلب رابطًا جديدًا</a>');
    }
    if (CLOUD.resetDone) {
        return group('استعادة كلمة السر', 'تم تغيير كلمة السر',
            '<p>كلمة السر اتغيرت بنجاح. سجّل الدخول بالكلمة الجديدة.</p><a class="btn" href="#/account">تسجيل الدخول</a>');
    }
    return group('استعادة كلمة السر', 'اختر كلمة سر جديدة',
        '<p>اكتب كلمة السر الجديدة مرتين (٦ أحرف على الأقل).</p>' +
        '<label class="field"><span>كلمة السر الجديدة</span><input id="acc-pass" type="password"></label>' +
        '<label class="field"><span>تأكيد كلمة السر</span><input id="acc-pass2" type="password"></label>' +
        '<div class="actions"><button type="button" class="btn" data-act="cloud-reset" data-value="' + esc(token) + '">احفظ كلمة السر</button>' +
        '<a class="btn btn-3" href="#/account">إلغاء</a></div>' +
        (CLOUD.error ? callout('تعذر الحفظ', esc(CLOUD.error), 'bad') : ''));
}

/* تسجيل المسارات */
ROUTES['/reset'] = viewReset;
ROUTES['/account'] = viewAccount;
ROUTES['/wallet'] = viewWallet;
ROUTES['/teacher'] = viewTeacher;
ROUTES['/community'] = viewCloudCommunity;

var originalRender = window.render;
window.render = function () {
    originalRender.apply(null, arguments);
    cloudNav();
    var tools = document.querySelector('.tools');
    if (tools && !document.getElementById('cloud-status')) {
        var span = document.createElement('span');
        span.id = 'cloud-status';
        span.className = 'tool';
        span.textContent = CLOUD.user ? CLOUD.user.name : 'دخول';
        span.style.cursor = 'pointer';
        span.addEventListener('click', function () { go('/account'); });
        tools.appendChild(span);
    } else if (document.getElementById('cloud-status')) {
        document.getElementById('cloud-status').textContent = CLOUD.user ? CLOUD.user.name : 'دخول';
    }
};

setTimeout(cloudBoot, 400);
