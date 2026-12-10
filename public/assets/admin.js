'use strict';

/* لوحة تحكم المعلم: تبويبات وأقسام، دروس وأسئلة، طلاب، اقتراحات */

var ADMIN = { data: null, error: '', notice: '', tab: 'sections', pageOpen: null, suggest: null };

var BUILTIN_ROUTES = [
    ['/', 'الرئيسية'], ['/lessons', 'الدروس'], ['/exam', 'الامتحانات'], ['/bank', 'بنك الأسئلة'],
    ['/worksheet', 'ورقة عمل'], ['/plan', 'الخطة'], ['/mistakes', 'أخطائي'], ['/class', 'واجب الصف'],
    ['/honor', 'لوحة الشرف'], ['/parent', 'ولي الأمر'], ['/report', 'التقرير'], ['/files', 'الملفات'],
    ['/stats', 'الإحصائيات'], ['/community', 'المجتمع'], ['/suggest', 'الاقتراحات']
];

function adminApi(path, body, method) {
    var headers = { 'Content-Type': 'application/json' };
    if (CLOUD.token) headers.Authorization = 'Bearer ' + CLOUD.token;
    return fetch('/api' + path, {
        method: method || (body ? 'POST' : 'GET'),
        headers: headers,
        body: body ? JSON.stringify(body) : undefined
    }).then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
            if (!response.ok) throw new Error(data.error || 'تعذر تنفيذ الطلب');
            return data;
        });
    });
}

function val(id) {
    var el = document.getElementById(id);
    return el && el.value ? el.value.trim() : '';
}

function gradeCheckboxes(prefix, selected) {
    var grades = (ADMIN.data && ADMIN.data.grades) || {};
    var chosen = selected || [];
    return '<div class="actions" style="flex-wrap:wrap">' + Object.keys(grades).map(function (code) {
        var on = chosen.length === 0 || chosen.indexOf(code) >= 0;
        return '<label class="caption" style="display:inline-flex;align-items:center;gap:6px"><input type="checkbox" data-grade="' + esc(prefix + '|' + code) + '"' + (on ? ' checked' : '') + '> ' + esc(grades[code]) + '</label>';
    }).join('') + '</div>';
}

function readGrades(prefix) {
    var boxes = document.querySelectorAll('input[data-grade^="' + prefix + '|"]');
    var picked = [];
    var total = 0;
    for (var i = 0; i < boxes.length; i += 1) {
        total += 1;
        if (boxes[i].checked) picked.push(boxes[i].getAttribute('data-grade').split('|')[1]);
    }
    return picked.length === total ? [] : picked;
}

function adminFail(error) { ADMIN.error = error.message; ADMIN.notice = ''; render(); }

function adminDone(data, message) {
    ADMIN.error = '';
    ADMIN.notice = message || '';
    if (data && data.nav) ADMIN.data = data;
    render();
}

/* ---------- الأقسام والتبويبات ---------- */

function adminSections() {
    var d = ADMIN.data;
    var out = group('أضف تبويبًا', 'تبويب جديد في شريط التنقل',
        '<p class="caption">التبويبات هي شريط التنقل اللي الطالب يشوفه فوق. تقدر تضيف تبويبًا لصفحة موجودة، أو صفحة جديدة تكتب محتواها بنفسك.</p>' +
        '<label class="field"><span>اسم التبويب</span><input id="adm-nav-label" type="text" placeholder="مثال: مواعيد الحصص"></label>' +
        '<label class="field"><span>أيقونة (اختياري)</span><input id="adm-nav-icon" type="text" placeholder="مثال: 📅" maxlength="4"></label>' +
        '<p class="caption">الصفوف اللي يظهر لها التبويب (سيب الكل محدد = يظهر لكل الصفوف):</p>' + gradeCheckboxes('new', []) +
        '<label class="field"><span>النوع</span><select id="adm-nav-kind"><option value="page">صفحة جديدة بمحتوى أكتبه</option><option value="link">رابط لصفحة موجودة في المنصة</option></select></label>' +
        '<label class="field"><span>لو اخترت «رابط»: الصفحة</span><select id="adm-nav-route">' +
            BUILTIN_ROUTES.map(function (r) { return '<option value="' + esc(r[0]) + '">' + esc(r[1]) + '</option>'; }).join('') +
        '</select></label>' +
        '<label class="field"><span>محتوى الصفحة الجديدة (لو النوع «صفحة جديدة»)</span><textarea id="adm-page-body" rows="4" placeholder="اكتب العنوان والسطور هنا. كل سطر جديد يظهر كسطر."></textarea></label>' +
        '<div class="actions"><button type="button" class="btn" data-act="admin-nav-add">أضف التبويب</button></div>');

    out += group('التبويبات الحالية', num(d.nav.length) + ' تبويب',
        '<div class="table">' +
        '<div class="table-row"><span>#</span><span>الاسم</span><span>الصفحة</span><span>الحالة</span><span>إجراءات</span></div>' +
        d.nav.map(function (item, index) {
            var id = esc(item.id);
            return '<div class="table-row"><span>' + num(index + 1) + '</span>' +
                '<span><input id="adm-label-' + id + '" type="text" value="' + esc(item.label) + '">' +
                '<input id="adm-icon-' + id + '" type="text" value="' + esc(item.icon || '') + '" maxlength="4" placeholder="أيقونة" style="width:70px;margin-top:4px"></span>' +
                '<span>' + esc(item.route) + '</span>' +
                '<span>' + (item.visible === false ? 'مخفي' : 'ظاهر') + '<br><span class="caption">' +
                ((item.grades && item.grades.length) ? num(item.grades.length) + ' صف' : 'كل الصفوف') + '</span></span>' +
                '<span class="actions">' +
                '<button type="button" class="btn btn-sm" data-act="admin-nav-save" data-value="' + id + '">حفظ</button>' +
                '<button type="button" class="btn btn-3 btn-sm" data-act="admin-nav-grades" data-value="' + id + '">الصفوف</button>' +
                '<button type="button" class="btn btn-2 btn-sm" data-act="admin-nav-toggle" data-value="' + id + '">' + (item.visible === false ? 'إظهار' : 'إخفاء') + '</button>' +
                '<button type="button" class="btn btn-3 btn-sm" data-act="admin-nav-up" data-value="' + id + '">↑</button>' +
                '<button type="button" class="btn btn-3 btn-sm" data-act="admin-nav-down" data-value="' + id + '">↓</button>' +
                (item.route.indexOf('/page/') === 0 ? '<button type="button" class="btn btn-2 btn-sm" data-act="admin-nav-page" data-value="' + esc(item.route) + '">تعديل المحتوى</button>' : '') +
                '<button type="button" class="btn btn-3 btn-sm" data-act="admin-nav-del" data-value="' + id + '">حذف</button>' +
                '</span></div>';
        }).join('') + '</div>');

    if (ADMIN.gradesFor) {
        var target = (d.nav || []).filter(function (n) { return n.id === ADMIN.gradesFor; })[0];
        if (target) {
            out += group('ظهور التبويب', esc(target.label),
                '<p class="caption">اختار الصفوف اللي يظهر لها التبويب. سيب الكل محدد = يظهر لكل الصفوف والمراحل.</p>' +
                gradeCheckboxes('row|' + target.id, target.grades || []) +
                '<div class="actions"><button type="button" class="btn" data-act="admin-nav-grades-save" data-value="' + esc(target.id) + '">احفظ</button>' +
                '<button type="button" class="btn btn-3" data-act="admin-nav-grades-close">إغلاق</button></div>');
        }
    }

    if (ADMIN.pageOpen) {
        out += group('تعديل صفحة', esc(ADMIN.pageOpen.title),
            '<label class="field"><span>عنوان الصفحة</span><input id="adm-page-title" type="text" value="' + esc(ADMIN.pageOpen.title) + '"></label>' +
            '<label class="field"><span>المحتوى</span><textarea id="adm-page-edit" rows="6">' + esc(ADMIN.pageOpen.body) + '</textarea></label>' +
            '<div class="actions"><button type="button" class="btn" data-act="admin-page-save" data-value="' + esc(ADMIN.pageOpen.route) + '">احفظ الصفحة</button>' +
            '<button type="button" class="btn btn-3" data-act="admin-page-close">إغلاق</button></div>');
    }
    return out;
}

/* ---------- الدروس والأسئلة ---------- */

function adminLessons() {
    var d = ADMIN.data;
    var gradeOptions = Object.keys(d.grades).map(function (code) {
        return '<option value="' + esc(code) + '">' + esc(d.grades[code]) + '</option>';
    }).join('');

    var out = group('درس جديد', 'أضف درسًا من الموبايل',
        '<p class="caption">اكتب عنوان الدرس واختر الصف. بعد ما تحفظ الدرس، ضيف له الأسئلة من تبويب «الأسئلة»، والدرس يظهر للطلاب تلقائيًا في صفحة الدروس والامتحانات.</p>' +
        '<label class="field"><span>عنوان الدرس</span><input id="adm-lesson-title" type="text" placeholder="مثال: الجملة الاسمية"></label>' +
        '<label class="field"><span>الصف</span><select id="adm-lesson-grade">' + gradeOptions + '</select></label>' +
        '<label class="field"><span>اسم الوحدة (اختياري)</span><input id="adm-lesson-unit" type="text" placeholder="مثال: الوحدة الثانية"></label>' +
        '<label class="field"><span>وصف قصير للدرس (اختياري)</span><textarea id="adm-lesson-intro" rows="3" placeholder="شرح مختصر يظهر في صفحة الدرس"></textarea></label>' +
        '<label class="field"><span>رابط فيديو أو كلمة بحث على يوتيوب (اختياري)</span><input id="adm-lesson-video" type="text" dir="ltr" placeholder="https://youtu.be/... أو اسم الدرس"></label>' +
        '<div class="actions"><button type="button" class="btn" data-act="admin-lesson-add">احفظ الدرس</button></div>');

    out += group('الدروس المضافة', num(d.lessons.length) + ' درس',
        d.lessons.length ? '<div class="table"><div class="table-row"><span>الدرس</span><span>الصف</span><span>أسئلة</span><span>إجراء</span></div>' +
            d.lessons.map(function (lesson) {
                return '<div class="table-row"><span>' + esc(lesson.title) + '</span><span>' + esc(lesson.gradeLabel) + '</span>' +
                    '<span>' + num(lesson.questions) + '</span>' +
                    '<span><button type="button" class="btn btn-3 btn-sm" data-act="admin-lesson-del" data-value="' + esc(lesson.id) + '">حذف</button></span></div>';
            }).join('') + '</div>'
            : '<p class="caption">لا توجد دروس مضافة بعد. الدروس الأصلية (٢٩ درسًا) موجودة زي ما هي.</p>');
    return out;
}

function adminQuestions() {
    var d = ADMIN.data;
    var lessonOptions = d.lessons.length
        ? d.lessons.map(function (lesson) { return '<option value="' + esc(lesson.id) + '">' + esc(lesson.title) + ' — ' + esc(lesson.gradeLabel) + '</option>'; }).join('')
        : '<option value="">أضف درسًا أولًا</option>';

    var out = group('سؤال جديد', 'أضف سؤالًا لدرس',
        '<p class="caption">السؤال محتاج إجابة صحيحة واختيارين خاطئين على الأقل عشان يظهر في الامتحانات وبنك الأسئلة.</p>' +
        '<label class="field"><span>الدرس</span><select id="adm-q-lesson">' + lessonOptions + '</select></label>' +
        '<label class="field"><span>نص السؤال</span><textarea id="adm-q-text" rows="2" placeholder="مثال: ما نوع الجملة: «العلمُ نورٌ»؟"></textarea></label>' +
        '<label class="field"><span>الإجابة الصحيحة</span><input id="adm-q-a" type="text"></label>' +
        '<label class="field"><span>اختيار خاطئ ١</span><input id="adm-q-w1" type="text"></label>' +
        '<label class="field"><span>اختيار خاطئ ٢</span><input id="adm-q-w2" type="text"></label>' +
        '<label class="field"><span>اختيار خاطئ ٣ (اختياري)</span><input id="adm-q-w3" type="text"></label>' +
        '<label class="field"><span>الفكرة أو التصنيف (اختياري)</span><input id="adm-q-cat" type="text" placeholder="مثال: الجملة الاسمية"></label>' +
        '<label class="field"><span>شرح الإجابة (اختياري)</span><input id="adm-q-why" type="text"></label>' +
        '<div class="actions"><button type="button" class="btn" data-act="admin-q-add">أضف السؤال</button></div>');

    if (ADMIN.editQuestion) {
        var q0 = ADMIN.editQuestion;
        out += group('تعديل سؤال', esc(q0.q),
            '<label class="field"><span>نص السؤال</span><textarea id="adm-eq-q" rows="2">' + esc(q0.q) + '</textarea></label>' +
            '<label class="field"><span>الإجابة الصحيحة</span><input id="adm-eq-a" type="text" value="' + esc(q0.a) + '"></label>' +
            '<label class="field"><span>اختيار خاطئ ١</span><input id="adm-eq-w1" type="text" value="' + esc((q0.w || [])[0] || '') + '"></label>' +
            '<label class="field"><span>اختيار خاطئ ٢</span><input id="adm-eq-w2" type="text" value="' + esc((q0.w || [])[1] || '') + '"></label>' +
            '<label class="field"><span>اختيار خاطئ ٣ (اختياري)</span><input id="adm-eq-w3" type="text" value="' + esc((q0.w || [])[2] || '') + '"></label>' +
            '<label class="field"><span>التصنيف</span><input id="adm-eq-cat" type="text" value="' + esc(q0.cat || '') + '"></label>' +
            '<label class="field"><span>الشرح</span><input id="adm-eq-why" type="text" value="' + esc(q0.why || '') + '"></label>' +
            '<div class="actions"><button type="button" class="btn" data-act="admin-eq-save" data-value="' + esc(q0.id) + '">احفظ التعديل</button>' +
            '<button type="button" class="btn btn-3" data-act="admin-eq-close">إغلاق</button></div>');
    }

    out += group('آخر الأسئلة', num(d.questions.length) + ' سؤال',
        d.questions.length ? '<div class="table"><div class="table-row"><span>السؤال</span><span>الإجابة</span><span>إجراء</span></div>' +
            d.questions.map(function (q) {
                return '<div class="table-row"><span>' + esc(q.q) + '</span><span>' + esc(q.a) + '</span>' +
                    '<span class="actions"><button type="button" class="btn btn-2 btn-sm" data-act="admin-eq-open" data-value="' + esc(q.id) + '">تعديل</button>' +
                    '<button type="button" class="btn btn-3 btn-sm" data-act="admin-q-del" data-value="' + esc(q.id) + '">حذف</button></span></div>';
            }).join('') + '</div>'
            : '<p class="caption">لا توجد أسئلة مضافة بعد.</p>');
    return out;
}

/* ---------- الطلاب ---------- */

function adminStudents() {
    var d = ADMIN.data;
    var out = group('طالب جديد', 'أضف حساب طالب',
        '<label class="field"><span>اسم الطالب</span><input id="adm-st-name" type="text"></label>' +
        '<label class="field"><span>اسم المستخدم</span><input id="adm-st-user" type="text" dir="ltr" placeholder="حروف إنجليزية أو أرقام"></label>' +
        '<label class="field"><span>كلمة المرور</span><input id="adm-st-pass" type="text" dir="ltr" placeholder="٦ أحرف على الأقل"></label>' +
        '<label class="field"><span>الصف</span><input id="adm-st-cls" type="text" placeholder="مثال: الخامس أ"></label>' +
        '<div class="actions"><button type="button" class="btn" data-act="admin-st-add">أنشئ الحساب</button></div>');

    if (ADMIN.studentId && ADMIN.student) {
        var st = ADMIN.student;
        out += group('ملف الطالب', esc(st.student.name),
            facts([
                { label: 'اسم المستخدم', value: st.student.username },
                { label: 'الإيميل', value: st.student.email || 'غير مضاف' },
                { label: 'الصف', value: st.student.cls || 'غير محدد' },
                { label: 'الرصيد', value: num(st.student.credits) + ' نقطة' },
                { label: 'المحاولات', value: num(st.stats.attempts) },
                { label: 'الأسئلة', value: num(st.stats.questions) },
                { label: 'الدقة', value: num(st.stats.accuracy) + '٪' }
            ]) +
            '<div class="actions">' +
            '<button type="button" class="btn btn-2 btn-sm" data-act="admin-st-link" data-value="' + esc(st.student.id) + '">رابط استعادة كلمة السر</button>' +
            '<button type="button" class="btn btn-3 btn-sm" data-act="admin-st-close">إغلاق الملف</button></div>' +
            (st.attempts.length ? '<div class="table"><div class="table-row"><span>المحاولة</span><span>النوع</span><span>الدرجة</span><span>التاريخ</span></div>' +
                st.attempts.slice(0, 12).map(function (a) {
                    return '<div class="table-row"><span>' + esc(a.label) + '</span><span>' + (a.mode === 'practice' ? 'واجب' : 'امتحان') + '</span>' +
                        '<span>' + num(a.correct) + ' من ' + num(a.total) + '</span><span>' + esc(fmtDay(a.at)) + '</span></div>';
                }).join('') + '</div>'
                : '<p class="caption">لا محاولات بعد.</p>') +
            (st.mistakes.length ? '<p class="caption">أكثر أخطائه:</p><div class="bank">' + st.mistakes.slice(0, 8).map(function (m) {
                return '<div class="bank-item"><div class="bank-q"><span class="bank-cat">' + esc(m.cat || 'سؤال') + '</span>' +
                    '<span class="bank-text">' + esc(m.q) + '</span><span class="lvl lvl-3">' + num(m.wrong) + ' خطأ</span></div></div>';
            }).join('') + '</div>' : '') +
            (st.submissions.length ? '<p class="caption">تسليمات واجب الصف:</p>' + rows(st.submissions.map(function (s) {
                return { name: s.title, detail: fmtDay(s.at), value: num(s.correct) + ' من ' + num(s.total) };
            })) : ''));
    }

    out += group('حسابات الطلاب', num(d.students.length) + ' طالب',
        d.students.length ? '<div class="table">' +
            '<div class="table-row"><span>الطالب</span><span>المستخدم / الإيميل</span><span>الصف</span><span>محاولات</span><span>كلمة سر جديدة</span><span>إجراء</span></div>' +
            d.students.map(function (s) {
                return '<div class="table-row"><span>' + esc(s.name) + '</span><span dir="ltr">' + esc(s.username) + (s.email ? '<br>' + esc(s.email) : '') + '</span>' +
                    '<span>' + esc(s.cls || '—') + '</span><span>' + num(s.attempts) + '</span>' +
                    '<span><input id="adm-pw-' + esc(s.id) + '" type="text" dir="ltr" placeholder="كلمة سر جديدة"></span>' +
                    '<span class="actions">' +
                    '<button type="button" class="btn btn-2 btn-sm" data-act="admin-st-pass" data-value="' + esc(s.id) + '">غيّر</button>' +
                    '<button type="button" class="btn btn-sm" data-act="admin-st-open" data-value="' + esc(s.id) + '">تفاصيل</button>' +
                    '<button type="button" class="btn btn-3 btn-sm" data-act="admin-st-link" data-value="' + esc(s.id) + '">رابط استعادة</button>' +
                    '<button type="button" class="btn btn-3 btn-sm" data-act="admin-st-del" data-value="' + esc(s.id) + '">حذف</button></span></div>';
            }).join('') + '</div>'
            : '<p class="caption">لا يوجد طلاب بعد.</p>');
    return out;
}

/* ---------- الاقتراحات ---------- */

function adminSuggestions() {
    var d = ADMIN.data;
    var statusLabel = { new: 'جديد', approved: 'مقبول', rejected: 'مرفوض' };
    return group('اقتراحات الطلاب', num(d.suggestions.length) + ' اقتراح',
        d.suggestions.length ? d.suggestions.map(function (s) {
            return '<div class="post"><p>' + esc(s.text) + '</p>' +
                '<p class="caption">' + esc(s.name) + '، ' + esc(fmtDate(s.at)) + '، ' + esc(statusLabel[s.status] || s.status) + '</p>' +
                '<div class="actions"><button type="button" class="btn btn-sm" data-act="admin-sug" data-value="' + esc(s.id) + '|approved">أوافق عليه</button>' +
                '<button type="button" class="btn btn-3 btn-sm" data-act="admin-sug" data-value="' + esc(s.id) + '|rejected">أرفضه</button></div></div>';
        }).join('')
        : '<p class="caption">لا توجد اقتراحات بعد. الطلاب يقدرون يرسلون اقتراحاتهم من صفحة «الاقتراحات».</p>');
}

/* ---------- باقات الشحن والاشتراك ---------- */

function adminPackages() {
    var packs = ADMIN.packages || [];
    var editing = packs.find(function (p) { return p.id === ADMIN.pkEditing; }) || null;
    var out = group(editing ? 'تعديل باقة' : 'باقة جديدة', editing ? 'عدّل «' + editing.title + '»' : 'أضف باقة يشتريها الطلاب',
        '<p class="caption">اكتب اسم الباقة وعدد الحصص/الرصيد والسعر والمدة. الباقة تظهر فورًا في صفحة «المحفظة» لكل الطلاب، وطلب الشحن يوصلك في نفس التبويب لتأكيده.</p>' +
        '<label class="field"><span>اسم الباقة</span><input id="adm-pk-title" type="text" placeholder="مثال: باقة الشهر" value="' + esc(editing ? editing.title : '') + '"></label>' +
        '<label class="field"><span>الرصيد / عدد الحصص</span><input id="adm-pk-credits" type="number" min="1" placeholder="60" value="' + esc(editing ? String(editing.credits) : '') + '"></label>' +
        '<label class="field"><span>السعر</span><input id="adm-pk-price" type="text" placeholder="٦٠ ر.س" value="' + esc(editing ? (editing.price || '') : '') + '"></label>' +
        '<label class="field"><span>المدة بالأيام</span><input id="adm-pk-days" type="number" min="1" placeholder="30" value="' + esc(editing ? String(editing.days) : '') + '"></label>' +
        '<label class="field"><span>المزايا (كل ميزة في سطر)</span><textarea id="adm-pk-perks" rows="3" placeholder="تصحيح آلي كامل">' + esc(editing ? (editing.perks || []).join('\n') : '') + '</textarea></label>' +
        '<div class="actions"><button type="button" class="btn" data-act="admin-pk-add">' + (editing ? 'حفظ الباقة' : 'أضف الباقة') + '</button>' +
        (editing ? '<button type="button" class="btn btn-3" data-act="admin-pk-cancel">إلغاء التعديل</button>' : '') +
        '<button type="button" class="btn btn-2" data-act="admin-pk-refresh">حدّث القائمة</button></div>');

    out += group('الباقات', num(packs.length) + ' باقة',
        packs.length ? packs.map(function (p) {
            return '<div class="post"><p>' + esc(p.title) + '، ' + esc(p.price || 'بدون سعر') + '</p>' +
                '<p class="caption">' + num(p.credits) + ' رصيد، ' + num(p.days) + ' يوم' + (p.perks && p.perks.length ? '، ' + p.perks.map(esc).join(' · ') : '') + '</p>' +
                '<div class="actions"><button type="button" class="btn btn-2 btn-sm" data-act="admin-pk-edit" data-value="' + esc(p.id) + '">تعديل</button>' +
                '<button type="button" class="btn btn-3 btn-sm" data-act="admin-pk-del" data-value="' + esc(p.id) + '">حذف</button></div></div>';
        }).join('')
        : '<p class="caption">لا توجد باقات. أضف واحدة من الأعلى.</p>');
    return out;
}

/* ---------- واجبات الصف ---------- */

function adminHomework() {
    var lessons = DATA.lessons.map(function (lesson) {
        return { slug: lesson.slug, title: lesson.title };
    });
    var hw = ADMIN.homework || [];
    var out = group('واجب جديد', 'أنشئ واجبًا بموعد تسليم',
        '<p class="caption">اختار الدرس وعدد الأسئلة والموعد، والمنصة تولّد كود واجب ولينك تنشره للطلاب. الطالب يفتح اللينك أو يكتب الكود ويحل بنفس الأسئلة، ونتيجته تظهر لك في لوحة المعلم.</p>' +
        '<label class="field"><span>عنوان الواجب</span><input id="adm-hw-title" type="text" placeholder="مثال: واجب الجملة الاسمية"></label>' +
        '<label class="field"><span>الصف</span><input id="adm-hw-cls" type="text" placeholder="مثال: خامس أ"></label>' +
        '<label class="field"><span>الدرس</span><select id="adm-hw-lesson">' + lessons.map(function (lesson) {
            return '<option value="' + esc(lesson.slug) + '">' + esc(shortTitle(lesson.title)) + '</option>';
        }).join('') + '</select></label>' +
        '<label class="field"><span>عدد الأسئلة</span><select id="adm-hw-count"><option value="5">٥</option><option value="10" selected>١٠</option><option value="15">١٥</option></select></label>' +
        '<label class="field"><span>آخر موعد</span><input id="adm-hw-due" type="date"></label>' +
        '<label class="field"><span>النوع</span><select id="adm-hw-mode"><option value="test">امتحان بدرجة</option><option value="practice">واجب تدريبي</option></select></label>' +
        '<div class="actions"><button type="button" class="btn" data-act="admin-hw-add">أنشئ الواجب</button>' +
        '<button type="button" class="btn btn-2" data-act="admin-hw-refresh">حدّث القائمة</button></div>');

    var subs = ADMIN.submissions || [];
    out += group('تسليمات الطلاب', num(subs.length) + ' تسليم',
        subs.length ? '<div class="table"><div class="table-row"><span>الطالب</span><span>الواجب</span><span>الدرجة</span><span>التاريخ</span></div>' +
            subs.map(function (s) {
                return '<div class="table-row"><span>' + esc(s.name) + (s.cls ? '، ' + esc(s.cls) : '') + '</span><span>' + esc(s.assignment) + '</span>' +
                    '<span>' + num(s.correct) + ' من ' + num(s.total) + ' (' + num(s.percent) + '٪)</span><span>' + esc(fmtDay(s.at)) + '</span></div>';
            }).join('') + '</div>'
            : '<p class="caption">مفيش تسليمات لسه. لما الطالب يحل واجب من اللينك، درجته تظهر هنا.</p>');

    out += group('واجباتي', num(hw.length) + ' واجب',
        hw.length ? '<div class="table"><div class="table-row"><span>الواجب</span><span>الصف</span><span>الموعد</span><span>الكود</span><span>إجراء</span></div>' +
            hw.map(function (item) {
                var link = location.origin + location.pathname + '#/join/' + item.code;
                return '<div class="table-row"><span>' + esc(item.title) + '</span><span>' + esc(item.cls || '—') + '</span>' +
                    '<span>' + esc(item.due || '—') + '</span><span dir="ltr">' + esc(item.code.slice(0, 12)) + '…</span>' +
                    '<span class="actions"><button type="button" class="btn btn-2 btn-sm" data-act="admin-hw-copy" data-value="' + esc(item.code) + '">انسخ الكود</button>' +
                    '<button type="button" class="btn btn-3 btn-sm" data-act="admin-hw-copy" data-value="' + esc(link) + '">انسخ اللينك</button>' +
                    '<button type="button" class="btn btn-3 btn-sm" data-act="admin-hw-del" data-value="' + esc(item.id) + '">حذف</button></span></div>';
            }).join('') + '</div>'
            : '<p class="caption">لا توجد واجبات على السيرفر بعد.</p>');
    return out;
}

/* ---------- السنتر: مجموعات، حضور، اشتراكات ---------- */

function adminCenter() {
    var d = ADMIN.data;
    var groups = d.groups || [];
    var students = d.students || [];
    var months = [];
    for (var i = 0; i < 6; i += 1) {
        var dt = new Date();
        dt.setMonth(dt.getMonth() - i);
        months.push(dt.toISOString().slice(0, 7));
    }
    var gradeOptions = Object.keys(d.grades).map(function (code) {
        return '<option value="' + esc(code) + '">' + esc(d.grades[code]) + '</option>';
    }).join('');

    var out = group('المجموعات', 'أضف مجموعة',
        '<p class="caption">المجموعة هي فصل السنتر: اسم + صف + موعد + اشتراك شهري. بعدها تضيف الطلاب عليها، وتسجل الحضور والاشتراك.</p>' +
        '<label class="field"><span>اسم المجموعة</span><input id="adm-gr-name" type="text" placeholder="مثال: خامس أ — السبت"></label>' +
        '<label class="field"><span>الصف</span><select id="adm-gr-grade">' + gradeOptions + '</select></label>' +
        '<label class="field"><span>الموعد</span><input id="adm-gr-schedule" type="text" placeholder="السبت ٤ عصرًا"></label>' +
        '<label class="field"><span>الاشتراك الشهري (ر.س)</span><input id="adm-gr-fee" type="number" min="0" placeholder="150"></label>' +
        '<div class="actions"><button type="button" class="btn" data-act="admin-group-add">أضف المجموعة</button></div>');

    out += group('مجموعاتي', num(groups.length) + ' مجموعة',
        groups.length ? '<div class="table"><div class="table-row"><span>المجموعة</span><span>الصف</span><span>الموعد</span><span>طلاب</span><span>الاشتراك</span><span>إجراء</span></div>' +
            groups.map(function (g) {
                return '<div class="table-row"><span>' + esc(g.name) + '</span><span>' + esc(g.gradeLabel) + '</span>' +
                    '<span>' + esc(g.schedule || '—') + '</span><span>' + num(g.students) + '</span>' +
                    '<span>' + num(g.fee) + ' ر.س</span>' +
                    '<span><button type="button" class="btn btn-3 btn-sm" data-act="admin-group-del" data-value="' + esc(g.id) + '">حذف</button></span></div>';
            }).join('') + '</div>'
            : '<p class="caption">لا توجد مجموعات بعد.</p>');

    out += group('توزيع الطلاب', 'ضم طالب لمجموعة',
        students.length ? '<label class="field"><span>الطالب</span><select id="adm-assign-student">' +
            students.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + ' — ' + esc(s.cls || 'بدون صف') + '</option>'; }).join('') +
            '</select></label>' +
            '<label class="field"><span>المجموعة</span><select id="adm-assign-group"><option value="">بدون مجموعة</option>' +
            groups.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.name) + '</option>'; }).join('') + '</select></label>' +
            '<div class="actions"><button type="button" class="btn btn-2" data-act="admin-assign">احفظ</button></div>'
            : '<p class="caption">أضف طلابًا أولًا من تبويب الطلاب.</p>');

    out += group('تسجيل حضور', 'حضور حصة',
        groups.length ? '<label class="field"><span>المجموعة</span><select id="adm-att-group">' +
            groups.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.name) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field"><span>التاريخ</span><input id="adm-att-date" type="date" value="' + new Date().toISOString().slice(0, 10) + '"></label>' +
            '<p class="caption">اختار الحاضرين (اللي مش محدد يعتبر غائب):</p>' +
            '<div class="actions" style="flex-wrap:wrap">' + students.map(function (s) {
                return '<label class="caption" style="display:inline-flex;align-items:center;gap:6px"><input type="checkbox" data-att="' + esc(s.id) + '"> ' + esc(s.name) + (s.group ? ' (' + esc(s.group) + ')' : '') + '</label>';
            }).join('') + '</div>' +
            '<div class="actions"><button type="button" class="btn" data-act="admin-att-save">احفظ الحضور</button></div>'
            : '<p class="caption">أضف مجموعة أولًا.</p>');

    out += group('سجل الحضور', num((d.attendance || []).length) + ' حصة',
        (d.attendance || []).length ? '<div class="table"><div class="table-row"><span>المجموعة</span><span>التاريخ</span><span>حاضر</span><span>غائب</span></div>' +
            d.attendance.map(function (a) {
                return '<div class="table-row"><span>' + esc(a.group) + '</span><span>' + esc(a.date) + '</span><span>' + num(a.present) + '</span><span>' + num(a.absent) + '</span></div>';
            }).join('') + '</div>'
            : '<p class="caption">لا يوجد سجل بعد.</p>');

    out += group('الاشتراكات', 'تسجيل دفع',
        students.length ? '<label class="field"><span>الطالب</span><select id="adm-pay-student">' +
            students.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + (s.group ? ' — ' + esc(s.group) : '') + '</option>'; }).join('') +
            '</select></label>' +
            '<label class="field"><span>الشهر</span><select id="adm-pay-month">' + months.map(function (m) { return '<option value="' + esc(m) + '">' + esc(m) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field"><span>المبلغ (ر.س)</span><input id="adm-pay-amount" type="number" min="0" placeholder="150"></label>' +
            '<label class="field"><span>ملاحظة</span><input id="adm-pay-note" type="text" placeholder="كاش / تحويل"></label>' +
            '<div class="actions"><button type="button" class="btn" data-act="admin-pay-add">سجّل الدفع</button></div>'
            : '<p class="caption">أضف طلابًا أولًا.</p>');

    out += group('آخر المدفوعات', num((d.payments || []).length) + ' دفعة',
        (d.payments || []).length ? '<div class="table"><div class="table-row"><span>الطالب</span><span>الشهر</span><span>المبلغ</span><span>إجراء</span></div>' +
            d.payments.map(function (pay) {
                return '<div class="table-row"><span>' + esc(pay.name) + '</span><span>' + esc(pay.month) + '</span>' +
                    '<span>' + num(pay.amount) + ' ر.س</span>' +
                    '<span><button type="button" class="btn btn-3 btn-sm" data-act="admin-pay-del" data-value="' + esc(pay.id) + '">حذف</button></span></div>';
            }).join('') + '</div>'
            : '<p class="caption">لا توجد مدفوعات مسجلة.</p>');

    out += group('كشف الشهر', 'كشف مدفوعات شهري',
        '<label class="field"><span>الشهر</span><select id="adm-st-month">' + months.map(function (m) { return '<option value="' + esc(m) + '">' + esc(m) + '</option>'; }).join('') + '</select></label>' +
        '<div class="actions"><button type="button" class="btn btn-2" data-act="admin-statement">اعرض الكشف</button>' +
        '<button type="button" class="btn btn-3" data-act="admin-print">اطبع</button>' +
        '<button type="button" class="btn btn-3" data-act="admin-csv">نزّل CSV (إكسل)</button></div>' +
        (ADMIN.statement ? facts([
            { label: 'الشهر', value: ADMIN.statement.month },
            { label: 'الطلاب', value: num(ADMIN.statement.totals.students) },
            { label: 'دفعوا', value: num(ADMIN.statement.totals.paid) },
            { label: 'المتوقع', value: num(ADMIN.statement.totals.expected) + ' ر.س' },
            { label: 'المحصّل', value: num(ADMIN.statement.totals.collected) + ' ر.س' }
        ]) + '<div class="table"><div class="table-row"><span>الطالب</span><span>الصف</span><span>المجموعة</span><span>الحالة</span><span>المبلغ</span></div>' +
            ADMIN.statement.rows.map(function (r) {
                return '<div class="table-row"><span>' + esc(r.name) + '</span><span>' + esc(r.cls || '—') + '</span><span>' + esc(r.group) + '</span>' +
                    '<span>' + (r.paid ? 'سدد' : 'لم يسدد') + '</span><span>' + num(r.amount) + ' / ' + num(r.fee) + '</span></div>';
            }).join('') + '</div>' : ''));

    var unpaid = students.filter(function (s) {
        var current = months[0];
        return !(d.payments || []).some(function (pay) { return pay.userId === s.id && pay.month === current; });
    });
    out += group('متابعة الشهر الحالي', months[0] + ' — ' + num(students.length - unpaid.length) + ' دفعوا',
        unpaid.length ? '<p class="caption">لم يسددوا هذا الشهر:</p>' + rows(unpaid.map(function (s) {
            return { name: s.name, detail: s.group || 'بدون مجموعة', value: 'غير مسدد' };
        })) : '<p class="caption">كل الطلاب سددوا هذا الشهر.</p>');
    return out;
}

/* ---------- الصفحة ---------- */

function viewAdmin() {
    if (!CLOUD.user) {
        return group('لوحة التحكم', 'تسجيل الدخول', '<p>سجّل الدخول بحساب المعلم للوصول إلى لوحة التحكم.</p><a class="btn" href="#/account">اذهب إلى حسابي</a>');
    }
    if (CLOUD.user.role !== 'teacher') {
        return group('لوحة التحكم', 'هذه الصفحة للمعلم', '<p>حسابك حساب طالب. لوحة التحكم تظهر لحساب الأستاذ فقط.</p>');
    }
    if (!ADMIN.data) {
        adminApi('/admin/overview').then(function (data) { ADMIN.data = data; render(); }).catch(adminFail);
        return group('لوحة التحكم', 'جارٍ التحميل', '<p>يتم تحميل بيانات اللوحة…</p>');
    }

    var tabs = [['sections', 'الأقسام والتبويبات'], ['lessons', 'الدروس'], ['questions', 'الأسئلة'], ['homework', 'الواجبات'], ['packages', 'الباقات'], ['students', 'الطلاب'], ['center', 'السنتر'], ['suggestions', 'الاقتراحات']];
    var out = group('لوحة التحكم', 'تحكم كامل من غير كود',
        '<p class="caption">من هنا تضيف تبويبات ودروسًا وأسئلة وحسابات طلاب، وتوافق على الاقتراحات. كل تعديل يظهر للطلاب فورًا.</p>' +
        '<div class="actions">' + tabs.map(function (tab) {
            return '<button type="button" class="btn ' + (ADMIN.tab === tab[0] ? '' : 'btn-2') + ' btn-sm" data-act="admin-tab" data-value="' + tab[0] + '">' + tab[1] + '</button>';
        }).join('') + '<button type="button" class="btn btn-3 btn-sm" data-act="admin-refresh">تحديث</button></div>' +
        (ADMIN.notice ? callout('تم', esc(ADMIN.notice)) : '') +
        (ADMIN.error ? callout('تعذر', esc(ADMIN.error), 'bad') : ''));

    if (ADMIN.tab === 'homework') out += adminHomework();
    else if (ADMIN.tab === 'packages') out += adminPackages();
    else if (ADMIN.tab === 'center') out += adminCenter();
    else if (ADMIN.tab === 'lessons') out += adminLessons();
    else if (ADMIN.tab === 'questions') out += adminQuestions();
    else if (ADMIN.tab === 'students') out += adminStudents();
    else if (ADMIN.tab === 'suggestions') out += adminSuggestions();
    else out += adminSections();
    return out;
}

/* ---------- صفحة محتوى يكتبها المعلم ---------- */

var PAGE_CACHE = {};

function viewCustomPage() {
    var id = (S.params && S.params.id) || '';
    if (!id) return callout('الصفحة غير موجودة', 'ارجع للرئيسية.', 'bad');
    if (!PAGE_CACHE[id]) {
        fetch('/api/page/' + encodeURIComponent(id)).then(function (response) {
            return response.ok ? response.json() : null;
        }).then(function (data) {
            PAGE_CACHE[id] = data || { title: 'الصفحة غير موجودة', body: '' };
            render();
        }).catch(function () { PAGE_CACHE[id] = { title: 'تعذر التحميل', body: '' }; render(); });
        return group('صفحة', 'جارٍ التحميل', '<p>يتم تحميل الصفحة…</p>');
    }
    var page = PAGE_CACHE[id];
    var body = String(page.body || '').split(/\n+/).filter(function (line) { return line.trim().length; })
        .map(function (line) { return '<p>' + esc(line) + '</p>'; }).join('');
    return group('من المنصة', page.title, body || '<p class="caption">الصفحة فاضية.</p>');
}

/* ---------- اقتراحات الطلاب ---------- */

function viewSuggest() {
    if (!CLOUD.user) {
        return group('الاقتراحات', 'سجّل الدخول', '<p>سجّل الدخول عشان ترسل اقتراحك وتتابعه.</p><a class="btn" href="#/account">اذهب إلى حسابي</a>');
    }
    if (!ADMIN.suggest) {
        adminApi('/suggestions').then(function (data) { ADMIN.suggest = data; render(); }).catch(adminFail);
        return group('الاقتراحات', 'جارٍ التحميل', '<p>يتم تحميل الاقتراحات…</p>');
    }
    var data = ADMIN.suggest;
    var out = group('الاقتراحات', 'اقترح ميزة أو قسمًا',
        '<p class="caption">اكتب الاقتراح اللي نفسك تشوفه في المنصة: قسم جديد، لعبة، طريقة شرح، أي حاجة.</p>' +
        '<label class="field"><span>اقتراحك</span><textarea id="adm-sug-text" rows="3" placeholder="اكتب اقتراحك هنا"></textarea></label>' +
        '<div class="actions"><button type="button" class="btn" data-act="admin-suggest-send">أرسل الاقتراح</button></div>' +
        (ADMIN.notice ? callout('تم', esc(ADMIN.notice)) : '') +
        (ADMIN.error ? callout('تعذر', esc(ADMIN.error), 'bad') : ''));

    if (data.mine && data.mine.length) {
        out += group('اقتراحاتي', num(data.mine.length) + ' اقتراح', rows(data.mine.map(function (s) {
            return { name: s.text, detail: fmtDate(s.at), value: s.status === 'approved' ? 'مقبول' : s.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة' };
        })));
    }
    if (data.approved && data.approved.length) {
        out += group('معتمد', 'اقتراحات وافق عليها الأستاذ', rows(data.approved.map(function (s) {
            return { name: s.text, detail: s.name + '، ' + fmtDate(s.at) };
        })));
    }
    return out;
}

/* ---------- الأحداث ---------- */

document.addEventListener('click', function (event) {
    var target = event.target.closest('[data-act]');
    if (!target) return;
    var act = target.getAttribute('data-act') || '';
    var value = target.getAttribute('data-value') || '';
    if (act.indexOf('admin-') !== 0) return;

    if (act === 'admin-tab') { ADMIN.tab = value; ADMIN.error = ''; ADMIN.notice = ''; render(); return; }
    if (act === 'admin-refresh') { ADMIN.data = null; ADMIN.pageOpen = null; render(); return; }

    if (act === 'admin-nav-add') {
        var kind = (document.getElementById('adm-nav-kind') || {}).value || 'page';
        var label = val('adm-nav-label');
        if (label.length < 2) { adminFail(new Error('اكتب اسم التبويب')); return; }
        adminApi('/sections', {
            label: label, kind: kind, icon: val('adm-nav-icon'),
            route: kind === 'link' ? ((document.getElementById('adm-nav-route') || {}).value || '') : '',
            pageTitle: label, pageBody: val('adm-page-body'),
            grades: readGrades('new')
        }).then(function () {
            ADMIN.data = null;
            ADMIN.notice = 'تمت إضافة القسم ونشره فورًا.';
            applyRemoteNav();
            render();
        }).catch(adminFail);
        return;
    }
    if (act === 'admin-nav-save') {
        adminApi('/sections/' + encodeURIComponent(value), { label: val('adm-label-' + value), icon: val('adm-icon-' + value) }, 'PATCH')
            .then(function () { ADMIN.data = null; applyRemoteNav(); adminDone(null, 'تم الحفظ.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-nav-grades') { ADMIN.gradesFor = value; render(); return; }
    if (act === 'admin-nav-grades-close') { ADMIN.gradesFor = ''; render(); return; }
    if (act === 'admin-nav-grades-save') {
        adminApi('/sections/' + encodeURIComponent(value), { grades: readGrades('row|' + value) }, 'PATCH')
            .then(function () { ADMIN.data = null; ADMIN.gradesFor = ''; adminDone(null, 'تم تحديد الصفوف.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-nav-toggle') {
        var item = (ADMIN.data.nav || []).filter(function (n) { return n.id === value; })[0];
        adminApi('/sections/' + encodeURIComponent(value), { visible: !(item && item.visible !== false) }, 'PATCH')
            .then(function () { ADMIN.data = null; applyRemoteNav(); adminDone(null, 'تم التحديث.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-nav-up' || act === 'admin-nav-down') {
        var navList = (ADMIN.data.nav || []).slice();
        var index = -1;
        navList.forEach(function (n, i) { if (n.id === value) index = i; });
        var target = act === 'admin-nav-up' ? index - 1 : index + 1;
        if (index < 0 || target < 0 || target >= navList.length) return;
        var moved = navList.splice(index, 1)[0];
        navList.splice(target, 0, moved);
        adminApi('/sections/reorder', { ids: navList.map(function (n) { return n.id; }) })
            .then(function () { ADMIN.data = null; applyRemoteNav(); adminDone(null, 'تم الترتيب.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-nav-del') {
        adminApi('/sections/' + encodeURIComponent(value), null, 'DELETE')
            .then(function () { ADMIN.data = null; applyRemoteNav(); adminDone(null, 'تم حذف القسم.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-nav-page') {
        fetch('/api/page/' + encodeURIComponent(value.replace('/page/', ''))).then(function (r) { return r.json(); })
            .then(function (page) { ADMIN.pageOpen = { route: value, title: page.title, body: page.body }; render(); })
            .catch(adminFail);
        return;
    }
    if (act === 'admin-page-save') {
        adminApi('/admin/nav/update', {
            id: ((ADMIN.data.nav || []).filter(function (n) { return n.route === value; })[0] || {}).id,
            pageTitle: val('adm-page-title'), pageBody: val('adm-page-edit')
        }).then(function (data) { ADMIN.pageOpen = null; PAGE_CACHE = {}; adminDone(data, 'تم حفظ الصفحة.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-page-close') { ADMIN.pageOpen = null; render(); return; }

    if (act === 'admin-lesson-add') {
        adminApi('/admin/lesson', {
            title: val('adm-lesson-title'), grade: (document.getElementById('adm-lesson-grade') || {}).value || 'g3',
            unitTitle: val('adm-lesson-unit'), intro: val('adm-lesson-intro'), video: val('adm-lesson-video')
        }).then(function (data) { adminDone(data, 'تم حفظ الدرس. ضيف له الأسئلة من تبويب الأسئلة.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-lesson-del') {
        adminApi('/admin/lesson/delete', { id: value }).then(function (data) { adminDone(data, 'تم حذف الدرس وأسئلته.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-q-add') {
        adminApi('/admin/question', {
            lessonId: (document.getElementById('adm-q-lesson') || {}).value || '',
            q: val('adm-q-text'), a: val('adm-q-a'),
            w: [val('adm-q-w1'), val('adm-q-w2'), val('adm-q-w3')],
            cat: val('adm-q-cat'), why: val('adm-q-why')
        }).then(function (data) { adminDone(data, 'تمت إضافة السؤال.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-eq-open') {
        var found = (ADMIN.data.questions || []).filter(function (q) { return q.id === value; })[0];
        ADMIN.editQuestion = found || null; render();
        return;
    }
    if (act === 'admin-eq-close') { ADMIN.editQuestion = null; render(); return; }
    if (act === 'admin-eq-save') {
        adminApi('/admin/question/update', {
            id: value, q: val('adm-eq-q'), a: val('adm-eq-a'),
            w: [val('adm-eq-w1'), val('adm-eq-w2'), val('adm-eq-w3')],
            cat: val('adm-eq-cat'), why: val('adm-eq-why')
        }).then(function (data) { ADMIN.editQuestion = null; adminDone(data, 'تم تعديل السؤال.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-q-del') {
        adminApi('/admin/question/delete', { id: value }).then(function (data) { adminDone(data, 'تم حذف السؤال.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-st-add') {
        adminApi('/admin/student', {
            name: val('adm-st-name'), username: val('adm-st-user'), password: val('adm-st-pass'), cls: val('adm-st-cls')
        }).then(function (data) {
            var created = data.created || {};
            adminDone(data, 'تم إنشاء الحساب: ' + created.username + ' / ' + created.password);
        }).catch(adminFail);
        return;
    }
    if (act === 'admin-st-pass') {
        adminApi('/admin/student/password', { id: value, password: val('adm-pw-' + value) })
            .then(function (data) { adminDone(null, 'كلمة السر الجديدة للطالب ' + data.username + ': ' + data.password); }).catch(adminFail);
        return;
    }
    if (act === 'admin-hw-refresh' || (act === 'admin-tab' && value === 'homework')) {
        adminApi('/assignments').then(function (data) {
            ADMIN.homework = data.assignments || [];
            return adminApi('/admin/submissions').then(function (rows) { ADMIN.submissions = rows.submissions || []; }).catch(function () { ADMIN.submissions = []; });
        }).then(function () { render(); }).catch(adminFail);
        return;
    }
    if (act === 'admin-hw-add') {
        var hwTitle = val('adm-hw-title');
        var hwCls = val('adm-hw-cls');
        var hwSlug = (document.getElementById('adm-hw-lesson') || {}).value || '';
        var hwCount = Number((document.getElementById('adm-hw-count') || {}).value || 10);
        var hwDue = val('adm-hw-due');
        var hwMode = (document.getElementById('adm-hw-mode') || {}).value || 'test';
        if (hwTitle.length < 3) { adminFail(new Error('اكتب عنوان الواجب')); return; }
        var hwCode = encodeCode({ t: 'h', c: hwCls, s: 'lesson', k: hwSlug, n: hwCount, l: 0, d: hwDue, m: hwMode, sd: Date.now() % 100000 });
        adminApi('/assignments', { title: hwTitle, cls: hwCls, code: hwCode, count: hwCount, due: hwDue }).then(function () {
            ADMIN.notice = 'تم إنشاء الواجب. الكود واللينك في القائمة.';
            return adminApi('/assignments');
        }).then(function (data) { ADMIN.homework = data.assignments || []; ADMIN.error = ''; render(); }).catch(adminFail);
        return;
    }
    if (act === 'admin-pk-refresh' || (act === 'admin-tab' && value === 'packages')) {
        adminApi('/admin/packages').then(function (data) { ADMIN.packages = data.packages || []; render(); }).catch(adminFail);
        return;
    }
    if (act === 'admin-pk-add') {
        var pkTitle = val('adm-pk-title');
        var pkCredits = Number(val('adm-pk-credits') || 0);
        if (pkTitle.length < 2) { adminFail(new Error('اكتب اسم الباقة')); return; }
        if (pkCredits <= 0) { adminFail(new Error('اكتب عدد الحصص')); return; }
        var pkPerks = (document.getElementById('adm-pk-perks') || {}).value || '';
        adminApi('/admin/package', { id: ADMIN.pkEditing || '', title: pkTitle, credits: pkCredits, price: val('adm-pk-price'), days: Number(val('adm-pk-days') || 30), perks: pkPerks }).then(function (data) {
            ADMIN.pkEditing = '';
            ADMIN.packages = data.packages || []; ADMIN.notice = 'تم إضافة الباقة.'; ADMIN.error = ''; render();
        }).catch(adminFail);
        return;
    }
    if (act === 'admin-pk-edit') {
        ADMIN.pkEditing = value;
        ADMIN.notice = 'بتعدل باقة موجودة: غيّر اللي تحبه واضغط «حفظ الباقة».';
        render();
        return;
    }
    if (act === 'admin-pk-cancel') {
        ADMIN.pkEditing = '';
        ADMIN.notice = '';
        render();
        return;
    }
    if (act === 'admin-pk-del') {
        adminApi('/admin/package/' + encodeURIComponent(value), { method: 'DELETE' }).then(function (data) {
            ADMIN.packages = data.packages || []; ADMIN.notice = 'تم حذف الباقة.'; render();
        }).catch(adminFail);
        return;
    }
    if (act === 'admin-hw-del') {
        adminApi('/assignments/' + encodeURIComponent(value), { method: 'DELETE' }).then(function () {
            ADMIN.notice = 'تم حذف الواجب.';
            return adminApi('/assignments');
        }).then(function (data) { ADMIN.homework = data.assignments || []; ADMIN.error = ''; render(); }).catch(adminFail);
        return;
    }
    if (act === 'admin-hw-copy') {
        if (navigator.clipboard) navigator.clipboard.writeText(value);
        ADMIN.notice = 'تم النسخ: ' + value.slice(0, 44);
        render();
        return;
    }
    if (act === 'admin-group-add') {
        adminApi('/admin/group', {
            name: val('adm-gr-name'), grade: (document.getElementById('adm-gr-grade') || {}).value || 'g3',
            schedule: val('adm-gr-schedule'), fee: val('adm-gr-fee')
        }).then(function (data) { adminDone(data, 'تمت إضافة المجموعة.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-group-del') {
        adminApi('/admin/group/' + encodeURIComponent(value), null, 'DELETE')
            .then(function (data) { adminDone(data, 'تم حذف المجموعة.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-assign') {
        adminApi('/admin/group/student', {
            studentId: (document.getElementById('adm-assign-student') || {}).value || '',
            groupId: (document.getElementById('adm-assign-group') || {}).value || ''
        }).then(function (data) { adminDone(data, 'تم التوزيع.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-att-save') {
        var present = [];
        var boxes = document.querySelectorAll('input[data-att]');
        for (var i = 0; i < boxes.length; i += 1) if (boxes[i].checked) present.push(boxes[i].getAttribute('data-att'));
        adminApi('/admin/attendance', {
            groupId: (document.getElementById('adm-att-group') || {}).value || '',
            date: val('adm-att-date'), present: present
        }).then(function (data) { adminDone(data, 'تم تسجيل الحضور.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-pay-add') {
        adminApi('/admin/payment', {
            studentId: (document.getElementById('adm-pay-student') || {}).value || '',
            month: (document.getElementById('adm-pay-month') || {}).value || '',
            amount: val('adm-pay-amount'), note: val('adm-pay-note')
        }).then(function (data) { adminDone(data, 'تم تسجيل الدفع.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-statement') {
        var month = (document.getElementById('adm-st-month') || {}).value || '';
        adminApi('/admin/statement?month=' + encodeURIComponent(month)).then(function (data) {
            ADMIN.statement = data; render();
        }).catch(adminFail);
        return;
    }
    if (act === 'admin-print') { window.print(); return; }
    if (act === 'admin-csv') {
        if (!ADMIN.statement) { adminFail(new Error('اعرض الكشف الأول')); return; }
        var lines = ['الشهر,الطالب,الصف,المجموعة,الحالة,المدفوع,المطلوب'];
        ADMIN.statement.rows.forEach(function (r) {
            lines.push([ADMIN.statement.month, r.name, r.cls || '', r.group, r.paid ? 'سدد' : 'لم يسدد', r.amount, r.fee].join(','));
        });
        lines.push(['الإجمالي', '', '', '', ADMIN.statement.totals.paid + ' من ' + ADMIN.statement.totals.students, ADMIN.statement.totals.collected, ADMIN.statement.totals.expected].join(','));
        var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
        var link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'كشف-' + ADMIN.statement.month + '.csv';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return;
    }
    if (act === 'admin-pay-del') {
        adminApi('/admin/payment/' + encodeURIComponent(value), null, 'DELETE')
            .then(function (data) { adminDone(data, 'تم حذف الدفعة.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-st-open') {
        ADMIN.studentId = value; ADMIN.student = null; render();
        adminApi('/teacher/student/' + encodeURIComponent(value)).then(function (data) {
            ADMIN.student = data; render();
        }).catch(adminFail);
        return;
    }
    if (act === 'admin-st-close') { ADMIN.studentId = ''; ADMIN.student = null; render(); return; }
    if (act === 'admin-st-link') {
        adminApi('/admin/student/reset-link', { id: value }).then(function (data) {
            ADMIN.error = '';
            ADMIN.notice = 'رابط استعادة لـ' + data.name + ' (صالح ' + data.minutes + ' دقيقة): ' + data.link;
            render();
        }).catch(adminFail);
        return;
    }
    if (act === 'admin-st-del') {
        adminApi('/admin/student/delete', { id: value }).then(function (data) { adminDone(data, 'تم حذف حساب الطالب.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-sug') {
        var bits = value.split('|');
        adminApi('/admin/suggestion', { id: bits[0], status: bits[1] })
            .then(function (data) { adminDone(data, 'تم تحديث حالة الاقتراح.'); }).catch(adminFail);
        return;
    }
    if (act === 'admin-suggest-send') {
        var text = val('adm-sug-text');
        if (text.length < 5) { adminFail(new Error('اكتب اقتراحك كاملًا')); return; }
        adminApi('/suggestions', { text: text }).then(function () {
            ADMIN.suggest = null; ADMIN.notice = 'تم إرسال اقتراحك، شكرًا!'; render();
        }).catch(adminFail);
        return;
    }
});

/* ---------- شريط تنقل ديناميكي ---------- */

var NAV_ITEMS = null;
var NAV_KEY = '';

function buildNav() {
    if (!NAV_ITEMS) return;
    var nav = document.getElementById('nav');
    if (!nav) return;
    var key = (CLOUD.user ? CLOUD.user.role + ':' + CLOUD.user.username : 'guest') + ':' + NAV_ITEMS.length;
    if (key === NAV_KEY) return;
    NAV_KEY = key;
    var html = NAV_ITEMS.map(function (item) {
        var text = (item.icon ? item.icon + ' ' : '') + item.label;
        return '<a href="#' + item.route + '" data-route="' + esc(item.route) + '">' + esc(text) + '</a>';
    }).join('');
    var have = {};
    NAV_ITEMS.forEach(function (item) { have[item.route] = true; });
    var extra = [['/account', 'حسابي', '👤'], ['/wallet', 'المحفظة', '💳'], ['/suggest', 'الاقتراحات', '💡']];
    if (CLOUD.user && CLOUD.user.role === 'teacher') extra = extra.concat([['/teacher', 'لوحة المعلم', '🧑‍🏫'], ['/manage', 'إدارة المنصة', '⚙️']]);
    html += extra.filter(function (item) { return !have[item[0]]; }).map(function (item) {
        return '<a href="#' + item[0] + '" data-route="' + item[0] + '">' + item[2] + ' ' + item[1] + '</a>';
    }).join('');
    nav.innerHTML = html;
    nav.setAttribute('data-cloud', 'on');
    var links = nav.querySelectorAll('a');
    for (var i = 0; i < links.length; i += 1) {
        var route = links[i].getAttribute('data-route');
        if (route === S.route || (route !== '/' && S.route.indexOf(route) === 0)) links[i].classList.add('is-active');
        else links[i].classList.remove('is-active');
    }
}

function applyRemoteNav() {
    NAV_KEY = '';
    return fetch('/api/ui', { cache: 'no-store' }).then(function (response) {
        return response.ok ? response.json() : null;
    }).then(function (data) {
        if (data && Array.isArray(data.nav) && data.nav.length) NAV_ITEMS = data.nav;
        buildNav();
    }).catch(function () { NAV_ITEMS = null; });
}

ROUTES['/manage'] = viewAdmin;
ROUTES['/admin'] = viewAdmin;
ROUTES['/page'] = viewCustomPage;
ROUTES['/suggest'] = viewSuggest;

var previousRender = window.render;
window.render = function () {
    previousRender.apply(null, arguments);
    buildNav();
};

setTimeout(applyRemoteNav, 700);
