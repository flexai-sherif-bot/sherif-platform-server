'use strict';
/* منصة أ/ شريف الدمرداش — سيرفر: حسابات، مزامنة، لوحة معلم، مجتمع، محفظة */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');
const mailer = require('./mailer');

const PORT = process.env.PORT || 3000;
const TEACHER_CODE = process.env.TEACHER_CODE || 'SHERIF-TEACHER';
const PUBLIC = path.join(__dirname, 'public');
const SESSION_DAYS = 60;
const RESET_MINUTES = 30;
const PUBLIC_URL = process.env.PUBLIC_URL || '';

const PACKAGES = [
    { id: 'review', title: 'باقة المراجعة', credits: 60, price: '٦٠ ر.س', days: 30, perks: ['تصحيح آلي كامل', 'تقرير أسبوعي لولي الأمر', 'مراجعة الأخطاء'] },
    { id: 'term', title: 'باقة الفصل الدراسي', credits: 220, price: '١٩٩ ر.س', days: 120, perks: ['كل مزايا باقة المراجعة', 'بنك نافس كامل', 'اختبارات محاكية'] },
    { id: 'center', title: 'باقة السنتر', credits: 600, price: '٤٢٠ ر.س', days: 365, perks: ['كل المزايا', 'متابعة فردية مع الأستاذ', 'أولوية الرد على الأسئلة'] }
];

function hash(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const key = crypto.scryptSync(String(password), salt, 32).toString('hex');
    return salt + ':' + key;
}

function verify(password, stored) {
    if (!stored) return false;
    const parts = String(stored).split(':');
    if (parts.length !== 2) return false;
    const key = crypto.scryptSync(String(password), parts[0], 32).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(parts[1], 'hex'));
}

function token() { return crypto.randomBytes(24).toString('hex'); }

function now() { return Date.now(); }

/* ---------- مساعدات ---------- */

function send(res, status, body, type) {
    const payload = typeof body === 'string' ? body : JSON.stringify(body);
    res.writeHead(status, {
        'Content-Type': type || 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS'
    });
    res.end(payload);
}

function readBody(req) {
    return new Promise(function (resolve, reject) {
        let raw = '';
        req.on('data', function (chunk) {
            raw += chunk;
            if (raw.length > 1024 * 512) { reject(new Error('too large')); req.destroy(); }
        });
        req.on('end', function () {
            if (!raw) return resolve({});
            try { resolve(JSON.parse(raw)); } catch (e) { reject(new Error('bad json')); }
        });
        req.on('error', reject);
    });
}

function user(req) {
    const header = req.headers.authorization || '';
    const tok = header.replace(/^Bearer\s+/i, '').trim();
    if (!tok) return null;
    const st = db.state();
    const session = st.sessions[tok];
    if (!session) return null;
    if (session.expires < now()) { delete st.sessions[tok]; db.save(); return null; }
    const account = st.users[session.userId];
    return account ? Object.assign({ token: tok }, account) : null;
}

function publicUser(u) {
    return { id: u.id, name: u.name, username: u.username, email: u.email || '', role: u.role, cls: u.cls || '', credits: u.credits || 0, createdAt: u.createdAt };
}

function normalize(text) { return String(text || '').trim().replace(/\s+/g, ' '); }

function validEmail(text) { return /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(String(text || '').trim()); }

function emailTaken(st, email, exceptId) {
    return Object.values(st.users).some(function (u) { return u.email === email && u.id !== exceptId; });
}

function baseUrl(req) {
    const configured = PUBLIC_URL || ('https://' + (req.headers.host || 'sherif-platform.onrender.com'));
    return configured.replace(/\/$/, '');
}

const DEFAULT_NAV = [
    ['الرئيسية', '/'], ['الدروس', '/lessons'], ['الامتحانات', '/exam'], ['أخطائي', '/mistakes'],
    ['بنك الأسئلة', '/bank'], ['ورقة عمل', '/worksheet'], ['الخطة', '/plan'], ['واجب الصف', '/class'],
    ['لوحة الشرف', '/honor'], ['ولي الأمر', '/parent'], ['التقرير', '/report'], ['الملفات', '/files'],
    ['الإحصائيات', '/stats'], ['المجتمع', '/community']
];

const GRADE_LABELS = {
    g1: 'الأول الابتدائي', g2: 'الثاني الابتدائي', g3: 'الثالث الابتدائي', g4: 'الرابع الابتدائي',
    g5: 'الخامس الابتدائي', g6: 'السادس الابتدائي', g7: 'الأول المتوسط', g8: 'الثاني المتوسط',
    g9: 'الثالث المتوسط', g10: 'الأول الثانوي', g11: 'الثاني الثانوي', g12: 'الثالث الثانوي'
};

function ensureState(st) {
    if (!Array.isArray(st.resets)) st.resets = [];
    if (!st.ui || typeof st.ui !== 'object') st.ui = {};
    if (!Array.isArray(st.ui.nav) || !st.ui.nav.length) {
        st.ui.nav = DEFAULT_NAV.map(function (item, index) {
            return { id: 'n' + (index + 1), label: item[0], route: item[1], visible: true, kind: 'link', icon: '', grades: [] };
        });
    }
    if (!st.pages || typeof st.pages !== 'object') st.pages = {};
    if (!Array.isArray(st.lessons)) st.lessons = [];
    if (!Array.isArray(st.questions)) st.questions = [];
    if (!Array.isArray(st.suggestions)) st.suggestions = [];
    if (!Array.isArray(st.groups)) st.groups = [];
    if (!Array.isArray(st.attendance)) st.attendance = [];
    if (!Array.isArray(st.payments)) st.payments = [];
    if (!Array.isArray(st.packages) || !st.packages.length) st.packages = PACKAGES.map(function (p) { return Object.assign({}, p); });
    return st;
}

function sectionOut(item, index) {
    return {
        id: item.id, label: item.label, icon: item.icon || DEFAULT_ICONS[item.route] || '', route: item.route,
        order: index, visible: item.visible !== false, grades: Array.isArray(item.grades) ? item.grades : [],
        kind: item.kind || 'link'
    };
}

function publicPackages(st) {
    return (st.packages || []).map(function (p) {
        return { id: p.id, title: p.title, credits: Number(p.credits) || 0, price: p.price || '', days: Number(p.days) || 30, perks: Array.isArray(p.perks) ? p.perks : [] };
    });
}

const DEFAULT_ICONS = {
    '/': '🏠', '/lessons': '📖', '/exam': '📝', '/mistakes': '🔁', '/bank': '🔍', '/worksheet': '🗒️',
    '/plan': '🗓️', '/class': '📌', '/honor': '🏆', '/parent': '👨‍👩‍👦', '/report': '📊', '/files': '📁',
    '/stats': '📈', '/community': '💬', '/account': '👤', '/wallet': '💳', '/suggest': '💡',
    '/teacher': '🧑‍🏫', '/manage': '⚙️'
};

const SYSTEM_SECTIONS = [
    { id: 'sys-account', label: 'حسابي', route: '/account', icon: '👤', order: 100, roles: ['student', 'teacher', 'guest'] },
    { id: 'sys-wallet', label: 'المحفظة', route: '/wallet', icon: '💳', order: 101, roles: ['student', 'teacher', 'guest'] },
    { id: 'sys-suggest', label: 'الاقتراحات', route: '/suggest', icon: '💡', order: 102, roles: ['student', 'teacher', 'guest'] },
    { id: 'sys-teacher', label: 'لوحة المعلم', route: '/teacher', icon: '🧑‍🏫', order: 103, roles: ['teacher'] },
    { id: 'sys-manage', label: 'إدارة المنصة', route: '/manage', icon: '⚙️', order: 104, roles: ['teacher'] }
];

function systemNav(role) {
    const who = role || 'guest';
    return SYSTEM_SECTIONS.filter(function (item) {
        return item.roles.indexOf(who) !== -1;
    }).map(function (item) {
        return {
            id: item.id, label: item.label, icon: item.icon, route: item.route,
            order: item.order, visible: true, grades: [], kind: 'system', editable: false
        };
    });
}

function publicNav(st) {
    return st.ui.nav.filter(function (item) { return item.visible !== false; }).map(function (item, index) {
        return sectionOut(item, index);
    });
}

function buildLesson(st, lesson) {
    const questions = st.questions.filter(function (q) { return q.lessonId === lesson.id; }).map(function (q) {
        return { c: q.cat || lesson.title, q: q.q, a: q.a, w: q.w, why: q.why || '', id: 'q-' + q.id, lvl: 2 };
    });
    const cats = [];
    questions.forEach(function (q) { if (cats.indexOf(q.c) < 0) cats.push(q.c); });
    return {
        slug: 'c-' + lesson.id, title: lesson.title, intro: lesson.intro || '',
        questions: questions, grade: lesson.grade || 'g3', term: 1, unit: 1,
        unitTitle: lesson.unitTitle || ('دروس مضافة من الأستاذ — ' + (GRADE_LABELS[lesson.grade] || '')),
        track: 'curriculum', kind: 'درس مضاف', gamesUrl: lesson.gamesUrl || '',
        cats: cats, videoQuery: lesson.videoQuery || lesson.title,
        levels: { 1: 0, 2: questions.length, 3: 0 }
    };
}

function customLessons(st) {
    return st.lessons.map(function (lesson) { return buildLesson(st, lesson); })
        .filter(function (lesson) { return lesson.questions.length > 0; });
}

function nextSectionId(st) {
    let id = '';
    do { id = 'x' + (st.seq++); } while (st.ui.nav.some(function (n) { return n.id === id; }));
    return id;
}

function adminOverview(st) {
    return {
        nav: st.ui.nav.map(sectionOut),
        pages: Object.keys(st.pages).map(function (id) { return { id: id, title: st.pages[id].title }; }),
        lessons: st.lessons.map(function (lesson) {
            return {
                id: lesson.id, title: lesson.title, grade: lesson.grade, gradeLabel: GRADE_LABELS[lesson.grade] || '',
                intro: lesson.intro || '', at: lesson.at,
                questions: st.questions.filter(function (q) { return q.lessonId === lesson.id; }).length
            };
        }),
        questions: st.questions.slice(-30).reverse(),
        students: Object.values(st.users).filter(function (u) { return u.role === 'student'; }).map(function (u) {
            const attempts = st.attempts.filter(function (a) { return a.userId === u.id; });
            const group = st.groups.find(function (g) { return g.id === u.group; }) || null;
            const paid = st.payments.filter(function (pay) { return pay.userId === u.id; });
            const lastPaid = paid.length ? paid[paid.length - 1].month : '';
            return {
                id: u.id, name: u.name, username: u.username, email: u.email || '', cls: u.cls || '',
                attempts: attempts.length, at: u.createdAt, groupId: u.group || '', group: group ? group.name : '', lastPaid: lastPaid
            };
        }),
        suggestions: st.suggestions.slice(-50).reverse(),
        groups: st.groups.map(function (g) {
            return { id: g.id, name: g.name, grade: g.grade, gradeLabel: GRADE_LABELS[g.grade] || '', schedule: g.schedule || '', fee: g.fee || 0,
                students: Object.values(st.users).filter(function (u) { return u.group === g.id; }).length };
        }),
        attendance: st.attendance.slice(-15).reverse().map(function (a) {
            const group = st.groups.find(function (g) { return g.id === a.groupId; }) || {};
            return { id: a.id, groupId: a.groupId, group: group.name || '—', date: a.date, present: (a.present || []).length, absent: (a.absent || []).length };
        }),
        payments: st.payments.slice(-30).reverse().map(function (pay) {
            const owner = st.users[pay.userId] || {};
            return { id: pay.id, userId: pay.userId, name: owner.name || '—', month: pay.month, amount: pay.amount, at: pay.at, note: pay.note || '' };
        }),
        grades: GRADE_LABELS
    };
}

function slugName(text) {
    return normalize(text).replace(/[^\u0600-\u06FFa-zA-Z0-9]/g, '-').slice(0, 40) || 'student';
}

/* ---------- مسارات API ---------- */

async function handleApi(req, res, url) {
    const st = ensureState(db.state());
    const route = url.pathname.replace(/^\/api/, '');
    const method = req.method;

    if (route === '/health') return send(res, 200, { ok: true, storage: process.env.DATABASE_URL ? 'postgres' : 'file' });

    if (route === '/auth/register' && method === 'POST') {
        const body = await readBody(req);
        const name = normalize(body.name);
        const username = normalize(body.username || '').toLowerCase() || slugName(name);
        const password = String(body.password || '');
        if (name.length < 3) return send(res, 400, { error: 'الاسم قصير جدًا' });
        if (password.length < 6) return send(res, 400, { error: 'كلمة المرور أقل من ٦ أحرف' });
        const email = String(body.email || '').trim().toLowerCase();
        if (email && !validEmail(email)) return send(res, 400, { error: 'الإيميل غير صحيح' });
        if (email && emailTaken(st, email, null)) return send(res, 409, { error: 'الإيميل مستخدم في حساب آخر' });
        const exists = Object.values(st.users).some(function (u) { return u.username === username; });
        if (exists) return send(res, 409, { error: 'اسم المستخدم مستخدم بالفعل' });
        const role = body.role === 'teacher' ? (String(body.teacherCode || '') === TEACHER_CODE ? 'teacher' : null) : 'student';
        if (role === null) return send(res, 403, { error: 'كود المعلم غير صحيح' });
        const id = 'u' + (st.seq++);
        st.users[id] = {
            id: id, name: name, username: username, email: email, pass: hash(password), role: role,
            cls: normalize(body.cls || ''), credits: 0, createdAt: now()
        };
        const tok = token();
        st.sessions[tok] = { userId: id, expires: now() + SESSION_DAYS * 864e5 };
        db.save();
        return send(res, 200, { token: tok, user: publicUser(st.users[id]) });
    }

    if (route === '/auth/login' && method === 'POST') {
        const body = await readBody(req);
        const username = normalize(body.username || '').toLowerCase();
        const account = Object.values(st.users).find(function (u) { return u.username === username || (u.email && u.email === username); });
        if (!account || !verify(body.password, account.pass)) return send(res, 401, { error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
        const tok = token();
        st.sessions[tok] = { userId: account.id, expires: now() + SESSION_DAYS * 864e5 };
        db.save();
        return send(res, 200, { token: tok, user: publicUser(account) });
    }

    if (route === '/auth/forgot' && method === 'POST') {
        const body = await readBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        if (!validEmail(email)) return send(res, 400, { error: 'اكتب إيميلًا صحيحًا' });
        const generic = { ok: true, message: 'لو الإيميل مسجل عندنا، وصلك رابط تغيير كلمة السر.' };
        const recent = st.resets.filter(function (r) { return r.email === email && r.at > now() - 36e5; });
        if (recent.length >= 4) return send(res, 429, { error: 'طلبات كثيرة على نفس الإيميل، جرّب بعد ساعة' });
        const account = Object.values(st.users).find(function (u) { return u.email === email; });
        if (!account) return send(res, 200, generic);
        st.resets.forEach(function (r) { if (r.userId === account.id && !r.used) r.used = true; });
        const record = {
            token: crypto.randomBytes(24).toString('hex'), userId: account.id, email: email,
            at: now(), expires: now() + RESET_MINUTES * 6e4, used: false, sent: false, provider: '', reason: ''
        };
        record.link = baseUrl(req) + '/#/reset?token=' + record.token;
        st.resets.push(record);
        if (st.resets.length > 800) st.resets = st.resets.slice(-800);
        db.save();
        const mail = await mailer.sendReset({ to: email, name: account.name, link: record.link, minutes: RESET_MINUTES });
        record.sent = !!mail.ok;
        record.provider = mail.provider || '';
        record.reason = mail.reason || '';
        db.save();
        return send(res, 200, generic);
    }

    if (route === '/auth/reset' && method === 'POST') {
        const body = await readBody(req);
        const tok = String(body.token || '').trim();
        const password = String(body.password || '');
        if (password.length < 6) return send(res, 400, { error: 'كلمة المرور أقل من ٦ أحرف' });
        const record = st.resets.find(function (r) { return r.token === tok; });
        if (!record || record.used) return send(res, 400, { error: 'الرابط غير صحيح أو مستخدم من قبل، اطلب رابطًا جديدًا' });
        if (record.expires < now()) return send(res, 400, { error: 'انتهت صلاحية الرابط، اطلب رابطًا جديدًا' });
        const account = st.users[record.userId];
        if (!account) return send(res, 400, { error: 'الحساب غير موجود' });
        account.pass = hash(password);
        record.used = true;
        record.usedAt = now();
        Object.keys(st.sessions).forEach(function (key) { if (st.sessions[key].userId === account.id) delete st.sessions[key]; });
        db.save();
        return send(res, 200, { ok: true, username: account.username, name: account.name });
    }

    if (route === '/app-config') {
        return send(res, 200, { manageRoute: '/manage', manageLabel: 'إدارة المنصة', teacherRoles: ['teacher'] });
    }

    if (route === '/ui') {
        const viewer = user(req);
        return send(res, 200, { nav: publicNav(st).concat(systemNav(viewer ? viewer.role : 'guest')) });
    }

    if (route === '/content') {
        return send(res, 200, { lessons: customLessons(st) });
    }

    if (route.indexOf('/page/') === 0 && method === 'GET') {
        const pageId = route.replace('/page/', '');
        const page = st.pages[pageId];
        if (!page) return send(res, 404, { error: 'الصفحة غير موجودة' });
        return send(res, 200, { id: pageId, title: page.title, body: page.body, at: page.at });
    }

    const me = user(req);

    if (route === '/suggestions' && method === 'POST') {
        if (!me) return send(res, 401, { error: 'سجّل الدخول أولًا' });
        const body = await readBody(req);
        const text = normalize(body.text).slice(0, 600);
        if (text.length < 5) return send(res, 400, { error: 'الاقتراح قصير جدًا' });
        const item = { id: 's' + (st.seq++), userId: me.id, name: me.name, text: text, at: now(), status: 'new' };
        st.suggestions.push(item);
        if (st.suggestions.length > 500) st.suggestions = st.suggestions.slice(-500);
        db.save();
        return send(res, 200, { ok: true, suggestion: item });
    }

    if (route === '/suggestions' && method === 'GET') {
        if (!me) return send(res, 401, { error: 'سجّل الدخول أولًا' });
        return send(res, 200, {
            mine: st.suggestions.filter(function (s) { return s.userId === me.id; }).slice(-20).reverse(),
            approved: st.suggestions.filter(function (s) { return s.status === 'approved'; }).slice(-20).reverse()
                .map(function (s) { return { text: s.text, at: s.at, name: s.name }; })
        });
    }

    if (route === '/me/center' && method === 'GET') {
        if (!me) return send(res, 401, { error: 'سجّل الدخول أولًا' });
        const group = st.groups.find(function (g) { return g.id === me.group; }) || null;
        const payments = st.payments.filter(function (pay) { return pay.userId === me.id; }).slice(-12).reverse();
        const sessions = st.attendance.filter(function (a) { return group && a.groupId === group.id; }).slice(-10).reverse()
            .map(function (a) {
                return { date: a.date, present: (a.present || []).indexOf(me.id) >= 0 };
            });
        return send(res, 200, {
            group: group ? { name: group.name, schedule: group.schedule || '', fee: group.fee || 0, grade: GRADE_LABELS[group.grade] || '' } : null,
            payments: payments, sessions: sessions
        });
    }

    if (route === '/me/email' && method === 'POST') {
        if (!me) return send(res, 401, { error: 'سجّل الدخول أولًا' });
        const body = await readBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        if (!validEmail(email)) return send(res, 400, { error: 'اكتب إيميلًا صحيحًا' });
        if (emailTaken(st, email, me.id)) return send(res, 409, { error: 'الإيميل مستخدم في حساب آخر' });
        st.users[me.id].email = email;
        db.save();
        return send(res, 200, { ok: true, user: publicUser(st.users[me.id]) });
    }

    if (route === '/me/password' && method === 'POST') {
        if (!me) return send(res, 401, { error: 'سجّل الدخول أولًا' });
        const body = await readBody(req);
        const current = String(body.current || '');
        const next = String(body.password || '');
        if (!verify(current, me.pass)) return send(res, 400, { error: 'كلمة السر الحالية غير صحيحة' });
        if (next.length < 6) return send(res, 400, { error: 'كلمة السر الجديدة أقل من ٦ أحرف' });
        st.users[me.id].pass = hash(next);
        Object.keys(st.sessions).forEach(function (key) {
            if (st.sessions[key].userId === me.id && key !== me.token) delete st.sessions[key];
        });
        db.save();
        return send(res, 200, { ok: true });
    }

    if (route === '/me') {
        if (!me) return send(res, 401, { error: 'غير مسجل' });
        return send(res, 200, { user: publicUser(me) });
    }
    if (route === '/logout' && method === 'POST') {
        if (me) { delete st.sessions[me.token]; db.save(); }
        return send(res, 200, { ok: true });
    }

    if (!me) return send(res, 401, { error: 'سجّل الدخول أولًا' });

    if (route === '/progress' && method === 'GET') {
        const attempts = st.attempts.filter(function (a) { return a.userId === me.id; }).slice(-100);
        const mistakes = Object.values(st.mistakes).filter(function (m) { return m.userId === me.id; })
            .sort(function (a, b) { return b.at - a.at; }).slice(0, 200);
        const totalQ = attempts.reduce(function (s, a) { return s + a.total; }, 0);
        const totalC = attempts.reduce(function (s, a) { return s + a.correct; }, 0);
        return send(res, 200, { attempts: attempts, mistakes: mistakes, stats: { asked: totalQ, correct: totalC, attempts: attempts.length } });
    }

    if (route === '/attempt' && method === 'POST') {
        const body = await readBody(req);
        const attempt = {
            id: 'a' + (st.seq++), userId: me.id, at: now(),
            label: normalize(body.label).slice(0, 120) || 'محاولة',
            mode: body.mode === 'practice' ? 'practice' : 'test',
            kind: normalize(body.kind || 'exam').slice(0, 30),
            total: Math.max(0, Math.min(100, Number(body.total) || 0)),
            correct: Math.max(0, Math.min(100, Number(body.correct) || 0))
        };
        st.attempts.push(attempt);
        if (Array.isArray(body.items)) {
            body.items.forEach(function (item) {
                const qid = normalize(item.qid || '').slice(0, 60);
                if (!qid) return;
                const key = me.id + ':' + qid;
                const record = st.mistakes[key] || { userId: me.id, qid: qid, q: normalize(item.q || '').slice(0, 300), slug: item.slug || '', cat: item.cat || '', lvl: item.lvl || 2, wrong: 0, right: 0, at: now() };
                if (item.ok) record.right += 1; else record.wrong += 1;
                record.at = now();
                st.mistakes[key] = record;
            });
        }
        db.save();
        return send(res, 200, { ok: true, attempt: attempt });
    }

    if (route === '/posts' && method === 'GET') {
        const cls = me.role === 'teacher' ? (url.searchParams.get('cls') || '') : (me.cls || '');
        const posts = st.posts.filter(function (p) {
            if (me.role === 'teacher') return !cls || p.cls === cls || p.cls === '';
            return p.cls === me.cls || p.cls === '';
        }).sort(function (a, b) { return b.at - a.at; }).slice(0, 60);
        return send(res, 200, { posts: posts });
    }

    if (route === '/posts' && method === 'POST') {
        const body = await readBody(req);
        const text = normalize(body.text).slice(0, 600);
        if (text.length < 3) return send(res, 400, { error: 'الرسالة قصيرة جدًا' });
        const post = { id: 'p' + (st.seq++), userId: me.id, name: me.name, role: me.role, cls: me.role === 'teacher' ? normalize(body.cls || '') : (me.cls || ''), text: text, at: now(), replies: [] };
        st.posts.push(post);
        db.save();
        return send(res, 200, { post: post });
    }

    let match = route.match(/^\/posts\/([^/]+)\/delete$/);
    if (match && method === 'POST') {
        const post = st.posts.find(function (p) { return p.id === match[1]; });
        if (!post) return send(res, 404, { error: 'الرسالة غير موجودة' });
        if (me.role !== 'teacher' && post.userId !== me.id) return send(res, 403, { error: 'لا يمكنك حذف رسالة غيرك' });
        st.posts = st.posts.filter(function (p) { return p.id !== post.id; });
        db.save();
        return send(res, 200, { ok: true });
    }

    match = route.match(/^\/posts\/([^/]+)\/reply\/([^/]+)\/delete$/);
    if (match && method === 'POST') {
        const post = st.posts.find(function (p) { return p.id === match[1]; });
        if (!post) return send(res, 404, { error: 'الرسالة غير موجودة' });
        const reply = post.replies.find(function (r) { return r.id === match[2]; });
        if (!reply) return send(res, 404, { error: 'الرد غير موجود' });
        if (me.role !== 'teacher' && reply.userId !== me.id) return send(res, 403, { error: 'لا يمكنك حذف رد غيرك' });
        post.replies = post.replies.filter(function (r) { return r.id !== reply.id; });
        db.save();
        return send(res, 200, { post: post });
    }

    match = route.match(/^\/posts\/([^/]+)\/reply$/);
    if (match && method === 'POST') {
        const body = await readBody(req);
        const post = st.posts.find(function (p) { return p.id === match[1]; });
        if (!post) return send(res, 404, { error: 'الرسالة غير موجودة' });
        const text = normalize(body.text).slice(0, 600);
        if (text.length < 2) return send(res, 400, { error: 'الرد قصير جدًا' });
        post.replies.push({ id: 'r' + (st.seq++), userId: me.id, name: me.name, role: me.role, text: text, at: now() });
        db.save();
        return send(res, 200, { post: post });
    }

    if (route === '/assignments' && method === 'GET') {
        const list = st.assignments.filter(function (a) {
            return me.role === 'teacher' ? a.ownerId === me.id : (a.cls === me.cls || a.cls === '');
        }).sort(function (a, b) { return b.at - a.at; });
        const submissions = st.submissions.filter(function (s) { return s.userId === me.id; });
        return send(res, 200, { assignments: list, submissions: submissions });
    }

    if (route === '/assignments' && method === 'POST') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        const body = await readBody(req);
        const item = {
            id: 'h' + (st.seq++), ownerId: me.id, at: now(),
            title: normalize(body.title || 'واجب').slice(0, 120),
            cls: normalize(body.cls || '').slice(0, 60),
            code: normalize(body.code || '').slice(0, 800),
            count: Number(body.count) || 10,
            due: normalize(body.due || '').slice(0, 20)
        };
        st.assignments.push(item);
        db.save();
        return send(res, 200, { assignment: item });
    }

    if (route.indexOf('/assignments/') === 0 && method === 'DELETE') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        const target = route.slice('/assignments/'.length);
        const before = st.assignments.length;
        st.assignments = st.assignments.filter(function (a) { return !(a.id === target && a.ownerId === me.id); });
        if (st.assignments.length === before) return send(res, 404, { error: 'الواجب غير موجود' });
        db.save();
        return send(res, 200, { ok: true });
    }

    if (route.indexOf('/admin/submission/') === 0 && method === 'DELETE') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        const target = route.slice('/admin/submission/'.length);
        const before = st.submissions.length;
        st.submissions = st.submissions.filter(function (s) { return s.id !== target; });
        if (st.submissions.length === before) return send(res, 404, { error: 'التسليم غير موجود' });
        db.save();
        return send(res, 200, { ok: true });
    }

    if (route === '/admin/submissions' && method === 'GET') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        const mine = {};
        st.assignments.forEach(function (a) { if (a.ownerId === me.id) mine[a.id] = a; });
        const rows = st.submissions.filter(function (s) { return mine[s.assignmentId]; }).map(function (s) {
            return {
                id: s.id, assignmentId: s.assignmentId, assignment: mine[s.assignmentId].title,
                name: s.name, cls: s.cls, correct: s.correct, total: s.total,
                percent: s.total ? Math.round((s.correct / s.total) * 100) : 0, at: s.at
            };
        }).sort(function (a, b) { return b.at - a.at; });
        return send(res, 200, { submissions: rows });
    }

    if (route === '/submissions' && method === 'POST') {
        const body = await readBody(req);
        const submission = {
            id: 's' + (st.seq++), userId: me.id, name: me.name, cls: me.cls || '',
            assignmentId: normalize(body.assignmentId || ''), title: normalize(body.title || '').slice(0, 120),
            correct: Number(body.correct) || 0, total: Number(body.total) || 0, at: now()
        };
        st.submissions.push(submission);
        db.save();
        return send(res, 200, { submission: submission });
    }

    if (route === '/leaderboard' && method === 'GET') {
        const cls = me.role === 'teacher' ? (url.searchParams.get('cls') || '') : (me.cls || '');
        const best = {};
        st.submissions.forEach(function (s) {
            if (cls && s.cls !== cls) return;
            const pct = s.total ? Math.round((s.correct / s.total) * 100) : 0;
            if (!best[s.userId] || pct > best[s.userId].percent) {
                best[s.userId] = { name: s.name, cls: s.cls, correct: s.correct, total: s.total, percent: pct, at: s.at };
            }
        });
        const rows = Object.values(best).sort(function (a, b) { return b.percent - a.percent || b.correct - a.correct; }).slice(0, 30);
        return send(res, 200, { rows: rows });
    }

    if (route === '/teacher/overview' && method === 'GET') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        const students = Object.values(st.users).filter(function (u) { return u.role === 'student'; });
        const rowsData = students.map(function (u) {
            const attempts = st.attempts.filter(function (a) { return a.userId === u.id; });
            const totalQ = attempts.reduce(function (s, a) { return s + a.total; }, 0);
            const totalC = attempts.reduce(function (s, a) { return s + a.correct; }, 0);
            const last = attempts.length ? attempts[attempts.length - 1].at : 0;
            return {
                id: u.id, name: u.name, username: u.username, cls: u.cls || '',
                attempts: attempts.length, questions: totalQ, accuracy: totalQ ? Math.round((totalC / totalQ) * 100) : 0,
                lastAt: last, mistakes: Object.values(st.mistakes).filter(function (m) { return m.userId === u.id && m.wrong > m.right; }).length
            };
        }).sort(function (a, b) { return b.questions - a.questions; });

        const missedMap = {};
        Object.values(st.mistakes).forEach(function (m) {
            const key = m.qid;
            if (!missedMap[key]) missedMap[key] = { qid: key, q: m.q, slug: m.slug, cat: m.cat, wrong: 0, right: 0 };
            missedMap[key].wrong += m.wrong;
            missedMap[key].right += m.right;
        });
        const missed = Object.values(missedMap).filter(function (m) { return m.wrong > 0; })
            .sort(function (a, b) { return b.wrong - a.wrong; }).slice(0, 30);

        const totalAttempts = st.attempts.length;
        const totalQuestions = st.attempts.reduce(function (s, a) { return s + a.total; }, 0);
        const totalCorrect = st.attempts.reduce(function (s, a) { return s + a.correct; }, 0);
        return send(res, 200, {
            students: rowsData, missed: missed,
            totals: { students: students.length, attempts: totalAttempts, questions: totalQuestions, accuracy: totalQuestions ? Math.round((totalCorrect / totalQuestions) * 100) : 0 },
            submissions: st.submissions.slice(-40).reverse(),
            resets: st.resets.filter(function (r) { return !r.used && r.expires > now(); }).slice(-20).reverse().map(function (r) {
                const owner = st.users[r.userId] || {};
                return { email: r.email, name: owner.name || '', username: owner.username || '', at: r.at, link: r.link || '', sent: !!r.sent, reason: r.reason || '', provider: r.provider || '' };
            }),
            mail: { configured: mailer.configured(), provider: mailer.providerName() }
        });
    }

    /* ---------- لوحة التحكم (للمعلم) ---------- */

    if ((route.indexOf('/admin/') === 0 || route.indexOf('/sections') === 0) && me.role !== 'teacher') {
        return send(res, 403, { error: 'للمعلم فقط' });
    }

    if (route.indexOf('/teacher/student/') === 0 && method === 'GET') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        const id = route.replace('/teacher/student/', '');
        const account = st.users[id];
        if (!account || account.role !== 'student') return send(res, 404, { error: 'الطالب غير موجود' });
        const attempts = st.attempts.filter(function (a) { return a.userId === id; });
        const totalQ = attempts.reduce(function (s, a) { return s + a.total; }, 0);
        const totalC = attempts.reduce(function (s, a) { return s + a.correct; }, 0);
        const mistakes = Object.values(st.mistakes).filter(function (m) { return m.userId === id; })
            .sort(function (a, b) { return b.wrong - a.wrong; }).slice(0, 40);
        return send(res, 200, {
            student: { id: account.id, name: account.name, username: account.username, email: account.email || '', cls: account.cls || '', credits: account.credits || 0, createdAt: account.createdAt },
            stats: { attempts: attempts.length, questions: totalQ, correct: totalC, accuracy: totalQ ? Math.round((totalC / totalQ) * 100) : 0 },
            attempts: attempts.slice(-40).reverse(),
            mistakes: mistakes,
            submissions: st.submissions.filter(function (s) { return s.userId === id; }).slice(-20).reverse()
        });
    }

    if (route === '/admin/overview' && method === 'GET') {
        return send(res, 200, adminOverview(st));
    }

    if (route === '/sections' && method === 'GET') {
        return send(res, 200, { sections: st.ui.nav.map(sectionOut).concat(systemNav(me.role)) });
    }

    if (route === '/sections' && method === 'POST') {
        const body = await readBody(req);
        const label = normalize(body.label || body.name).slice(0, 40);
        if (label.length < 2) return send(res, 400, { error: 'اكتب اسم القسم' });
        const id = nextSectionId(st);
        let routeValue = normalize(body.route || '');
        if (body.kind === 'page' || !routeValue) {
            const pageId = 'p' + (st.seq++);
            st.pages[pageId] = { title: normalize(body.pageTitle || label), body: String(body.pageBody || '').slice(0, 8000), at: now() };
            routeValue = '/page/' + pageId;
        }
        const item = {
            id: id, label: label, icon: String(body.icon || '').slice(0, 4), route: routeValue,
            visible: body.visible === false ? false : true, kind: body.kind === 'page' || !body.route ? 'page' : 'link',
            grades: Array.isArray(body.grades) ? body.grades.filter(function (g) { return !!GRADE_LABELS[g]; }) : []
        };
        const order = Number(body.order);
        if (Number.isFinite(order) && order >= 0 && order < st.ui.nav.length) st.ui.nav.splice(order, 0, item);
        else st.ui.nav.push(item);
        db.save();
        return send(res, 200, { ok: true, section: sectionOut(item, st.ui.nav.indexOf(item)), sections: st.ui.nav.map(sectionOut) });
    }

    if (route === '/sections/reorder' && method === 'POST') {
        const body = await readBody(req);
        const raw = Array.isArray(body.ids) ? body.ids : Array.isArray(body.order) ? body.order : [];
        const ids = raw.filter(function (id, index) { return raw.indexOf(id) === index; });
        const picked = ids.map(function (id) { return st.ui.nav.find(function (n) { return n.id === id; }); }).filter(Boolean);
        const rest = st.ui.nav.filter(function (n) { return ids.indexOf(n.id) < 0; });
        if (!picked.length) return send(res, 400, { error: 'قائمة الترتيب فاضية' });
        st.ui.nav = picked.concat(rest);
        db.save();
        return send(res, 200, { ok: true, sections: st.ui.nav.map(sectionOut) });
    }

    if (route.indexOf('/sections/') === 0 && method === 'PATCH') {
        const id = route.replace('/sections/', '');
        const item = st.ui.nav.find(function (n) { return n.id === id; });
        if (!item) return send(res, 404, { error: 'القسم غير موجود' });
        const body = await readBody(req);
        if (body.label || body.name) item.label = normalize(body.label || body.name).slice(0, 40);
        if (body.icon !== undefined) item.icon = String(body.icon || '').slice(0, 4);
        if (typeof body.visible === 'boolean') item.visible = body.visible;
        if (Array.isArray(body.grades)) item.grades = body.grades.filter(function (g) { return !!GRADE_LABELS[g]; });
        if (body.route) item.route = normalize(body.route);
        if (body.pageBody !== undefined && item.route.indexOf('/page/') === 0) {
            const pageId = item.route.replace('/page/', '');
            if (!st.pages[pageId]) st.pages[pageId] = { title: item.label, body: '', at: now() };
            st.pages[pageId].body = String(body.pageBody).slice(0, 8000);
            if (body.pageTitle) st.pages[pageId].title = normalize(body.pageTitle).slice(0, 80);
        }
        if (body.order !== undefined) {
            const index = st.ui.nav.indexOf(item);
            const target = Math.max(0, Math.min(st.ui.nav.length - 1, Number(body.order) || 0));
            if (index !== target) {
                st.ui.nav.splice(index, 1);
                st.ui.nav.splice(target, 0, item);
            }
        }
        db.save();
        return send(res, 200, { ok: true, section: sectionOut(item, st.ui.nav.indexOf(item)), sections: st.ui.nav.map(sectionOut) });
    }

    if (route.indexOf('/sections/') === 0 && method === 'DELETE') {
        const id = route.replace('/sections/', '');
        const item = st.ui.nav.find(function (n) { return n.id === id; });
        if (!item) return send(res, 404, { error: 'القسم غير موجود' });
        if (item.route.indexOf('/page/') === 0) delete st.pages[item.route.replace('/page/', '')];
        st.ui.nav = st.ui.nav.filter(function (n) { return n.id !== id; });
        db.save();
        return send(res, 200, { ok: true, sections: st.ui.nav.map(sectionOut) });
    }

    if (route === '/admin/nav' && method === 'POST') {
        const body = await readBody(req);
        const label = normalize(body.label).slice(0, 40);
        if (label.length < 2) return send(res, 400, { error: 'اكتب اسم التبويب' });
        const id = nextSectionId(st);
        let routeValue = normalize(body.route || '');
        if (body.kind === 'page' || !routeValue) {
            const pageId = 'p' + (st.seq++);
            st.pages[pageId] = { title: normalize(body.pageTitle || label), body: String(body.pageBody || '').slice(0, 8000), at: now() };
            routeValue = '/page/' + pageId;
        }
        st.ui.nav.push({ id: id, label: label, route: routeValue, visible: true, kind: body.kind === 'page' ? 'page' : 'link' });
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/nav/update' && method === 'POST') {
        const body = await readBody(req);
        const item = st.ui.nav.find(function (n) { return n.id === body.id; });
        if (!item) return send(res, 404, { error: 'التبويب غير موجود' });
        if (body.label) item.label = normalize(body.label).slice(0, 40);
        if (typeof body.visible === 'boolean') item.visible = body.visible;
        if (body.pageBody !== undefined && item.route.indexOf('/page/') === 0) {
            const pageId = item.route.replace('/page/', '');
            if (!st.pages[pageId]) st.pages[pageId] = { title: item.label, body: '', at: now() };
            st.pages[pageId].body = String(body.pageBody).slice(0, 8000);
            if (body.pageTitle) st.pages[pageId].title = normalize(body.pageTitle).slice(0, 80);
        }
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/nav/move' && method === 'POST') {
        const body = await readBody(req);
        const index = st.ui.nav.findIndex(function (n) { return n.id === body.id; });
        if (index < 0) return send(res, 404, { error: 'التبويب غير موجود' });
        const target = body.dir === 'up' ? index - 1 : index + 1;
        if (target < 0 || target >= st.ui.nav.length) return send(res, 200, adminOverview(st));
        const moved = st.ui.nav.splice(index, 1)[0];
        st.ui.nav.splice(target, 0, moved);
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/nav/delete' && method === 'POST') {
        const body = await readBody(req);
        const item = st.ui.nav.find(function (n) { return n.id === body.id; });
        if (item && item.route.indexOf('/page/') === 0) delete st.pages[item.route.replace('/page/', '')];
        st.ui.nav = st.ui.nav.filter(function (n) { return n.id !== body.id; });
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/lesson' && method === 'POST') {
        const body = await readBody(req);
        const title = normalize(body.title).slice(0, 120);
        if (title.length < 3) return send(res, 400, { error: 'اكتب عنوان الدرس' });
        const grade = GRADE_LABELS[body.grade] ? body.grade : 'g3';
        const lesson = {
            id: 'l' + (st.seq++), title: title, grade: grade,
            unitTitle: normalize(body.unitTitle).slice(0, 120),
            intro: String(body.intro || '').slice(0, 1200),
            videoQuery: normalize(body.video || '').slice(0, 200),
            at: now()
        };
        st.lessons.push(lesson);
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/lesson/delete' && method === 'POST') {
        const body = await readBody(req);
        st.lessons = st.lessons.filter(function (l) { return l.id !== body.id; });
        st.questions = st.questions.filter(function (q) { return q.lessonId !== body.id; });
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/question' && method === 'POST') {
        const body = await readBody(req);
        const lesson = st.lessons.find(function (l) { return l.id === body.lessonId; });
        if (!lesson) return send(res, 404, { error: 'اختر الدرس أولًا' });
        const q = normalize(body.q).slice(0, 400);
        const correct = normalize(body.a).slice(0, 300);
        const wrongs = (Array.isArray(body.w) ? body.w : []).map(function (w) { return normalize(w).slice(0, 300); })
            .filter(function (w) { return w.length > 0; });
        if (q.length < 4) return send(res, 400, { error: 'اكتب نص السؤال' });
        if (!correct) return send(res, 400, { error: 'اكتب الإجابة الصحيحة' });
        if (wrongs.length < 2) return send(res, 400, { error: 'اكتب اختيارين خاطئين على الأقل' });
        const item = {
            id: 'q' + (st.seq++), lessonId: lesson.id, q: q, a: correct, w: wrongs.slice(0, 4),
            why: String(body.why || '').slice(0, 600), cat: normalize(body.cat || lesson.title).slice(0, 60), at: now()
        };
        st.questions.push(item);
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/question/update' && method === 'POST') {
        const body = await readBody(req);
        const item = st.questions.find(function (q) { return q.id === body.id; });
        if (!item) return send(res, 404, { error: 'السؤال غير موجود' });
        const next = {
            q: body.q !== undefined ? normalize(body.q).slice(0, 400) : item.q,
            a: body.a !== undefined ? normalize(body.a).slice(0, 300) : item.a,
            w: Array.isArray(body.w)
                ? body.w.map(function (w) { return normalize(w).slice(0, 300); }).filter(function (w) { return w.length > 0; }).slice(0, 4)
                : item.w,
            why: body.why !== undefined ? String(body.why).slice(0, 600) : item.why,
            cat: body.cat !== undefined ? normalize(body.cat).slice(0, 60) : item.cat
        };
        if (!next.q || !next.a || !Array.isArray(next.w) || next.w.length < 2) {
            return send(res, 400, { error: 'السؤال يحتاج نصًا وإجابة صحيحة واختيارين خاطئين' });
        }
        item.q = next.q; item.a = next.a; item.w = next.w; item.why = next.why; item.cat = next.cat;
        item.at = now();
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/question/delete' && method === 'POST') {
        const body = await readBody(req);
        st.questions = st.questions.filter(function (q) { return q.id !== body.id; });
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/student' && method === 'POST') {
        const body = await readBody(req);
        const name = normalize(body.name).slice(0, 60);
        const password = String(body.password || '');
        if (name.length < 3) return send(res, 400, { error: 'اكتب اسم الطالب' });
        if (password.length < 6) return send(res, 400, { error: 'كلمة المرور أقل من ٦ أحرف' });
        const username = normalize(body.username || '').toLowerCase() || slugName(name);
        if (Object.values(st.users).some(function (u) { return u.username === username; })) {
            return send(res, 409, { error: 'اسم المستخدم مستخدم بالفعل' });
        }
        st.users['u' + st.seq] = {
            id: 'u' + (st.seq++), name: name, username: username, email: '', pass: hash(password),
            role: 'student', cls: normalize(body.cls || '').slice(0, 30), credits: 0, createdAt: now()
        };
        db.save();
        return send(res, 200, Object.assign({ created: { username: username, password: password } }, adminOverview(st)));
    }

    if (route === '/admin/student/password' && method === 'POST') {
        const body = await readBody(req);
        const account = st.users[body.id];
        if (!account) return send(res, 404, { error: 'الطالب غير موجود' });
        const password = String(body.password || '');
        if (password.length < 6) return send(res, 400, { error: 'كلمة المرور أقل من ٦ أحرف' });
        account.pass = hash(password);
        Object.keys(st.sessions).forEach(function (key) { if (st.sessions[key].userId === account.id) delete st.sessions[key]; });
        db.save();
        return send(res, 200, { ok: true, username: account.username, password: password });
    }

    if (route === '/admin/student/reset-link' && method === 'POST') {
        const body = await readBody(req);
        const account = st.users[body.id];
        if (!account) return send(res, 404, { error: 'الطالب غير موجود' });
        st.resets.forEach(function (r) { if (r.userId === account.id && !r.used) r.used = true; });
        const record = {
            token: crypto.randomBytes(24).toString('hex'), userId: account.id, email: account.email || '',
            at: now(), expires: now() + RESET_MINUTES * 6e4, used: false, sent: false, provider: '', reason: 'manual_by_teacher'
        };
        record.link = baseUrl(req) + '/#/reset?token=' + record.token;
        st.resets.push(record);
        if (st.resets.length > 800) st.resets = st.resets.slice(-800);
        db.save();
        return send(res, 200, { ok: true, name: account.name, username: account.username, link: record.link, minutes: RESET_MINUTES });
    }

    if (route === '/admin/student/delete' && method === 'POST') {
        const body = await readBody(req);
        const account = st.users[body.id];
        if (!account || account.role === 'teacher') return send(res, 400, { error: 'لا يمكن حذف هذا الحساب' });
        delete st.users[account.id];
        st.attempts = st.attempts.filter(function (a) { return a.userId !== account.id; });
        Object.keys(st.mistakes).forEach(function (key) { if (st.mistakes[key].userId === account.id) delete st.mistakes[key]; });
        st.submissions = st.submissions.filter(function (s) { return s.userId !== account.id; });
        st.orders = st.orders.filter(function (o) { return o.userId !== account.id; });
        st.subs = st.subs.filter(function (s) { return s.userId !== account.id; });
        st.payments = st.payments.filter(function (x) { return x.userId !== account.id; });
        st.assignments = st.assignments.filter(function (a) { return a.ownerId !== account.id; });
        Object.keys(st.sessions).forEach(function (key) { if (st.sessions[key].userId === account.id) delete st.sessions[key]; });
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/suggestion' && method === 'POST') {
        const body = await readBody(req);
        const item = st.suggestions.find(function (s) { return s.id === body.id; });
        if (!item) return send(res, 404, { error: 'الاقتراح غير موجود' });
        item.status = body.status === 'approved' ? 'approved' : body.status === 'rejected' ? 'rejected' : 'new';
        item.reviewedAt = now();
        db.save();
        return send(res, 200, adminOverview(st));
    }

    /* ---------- إدارة السنتر: مجموعات، حضور، اشتراكات ---------- */

    if (route === '/admin/group' && method === 'POST') {
        const body = await readBody(req);
        const name = normalize(body.name).slice(0, 60);
        if (name.length < 2) return send(res, 400, { error: 'اكتب اسم المجموعة' });
        const group = {
            id: 'g' + (st.seq++), name: name,
            grade: GRADE_LABELS[body.grade] ? body.grade : 'g3',
            schedule: normalize(body.schedule).slice(0, 120),
            fee: Math.max(0, Number(body.fee) || 0), at: now()
        };
        st.groups.push(group);
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route.indexOf('/admin/group/') === 0 && method === 'DELETE') {
        const id = route.replace('/admin/group/', '');
        st.groups = st.groups.filter(function (g) { return g.id !== id; });
        Object.values(st.users).forEach(function (u) { if (u.group === id) delete u.group; });
        st.attendance = st.attendance.filter(function (a) { return a.groupId !== id; });
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/group/student' && method === 'POST') {
        const body = await readBody(req);
        const account = st.users[body.studentId];
        if (!account || account.role !== 'student') return send(res, 404, { error: 'الطالب غير موجود' });
        if (body.groupId) {
            if (!st.groups.some(function (g) { return g.id === body.groupId; })) return send(res, 404, { error: 'المجموعة غير موجودة' });
            account.group = body.groupId;
        } else {
            delete account.group;
        }
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/attendance' && method === 'POST') {
        const body = await readBody(req);
        const group = st.groups.find(function (g) { return g.id === body.groupId; });
        if (!group) return send(res, 404, { error: 'اختر المجموعة' });
        const date = normalize(body.date).slice(0, 10) || new Date().toISOString().slice(0, 10);
        const present = (Array.isArray(body.present) ? body.present : []).filter(function (id) { return !!st.users[id]; });
        const members = Object.values(st.users).filter(function (u) { return u.group === group.id; });
        const absent = members.map(function (u) { return u.id; }).filter(function (id) { return present.indexOf(id) < 0; });
        const record = { id: 'a' + (st.seq++), groupId: group.id, date: date, present: present, absent: absent, at: now() };
        st.attendance.push(record);
        if (st.attendance.length > 2000) st.attendance = st.attendance.slice(-2000);
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/admin/statement' && method === 'GET') {
        const month = (url.searchParams.get('month') || new Date().toISOString().slice(0, 7)).slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(month)) return send(res, 400, { error: 'الشهر بصيغة 2026-12' });
        const students = Object.values(st.users).filter(function (u) { return u.role === 'student'; });
        const rowsData = students.map(function (u) {
            const group = st.groups.find(function (g) { return g.id === u.group; }) || null;
            const paid = st.payments.filter(function (pay) { return pay.userId === u.id && pay.month === month; });
            const amount = paid.reduce(function (sum, pay) { return sum + (Number(pay.amount) || 0); }, 0);
            return {
                id: u.id, name: u.name, cls: u.cls || '', group: group ? group.name : 'بدون مجموعة',
                fee: group ? (group.fee || 0) : 0, paid: paid.length > 0, amount: amount
            };
        });
        const expected = rowsData.reduce(function (sum, r) { return sum + (r.fee || 0); }, 0);
        const collected = rowsData.reduce(function (sum, r) { return sum + r.amount; }, 0);
        return send(res, 200, {
            month: month, rows: rowsData,
            totals: { students: rowsData.length, paid: rowsData.filter(function (r) { return r.paid; }).length, expected: expected, collected: collected }
        });
    }

    if (route === '/admin/payment' && method === 'POST') {
        const body = await readBody(req);
        const account = st.users[body.studentId];
        if (!account || account.role !== 'student') return send(res, 404, { error: 'الطالب غير موجود' });
        const month = normalize(body.month).slice(0, 7) || new Date().toISOString().slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(month)) return send(res, 400, { error: 'اكتب الشهر بصيغة 2026-12' });
        const payment = {
            id: 'pay' + (st.seq++), userId: account.id, groupId: account.group || '',
            month: month, amount: Math.max(0, Number(body.amount) || 0),
            note: normalize(body.note).slice(0, 120), at: now()
        };
        st.payments.push(payment);
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route.indexOf('/admin/payment/') === 0 && method === 'DELETE') {
        const id = route.replace('/admin/payment/', '');
        st.payments = st.payments.filter(function (pay) { return pay.id !== id; });
        db.save();
        return send(res, 200, adminOverview(st));
    }

    if (route === '/wallet' && method === 'GET') {
        const orders = st.orders.filter(function (o) { return o.userId === me.id; }).slice(-20);
        const subs = st.subs.filter(function (s) { return s.userId === me.id && s.until > now(); });
        return send(res, 200, { balance: me.credits || 0, packages: publicPackages(st), orders: orders, subs: subs });
    }

    if (route === '/wallet/topup' && method === 'POST') {
        const body = await readBody(req);
        const pack = publicPackages(st).find(function (p) { return p.id === body.packageId; });
        if (!pack) return send(res, 400, { error: 'الباقة غير موجودة' });
        const order = {
            id: 'o' + (st.seq++), userId: me.id, name: me.name, packageId: pack.id, title: pack.title,
            credits: pack.credits, price: pack.price, at: now(), status: 'pending',
            reference: 'SF-' + String(now()).slice(-6)
        };
        st.orders.push(order);
        db.save();
        return send(res, 200, { order: order, instructions: 'حوّل المبلغ على حساب الأستاذ واكتب رقم الطلب في ملاحظة التحويل، ثم اضغط «أرسلت التحويل». الأستاذ يراجع ويضيف الرصيد.' });
    }

    if (route === '/wallet/purchase' && method === 'POST') {
        const body = await readBody(req);
        const pack = publicPackages(st).find(function (p) { return p.id === body.packageId; });
        if (!pack) return send(res, 400, { error: 'الباقة غير موجودة' });
        if ((me.credits || 0) < pack.credits) return send(res, 400, { error: 'الرصيد لا يكفي، اشحن الباقة أولًا' });
        me.credits -= pack.credits;
        const sub = { id: 'sub' + (st.seq++), userId: me.id, packageId: pack.id, title: pack.title, from: now(), until: now() + pack.days * 864e5 };
        st.subs.push(sub);
        db.save();
        return send(res, 200, { subscription: sub, balance: me.credits });
    }

    if (route === '/wallet/orders' && method === 'GET') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        return send(res, 200, { orders: st.orders.slice(-60).reverse() });
    }

    if (route === '/wallet/confirm' && method === 'POST') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        const body = await readBody(req);
        const order = st.orders.find(function (o) { return o.id === body.orderId; });
        if (!order) return send(res, 404, { error: 'الطلب غير موجود' });
        if (order.status === 'paid') return send(res, 400, { error: 'الطلب مؤكد بالفعل' });
        order.status = 'paid';
        order.confirmedAt = now();
        const account = st.users[order.userId];
        if (account) account.credits = (account.credits || 0) + order.credits;
        db.save();
        return send(res, 200, { order: order, credits: account ? account.credits : 0 });
    }

    if (route === '/admin/packages' && method === 'GET') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        return send(res, 200, { packages: publicPackages(st) });
    }

    if (route === '/admin/package' && method === 'POST') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        const body = await readBody(req);
        const title = normalize(body.title || '').slice(0, 80);
        const credits = Number(body.credits) || 0;
        if (title.length < 2) return send(res, 400, { error: 'اكتب اسم الباقة' });
        if (credits <= 0) return send(res, 400, { error: 'عدد الحصص/الرصيد لازم يكون أكبر من صفر' });
        const id = body.id && st.packages.some(function (p) { return p.id === body.id; }) ? body.id : 'pk' + (st.seq++);
        const item = {
            id: id, title: title, credits: credits,
            price: normalize(body.price || '').slice(0, 30),
            days: Number(body.days) || 30,
            perks: String(body.perks || '').split('\n').map(function (s) { return normalize(s).slice(0, 120); }).filter(Boolean).slice(0, 6)
        };
        const index = st.packages.findIndex(function (p) { return p.id === id; });
        if (index >= 0) st.packages[index] = item; else st.packages.push(item);
        db.save();
        return send(res, 200, { package: item, packages: publicPackages(st) });
    }

    if (route.indexOf('/admin/package/') === 0 && method === 'DELETE') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        const target = route.slice('/admin/package/'.length);
        const before = st.packages.length;
        st.packages = st.packages.filter(function (p) { return p.id !== target; });
        if (st.packages.length === before) return send(res, 404, { error: 'الباقة غير موجودة' });
        db.save();
        return send(res, 200, { packages: publicPackages(st) });
    }

    if (route.indexOf('/admin/order/') === 0 && method === 'DELETE') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        const target = route.slice('/admin/order/'.length);
        const before = st.orders.length;
        st.orders = st.orders.filter(function (o) { return o.id !== target; });
        if (st.orders.length === before) return send(res, 404, { error: 'الطلب غير موجود' });
        db.save();
        return send(res, 200, { ok: true });
    }

    if (route === '/wallet/credit' && method === 'POST') {
        if (me.role !== 'teacher') return send(res, 403, { error: 'للمعلم فقط' });
        const body = await readBody(req);
        const account = st.users[body.userId];
        if (!account) return send(res, 404, { error: 'الطالب غير موجود' });
        account.credits = Math.max(0, (account.credits || 0) + (Number(body.credits) || 0));
        db.save();
        return send(res, 200, { user: publicUser(account) });
    }

    return send(res, 404, { error: 'مسار غير معروف' });
}

/* ---------- ملفات ثابتة ---------- */

const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/plain; charset=utf-8'
};

function serveStatic(req, res, url) {
    let filePath = decodeURIComponent(url.pathname);
    if (filePath === '/' || filePath === '') filePath = '/index.html';
    const resolved = path.join(PUBLIC, path.normalize(filePath).replace(/^([/\\])+/, ''));
    if (!resolved.startsWith(PUBLIC)) return send(res, 403, 'forbidden', 'text/plain; charset=utf-8');
    fs.readFile(resolved, function (error, data) {
        if (error) {
            fs.readFile(path.join(PUBLIC, 'index.html'), function (fallbackError, html) {
                if (fallbackError) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
                send(res, 200, html.toString('utf8'), TYPES['.html']);
            });
            return;
        }
        const type = TYPES[path.extname(resolved).toLowerCase()] || 'application/octet-stream';
        const ext = path.extname(resolved).toLowerCase();
        const longLived = ['.webp', '.png', '.jpg', '.jpeg', '.svg', '.woff2', '.woff', '.ttf', '.ico'].indexOf(ext) >= 0;
        res.writeHead(200, { 'Content-Type': type, 'Cache-Control': longLived ? 'public, max-age=604800' : 'no-cache, must-revalidate' });
        res.end(data);
    });
}

const server = http.createServer(async function (req, res) {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'OPTIONS') return send(res, 204, '');
    if (url.pathname.startsWith('/api')) {
        try {
            await handleApi(req, res, url);
        } catch (error) {
            console.error('api error', error);
            if (!res.headersSent) send(res, 500, { error: 'خطأ في السيرفر' });
        }
        return;
    }
    serveStatic(req, res, url);
});

db.init().then(function () {
    server.listen(PORT, function () { console.log('sherif-platform on ' + PORT); });
}).catch(function (error) {
    console.error('failed to start', error);
    process.exit(1);
});

process.on('SIGTERM', async function () { await db.flush(); process.exit(0); });
