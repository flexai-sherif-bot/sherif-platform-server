'use strict';

/* أحداث الواجهة */

function copyText(text, button) {
    function done(ok) {
        if (!button) return;
        var original = button.getAttribute('data-label') || button.textContent;
        button.setAttribute('data-label', original);
        button.textContent = ok ? 'تم النسخ' : 'تعذر النسخ';
        setTimeout(function () { button.textContent = original; }, 1800);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
        return;
    }
    var box = document.createElement('textarea');
    box.value = text;
    document.body.appendChild(box);
    box.select();
    try { document.execCommand('copy'); done(true); } catch (e) { done(false); }
    document.body.removeChild(box);
}

function joinLink(code) {
    return location.origin + location.pathname + '#/join/' + code;
}

function onClick(event) {
    var target = event.target.closest('[data-act]');
    if (!target) return;
    var act = target.getAttribute('data-act');
    var value = target.getAttribute('data-value');
    var slug = target.getAttribute('data-slug');

    if (act === 'grade') { S.grade = value; render(); }
    else if (act === 'mode') { S.mode = value; render(); }
    else if (act === 'lvl') { S.lvl = Number(value); render(); }
    else if (act === 'scope') {
        S.scope = value;
        if (value === 'unit' && !S.unitKey) S.unitKey = UNITS[0].key;
        if (value === 'lesson' && !S.pickLesson) S.pickLesson = DATA.lessons[0].slug;
        render();
    }
    else if (act === 'unit') { S.unitKey = value; render(); }
    else if (act === 'count') { S.count = Number(value); render(); }
    else if (act === 'pick-lesson') { S.pickLesson = slug; render(); }
    else if (act === 'lesson-exam') {
        S.exam = null;
        startExam({ scope: 'lesson', slug: slug, count: 10, mode: 'test', kind: 'lesson', label: shortTitle((LESSON_MAP[slug] || {}).title || '') });
    }
    else if (act === 'lesson-sheet') { S.ws.scope = 'lesson'; S.ws.slug = slug; go('/worksheet'); }
    else if (act === 'start') {
        var label = poolFor(S.scope).label;
        startExam({ scope: S.scope, slug: S.pickLesson, unitKey: S.unitKey, count: S.count, mode: S.mode, kind: 'exam', lvl: S.lvl, label: label });
    }
    else if (act === 'answer') {
        var exam = S.exam;
        if (!exam || exam.picked !== null) return;
        var index = Number(target.getAttribute('data-i'));
        exam.answers[exam.idx] = index;
        exam.picked = index;
        if (exam.mode === 'test' && exam.idx === exam.items.length - 1) { finishExam(); return; }
        render();
    }
    else if (act === 'next') {
        var current = S.exam;
        if (!current) return;
        if (current.idx + 1 >= current.items.length) { finishExam(); return; }
        current.idx += 1;
        current.picked = current.answers[current.idx];
        render();
    }
    else if (act === 'exam-new') { S.exam = null; go('/exam'); }
    else if (act === 'print') { window.print(); }
    else if (act === 'retry-mistakes') { S.exam = null; startExam({ scope: 'mistakes', count: 20, mode: 'practice', kind: 'mistakes', label: 'اختبر أخطائي' }); }
    else if (act === 'honor-add') {
        var correct = Number(target.getAttribute('data-correct'));
        var total = Number(target.getAttribute('data-total'));
        var name = S.student || 'طالب';
        S.honor = (S.honor || []).concat([{ name: name, correct: correct, total: total, at: Date.now(), cls: '' }]);
        save('sf.honor', S.honor);
        target.textContent = 'أُضيفت للوحة الشرف';
    }
    else if (act === 'honor-manual') {
        var nameInput = document.getElementById('honor-name');
        var scoreInput = document.getElementById('honor-score');
        var text = scoreInput && scoreInput.value ? scoreInput.value : '';
        var parts = text.replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }).match(/\d+/g) || [];
        if (!nameInput || !nameInput.value.trim() || parts.length < 2) return;
        S.honor = (S.honor || []).concat([{ name: nameInput.value.trim(), correct: Number(parts[0]), total: Number(parts[1]), at: Date.now(), cls: '' }]);
        save('sf.honor', S.honor);
        render();
    }
    else if (act === 'honor-del') {
        var sorted = honorSorted();
        var row = sorted[Number(target.getAttribute('data-i'))];
        S.honor = (S.honor || []).filter(function (item) { return item.at !== row.at; });
        save('sf.honor', S.honor);
        render();
    }
    else if (act === 'bank-grade') { S.grade = value; S.bankShown = 20; S.bankOpen = null; render(); }
    else if (act === 'bank-lvl') { S.lvl = Number(value); S.bankShown = 20; S.bankOpen = null; render(); }
    else if (act === 'bank-essay') { S.bankEssay = Number(value); S.bankShown = 20; S.bankOpen = null; render(); }
    else if (act === 'essay-start') { essayStart(Number(target.getAttribute('data-sec')) || 120); }
    else if (act === 'essay-reveal') {
        var model = document.getElementById('essay-model');
        if (model) model.style.display = 'block';
    }
    else if (act === 'bank-toggle') {
        var i = Number(target.getAttribute('data-i'));
        essayStop();
        S.bankOpen = S.bankOpen === i ? null : i;
        render();
    }
    else if (act === 'bank-more') { S.bankShown += 20; render(); }
    else if (act === 'bank-sheet') { S.ws.scope = 'lesson'; S.ws.slug = slug; go('/worksheet'); }
    else if (act === 'ws-scope') { S.ws.scope = value; render(); }
    else if (act === 'ws-lesson') { S.ws.slug = slug; render(); }
    else if (act === 'ws-grade') { S.ws.grade = value; render(); }
    else if (act === 'ws-lvl') { S.ws.lvl = Number(value); render(); }
    else if (act === 'ws-count') { S.ws.count = Number(value); render(); }
    else if (act === 'mistakes-exam') { startExam({ scope: 'mistakes', count: 20, mode: 'practice', kind: 'mistakes', label: 'اختبر أخطائي' }); }
    else if (act === 'mistakes-clear') { S.mistakes = []; save('sf.mistakes', S.mistakes); render(); }
    else if (act === 'plan-refresh') { buildPlan(); render(); }
    else if (act === 'plan-exam') {
        startExam({ scope: 'lesson', slug: slug, count: 10, mode: 'test', kind: 'plan', lvl: Number(target.getAttribute('data-lvl')) || 0, label: shortTitle((LESSON_MAP[slug] || {}).title || '') });
    }
    else if (act === 'plan-exam-all') { startExam({ scope: 'all', count: 15, mode: 'test', kind: 'plan', label: 'امتحان الأسبوع' }); }
    else if (act === 'parent-build') { S.parentBuilt = encodeCode(parentPayload()); render(); }
    else if (act === 'copy-parent') { copyText(document.getElementById('parent-code').value, target); }
    else if (act === 'copy-parent-link') { copyText(location.origin + location.pathname + '#/parent/' + document.getElementById('parent-code').value, target); }
    else if (act === 'cls-scope') { S.classForm.scope = value; render(); }
    else if (act === 'cls-grade') { S.classForm.grade = value; render(); }
    else if (act === 'cls-lesson') { S.classForm.slug = slug; render(); }
    else if (act === 'cls-unit') { S.classForm.unitKey = value; render(); }
    else if (act === 'cls-mode') { S.classForm.mode = value; render(); }
    else if (act === 'cls-lvl') { S.classForm.lvl = Number(value); render(); }
    else if (act === 'cls-count') { S.classForm.count = Number(value); render(); }
    else if (act === 'cls-create') {
        var f = S.classForm;
        var code = classCode();
        var label = f.scope === 'lesson' ? shortTitle((LESSON_MAP[f.slug] || {}).title || '') : f.scope === 'nafs' ? 'نافس' : f.scope === 'unit' ? 'وحدة' : 'كل المنهج';
        S.assignments = (S.assignments || []).concat([{ cls: f.cls, label: label, count: f.count, due: f.due, code: code, at: Date.now() }]);
        save('sf.assignments', S.assignments);
        render();
    }
    else if (act === 'cls-seed') { S.classForm.seed = Math.floor(Math.random() * 900000) + 100000; render(); }
    else if (act === 'copy-class') { copyText(document.getElementById('class-code').value, target); }
    else if (act === 'copy-class-link') { copyText(joinLink(document.getElementById('class-code').value), target); }
    else if (act === 'join-code') {
        var input = document.getElementById('join-code');
        var payload = decodeCode(input && input.value ? input.value : '');
        if (!payload || payload.t !== 'h') { if (input) input.value = 'كود غير صالح'; return; }
        location.hash = '#/join/' + input.value.trim();
    }
    else if (act === 'join-start') {
        var p = S.join;
        if (!p) return;
        startExam({
            scope: p.s === 'all' ? 'all' : p.s === 'nafs' ? 'nafs' : p.s === 'unit' ? 'unit' : 'lesson',
            slug: p.k, unitKey: p.k, count: p.n, mode: p.m || 'test', kind: 'class', lvl: Number(p.l) || 0,
            seed: p.sd, label: 'واجب ' + (p.c || 'الصف')
        });
    }
    else if (act === 'post-add') {
        var postInput = document.getElementById('post');
        var textValue = postInput && postInput.value ? postInput.value.trim() : '';
        if (!textValue) return;
        S.board = [{ at: Date.now(), text: textValue }].concat(S.board).slice(0, 30);
        save('sf.board', S.board);
        render();
    }
    else if (act === 'post-copy') { var post = S.board[Number(target.getAttribute('data-i'))]; if (post) copyText(post.text, target); }
    else if (act === 'lecture-diagnostic') {
        startExam({ scope: 'lesson', slug: slug, count: 5, mode: 'practice', kind: 'diagnostic', label: 'امتحان افتتاحي، ' + shortTitle((LESSON_MAP[slug] || {}).title || '') });
    }
    else if (act === 'lecture-homework') {
        startExam({ scope: 'lesson', slug: slug, count: 10, mode: 'test', kind: 'homework', label: 'واجب الدرس، ' + shortTitle((LESSON_MAP[slug] || {}).title || '') });
    }
    else if (act === 'lecture-idea') { lectureState().idea = Number(target.getAttribute('data-i')); render(); }
    else if (act === 'lecture-next-idea') { lectureState().idea += 1; render(); }
    else if (act === 'lecture-apply') {
        var lesson = LESSON_MAP[slug];
        var idea = lesson.cats[Number(target.getAttribute('data-i'))];
        startExam({ scope: 'lesson', slug: slug, count: 5, mode: 'practice', kind: 'idea', cat: idea, label: shortTitle(idea) + '، ' + shortTitle(lesson.title) });
    }
    else if (act === 'pref-night') {
        S.prefs.theme = S.prefs.theme === 'dark' ? 'light' : 'dark';
        save('sf.prefs', S.prefs);
        applyPrefs();
    }
    else if (act === 'pref-font-up') { S.prefs.font = Math.min(4, (S.prefs.font || 2) + 1); save('sf.prefs', S.prefs); applyPrefs(); }
    else if (act === 'pref-font-down') { S.prefs.font = Math.max(1, (S.prefs.font || 2) - 1); save('sf.prefs', S.prefs); applyPrefs(); }
}

function onInput(event) {
    var el = event.target;
    if (el.id === 'name') { S.student = el.value; save('sf.student', S.student); }
    if (el.id === 'cls-name' && S.classForm) { S.classForm.cls = el.value; }
    if (el.id === 'cls-due' && S.classForm) { S.classForm.due = el.value; }
    if (el.id === 'video-link') {
        var slug = el.getAttribute('data-slug');
        var url = el.value.trim();
        if (url) S.videos[slug] = url; else delete S.videos[slug];
        save('sf.videos', S.videos);
    }
    if (el.id === 'q') {
        S.query = el.value;
        S.bankShown = 20;
        S.bankOpen = null;
        var results = bankResults();
        var list = document.querySelector('.bank');
        if (list) list.innerHTML = bankItems(results);
        var caption = document.getElementById('bank-count');
        if (caption) caption.textContent = num(results.length) + ' سؤالًا مطابقًا';
        var more = document.getElementById('bank-more');
        if (more) more.style.display = S.bankShown < results.length ? '' : 'none';
    }
}

function onChange(event) {
    var el = event.target;
    if (el.id === 'cls-due' && S.classForm) { S.classForm.due = el.value; render(); }
    if (el.id === 'ws-lesson') { S.ws.slug = el.value; render(); }
    if (el.id === 'pick-lesson') { S.pickLesson = el.value; render(); }
    if (el.id === 'cls-lesson' && S.classForm) { S.classForm.slug = el.value; render(); }
}

function onKeyDown(event) {
    if (event.key !== 'Enter') return;
    var el = event.target;
    if (el.id === 'join-code') { event.preventDefault(); var btn = document.querySelector('[data-act="join-code"]'); if (btn) btn.click(); }
    if (el.id === 'post') { event.preventDefault(); var add = document.querySelector('[data-act="post-add"]'); if (add) add.click(); }
}


/* ---------- مؤقت الأسئلة المقالية ---------- */

var ESSAY_TICK = null;

function essayClock(sec) {
    var left = Math.max(0, Number(sec) || 0);
    var m = Math.floor(left / 60);
    var r = left % 60;
    return num(m) + ':' + num((r < 10 ? '0' : '') + r);
}

function essayStop() {
    if (ESSAY_TICK) { clearInterval(ESSAY_TICK); ESSAY_TICK = null; }
}

function essayStart(sec) {
    essayStop();
    var left = Math.max(120, Number(sec) || 120);
    var clock = document.getElementById('essay-clock');
    var startBtn = document.querySelector('[data-act="essay-start"]');
    if (clock) { clock.classList.remove('is-done'); clock.textContent = essayClock(left); }
    if (startBtn) startBtn.disabled = true;
    ESSAY_TICK = setInterval(function () {
        left -= 1;
        if (!document.getElementById('essay-clock')) { essayStop(); return; }
        if (left <= 0) {
            clock.textContent = 'انتهى الوقت';
            clock.classList.add('is-done');
            essayStop();
            return;
        }
        clock.textContent = essayClock(left);
    }, 1000);
}
