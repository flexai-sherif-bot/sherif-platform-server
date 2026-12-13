'use strict';

/* منصة أ/ شريف الدمرداش — النواة: الحالة، التخزين، الأدوات، التوجيه */

var DATA = null;
var UNITS = [];
var LESSON_MAP = {};

var S = {
    student: '',
    stats: { attempts: [], asked: 0, correct: 0 },
    mistakes: [],
    missStats: {},
    board: [],
    honor: [],
    assignments: [],
    videos: {},
    plan: null,
    grade: 'g3',
    lvl: 0,
    query: '',
    bankShown: 20,
    bankOpen: null,
    bankEssay: 0,
    mode: 'practice',
    scope: 'all',
    unitKey: '',
    pickLesson: '',
    count: 10,
    exam: null,
    lecture: null,
    route: '/',
    params: {},
    ws: { grade: 'g3', slug: '', lvl: 0, count: 12, key: true, scope: 'lesson' },
    parentCode: '',
    classCode: '',
    join: null,
    prefs: { theme: 'light', font: 2 }
};

/* ---------- التخزين ---------- */

function store(key, fallback) {
    try {
        var raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
        return fallback;
    }
}

function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
}

/* ---------- نصوص وأرقام ---------- */

function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
}

var AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

function num(value) {
    return String(value).replace(/\d/g, function (d) { return AR_DIGITS[Number(d)]; });
}

function pct(correct, total) {
    if (!total) return 0;
    return Math.round((correct / total) * 100);
}

function fmtDate(ts) {
    try {
        var d = new Date(ts);
        return d.toLocaleDateString('ar-SA', { day: 'numeric', month: 'long' }) + '، ' + d.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
        return '';
    }
}

function fmtDay(ts) {
    try {
        return new Date(ts).toLocaleDateString('ar-SA', { day: 'numeric', month: 'long' });
    } catch (e) {
        return '';
    }
}

function shortTitle(title) {
    var clean = String(title || '').replace(/[ً-ْـ]/g, '').replace(/\s+/g, ' ').trim();
    return clean.length > 46 ? clean.slice(0, 44) + '…' : clean;
}

/* ---------- ترميز الأكواد (واجب صف، تقرير ولي أمر) ---------- */

function b64encode(text) {
    var bytes = new TextEncoder().encode(text);
    var binary = '';
    bytes.forEach(function (b) { binary += String.fromCharCode(b); });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64decode(code) {
    var clean = String(code || '').replace(/-/g, '+').replace(/_/g, '/');
    while (clean.length % 4) clean += '=';
    var binary = atob(clean);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
}

function encodeCode(payload) {
    return 'SF1' + b64encode(JSON.stringify(payload));
}

function decodeCode(code) {
    try {
        var clean = String(code || '').trim().replace(/\s+/g, '');
        if (clean.indexOf('SF1') !== 0) return null;
        return JSON.parse(b64decode(clean.slice(3)));
    } catch (e) {
        return null;
    }
}

function seededRandom(seed) {
    var a = seed >>> 0;
    return function () {
        a += 0x6D2B79F5;
        var t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffleWith(items, rnd) {
    var copy = items.slice();
    var random = rnd || Math.random;
    for (var i = copy.length - 1; i > 0; i -= 1) {
        var j = Math.floor(random() * (i + 1));
        var tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
    }
    return copy;
}

function shuffle(items) { return shuffleWith(items, Math.random); }

/* ---------- بناء الوحدات ---------- */

var GRADES = [
    { code: 'g1', label: 'الأول الابتدائي', short: 'الأول', stage: 'primary' },
    { code: 'g2', label: 'الثاني الابتدائي', short: 'الثاني', stage: 'primary' },
    { code: 'g3', label: 'الثالث الابتدائي', short: 'الثالث', stage: 'primary' },
    { code: 'g4', label: 'الرابع الابتدائي', short: 'الرابع', stage: 'primary' },
    { code: 'g5', label: 'الخامس الابتدائي', short: 'الخامس', stage: 'primary' },
    { code: 'g6', label: 'السادس الابتدائي', short: 'السادس', stage: 'primary' },
    { code: 'g7', label: 'الأول المتوسط', short: 'الأول متوسط', stage: 'middle' },
    { code: 'g8', label: 'الثاني المتوسط', short: 'الثاني متوسط', stage: 'middle' },
    { code: 'g9', label: 'الثالث المتوسط', short: 'الثالث متوسط', stage: 'middle' },
    { code: 'g10', label: 'الأول الثانوي', short: 'الأول ثانوي', stage: 'high' },
    { code: 'g11', label: 'الثاني الثانوي', short: 'الثاني ثانوي', stage: 'high' },
    { code: 'g12', label: 'الثالث الثانوي', short: 'الثالث ثانوي', stage: 'high' }
];

var STAGES = [
    { value: 'primary', label: 'الابتدائي' },
    { value: 'middle', label: 'المتوسط' },
    { value: 'high', label: 'الثانوي' }
];

function gradeInfo(code) {
    return GRADES.filter(function (g) { return g.code === code; })[0] || null;
}

function gradeLabel(code) {
    var info = gradeInfo(code);
    return info ? info.label : '';
}

function stageFirst(stage) {
    var first = GRADES.filter(function (g) { return g.stage === stage; })[0];
    return first ? first.code : 'g1';
}

function lessonsInGrade(code) {
    return DATA.lessons.filter(function (lesson) { return lesson.track !== 'nafs' && lesson.grade === code; });
}

function gradePicker(current, act) {
    var info = gradeInfo(current) || gradeInfo('g3');
    var stageChips = chips(STAGES.map(function (stage) {
        return { value: stageFirst(stage.value), label: stage.label };
    }), stageFirst(info.stage), act);
    var gradeChips = chips(GRADES.filter(function (g) { return g.stage === info.stage; }).map(function (g) {
        return { value: g.code, label: g.short };
    }), info.code, act);
    return '<p class="group-label">المرحلة</p>' + stageChips + '<p class="group-label">الصف</p>' + gradeChips;
}

function mergeRemoteContent() {
    var timeout = new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 2500); });
    var request = fetch('/api/content', { cache: 'no-store' }).then(function (response) {
        return response.ok ? response.json() : null;
    }).catch(function () { return null; });
    return Promise.race([request, timeout]).then(function (extra) {
        if (!extra || !Array.isArray(extra.lessons)) return;
        extra.lessons.forEach(function (lesson) {
            var exists = DATA.lessons.some(function (item) { return item.slug === lesson.slug; });
            if (!exists) DATA.lessons.push(lesson);
        });
    });
}

function buildUnits() {
    var map = {};
    var list = [];
    DATA.lessons.forEach(function (lesson) {
        LESSON_MAP[lesson.slug] = lesson;
        var key = lesson.track === 'nafs' ? 'nafs' : lesson.grade + '-' + lesson.term + '-' + lesson.unit;
        if (!map[key]) {
            map[key] = { key: key, grade: lesson.grade, term: lesson.term, unit: lesson.unit, title: lesson.unitTitle, track: lesson.track, lessons: [] };
            list.push(map[key]);
        }
        map[key].lessons.push(lesson);
    });
    var order = ['g3-1-1', 'g3-1-2', 'g3-1-3', 'g3-1-4', 'g3-2-5', 'g4-1-1', 'nafs'];
    list.sort(function (a, b) {
        var ai = order.indexOf(a.key); var bi = order.indexOf(b.key);
        return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
    });
    UNITS = list;
}

function countOf(unit) {
    return unit.lessons.reduce(function (sum, lesson) { return sum + lesson.questions.length; }, 0);
}

function levelLabel(lvl) {
    return lvl === 1 ? 'سهل' : lvl === 2 ? 'متوسط' : 'صعب';
}

function poolFor(scope, opts) {
    var o = opts || {};
    if (scope === 'nafs') {
        var nafs = UNITS.filter(function (unit) { return unit.track === 'nafs'; })[0];
        return { questions: mcqList(flatten(nafs.lessons)), label: 'أسئلة نافس، ثالث ابتدائي' };
    }
    if (scope === 'unit') {
        var unit = UNITS.filter(function (u) { return u.key === (o.unitKey || S.unitKey); })[0] || UNITS[0];
        return { questions: mcqList(flatten(unit.lessons)), label: unit.title };
    }
    if (scope === 'lesson') {
        var lesson = LESSON_MAP[o.slug || S.pickLesson] || DATA.lessons[0];
        return { questions: mcqList(lesson.questions), label: shortTitle(lesson.title) };
    }
    if (scope === 'mistakes') {
        return { questions: S.mistakes.map(function (m) { return m.question; }), label: 'أخطائي' };
    }
    return { questions: mcqList(flatten(DATA.lessons)), label: 'كل المنهج' };
}

function flatten(lessons) {
    return lessons.reduce(function (all, lesson) {
        return all.concat(lesson.questions.map(function (q) { return withLesson(q, lesson); }));
    }, []);
}

function withLesson(q, lesson) {
    var copy = Object.assign({}, q);
    copy.slug = lesson.slug;
    copy.lessonTitle = lesson.title;
    copy.grade = lesson.grade;
    copy.track = lesson.track;
    return copy;
}

function lessonPool(lesson) {
    return mcqList(lesson.questions).map(function (q) { return withLesson(q, lesson); });
}

/* الأسئلة المقالية: تُعرض في بنك الأسئلة بمؤقت وإجابة نموذجية، ولا تدخل الامتحانات ذات الاختيارات */

function isEssay(q) { return !!(q && q.type === 'essay'); }

function mcqList(list) {
    return (list || []).filter(function (q) { return !isEssay(q); });
}

function essayList(list) {
    return (list || []).filter(function (q) { return isEssay(q); });
}

/* ---------- واجهة مشتركة ---------- */

function group(label, heading, inner) {
    return '<section class="group"><p class="group-label">' + esc(label) + '</p>' +
        (heading ? '<h2 class="group-heading">' + esc(heading) + '</h2>' : '') + inner + '</section>';
}

function rows(items) {
    return '<div class="rows">' + items.map(function (item) {
        return '<div class="row"><div class="row-main"><span class="row-name">' + esc(item.name) + '</span>' +
            (item.detail ? '<span class="row-detail">' + esc(item.detail) + '</span>' : '') + '</div>' +
            (item.value ? '<span class="row-value">' + esc(item.value) + '</span>' : '') + '</div>';
    }).join('') + '</div>';
}

function facts(items) {
    return '<div class="facts">' + items.map(function (item) {
        return '<div class="fact"><span class="fact-label">' + esc(item.label) + '</span><span class="fact-value">' + esc(item.value) + '</span></div>';
    }).join('') + '</div>';
}

function chips(options, current, act, extra) {
    return '<div class="chips">' + options.map(function (option) {
        return '<button type="button" class="chip' + (String(option.value) === String(current) ? ' is-on' : '') + '" data-act="' + act + '" data-value="' + esc(option.value) + '"' +
            (extra ? ' ' + extra : '') + '>' + esc(option.label) + '</button>';
    }).join('') + '</div>';
}

function selectField(id, options, current) {
    return '<select class="select" id="' + id + '">' + options.map(function (option) {
        return '<option value="' + esc(option.value) + '"' + (String(option.value) === String(current) ? ' selected' : '') + '>' + esc(option.label) + '</option>';
    }).join('') + '</select>';
}

function callout(title, body, tone) {
    return '<div class="callout ' + (tone || '') + '"><p class="callout-title">' + esc(title) + '</p>' + (body || '') + '</div>';
}

function fileRows(items) {
    return '<div class="file-list">' + items.map(function (item) {
        return '<div class="file-row"><div><p class="file-name">' + esc(item.name) + '</p><p class="file-note">' + esc(item.note) + '</p></div>' +
            '<a class="link" href="' + esc(item.href) + '" target="_blank" rel="noopener">' + esc(item.action || 'افتح') + '</a></div>';
    }).join('') + '</div>';
}

/* ---------- التفضيلات: الوضع الليلي وحجم الخط ---------- */

function applyPrefs() {
    var root = document.documentElement;
    root.setAttribute('data-theme', S.prefs.theme === 'dark' ? 'dark' : 'light');
    root.setAttribute('data-font', String(S.prefs.font || 2));
    var night = document.getElementById('pref-night');
    if (night) night.textContent = S.prefs.theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي';
}

/* ---------- التوجيه ---------- */

function currentRoute() {
    var hash = location.hash.replace(/^#/, '');
    return hash || '/';
}

function parseRoute(raw) {
    var query = {};
    var qIndex = raw.indexOf('?');
    if (qIndex >= 0) {
        raw.slice(qIndex + 1).split('&').forEach(function (pair) {
            if (!pair) return;
            var bits = pair.split('=');
            query[decodeURIComponent(bits[0])] = decodeURIComponent((bits[1] || '').replace(/\+/g, ' '));
        });
        raw = raw.slice(0, qIndex);
    }
    var parts = raw.split('/').filter(function (p) { return p.length; });
    if (!parts.length) return { route: '/', params: { query: query } };
    if (parts[0] === 'lecture' && parts[1]) return { route: '/lecture', params: { slug: parts[1] } };
    if (parts[0] === 'join' && parts[1]) return { route: '/join', params: { code: parts[1] } };
    if (parts[0] === 'parent') return { route: '/parent', params: { code: parts[1] || '', query: query } };
    if (parts[0] === 'reset') return { route: '/reset', params: { token: query.token || '', query: query } };
    if (parts[0] === 'page' && parts[1]) return { route: '/page', params: { id: parts[1], query: query } };
    return { route: '/' + parts[0], params: { query: query } };
}

var ROUTES = {
    '/': function () { return viewHome(); },
    '/courses': function () { return viewCourses(); },
    '/lessons': function () { return viewLessons(); },
    '/lecture': function () { return viewLecture(); },
    '/exam': function () { return viewExam(); },
    '/bank': function () { return viewBank(); },
    '/worksheet': function () { return viewWorksheet(); },
    '/mistakes': function () { return viewMistakes(); },
    '/plan': function () { return viewPlan(); },
    '/report': function () { return viewReport(); },
    '/parent': function () { return viewParent(); },
    '/class': function () { return viewClass(); },
    '/join': function () { return viewJoin(); },
    '/honor': function () { return viewHonor(); },
    '/files': function () { return viewFiles(); },
    '/stats': function () { return viewStats(); },
    '/community': function () { return viewCommunity(); }
};

function render() {
    if (typeof essayStop === 'function') essayStop();
    var parsed = parseRoute(currentRoute());
    S.route = parsed.route;
    S.params = parsed.params;
    S.routeQuery = parsed.params.query || {};
    if (typeof S.query !== 'string') S.query = '';
    if (S.route === '/join' && parsed.params.code) S.join = decodeCode(parsed.params.code);
    if (S.route === '/parent' && parsed.params.code) S.parentCode = parsed.params.code;
    var view = document.getElementById('view');
    var fn = ROUTES[S.route] || ROUTES['/'];
    view.innerHTML = fn();
    var links = document.querySelectorAll('#nav a');
    for (var i = 0; i < links.length; i += 1) {
        var route = links[i].getAttribute('data-route');
        if (route === S.route || (route !== '/' && S.route.indexOf(route) === 0)) links[i].classList.add('is-active');
        else links[i].classList.remove('is-active');
    }
    applyPrefs();
    window.scrollTo(0, 0);
}

function go(route) {
    if (location.hash === '#' + route) render();
    else location.hash = '#' + route;
}

/* ---------- التشغيل ---------- */

function boot() {
    fetch('assets/data.json').then(function (response) { return response.json(); }).then(function (data) {
        DATA = data;
        return mergeRemoteContent();
    }).then(function () {
        buildUnits();
        S.student = store('sf.student', '');
        S.stats = store('sf.stats', { attempts: [], asked: 0, correct: 0 });
        S.board = store('sf.board', []);
        S.mistakes = store('sf.mistakes', []);
        S.missStats = store('sf.miss', {});
        S.honor = store('sf.honor', []);
        S.assignments = store('sf.assignments', []);
        S.videos = store('sf.videos', {});
        S.plan = store('sf.plan', null);
        S.prefs = store('sf.prefs', { theme: 'light', font: 2 });
        S.pickLesson = DATA.lessons[0].slug;
        S.unitKey = UNITS[0].key;
        S.ws.slug = DATA.lessons[0].slug;
        document.addEventListener('click', onClick);
        document.addEventListener('input', onInput);
        document.addEventListener('change', onChange);
        document.addEventListener('keydown', onKeyDown);
        window.addEventListener('hashchange', render);
        window.addEventListener('scroll', function () {
            var bar = document.getElementById('sp');
            if (!bar) return;
            var max = document.documentElement.scrollHeight - window.innerHeight;
            bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, window.scrollY / max) : 0) + ')';
        }, { passive: true });
        render();
    }).catch(function (error) {
        document.getElementById('view').innerHTML = callout('تعذر تحميل بيانات المنصة', esc(String(error)), 'bad');
    });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') boot();
