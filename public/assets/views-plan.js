'use strict';

/* خطة المذاكرة الأسبوعية والتقرير الأسبوعي */

var WEEK_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function weakLessons(limit) {
    var bySlug = {};
    Object.keys(S.missStats).forEach(function (qid) {
        var stat = S.missStats[qid];
        if (!stat.slug) return;
        if (!bySlug[stat.slug]) bySlug[stat.slug] = { slug: stat.slug, wrong: 0, right: 0, title: (LESSON_MAP[stat.slug] || {}).title || '' };
        bySlug[stat.slug].wrong += stat.w;
        bySlug[stat.slug].right += stat.r;
    });
    return Object.keys(bySlug).map(function (k) { return bySlug[k]; })
        .filter(function (x) { return x.wrong > 0; })
        .sort(function (a, b) { return (b.wrong - b.right) - (a.wrong - a.right); })
        .slice(0, limit || 3);
}

function lessonAccuracy(slug) {
    var wrong = 0;
    var right = 0;
    Object.keys(S.missStats).forEach(function (qid) {
        var stat = S.missStats[qid];
        if (stat.slug !== slug) return;
        wrong += stat.w;
        right += stat.r;
    });
    return { wrong: wrong, right: right, total: wrong + right };
}

function buildPlan() {
    var weak = weakLessons(3).map(function (w) { return LESSON_MAP[w.slug]; }).filter(Boolean);
    var pool = DATA.lessons.filter(function (l) { return l.track === 'curriculum'; });
    var rotation = pool.slice(0, 4);
    var days = WEEK_DAYS.map(function (day, index) {
        var lesson = weak[index] || rotation[index % rotation.length];
        var tasks = [];
        if (day === 'الجمعة') {
            tasks.push({ kind: 'مراجعة', title: 'مراجعة أخطاء الأسبوع', detail: S.mistakes.length ? num(S.mistakes.length) + ' سؤالًا في سجل الأخطاء' : 'لا أخطاء مسجلة، راجع درسًا واحدًا فقط', action: 'mistakes' });
            tasks.push({ kind: 'راحة', title: 'يوم أخف', detail: 'قراءة حرة عشر دقائق، بلا واجبات جديدة' });
        } else {
            tasks.push({ kind: 'محاضرة', title: shortTitle(lesson.title), detail: 'شاهد شرح الفكرة الأولى وأمثلتها، ثم طبّق عليها', action: 'lecture', slug: lesson.slug });
            tasks.push({ kind: 'تدريب', title: 'تدريب من الدرس', detail: '١٠ أسئلة مستوى متوسط', action: 'exam', slug: lesson.slug, lvl: 2 });
            if (index === 3 || index === 6) {
                tasks.push({ kind: 'قياس', title: 'امتحان قصير', detail: '١٥ سؤالًا من كل ما درسته هذا الأسبوع', action: 'exam-all' });
            }
        }
        return { day: day, tasks: tasks };
    });
    S.plan = { at: Date.now(), days: days };
    save('sf.plan', S.plan);
    return S.plan;
}

function viewPlan() {
    var plan = S.plan && S.plan.days && S.plan.days.length === 7 ? S.plan : buildPlan();
    var weak = weakLessons(3);
    var out = group('خطة المذاكرة', 'خطة الأسبوع',
        '<p>الخطة تُبنى من أخطائك ومن دروس المنهج: كل يوم درس مع محاضرته وتدريبه، ومراجعة أخطاء، وامتحان قصير في منتصف الأسبوع وآخره.</p>' +
        (weak.length ? '<p class="caption">الدروس التي تحتاج تركيزًا: ' + weak.map(function (w) { return esc(shortTitle(w.title)); }).join('، ') + '</p>' : '<p class="caption">لا توجد أخطاء مسجلة بعد، فالخطة تدور على دروس المنهج بالترتيب.</p>') +
        '<div class="actions"><button type="button" class="btn btn-2 btn-sm" data-act="plan-refresh">جدّد الخطة</button>' +
        '<button type="button" class="btn btn-2 btn-sm" data-act="print">اطبع الخطة</button></div>');

    var sheet = '<div class="sheet" id="plan-sheet"><h2 class="sheet-title">خطة مذاكرة أسبوعية' + (S.student ? ' — ' + esc(S.student) : '') + '</h2>' +
        '<p class="sheet-meta">مبنية على ' + num(S.stats.asked || 0) + ' سؤالًا محلولًا، و' + num(S.mistakes.length) + ' سؤالًا في سجل الأخطاء</p>' +
        '<div class="plan-grid">' + plan.days.map(function (day) {
            return '<div class="plan-day"><p class="plan-day-name">' + esc(day.day) + '</p>' +
                day.tasks.map(function (task) {
                    var button = task.action === 'lecture' ? '<a class="link" href="#/lecture/' + esc(task.slug) + '">افتح المحاضرة</a>'
                        : task.action === 'exam' ? '<button type="button" class="link" data-act="plan-exam" data-slug="' + esc(task.slug) + '" data-lvl="' + (task.lvl || 0) + '">ابدأ التدريب</button>'
                        : task.action === 'exam-all' ? '<button type="button" class="link" data-act="plan-exam-all">ابدأ الامتحان</button>'
                        : task.action === 'mistakes' ? '<a class="link" href="#/mistakes">افتح أخطائي</a>' : '';
                    return '<div class="plan-task"><span class="plan-kind">' + esc(task.kind) + '</span>' +
                        '<p class="plan-title">' + esc(task.title) + '</p>' +
                        '<p class="plan-detail">' + esc(task.detail) + '</p>' + button + '</div>';
                }).join('') + '</div>';
        }).join('') + '</div></div>';

    return out + sheet;
}

function weeklyAttempts() {
    var since = Date.now() - 7 * 24 * 3600 * 1000;
    return (S.stats.attempts || []).filter(function (a) { return a.at >= since; });
}

function viewReport() {
    var week = weeklyAttempts();
    var correct = week.reduce(function (sum, a) { return sum + a.correct; }, 0);
    var total = week.reduce(function (sum, a) { return sum + a.total; }, 0);
    var percent = pct(correct, total);
    var weak = weakLessons(3);
    var lessonsDone = {};
    week.forEach(function (a) { lessonsDone[a.label] = true; });
    var verdict = !total ? 'لا توجد محاولات هذا الأسبوع' : percent >= 90 ? 'مستوى ممتاز، واصل' : percent >= 75 ? 'مستوى جيد جدًا، يحتاج تثبيتًا' : percent >= 60 ? 'مستوى جيد، يحتاج مراجعة الدروس الضعيفة' : 'يحتاج متابعة قريبة ومراجعة يومية';

    var head = group('التقرير الأسبوعي', 'تقرير آخر سبعة أيام',
        '<p>ورقة جاهزة للطباعة، تعرض نشاط الأسبوع ونسبته والدروس التي تحتاج مراجعة.</p>' +
        '<div class="actions"><button type="button" class="btn" data-act="print">اطبع التقرير</button>' +
        '<a class="btn btn-2" href="#/parent">صفحة ولي الأمر</a></div>' +
        facts([
            { label: 'محاولات هذا الأسبوع', value: num(week.length) },
            { label: 'أسئلة محلولة', value: num(total) },
            { label: 'إجابات صحيحة', value: num(correct) },
            { label: 'النسبة', value: num(percent) + ' بالمئة' }
        ]));

    var sheet = '<div class="sheet" id="report-sheet">' +
        '<div class="paper-head"><div><p class="paper-school">مدرسة ابن رشد — لغتي الجميلة، أ/ شريف الدمرداش</p>' +
        '<h2 class="sheet-title">تقرير أسبوعي</h2>' +
        '<p class="sheet-meta">الطالب: ' + esc(S.student || '—') + '، آخر سبعة أيام، ' + esc(fmtDay(Date.now())) + '</p></div>' +
        '<div class="paper-fields"><p>الصف: ................</p><p>المعلم: أ/ شريف الدمرداش</p></div></div>' +
        facts([
            { label: 'المحاولات', value: num(week.length) },
            { label: 'الأسئلة', value: num(total) },
            { label: 'الصحيحة', value: num(correct) },
            { label: 'النسبة', value: num(percent) + ' بالمئة' },
            { label: 'التقدير', value: verdict }
        ]) +
        '<h3 class="sheet-sub">محاولات الأسبوع</h3>' +
        (week.length ? '<div class="table">' + week.slice().reverse().map(function (a) {
            return '<div class="table-row"><span>' + esc(a.label) + '</span><span>' + esc(a.mode) + '</span>' +
                '<span>' + num(a.correct) + ' من ' + num(a.total) + '</span><span>' + num(pct(a.correct, a.total)) + '٪</span>' +
                '<span>' + esc(fmtDay(a.at)) + '</span></div>';
        }).join('') + '</div>' : '<p class="caption">لا توجد محاولات مسجلة في آخر سبعة أيام.</p>') +
        '<h3 class="sheet-sub">يحتاج مراجعة</h3>' +
        (weak.length ? '<ul class="bullet">' + weak.map(function (w) {
            var acc = lessonAccuracy(w.slug);
            return '<li>' + esc(shortTitle(w.title)) + ' — ' + num(acc.wrong) + ' خطأ من ' + num(acc.total) + ' محاولة</li>';
        }).join('') + '</ul>' : '<p class="caption">لا توجد دروس ضعيفة مسجلة.</p>') +
        '<h3 class="sheet-sub">ملاحظة المعلم</h3><p class="sheet-note">...........................................................................................................</p>' +
        '<div class="sign-row"><span>توقيع المعلم: ....................</span><span>توقيع ولي الأمر: ....................</span></div></div>';

    return head + sheet;
}
