<!-- Managed by Foundation — identical in every frontend project. -->
# النشر — Knowledge Cards

التطبيق بعد البناء ملفات ثابتة: لا قاعدة بيانات ولا خادم تطبيقات.

## محلياً
```bash
npm install
npm run dev            # بناء + مراقبة + http://127.0.0.1:8003
```

## Docker
```bash
docker compose up -d               # node-003 يبني ويراقب، web-003 (nginx) يقدّم dist/
docker compose logs -f
docker compose down
```

## استضافة ثابتة
للرفع كملف واحد: `npm run package` ← `release/knowledge-cards-<الوقت>.zip` (محتويات `dist/`).

```bash
npm ci && npm run check && npm test && npm run build
```
ارفع محتويات `dist/` إلى أي استضافة ثابتة (nginx، Apache، GitHub Pages، Cloudflare Pages)، ويعمل داخل مجلد فرعي.

- **HTTPS** إلزامي للتثبيت والعمل دون إنترنت (خارج localhost).
- `sw.js` و`index.html` و`manifest.webmanifest` بدون تخزين طويل؛ ملفات `assets/` تحمل `?v=` وتُخزَّن سنة.
- إعداد nginx الجاهز مع ترويسات الأمان و CSP: `docker/nginx/default.conf`.
