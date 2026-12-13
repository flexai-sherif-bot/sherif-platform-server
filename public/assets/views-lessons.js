'use strict';

/* الصفحات الأساسية: الرئيسية، المقررات، الدروس، المحاضرة، الامتحانات وورقة الحل */

function viewHome() {
    var attempts = S.stats.attempts || [];
    var last = attempts.length ? attempts[attempts.length - 1] : null;
    var hero = '<div class="hero"><div class="hero-figure"><img src="assets/portrait.webp" alt="صورة الأستاذ شريف الدمرداش"></div>' +
        '<div class="hero-text"><p class="kicker">منصة تعليمية</p><h1 class="hero-name">أ/ شريف الدمرداش</h1>' +
        '<p class="hero-sub">منصة تعليمية لكل الصفوف والمراحل</p>' +
        '<p class="hero-line">اختر صفك ومرحلتك، احضر المحاضرة، تدرّب، وامتحن نفسك، وتابع تقدمك خطوة بخطوة.</p></div></div>';

    var entry = group('الدخول', '', '<p>اكتب اسمك لتبدأ. المنصة تحفظ تقدمك على هذا الجهاز، وتقدر تنقل تقريرك لولي أمرك بكود.</p>' +
        '<label class="field"><span>اسمك</span><input id="name" type="text" value="' + esc(S.student) + '" placeholder="اكتب اسمك"></label>' +
        '<div class="actions"><a class="btn" href="#/courses">ادخل المنصة</a><a class="btn btn-2" href="#/plan">خطة المذاكرة</a></div>');

    var quick = '<div class="tiles">' + [
        { href: '#/lessons', title: 'الدروس والمحاضرات', note: DATA.totals.lessons + ' درسًا بشرح مقسّم وتطبيق بعد كل فكرة', icon: '١' },
        { href: '#/exam', title: 'الامتحانات والواجبات', note: 'تدريب فوري أو امتحان بدرجة وورقة حل مفصّلة', icon: '٢' },
        { href: '#/mistakes', title: 'أخطائي', note: (S.mistakes.length ? S.mistakes.length + ' سؤالًا في سجل الأخطاء' : 'كل خطأ يُسجَّل هنا لتراجعه'), icon: '٣' },
        { href: '#/bank', title: 'بنك الأسئلة وورقة العمل', note: DATA.totals.questions + ' سؤالًا مع ورقة عمل للطباعة', icon: '٤' },
        { href: '#/plan', title: 'خطة مذاكرة أسبوعية', note: 'سبعة أيام مبنية على أخطائك ودروسك', icon: '٥' },
        { href: '#/parent', title: 'صفحة ولي الأمر', note: 'كود يعرض تقدم الطالب لأي جهاز', icon: '٦' },
        { href: '#/class', title: 'واجب صف بكود', note: 'الأستاذ ينشئ كودًا، والطلاب يدخلونه', icon: '٧' },
        { href: '#/honor', title: 'لوحة شرف الصف', note: 'نتائج الطلاب مرتبة بالنسب', icon: '٨' },
        { href: '#/report', title: 'التقرير الأسبوعي', note: 'ورقة جاهزة للطباعة لولي الأمر', icon: '٩' }
    ].map(function (tile) {
        return '<a class="tile" href="' + esc(tile.href) + '"><span class="tile-icon">' + esc(tile.icon) + '</span>' +
            '<span class="tile-title">' + esc(tile.title) + '</span><span class="tile-note">' + esc(tile.note) + '</span></a>';
    }).join('') + '</div>';

    var status = group('حالتك الآن', S.student ? 'أهلًا بك يا ' + S.student : 'ملخص سريع', facts([
        { label: 'محاولات مسجلة', value: num(attempts.length) },
        { label: 'أسئلة حللتها', value: num(S.stats.asked || 0) },
        { label: 'أسئلة في سجل الأخطاء', value: num(S.mistakes.length) },
        { label: 'آخر محاولة', value: last ? last.correct + ' من ' + last.total + '، ' + fmtDay(last.at) : 'لا توجد بعد' }
    ]));

    return hero + entry + quick + status +
        facts([
            { label: 'دروس المنهج ونافس', value: DATA.totals.lessons + ' درسًا' },
            { label: 'أسئلة في البنك', value: DATA.totals.questions + ' سؤالًا' },
            { label: 'سهل ومتوسط وصعب', value: num(DATA.totals.easy) + ' / ' + num(DATA.totals.medium) + ' / ' + num(DATA.totals.hard) },
            { label: 'أسئلة نافس', value: DATA.totals.nafs + ' سؤالًا' }
        ]);
}

function viewCourses() {
    var out = group('الصفوف والمقررات', '', '<p>كل صف مقسوم إلى فصول دراسية، ثم وحدات، ثم دروس. افتح الدرس لتحضر المحاضرة أو تبدأ التدريب.</p>');
    STAGES.forEach(function (stage) {
        var stageInner = '';
        GRADES.filter(function (g) { return g.stage === stage.value; }).forEach(function (grade) {
            var units = UNITS.filter(function (unit) { return unit.grade === grade.code && unit.track === 'curriculum'; });
            var inner = '';
            [1, 2].forEach(function (term) {
                var termUnits = units.filter(function (unit) { return unit.term === term; });
                if (!termUnits.length) return;
                inner += '<p class="group-label">الفصل الدراسي ' + (term === 1 ? 'الأول' : 'الثاني') + '</p>' +
                    rows(termUnits.map(function (unit) {
                        return { name: unit.title, detail: unit.lessons.length + ' دروس، ' + countOf(unit) + ' سؤالًا', value: 'الوحدة ' + num(unit.unit) };
                    }));
            });
            stageInner += group(grade.label, '', inner || '<p class="caption">لا يوجد محتوى لهذا الصف بعد، ويُضاف تباعًا.</p>');
        });
        out += group('مرحلة', stage.label, stageInner);
    });
    var nafs = UNITS.filter(function (unit) { return unit.track === 'nafs'; })[0];
    out += group('اختبارات نافس', 'نافس، ثالث ابتدائي', rows(nafs.lessons.map(function (lesson) {
        return { name: lesson.title, detail: lesson.questions.length + ' سؤالًا', value: 'نافس' };
    })));
    out += '<a class="btn" href="#/lessons">افتح قائمة الدروس</a>';
    return out;
}

function viewLessons() {
    var out = group('الدروس', '', gradePicker(S.grade === 'nafs' ? 'g3' : S.grade, 'grade') +
        chips([{ value: 'nafs', label: 'نافس، ثالث ابتدائي' }], S.grade === 'nafs' ? 'nafs' : '', 'grade') +
        '<p class="caption">كل درس فيه محاضرة مقسّمة: امتحان افتتاحي، ثم شرح كل فكرة بأمثلتها، ثم تطبيق بعد كل فكرة، ثم واجب.</p>');

    var units = UNITS.filter(function (unit) {
        return S.grade === 'nafs' ? unit.track === 'nafs' : unit.grade === S.grade && unit.track === 'curriculum';
    });
    if (!units.length) out += callout('لا يوجد محتوى لهذا الصف بعد', 'المحتوى يُضاف تدريجيًا لكل الصفوف والمراحل. اختر صفًا آخر الآن.');
    units.forEach(function (unit) {
        var inner = '<div class="lesson-list">' + unit.lessons.map(function (lesson) {
            return '<div class="lesson-row"><div class="lesson-main"><p class="lesson-title">' + esc(lesson.title) + '</p>' +
                '<p class="lesson-meta">' + esc(lesson.kind) + '، ' + num(lesson.questions.length) + ' سؤالًا' +
                '، سهل ' + num(lesson.levels[1]) + ' ومتوسط ' + num(lesson.levels[2]) + ' وصعب ' + num(lesson.levels[3]) + '</p>' +
                '<p class="lesson-meta">' + lesson.cats.length + ' فكرة: ' + esc(lesson.cats.slice(0, 4).join('، ')) + '</p></div>' +
                '<div class="lesson-actions">' +
                '<a class="btn btn-sm" href="#/lecture/' + esc(lesson.slug) + '">المحاضرة</a>' +
                '<button type="button" class="btn btn-2 btn-sm" data-act="lesson-exam" data-slug="' + esc(lesson.slug) + '">امتحن نفسك</button>' +
                '<button type="button" class="btn btn-3 btn-sm" data-act="lesson-sheet" data-slug="' + esc(lesson.slug) + '">ورقة عمل</button>' +
                '<a class="link" href="' + esc(lesson.gamesUrl) + '" target="_blank" rel="noopener">ألعابه</a></div></div>';
        }).join('') + '</div>';
        out += group(unit.lessons.length + ' دروس، ' + num(countOf(unit)) + ' سؤالًا', unit.title, inner);
    });
    return out;
}

/* ---------- المحاضرة ---------- */

function lectureState() {
    if (!S.lecture || S.lecture.slug !== S.params.slug) S.lecture = { slug: S.params.slug, idea: 0, checked: false };
    return S.lecture;
}

function viewLecture() {
    var lesson = LESSON_MAP[S.params.slug] || DATA.lessons[0];
    var st = lectureState();
    var ideas = lesson.cats.map(function (cat) {
        return { cat: cat, questions: mcqList(lesson.questions.filter(function (q) { return q.c === cat; })) };
    }).filter(function (idea) { return idea.questions.length; });
    if (!ideas.length) ideas = [{ cat: lesson.cats[0] || 'الدرس', questions: [] }];
    var idea = ideas[Math.min(st.idea, ideas.length - 1)];
    var video = S.videos[lesson.slug] || '';
    var searchUrl = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(lesson.videoQuery);

    var head = group(lesson.title, 'محاضرة الدرس',
        '<p class="caption">' + esc(lesson.intro || '') + '</p>' +
        facts([
            { label: 'الأسئلة', value: num(lesson.questions.length) },
            { label: 'الأفكار', value: num(ideas.length) },
            { label: 'سهل / متوسط / صعب', value: num(lesson.levels[1]) + ' / ' + num(lesson.levels[2]) + ' / ' + num(lesson.levels[3]) }
        ]) +
        '<div class="actions">' +
        '<button type="button" class="btn" data-act="lecture-diagnostic" data-slug="' + esc(lesson.slug) + '">ابدأ بالامتحان الافتتاحي (' + num(Math.min(5, lesson.questions.length)) + ' أسئلة)</button>' +
        '<button type="button" class="btn btn-2" data-act="lecture-homework" data-slug="' + esc(lesson.slug) + '">واجب الدرس (' + num(Math.min(10, lesson.questions.length)) + ' أسئلة)</button>' +
        '</div>' +
        '<p class="caption">الامتحان الافتتاحي يقيس مستواك قبل الشرح، والواجب يختم الدرس بعد كل الأفكار.</p>');

    var videoBox = group('شرح مصوّر', 'فيديو الدرس',
        '<p>رابط شرح الدرس على يوتيوب. الأستاذ يقدر يحفظ رابط فيديو معيّن لكل درس، ولو مفيش رابط محفوظ يفتح البحث باسم الدرس.</p>' +
        '<div class="actions">' +
        '<a class="btn btn-2 btn-sm" href="' + esc(video || searchUrl) + '" target="_blank" rel="noopener">' + (video ? 'افتح الفيديو المحفوظ' : 'ابحث عن شرح الدرس') + '</a>' +
        (video ? '<a class="link" href="' + esc(searchUrl) + '" target="_blank" rel="noopener">بحث يوتيوب</a>' : '') +
        '</div>' +
        '<label class="field"><span>رابط فيديو شرح لهذا الدرس (اختياري)</span>' +
        '<input id="video-link" data-slug="' + esc(lesson.slug) + '" type="text" value="' + esc(video) + '" placeholder="https://www.youtube.com/watch?v=..."></label>');

    var tabs = '<div class="chips">' + ideas.map(function (item, index) {
        return '<button type="button" class="chip' + (index === st.idea ? ' is-on' : '') + '" data-act="lecture-idea" data-i="' + index + '">' +
            esc(shortTitle(item.cat)) + ' (' + num(item.questions.length) + ')</button>';
    }).join('') + '</div>';

    var examples = idea.questions.slice(0, 2).map(function (q) {
        return '<div class="example"><p class="example-q">' + esc(q.q) + '</p>' +
            '<p class="example-a">' + esc(q.a) + '</p>' +
            (q.why ? '<p class="caption">' + esc(q.why) + '</p>' : '') + '</div>';
    }).join('');

    var explanation = group('الفكرة ' + num(st.idea + 1) + ' من ' + num(ideas.length), idea.cat,
        tabs +
        '<p>الشرح مبني على أمثلة الفكرة من الدرس نفسه، وبعدها تطبيق مباشر عليها.</p>' +
        '<div class="examples">' + examples + '</div>' +
        '<div class="actions">' +
        '<button type="button" class="btn" data-act="lecture-apply" data-slug="' + esc(lesson.slug) + '" data-i="' + st.idea + '">تطبيق بعد هذه الفكرة (٥ أسئلة)</button>' +
        (st.idea + 1 < ideas.length ? '<button type="button" class="btn btn-2" data-act="lecture-next-idea">الفكرة التالية</button>' : '') +
        '</div>');

    return head + videoBox + explanation;
}

/* ---------- الامتحان ---------- */

function buildItems(questions, mode, seed) {
    var rnd = seed ? seededRandom(seed) : Math.random;
    return questions.map(function (question) {
        var opts = shuffleWith([question.a].concat(question.w), rnd);
        return {
            qid: question.id,
            q: question.q,
            opts: opts,
            correct: opts.indexOf(question.a),
            why: question.why,
            cat: question.c,
            lvl: question.lvl,
            slug: question.slug,
            lesson: shortTitle(question.lessonTitle || '')
        };
    });
}

function startExam(spec) {
    var pool = poolFor(spec.scope, { slug: spec.slug, unitKey: spec.unitKey });
    var questions = pool.questions;
    if (spec.lvl) questions = questions.filter(function (q) { return q.lvl === spec.lvl; });
    if (spec.cat) questions = questions.filter(function (q) { return q.c === spec.cat; });
    if (!questions.length) questions = pool.questions;
    var rnd = spec.seed ? seededRandom(spec.seed) : Math.random;
    var picked = shuffleWith(questions, rnd).slice(0, Math.min(spec.count || 10, questions.length));
    var items = buildItems(picked, spec.mode, spec.seed ? spec.seed + 7 : 0);
    S.exam = {
        items: items,
        idx: 0,
        picked: null,
        answers: items.map(function () { return null; }),
        mode: spec.mode || 'practice',
        kind: spec.kind || 'exam',
        label: spec.label || pool.label,
        classInfo: spec.classInfo || null,
        finished: false,
        at: Date.now()
    };
    go('/exam');
    render();
}

function viewExam() {
    var exam = S.exam;
    if (exam && exam.finished) return examResult(exam);

    if (exam) {
        var item = exam.items[exam.idx];
        var answered = exam.picked !== null;
        var reveal = exam.mode === 'practice' && answered;
        var options = item.opts.map(function (option, index) {
            var cls = 'option';
            if (reveal) {
                if (index === item.correct) cls += ' correct';
                else if (index === exam.picked) cls += ' wrong';
            } else if (answered && index === exam.picked) cls += ' picked';
            return '<button type="button" class="' + cls + '" data-act="answer" data-i="' + index + '"' + (answered ? ' disabled' : '') + '>' +
                '<span class="option-mark">' + ['أ', 'ب', 'ج', 'د'][index] + '</span><span class="option-text">' + esc(option) + '</span></button>';
        }).join('');
        var feedback = '';
        if (reveal) {
            var right = exam.picked === item.correct;
            feedback = callout(right ? 'إجابة صحيحة' : 'إجابة غير صحيحة',
                right ? esc(item.why || 'أحسنت.') : 'الإجابة الصحيحة: ' + esc(item.opts[item.correct]) + (item.why ? '. ' + esc(item.why) : ''), right ? 'good' : 'bad');
        }
        var nextButton = answered
            ? '<button type="button" class="btn" data-act="next">' + (exam.idx + 1 === exam.items.length ? 'اعرض النتيجة' : 'السؤال التالي') + '</button>'
            : '';
        return group(exam.label + '، سؤال ' + num(exam.idx + 1) + ' من ' + num(exam.items.length),
            exam.mode === 'practice' ? 'واجب تدريبي' : 'امتحان',
            '<p><span class="cat">' + esc(item.cat) + '</span> <span class="lvl lvl-' + item.lvl + '">' + levelLabel(item.lvl) + '</span></p>' +
            '<p class="question">' + esc(item.q) + '</p>' +
            '<div class="options">' + options + '</div>' + feedback +
            '<div class="actions">' + nextButton + '</div>' +
            '<p class="caption">' + (exam.mode === 'test' ? 'الإجابات تظهر في النهاية مع ورقة حل مفصّلة.' : 'تعرف الإجابة الصحيحة بعد كل سؤال.') + '</p>');
    }

    var out = group('ابدأ من هنا', 'الامتحانات والواجبات',
        '<p>الواجب التدريبي يعرض الإجابة الصحيحة بعد كل سؤال. الامتحان يجمع إجاباتك ويعرض النتيجة وورقة حل مفصّلة بكل سؤال.</p>' +
        '<p class="group-label">النوع</p>' + chips([
            { value: 'practice', label: 'واجب تدريبي' },
            { value: 'test', label: 'امتحان' }
        ], S.mode, 'mode') +
        '<p class="group-label">المجال</p>' + chips([
            { value: 'lesson', label: 'درس واحد' },
            { value: 'unit', label: 'وحدة كاملة' },
            { value: 'nafs', label: 'نافس' },
            { value: 'all', label: 'كل المنهج' }
        ], S.scope, 'scope') +
        '<p class="group-label">المستوى</p>' + chips([
            { value: '0', label: 'كل المستويات' },
            { value: '1', label: 'سهل' },
            { value: '2', label: 'متوسط' },
            { value: '3', label: 'صعب' }
        ], String(S.lvl), 'lvl'));

    if (S.scope === 'lesson' || S.scope === 'unit') out += gradePicker(S.grade === 'nafs' ? 'g3' : S.grade, 'grade');
    if (S.scope === 'lesson') {
        var gradeLessons = DATA.lessons.filter(function (lesson) {
            return S.grade === 'nafs' ? lesson.track === 'nafs' : (lesson.track === 'curriculum' && lesson.grade === S.grade);
        });
        if (!gradeLessons.length) gradeLessons = DATA.lessons;
        if (!gradeLessons.some(function (lesson) { return lesson.slug === S.pickLesson; })) S.pickLesson = gradeLessons[0].slug;
        out += '<label class="field"><span>الدرس</span>' + selectField('pick-lesson', gradeLessons.map(function (lesson) {
            return { value: lesson.slug, label: shortTitle(lesson.title) + ' (' + lesson.questions.length + ')' };
        }), S.pickLesson) + '</label>';
    }
    if (S.scope === 'unit') {
        var gradeUnits = UNITS.filter(function (unit) {
            return S.grade === 'nafs' ? unit.track === 'nafs' : (unit.track === 'curriculum' && unit.grade === S.grade);
        });
        if (!gradeUnits.length) gradeUnits = UNITS;
        out += chips(gradeUnits.map(function (unit) { return { value: unit.key, label: unit.title }; }), S.unitKey || gradeUnits[0].key, 'unit');
    }
    out += '<p class="group-label">عدد الأسئلة</p>' + chips([
        { value: '10', label: '١٠' },
        { value: '20', label: '٢٠' },
        { value: '30', label: '٣٠' }
    ], String(S.count), 'count') +
        '<div class="actions"><button type="button" class="btn" data-act="start">ابدأ الآن</button>' +
        '<a class="btn btn-2" href="#/class">واجب صف بكود</a></div>' +
        '<p class="caption">المتاح الآن ' + num(DATA.totals.questions) + ' سؤالًا. الأسئلة تُختار عشوائيًا في كل محاولة.</p>';
    return out;
}

function examResult(exam) {
    var correct = exam.answers.reduce(function (sum, answer, index) { return sum + (answer === exam.items[index].correct ? 1 : 0); }, 0);
    var percent = pct(correct, exam.items.length);
    var wrong = exam.items.filter(function (item, index) { return exam.answers[index] !== item.correct; });
    var gradeText = percent >= 90 ? 'ممتاز' : percent >= 75 ? 'جيد جدًا' : percent >= 60 ? 'جيد' : 'يحتاج مراجعة';

    var summary = group(exam.label, 'النتيجة',
        '<p class="question">أجبت عن ' + num(correct) + ' من ' + num(exam.items.length) + ' إجابة صحيحة، أي ' + num(percent) + ' بالمئة.</p>' +
        facts([
            { label: 'النوع', value: exam.mode === 'practice' ? 'واجب تدريبي' : 'امتحان' },
            { label: 'الدرجة', value: num(correct) + ' من ' + num(exam.items.length) },
            { label: 'النسبة', value: num(percent) + ' بالمئة' },
            { label: 'التقدير', value: gradeText },
            { label: 'التاريخ', value: fmtDate(exam.at) }
        ]) +
        '<div class="actions">' +
        '<button type="button" class="btn" data-act="exam-new">محاولة جديدة</button>' +
        '<button type="button" class="btn btn-2" data-act="print">اطبع ورقة الحل</button>' +
        (wrong.length ? '<button type="button" class="btn btn-2" data-act="retry-mistakes">اختبر أخطائي (' + num(wrong.length) + ')</button>' : '') +
        '<button type="button" class="btn btn-3" data-act="honor-add" data-correct="' + correct + '" data-total="' + exam.items.length + '">أضف نتيجتي للوحة الشرف</button>' +
        '</div>');

    var sheet = '<div class="sheet" id="answer-sheet">' +
        '<h2 class="sheet-title">ورقة حل مفصّلة</h2>' +
        '<p class="sheet-meta">' + esc(exam.label) + '، ' + num(exam.items.length) + ' سؤالًا، ' + num(correct) + ' صحيحة، ' + num(percent) + ' بالمئة، ' + esc(fmtDate(exam.at)) + '</p>' +
        exam.items.map(function (item, index) {
            var answer = exam.answers[index];
            var ok = answer === item.correct;
            return '<div class="sheet-row ' + (ok ? 'ok' : 'no') + '">' +
                '<p class="sheet-q"><span class="sheet-n">' + num(index + 1) + '.</span> ' + esc(item.q) +
                ' <span class="lvl lvl-' + item.lvl + '">' + levelLabel(item.lvl) + '</span></p>' +
                '<p class="sheet-line"><span class="sheet-label">إجابتك:</span> ' +
                (answer === null ? '<span class="muted">لم تُجب</span>' : esc(item.opts[answer])) +
                (answer !== null ? (ok ? ' <span class="tick">صحيحة</span>' : ' <span class="cross">خطأ</span>') : '') + '</p>' +
                (ok ? '' : '<p class="sheet-line"><span class="sheet-label">الإجابة الصحيحة:</span> <span class="right">' + esc(item.opts[item.correct]) + '</span></p>') +
                (item.why ? '<p class="sheet-why">' + esc(item.why) + '</p>' : '') +
                '<p class="sheet-src">' + esc(item.cat) + (item.lesson ? '، ' + esc(item.lesson) : '') + '</p>' +
                '</div>';
        }).join('') + '</div>';

    return summary + sheet;
}

function recordMistake(item, wasRight) {
    var key = item.qid;
    if (!key) return;
    var stat = S.missStats[key] || { w: 0, r: 0, q: item.q, slug: item.slug, cat: item.cat, lvl: item.lvl };
    if (wasRight) stat.r += 1; else stat.w += 1;
    stat.at = Date.now();
    S.missStats[key] = stat;
    save('sf.miss', S.missStats);

    if (wasRight) {
        if (stat.w > 0 && stat.r >= stat.w) {
            S.mistakes = S.mistakes.filter(function (m) { return m.question.id !== key; });
            save('sf.mistakes', S.mistakes);
        }
        return;
    }
    var exists = S.mistakes.some(function (m) { return m.question.id === key; });
    if (!exists) {
        S.mistakes = [{ question: Object.assign({}, item, { id: key }), at: Date.now() }].concat(S.mistakes).slice(0, 300);
        save('sf.mistakes', S.mistakes);
    }
}

function finishExam() {
    var exam = S.exam;
    var correct = exam.answers.reduce(function (sum, answer, index) { return sum + (answer === exam.items[index].correct ? 1 : 0); }, 0);
    exam.items.forEach(function (item, index) {
        if (exam.answers[index] === null) return;
        recordMistake(item, exam.answers[index] === item.correct);
    });
    exam.finished = true;
    S.stats.asked = (S.stats.asked || 0) + exam.items.length;
    S.stats.correct = (S.stats.correct || 0) + correct;
    S.stats.attempts = (S.stats.attempts || []).concat([{
        at: Date.now(), label: exam.label, mode: exam.mode === 'practice' ? 'واجب' : 'امتحان',
        total: exam.items.length, correct: correct, kind: exam.kind
    }]).slice(-60);
    save('sf.stats', S.stats);
    render();
}
