'use strict';
/* إرسال البريد عبر HTTP API (Resend أو Brevo) — Render المجاني يحجب منافذ SMTP */

function providerName() {
    if (process.env.RESEND_API_KEY) return 'resend';
    if (process.env.BREVO_API_KEY) return 'brevo';
    return '';
}

function configured() { return !!providerName(); }

function parseFrom() {
    const fallback = providerName() === 'brevo' ? 'hmdysnh@gmail.com' : 'onboarding@resend.dev';
    const raw = (process.env.MAIL_FROM || fallback).trim();
    const match = raw.match(/^(.*?)\s*<([^>]+)>$/);
    if (match) return { name: (match[1] || 'منصة أ/ شريف الدمرداش').trim(), email: match[2].trim() };
    return { name: 'منصة أ/ شريف الدمرداش', email: raw };
}

function resetText(opts) {
    return [
        'مرحبًا ' + opts.name + '،',
        '',
        'وصلنا طلب لتغيير كلمة السر في «منصة أ/ شريف الدمرداش».',
        'افتح الرابط التالي واختر كلمة سر جديدة:',
        opts.link,
        '',
        'الرابط صالح ' + opts.minutes + ' دقيقة ولمرة واحدة فقط.',
        'لو ما طلبتش التغيير، تجاهل الرسالة وكلمة سرك تفضل زي ما هي.'
    ].join('\n');
}

function resetHtml(opts) {
    return '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#030f3a;padding:28px">' +
        '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:18px;padding:26px;border:2px solid #ffd84d">' +
        '<p style="margin:0 0 6px;color:#0a2a8a;font-weight:bold;font-size:18px">منصة أ/ شريف الدمرداش</p>' +
        '<h2 style="margin:0 0 14px;color:#030f3a;font-size:20px">تغيير كلمة السر</h2>' +
        '<p style="color:#1f2937;line-height:1.9">مرحبًا ' + opts.name + '، وصلنا طلب لتغيير كلمة السر في حسابك.</p>' +
        '<p style="text-align:center;margin:22px 0">' +
        '<a href="' + opts.link + '" style="display:inline-block;background:#0a2a8a;color:#ffd84d;text-decoration:none;padding:14px 26px;border-radius:12px;font-weight:bold">اختر كلمة سر جديدة</a></p>' +
        '<p style="color:#4b5563;font-size:13px;line-height:1.8">الرابط صالح ' + opts.minutes + ' دقيقة ولمرة واحدة. لو ما طلبتش التغيير، تجاهل الرسالة وكلمة سرك تفضل زي ما هي.</p>' +
        '<p style="color:#6b7280;font-size:12px;word-break:break-all">' + opts.link + '</p>' +
        '</div></div>';
}

async function sendReset(opts) {
    const kind = providerName();
    if (!kind) return { ok: false, reason: 'mail_not_configured', provider: '' };
    const from = parseFrom();
    const subject = 'رابط تغيير كلمة السر — منصة أ/ شريف الدمرداش';
    const text = resetText(opts);
    const html = resetHtml(opts);
    try {
        if (kind === 'resend') {
            const response = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
                body: JSON.stringify({ from: from.name + ' <' + from.email + '>', to: [opts.to], subject: subject, text: text, html: html })
            });
            const data = await response.json().catch(function () { return {}; });
            return response.ok ? { ok: true, provider: 'resend', id: data.id || '' } : { ok: false, provider: 'resend', reason: data.message || ('http_' + response.status) };
        }
        const response = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ sender: from, to: [{ email: opts.to, name: opts.name }], subject: subject, textContent: text, htmlContent: html })
        });
        const data = await response.json().catch(function () { return {}; });
        return response.ok ? { ok: true, provider: 'brevo', id: data.messageId || '' } : { ok: false, provider: 'brevo', reason: data.message || ('http_' + response.status) };
    } catch (error) {
        return { ok: false, provider: kind, reason: error.message };
    }
}

module.exports = { configured: configured, providerName: providerName, sendReset: sendReset };
