'use strict';

/* بنك الأسئلة، ورقة العمل، أخطائي */

function bankResults() {
    var term = String(S.query == null ? '' : S.query).trim();
    return DATA.lessons.reduce(function (all, lesson) {
        var inGrade = S.grade === 'all' ? true : (S.grade === 'nafs' ? lesson.track === 'nafs' : lesson.grade === S.grade && lesson.track === 'curriculum');
        if (!inGrade) return all;
        lesson.questions.forEach(function (question) {
            if (S.bankEssay === 1 && !isEssay(question)) return;
            if (S.bankEssay === 2 && isEssay(question)) return;
            if (S.lvl && question.lvl !== Number(S.lvl)) return;
            if (!term || question.q.indexOf(term) > -1 || question.a.indexOf(term) > -1 || question.c.indexOf(term) > -1 || lesson.title.indexOf(term) > -1) {
                all.push({ lesson: lesson, question: question });
            }
        });
        return all;
    }, []);
}

function bankItems(results) {
    return results.slice(0, S.bankShown).map(function (row, index) {
        var open = S.bankOpen === index;
        var essay = isEssay(row.question);
        var badge = essay
            ? '<span class="lvl lvl-essay">مقالي · دقيقتان</span>'
            : '<span class="lvl lvl-' + row.question.lvl + '">' + levelLabel(row.question.lvl) + '</span>';
        var panel = essay ? essayPanel(row) : '<div class="bank-a"><p class="answer">' + esc(row.question.a) + '</p>' +
            (row.question.why ? '<p class="caption">' + esc(row.question.why) + '</p>' : '') +
            '<p class="caption">' + esc(row.lesson.title) + '</p>' +
            '<button type="button" class="btn btn-3 btn-sm" data-act="bank-sheet" data-slug="' + esc(row.lesson.slug) + '">ورقة عمل من هذا الدرس</button></div>';
        return '<div class="bank-item"><button type="button" class="bank-q" data-act="bank-toggle" data-i="' + index + '">' +
            '<span class="bank-cat">' + esc(row.question.c) + '</span>' + badge +
            '<span class="bank-text">' + esc(row.question.q) + '</span></button>' +
            (open ? panel : '') + '</div>';
    }).join('');
}

function essayPanel(row) {
    var sec = Number(row.question.sec) || 120;
    if (sec < 120) sec = 120;
    return '<div class="bank-a essay-a">' +
        '<div class="essay-head"><span class="essay-clock" id="essay-clock">' + num(Math.floor(sec / 60)) + ':' + num('0' + (sec % 60)) + '</span>' +
        '<button type="button" class="btn btn-sm" data-act="essay-start" data-sec="' + sec + '">ابدأ المؤقت</button>' +
        '<span class="caption">وقت الإجابة لهذا السؤال دقيقتان على الأقل.</span></div>' +
        '<textarea class="essay-input" id="essay-input" rows="4" placeholder="اكتب إجابتك هنا أولًا، وبعدها شوف الإجابة النموذجية وقارن بها."></textarea>' +
        '<div class="actions"><button type="button" class="btn btn-2 btn-sm" data-act="essay-reveal">أظهر الإجابة النموذجية</button>' +
        '<button type="button" class="btn btn-3 btn-sm" data-act="bank-sheet" data-slug="' + esc(row.lesson.slug) + '">ورقة عمل من هذا الدرس</button></div>' +
        '<div class="essay-model" id="essay-model" style="display:none">' +
        '<p class="answer">' + esc(row.question.a) + '</p>' +
        (row.question.why ? '<p class="caption">' + esc(row.question.why) + '</p>' : '') + '</div>' +
        '<p class="caption">' + esc(row.lesson.title) + '</p></div>';
}

function viewBank() {
    var results = bankResults();
    var out = group('بنك الأسئلة', DATA.totals.questions + ' سؤالًا من دروسك',
        '<p>ابحث بكلمة من السؤال أو الإجابة، أو صفِّ بالصف والمستوى، ثم اضغط على السؤال لعرض إجابته.</p>' +
        '<label class="field"><span>ابحث في الأسئلة</span><input id="q" type="text" value="' + esc(S.query) + '" placeholder="اكتب كلمة"></label>' +
        chips([
            { value: 'all', label: 'كل الصفوف' },
            { value: 'nafs', label: 'نافس' }
        ], S.grade, 'bank-grade') +
        gradePicker(S.grade === 'all' || S.grade === 'nafs' ? 'g3' : S.grade, 'bank-grade') +
        chips([
            { value: '0', label: 'كل الأسئلة' },
            { value: '1', label: 'المقالية فقط' },
            { value: '2', label: 'الاختيار من متعدد' }
        ], String(S.bankEssay || 0), 'bank-essay') +
        chips([
            { value: '0', label: 'كل المستويات' },
            { value: '1', label: 'سهل' },
            { value: '2', label: 'متوسط' },
            { value: '3', label: 'صعب' }
        ], String(S.lvl), 'bank-lvl') +
        '<p class="caption" id="bank-count">' + num(results.length) + ' سؤالًا مطابقًا</p>' +
        '<div class="actions"><a class="btn btn-2 btn-sm" href="#/worksheet">ورقة عمل للطباعة</a></div>');

    out += '<div class="bank">' + bankItems(results) + '</div>';
    if (S.bankShown < results.length) out += '<button type="button" class="btn btn-2" id="bank-more" data-act="bank-more">اعرض المزيد</button>';
    if (!results.length) out += callout('لا يوجد سؤال بهذه الكلمة', 'جرّب كلمة أقصر أو اختر صفًا آخر.');
    return out;
}

/* ---------- ورقة عمل للطباعة ---------- */

function worksheetSet() {
    var ws = S.ws;
    var lessons;
    if (ws.scope === 'nafs') lessons = DATA.lessons.filter(function (l) { return l.track === 'nafs'; });
    else if (ws.scope === 'grade') lessons = DATA.lessons.filter(function (l) { return l.grade === ws.grade && l.track === 'curriculum'; });
    else lessons = [LESSON_MAP[ws.slug] || DATA.lessons[0]];
    var questions = [];
    lessons.forEach(function (lesson) {
        lesson.questions.forEach(function (q) {
            if (isEssay(q)) return;
            if (ws.lvl && q.lvl !== Number(ws.lvl)) return;
            questions.push(withLesson(q, lesson));
        });
    });
    var seed = 2026 + ws.count + Number(ws.lvl) + questions.length;
    var picked = shuffleWith(questions, seededRandom(seed)).slice(0, Math.min(ws.count, questions.length));
    return { questions: picked, label: lessons.length === 1 ? shortTitle(lessons[0].title) : (ws.scope === 'nafs' ? 'أسئلة نافس' : 'منهج ' + gradeLabel(ws.grade)) };
}

function viewWorksheet() {
    var set = worksheetSet();
    var ws = S.ws;
    var controls = group('ورقة عمل للطباعة', 'اختر محتوى الورقة',
        '<p>الورقة تُطبع بالأسئلة فقط، ومعها صفحة مفاتيح الإجابات. مناسبة للواجب الصفي أو المنزلي.</p>' +
        '<p class="group-label">المصدر</p>' + chips([
            { value: 'lesson', label: 'درس واحد' },
            { value: 'grade', label: 'صف كامل' },
            { value: 'nafs', label: 'نافس' }
        ], ws.scope, 'ws-scope'));

    if (ws.scope === 'lesson') {
        var list = DATA.lessons.filter(function (l) { return ws.grade === 'nafs' ? l.track === 'nafs' : (l.grade === ws.grade && l.track === 'curriculum'); });
        if (!list.length) list = DATA.lessons;
        if (!list.some(function (l) { return l.slug === ws.slug; })) ws.slug = list[0].slug;
        controls += '<label class="field"><span>الدرس</span>' + selectField('ws-lesson', list.map(function (lesson) {
            return { value: lesson.slug, label: shortTitle(lesson.title) + ' (' + lesson.questions.length + ')' };
        }), ws.slug) + '</label>';
    }
    if (ws.scope === 'grade') {
        controls += gradePicker(ws.grade, 'ws-grade');
    }
    controls += '<p class="group-label">المستوى</p>' + chips([
        { value: '0', label: 'مختلط' },
        { value: '1', label: 'سهل' },
        { value: '2', label: 'متوسط' },
        { value: '3', label: 'صعب' }
    ], String(ws.lvl), 'ws-lvl') +
        '<p class="group-label">عدد الأسئلة</p>' + chips([
            { value: '6', label: '٦' }, { value: '10', label: '١٠' }, { value: '15', label: '١٥' }, { value: '20', label: '٢٠' }
        ], String(ws.count), 'ws-count') +
        '<div class="actions"><button type="button" class="btn" data-act="print">اطبع الورقة</button></div>';

    var sheet = '<div class="sheet paper" id="worksheet">' +
        '<div class="paper-head"><div><p class="paper-school">مدرسة ابن رشد — منصة أ/ شريف الدمرداش</p>' +
        '<h2 class="sheet-title">ورقة عمل</h2><p class="sheet-meta">' + esc(set.label) + '</p></div>' +
        '<div class="paper-fields"><p>الاسم: ..................................</p><p>الصف: ................  التاريخ: ................</p></div></div>' +
        set.questions.map(function (q, index) {
            var opts = q.w.length ? [q.a].concat(q.w.slice(0, 3)) : [q.a];
            return '<div class="ws-q"><p class="ws-question"><span class="sheet-n">' + num(index + 1) + ')</span> ' + esc(q.q) + '</p>' +
                (opts.length > 1 ? '<div class="ws-opts">' + opts.map(function (option, i) {
                    return '<span class="ws-opt"><span class="ws-mark">' + ['أ', 'ب', 'ج', 'د'][i] + '</span> ' + esc(option) + '</span>';
                }).join('') + '</div>' : '<p class="ws-lines">..............................................................................................................</p>') +
                '</div>';
        }).join('') + '</div>';

    var key = '<div class="sheet paper" id="worksheet-key">' +
        '<h2 class="sheet-title">مفاتيح الإجابات</h2>' +
        '<p class="sheet-meta">' + esc(set.label) + '، ' + num(set.questions.length) + ' سؤالًا</p>' +
        '<ol class="key-list">' + set.questions.map(function (q) {
            return '<li><span class="key-a">' + esc(q.a) + '</span>' + (q.why ? ' <span class="key-why">' + esc(q.why) + '</span>' : '') + '</li>';
        }).join('') + '</ol></div>';

    return controls + sheet + key;
}

/* ---------- أخطائي ---------- */

function viewMistakes() {
    var mistakes = S.mistakes || [];
    var out = group('أخطائي', mistakes.length ? num(mistakes.length) + ' سؤالًا في سجل الأخطاء' : 'سجل الأخطاء',
        '<p>كل سؤال تجيب عنه خطأ يُسجَّل هنا. راجعه، ثم اختبر نفسك فيه. لو أجبت السؤال صحيحًا في الاختبار التالي يخرج من القائمة.</p>' +
        (mistakes.length ? '<div class="actions"><button type="button" class="btn" data-act="mistakes-exam">اختبر أخطائي (' + num(Math.min(20, mistakes.length)) + ')</button>' +
            '<button type="button" class="btn btn-2" data-act="mistakes-clear">امسح السجل</button></div>' : ''));

    if (!mistakes.length) {
        return out + callout('لا أخطاء مسجلة', 'ابدأ واجبًا أو امتحانًا، وكل خطأ يظهر هنا مع الإجابة الصحيحة والتعليل.');
    }

    var byLesson = {};
    mistakes.forEach(function (m) {
        var key = m.question.slug || 'other';
        if (!byLesson[key]) byLesson[key] = { title: m.question.lesson || 'أسئلة عامة', items: [] };
        byLesson[key].items.push(m);
    });

    Object.keys(byLesson).forEach(function (slug) {
        var bucket = byLesson[slug];
        out += group(num(bucket.items.length) + ' أخطاء', bucket.title, bucket.items.map(function (m) {
            var q = m.question;
            return '<div class="wrong-item"><p class="wrong-q">' + esc(q.q) + '</p>' +
                '<p class="wrong-a">الإجابة الصحيحة: ' + esc(q.opts[q.correct]) + '</p>' +
                (q.why ? '<p class="caption">' + esc(q.why) + '</p>' : '') +
                '<p class="caption"><span class="lvl lvl-' + q.lvl + '">' + levelLabel(q.lvl) + '</span> ' + esc(q.cat) + '، ' + esc(fmtDay(m.at)) + '</p></div>';
        }).join(''));
    });
    return out;
}
