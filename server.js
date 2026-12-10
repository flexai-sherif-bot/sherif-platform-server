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
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS'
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

function ensureState(st) {
    if (!Array.isArray(st.resets)) st.resets = [];
    return st;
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

    const me = user(req);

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

    let match = route.match(/^\/posts\/([^/]+)\/reply$/);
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

    if (route === '/wallet' && method === 'GET') {
        const orders = st.orders.filter(function (o) { return o.userId === me.id; }).slice(-20);
        const subs = st.subs.filter(function (s) { return s.userId === me.id && s.until > now(); });
        return send(res, 200, { balance: me.credits || 0, packages: PACKAGES, orders: orders, subs: subs });
    }

    if (route === '/wallet/topup' && method === 'POST') {
        const body = await readBody(req);
        const pack = PACKAGES.find(function (p) { return p.id === body.packageId; });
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
        const pack = PACKAGES.find(function (p) { return p.id === body.packageId; });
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
        res.writeHead(200, { 'Content-Type': type, 'Cache-Control': path.extname(resolved) === '.html' ? 'no-cache' : 'public, max-age=3600' });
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
