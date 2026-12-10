'use strict';

/* الإحصائيات، الملفات، المجتمع */

function lessonStats() {
    var bySlug = {};
    Object.keys(S.missStats).forEach(function (qid) {
        var stat = S.missStats[qid];
        if (!stat.slug) return;
        if (!bySlug[stat.slug]) bySlug[stat.slug] = { slug: stat.slug, wrong: 0, right: 0 };
        bySlug[stat.slug].wrong += stat.w;
        bySlug[stat.slug].right += stat.r;
    });
    return Object.keys(bySlug).map(function (k) {
        var row = bySlug[k];
        row.total = row.wrong + row.right;
        row.percent = pct(row.right, row.total);
        row.title = (LESSON_MAP[row.slug] || {}).title || row.slug;
        return row;
    }).sort(function (a, b) { return a.percent - b.percent; });
}

function viewStats() {
    var attempts = S.stats.attempts || [];
    var best = attempts.reduce(function (top, attempt) { return Math.max(top, pct(attempt.correct, attempt.total)); }, 0);
    var average = attempts.length ? Math.round(attempts.reduce(function (sum, attempt) { return sum + pct(attempt.correct, attempt.total); }, 0) / attempts.length) : 0;
    var rowsData = lessonStats();

    var out = group('الإحصائيات', S.student ? 'تقدم ' + S.student : 'تقدمك', facts([
        { label: 'محاولات مسجلة', value: num(attempts.length) },
        { label: 'أسئلة حللتها', value: num(S.stats.asked || 0) },
        { label: 'إجابات صحيحة', value: num(S.stats.correct || 0) },
        { label: 'متوسط النسبة', value: num(average) + ' بالمئة' },
        { label: 'أفضل نسبة', value: num(best) + ' بالمئة' },
        { label: 'أسئلة في سجل الأخطاء', value: num(S.mistakes.length) }
    ]));

    if (rowsData.length) {
        out += group('حسب الدرس', 'أدق الدروس وأضعفها',
            rows(rowsData.map(function (row) {
                return { name: shortTitle(row.title), detail: num(row.wrong) + ' خطأ، ' + num(row.right) + ' صحيح', value: num(row.percent) + '٪' };
            })));
    }

    out += group('آخر المحاولات', 'سجل النتائج', attempts.length
        ? '<div class="attempts">' + attempts.slice().reverse().slice(0, 20).map(function (attempt) {
            return '<div class="attempt"><div><p class="file-name">' + esc(attempt.label) + '</p>' +
                '<p class="file-note">' + esc(attempt.mode) + '، ' + esc(fmtDate(attempt.at)) + '</p></div>' +
                '<span class="score">' + num(attempt.correct) + ' من ' + num(attempt.total) + '</span></div>';
        }).join('') + '</div>'
        : callout('لا توجد محاولات بعد', 'ابدأ واجبًا أو امتحانًا من صفحة الامتحانات، وستظهر نتيجتك هنا.'));

    out += '<div class="actions"><a class="btn" href="#/exam">ابدأ محاولة جديدة</a>' +
        '<a class="btn btn-2" href="#/report">التقرير الأسبوعي</a>' +
        '<a class="btn btn-2" href="#/parent">صفحة ولي الأمر</a></div>' +
        '<p class="caption">النتائج محفوظة على هذا الجهاز. للحسابات والمزامنة بين الأجهزة استخدم نسخة السيرفر.</p>';
    return out;
}

var FOLDERS = [
    { name: 'منهج سعودي، الثالث الابتدائي', href: 'https://drive.google.com/drive/folders/1FYjIAwVl9FC3AD8uvlXVHPlgobpSJive', note: 'الفصلان الأول والثاني' },
    { name: 'منهج سعودي، الرابع الابتدائي', href: 'https://drive.google.com/drive/folders/1m7eztq0Lf1iW3RuYOzU0uroGGgld53YW', note: 'ملفات الصف الرابع' },
    { name: 'ملفات تعليمية جديدة', href: 'https://drive.google.com/drive/folders/10gDMdbFHXJHN0o6gD567QgsC3sG7yExq', note: 'نسخ الدروس والعروض التفاعلية' },
    { name: 'ملفات Word بالأشكال', href: 'https://drive.google.com/drive/folders/1MpPnimE8j6O15uTn9e52qPkxPByUL1fR', note: 'أوراق عمل جاهزة للطباعة' },
    { name: 'ملفات PDF بالأشكال', href: 'https://drive.google.com/drive/folders/1TORpguUEOHKU0ElQfxaviZX_YOVHl115', note: 'نسخ PDF' },
    { name: 'نافس، الفهم القرائي', href: 'https://drive.google.com/drive/folders/1JZypfLfBMX-RmAK0iuz9JKz1zzceFthT', note: 'مجلد الأسئلة' },
    { name: 'نافس، التذوق والتحليل', href: 'https://drive.google.com/drive/folders/1mULxM3vhC0CxXu2vYi_qQDWrs5Yu4sxI', note: 'مجلد الأسئلة' },
    { name: 'نافس، اكتساب المفردات', href: 'https://drive.google.com/drive/folders/1yoob8y82JBELW0ewt9ID_FBraN5T8B_C', note: 'مجلد الأسئلة' },
    { name: 'موقع الألعاب، السورس', href: 'https://drive.google.com/drive/folders/1BQe7N9GJ3RNf8mLEV1HV7odsD7OWZ6dD', note: 'ملفات الموقع الأصلية' }
];

function viewFiles() {
    return group('الملفات', 'مكتبة الأستاذ', '<p>مجلدات المحتوى والعروض التفاعلية على درايف.</p>' + fileRows(FOLDERS) +
        callout('الفتح يحتاج حساب جوجل مصرحًا له', 'مجلدات درايف خاصة بحساب الأستاذ. لو فتحتها بحساب آخر فقد لا تظهر.')) +
        group('صفحة الألعاب', 'ألعاب لغتي الجميلة',
            '<p>كل درس له صفحة ألعاب فيها أسئلته كاملة. المنصة هنا للتدريب والمتابعة، وصفحة الألعاب للعب.</p>' +
            fileRows(DATA.lessons.slice(0, 6).map(function (lesson) {
                return { name: shortTitle(lesson.title), note: num(lesson.questions.length) + ' سؤالًا', href: lesson.gamesUrl, action: 'افتح اللعبة' };
            })) +
            '<p><a class="link" href="https://flexai-sherif-bot.github.io/lughati-games/" target="_blank" rel="noopener">صفحة الألعاب كاملة</a></p>');
}

function viewCommunity() {
    var out = group('المجتمع', 'لوحة الصف',
        '<p>اكتب سؤالك أو ملاحظتك، ثم انسخها لتشاركها مع زملائك أو مع الأستاذ في مجموعة الصف.</p>' +
        '<label class="field"><span>سؤالك أو ملاحظتك</span><input id="post" type="text" placeholder="اكتب هنا"></label>' +
        '<button type="button" class="btn" data-act="post-add">أضف إلى اللوحة</button>');

    out += group('على هذا الجهاز', 'المشاركات', S.board.length
        ? S.board.map(function (post, index) {
            return '<div class="post"><p>' + esc(post.text) + '</p><p class="caption">' + esc(fmtDate(post.at)) + '</p>' +
                '<button type="button" class="btn btn-2 btn-sm" data-act="post-copy" data-i="' + index + '">انسخ السؤال</button></div>';
        }).join('')
        : callout('اللوحة فارغة', 'أول مشاركة تكتبها تظهر هنا.'));

    out += callout('المجتمع الحقيقي في نسخة السيرفر', 'اللوحة هنا محفوظة على الجهاز فقط. بعد ربط الحسابات على السيرفر تصبح المشاركات مشتركة بين الطلاب والأستاذ في صف واحد.');
    out += group('خارج المنصة', 'روابط الصف', fileRows([
        { name: 'صفحة الألعاب التعليمية', note: 'ألعاب كل درس', href: 'https://flexai-sherif-bot.github.io/lughati-games/', action: 'افتح' },
        { name: 'بنك أسئلة نافس', note: 'ثلاثة أقسام، ١٠٢٠ سؤالًا', href: '#/bank', action: 'ابحث' }
    ]));
    return out;
}
