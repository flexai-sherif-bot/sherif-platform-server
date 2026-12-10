'use strict';
/* تخزين بسيط: Postgres لو DATABASE_URL موجود، وإلا ملف JSON محلي. */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'data', 'store.json');
let pool = null;
let cache = null;

function emptyState() {
    return {
        users: {}, sessions: {}, attempts: [], mistakes: {}, posts: [], assignments: [],
        submissions: [], orders: [], subs: [], classes: {}, resets: [], seq: 1
    };
}

async function init() {
    if (process.env.DATABASE_URL) {
        const { Pool } = require('pg');
        pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false } });
        await pool.query('CREATE TABLE IF NOT EXISTS kv (key text PRIMARY KEY, value jsonb NOT NULL)');
        const res = await pool.query("SELECT value FROM kv WHERE key = 'state'");
        cache = res.rows.length ? res.rows[0].value : emptyState();
        if (!res.rows.length) await flush();
        console.log('storage: postgres');
    } else {
        fs.mkdirSync(path.dirname(FILE), { recursive: true });
        cache = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : emptyState();
        console.log('storage: local file');
    }
    return cache;
}

async function flush() {
    if (pool) {
        await pool.query("INSERT INTO kv (key, value) VALUES ('state', $1) ON CONFLICT (key) DO UPDATE SET value = $1", [JSON.stringify(cache)]);
    } else {
        fs.mkdirSync(path.dirname(FILE), { recursive: true });
        fs.writeFileSync(FILE, JSON.stringify(cache));
    }
}

let timer = null;
function save() {
    if (timer) return;
    timer = setTimeout(function () { timer = null; flush().catch(function (e) { console.error('save failed', e.message); }); }, 250);
}

module.exports = { init, save, flush, state: function () { return cache; } };
