'use strict';

/* صفحة ولي الأمر، واجب الصف بكود، لوحة الشرف */

function parentPayload() {
    var attempts = (S.stats.attempts || []).slice(-6).map(function (a) {
        return [a.label.slice(0, 28), a.correct, a.total, a.at];
    });
    var weak = weakLessons(3).map(function (w) { return shortTitle(w.title); });
    return {
        t: 'p',
        n: S.student || 'طالب',
        d: Date.now(),
        q: S.stats.asked || 0,
        c: S.stats.correct || 0,
        a: attempts,
        w: weak,
        m: S.mistakes.length
    };
}

function viewParent() {
    var code = S.params.code || S.parentCode || '';
    var payload = code ? decodeCode(code) : null;
    if (code && (!payload || payload.t !== 'p')) {
        return group('صفحة ولي الأمر', 'الكود غير صالح',
            callout('تعذر قراءة الكود', 'تأكد أن الكود أو الرابط منقول كاملًا من صفحة الطالب، ثم أعد المحاولة.') +
            '<a class="btn" href="#/parent">رجوع</a>');
    }

    if (payload) {
        var percent = pct(payload.c, payload.q);
        var attempts = payload.a || [];
        var sheet = '<div class="sheet" id="parent-sheet">' +
            '<div class="paper-head"><div><p class="paper-school">مدرسة ابن رشد — منصة أ/ شريف الدمرداش</p>' +
            '<h2 class="sheet-title">تقرير الطالب لولي الأمر</h2>' +
            '<p class="sheet-meta">' + esc(payload.n) + '، ' + esc(fmtDate(payload.d)) + '</p></div></div>' +
            facts([
                { label: 'أسئلة محلولة', value: num(payload.q) },
                { label: 'إجابات صحيحة', value: num(payload.c) },
                { label: 'النسبة', value: num(percent) + ' بالمئة' },
                { label: 'أسئلة في سجل الأخطاء', value: num(payload.m) }
            ]) +
            '<h3 class="sheet-sub">آخر المحاولات</h3>' +
            (attempts.length ? '<div class="table">' + attempts.slice().reverse().map(function (row) {
                return '<div class="table-row"><span>' + esc(row[0]) + '</span><span>' + num(row[1]) + ' من ' + num(row[2]) + '</span>' +
                    '<span>' + num(pct(row[1], row[2])) + '٪</span><span>' + esc(fmtDay(row[3])) + '</span></div>';
            }).join('') + '</div>' : '<p class="caption">لا توجد محاولات مسجلة بعد.</p>') +
            '<h3 class="sheet-sub">يحتاج مراجعة</h3>' +
            (payload.w && payload.w.length ? '<ul class="bullet">' + payload.w.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>'
                : '<p class="caption">لا توجد دروس ضعيفة مسجلة.</p>') +
            '<p class="caption">هذا التقرير لقطة في تاريخه، وليس متابعة حيّة. لطلب تقرير محدَّث اطلب من الطالب إنشاء كود جديد.</p>' +
            '<div class="sign-row"><span>توقيع المعلم: ....................</span><span>ولي الأمر: ....................</span></div></div>';

        return group('صفحة ولي الأمر', 'تقرير ' + payload.n,
            '<div class="actions"><button type="button" class="btn" data-act="print">اطبع التقرير</button><a class="btn btn-2" href="#/">الرئيسية</a></div>') + sheet;
    }

    var built = S.parentBuilt || '';
    var out = group('صفحة ولي الأمر', 'كود ولي الأمر',
        '<p>ولي الأمر يفتح صفحته على أي جهاز بكود أو رابط، ويشوف نسبة الطالب وآخر محاولاته والدروس التي تحتاج مراجعة.</p>' +
        '<p class="caption">الطالب ينشئ الكود من جهازه بعد ما يحل، والكود يحمل لقطة من النتائج. لو حلّ أسئلة جديدة بعد كده، ينشئ كودًا جديدًا.</p>' +
        '<div class="actions"><button type="button" class="btn" data-act="parent-build">أنشئ كود ولي الأمري</button></div>');

    if (built) {
        out += '<div class="code-box"><p class="group-label">كود ولي الأمر</p>' +
            '<input class="code-input" id="parent-code" readonly value="' + esc(built) + '">' +
            '<div class="actions"><button type="button" class="btn btn-2 btn-sm" data-act="copy-parent">انسخ الكود</button>' +
            '<button type="button" class="btn btn-2 btn-sm" data-act="copy-parent-link">انسخ رابط صفحة ولي الأمر</button></div>' +
            '<p class="caption">أرسل الكود أو الرابط لولي الأمر على واتساب، ويفتحه من أي جهاز.</p></div>';
    }
    return out;
}

/* ---------- واجب الصف بكود ---------- */

function classCode() {
    var payload = {
        t: 'h',
        c: S.classForm.cls,
        s: S.classForm.scope,
        k: S.classForm.scope === 'lesson' ? S.classForm.slug : S.classForm.scope === 'unit' ? S.classForm.unitKey : '',
        n: S.classForm.count,
        l: S.classForm.lvl,
        d: S.classForm.due,
        m: S.classForm.mode,
        sd: S.classForm.seed
    };
    return encodeCode(payload);
}

function classFormState() {
    if (!S.classForm) {
        S.classForm = {
            cls: 'الصف', scope: 'lesson', slug: S.pickLesson || DATA.lessons[0].slug, unitKey: S.unitKey,
            count: 10, lvl: 0, mode: 'test', grade: 'g3', due: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString().slice(0, 10),
            seed: Math.floor(Math.random() * 900000) + 100000
        };
    }
    return S.classForm;
}

function viewClass() {
    var f = classFormState();
    var out = group('واجب الصف', 'الأستاذ ينشئ واجبًا بكود',
        '<p>اختر الدرس وعدد الأسئلة والمستوى، فيتولد كود. الطالب يفتحه من أي جهاز فيجد نفس الأسئلة بنفس الترتيب.</p>' +
        '<label class="field"><span>اسم الصف</span><input id="cls-name" type="text" value="' + esc(f.cls) + '" placeholder="مثال: ثالث أ"></label>' +
        '<p class="group-label">المصدر</p>' + chips([
            { value: 'lesson', label: 'درس واحد' },
            { value: 'unit', label: 'وحدة' },
            { value: 'nafs', label: 'نافس' },
            { value: 'all', label: 'كل المنهج' }
        ], f.scope, 'cls-scope'));

    if (f.scope === 'lesson') {
        var classLessons = DATA.lessons.filter(function (lesson) {
            return f.scope === 'nafs' ? lesson.track === 'nafs' : (lesson.track === 'curriculum' && lesson.grade === (f.grade || 'g3'));
        });
        if (!classLessons.length) classLessons = DATA.lessons;
        if (!classLessons.some(function (lesson) { return lesson.slug === f.slug; })) f.slug = classLessons[0].slug;
        out += gradePicker(f.grade || 'g3', 'cls-grade');
        out += '<label class="field"><span>الدرس</span>' + selectField('cls-lesson', classLessons.map(function (lesson) {
            return { value: lesson.slug, label: shortTitle(lesson.title) + ' (' + lesson.questions.length + ')' };
        }), f.slug) + '</label>';
    }
    if (f.scope === 'unit') {
        out += chips(UNITS.map(function (unit) { return { value: unit.key, label: unit.title }; }), f.unitKey, 'cls-unit');
    }
    out += '<p class="group-label">النوع</p>' + chips([
        { value: 'test', label: 'امتحان بدرجة' },
        { value: 'practice', label: 'واجب تدريبي' }
    ], f.mode, 'cls-mode') +
        '<p class="group-label">المستوى</p>' + chips([
            { value: '0', label: 'مختلط' }, { value: '1', label: 'سهل' }, { value: '2', label: 'متوسط' }, { value: '3', label: 'صعب' }
        ], String(f.lvl), 'cls-lvl') +
        '<p class="group-label">عدد الأسئلة</p>' + chips([
            { value: '10', label: '١٠' }, { value: '15', label: '١٥' }, { value: '20', label: '٢٠' }
        ], String(f.count), 'cls-count') +
        '<label class="field"><span>آخر موعد للتسليم</span><input id="cls-due" type="date" value="' + esc(f.due) + '"></label>' +
        '<div class="actions"><button type="button" class="btn" data-act="cls-create">أنشئ كود الواجب</button></div>';

    var code = classCode();
    var link = location.origin + location.pathname + '#/join/' + code;
    out += '<div class="code-box"><p class="group-label">كود الواجب</p>' +
        '<input class="code-input" id="class-code" readonly value="' + esc(code) + '">' +
        '<div class="actions">' +
        '<button type="button" class="btn btn-2 btn-sm" data-act="copy-class">انسخ الكود</button>' +
        '<button type="button" class="btn btn-2 btn-sm" data-act="copy-class-link">انسخ الرابط</button>' +
        '<button type="button" class="btn btn-2 btn-sm" data-act="cls-seed">كود بأسئلة أخرى</button></div>' +
        '<p class="caption">الرابط: ' + esc(link) + '</p>' +
        '<p class="caption">الكود يحمل الدرس والمستوى والعدد والبذرة، فكل الطلاب يرون نفس الأسئلة على أي جهاز. النتائج تُسجَّل على جهاز كل طالب، ولوحة الشرف تجمعها.</p></div>';

    var list = S.assignments || [];
    if (list.length) {
        out += group('محفوظة على هذا الجهاز', 'واجبات سابقة', rows(list.slice().reverse().map(function (a) {
            return { name: a.cls + '، ' + a.label, detail: a.count + ' أسئلة، آخر موعد ' + a.due, value: a.code.slice(0, 10) + '…' };
        })));
    }

    if (typeof CLOUD !== 'undefined' && CLOUD.token && CLOUD.user) {
        if (!CLOUD.assignments) {
            cloudApi('/assignments').then(function (data) { CLOUD.assignments = data; render(); }).catch(function () { CLOUD.assignments = { assignments: [], submissions: [] }; render(); });
        } else {
            var mineHw = CLOUD.assignments.submissions || [];
            var hwList = (CLOUD.assignments.assignments || []).filter(function (a) { return a.ownerId !== (CLOUD.user && CLOUD.user.id); });
            out += group('واجبات الأستاذ', num(hwList.length) + ' واجب',
                hwList.length ? hwList.map(function (a) {
                    var doneHw = mineHw.some(function (s) { return s.assignmentId === a.id; });
                    return '<div class="post"><p>' + esc(a.title) + '</p>' +
                        '<p class="caption">' + esc(a.cls || 'كل الصفوف') + (a.due ? '، آخر موعد ' + esc(a.due) : '') + '، ' + num(a.count) + ' أسئلة' + (doneHw ? '، سُلّم' : '') + '</p>' +
                        '<div class="actions"><a class="btn btn-sm" href="#/join/' + esc(a.code) + '">افتح الواجب</a></div></div>';
                }).join('')
                : '<p class="caption">لا توجد واجبات من الأستاذ على حسابك الآن.</p>');
        }
    }

    out += group('الطالب', 'عندي كود واجب',
        '<p>لو الأستاذ أعطاك كودًا، افتح صفحة الانضمام واكتبه.</p>' +
        '<label class="field"><span>كود الواجب</span><input id="join-code" type="text" placeholder="SF1..."></label>' +
        '<button type="button" class="btn btn-2" data-act="join-code">افتح الواجب</button>');
    return out;
}

function viewJoin() {
    var payload = S.join;
    if (!payload || payload.t !== 'h') {
        return group('واجب الصف', 'كود غير صالح',
            callout('تعذر قراءة الكود', 'تأكد أن الكود منقول كاملًا كما أعطاه الأستاذ، ثم جرّب مرة أخرى.') +
            '<a class="btn" href="#/class">رجوع</a>');
    }
    var label = payload.s === 'nafs' ? 'أسئلة نافس' : payload.s === 'all' ? 'كل المنهج'
        : payload.s === 'unit' ? (UNITS.filter(function (u) { return u.key === payload.k; })[0] || {}).title || 'وحدة'
        : shortTitle((LESSON_MAP[payload.k] || {}).title || 'درس');
    var due = payload.d ? payload.d : '';
    var overdue = due && new Date(due + 'T23:59:59') < new Date();

    return group('واجب الصف', 'واجب ' + (payload.c || 'الصف'),
        facts([
            { label: 'المحتوى', value: label },
            { label: 'عدد الأسئلة', value: num(payload.n) },
            { label: 'المستوى', value: payload.l ? levelLabel(Number(payload.l)) : 'مختلط' },
            { label: 'النوع', value: payload.m === 'practice' ? 'واجب تدريبي' : 'امتحان بدرجة' },
            { label: 'آخر موعد', value: due || 'غير محدد' }
        ]) +
        (overdue ? callout('انتهى الموعد', 'تقدر تحل الواجب للتدريب، لكن الموعد المحدد انتهى.', 'bad') : '') +
        '<div class="actions"><button type="button" class="btn" data-act="join-start">ابدأ الواجب الآن</button></div>' +
        '<p class="caption">نفس الأسئلة ونفس الترتيب لكل طالب يدخل بهذا الكود.</p>');
}

/* ---------- لوحة الشرف ---------- */

function honorSorted() {
    return (S.honor || []).slice().sort(function (a, b) {
        return pct(b.correct, b.total) - pct(a.correct, a.total) || b.correct - a.correct;
    });
}

function viewHonor() {
    var list = honorSorted();
    var out = group('لوحة الشرف', 'لوحة شرف الصف',
        '<p>نتائج الطلاب مرتبة بالنسبة. بعد أي امتحان اضغط «أضف نتيجتي للوحة الشرف» في صفحة النتيجة، أو أضف النتيجة يدويًا هنا.</p>');

    out += list.length ? '<div class="honor">' + list.map(function (row, index) {
        var medal = index === 0 ? '١' : index === 1 ? '٢' : index === 2 ? '٣' : num(index + 1);
        return '<div class="honor-row' + (index < 3 ? ' top' : '') + '"><span class="honor-rank">' + medal + '</span>' +
            '<span class="honor-name">' + esc(row.name) + (row.cls ? ' <span class="muted">، ' + esc(row.cls) + '</span>' : '') + '</span>' +
            '<span class="honor-score">' + num(row.correct) + ' من ' + num(row.total) + '، ' + num(pct(row.correct, row.total)) + '٪</span>' +
            '<button type="button" class="link" data-act="honor-del" data-i="' + index + '">حذف</button></div>';
    }).join('') + '</div>'
        : callout('اللوحة فارغة', 'أول نتيجة تُضاف تظهر هنا.');

    out += group('إضافة', 'أضف نتيجة',
        '<label class="field"><span>اسم الطالب</span><input id="honor-name" type="text" value="' + esc(S.student) + '" placeholder="اسم الطالب"></label>' +
        '<label class="field"><span>الدرجة (صحيحة من إجمالي)</span><input id="honor-score" type="text" placeholder="مثال: ٩ من ١٠"></label>' +
        '<div class="actions"><button type="button" class="btn btn-2" data-act="honor-manual">أضف</button>' +
        '<button type="button" class="btn btn-3" data-act="print">اطبع اللوحة</button></div>');

    out += group('ملاحظة', 'كيف تنتقل النتائج', '<p>اللوحة محفوظة على الجهاز الذي يضيف النتيجة. لجمع نتائج الصف على جهاز واحد، اجعل كل طالب يضيف نتيجته على جهاز الصف، أو استخدم لوحة المعلم في المرحلة الثانية بعد ربط الحسابات.</p>');
    return out;
}
