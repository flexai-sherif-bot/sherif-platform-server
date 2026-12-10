#!/bin/sh
set -e
SRC=/downloads/platform-static
DST=/downloads/sherif-server/public
mkdir -p "$DST/assets"
cp "$SRC"/assets/core.js "$SRC"/assets/views-lessons.js "$SRC"/assets/views-tools.js "$SRC"/assets/views-plan.js "$SRC"/assets/views-class.js "$SRC"/assets/views-extra.js "$SRC"/assets/events.js "$SRC"/assets/styles.css "$SRC"/assets/theme.css "$SRC"/assets/data.json "$SRC"/assets/portrait.webp "$DST/assets/"
mkdir -p "$DST/assets/fonts" && cp "$SRC"/assets/fonts/*.woff2 "$DST/assets/fonts/"
cp "$SRC/index.html" "$DST/index.html"
python3 - <<'PY'
p='/downloads/sherif-server/public/index.html'
s=open(p,encoding='utf-8').read()
s=s.replace('<script src="assets/events.js"></script>','<script src="assets/events.js"></script>\n<script src="assets/cloud.js"></script>')
s=s.replace('<title>','<title>')
open(p,'w',encoding='utf-8').write(s)
print('cloud.js' in s)
PY
