# التشغيل والنشر — Run and deploy (Knowledge Cards)

التطبيق ملفات ثابتة بعد البناء: لا قاعدة بيانات ولا خادم تطبيقات.

## محلياً
```bash
npm install
npm run dev            # بناء + مراقبة + http://127.0.0.1:8003
```
فتح `index.html` مباشرة من القرص لا يعمل (ES modules و Service Worker تحتاج خادماً).

## Docker
```bash
docker compose up -d               # node-003 يبني ويراقب، web-003 (nginx) يقدّم dist/
docker compose logs -f
APP_PORT=9000 docker compose up -d # منفذ آخر
docker compose down
```

## استضافة ثابتة
```bash
npm ci && npm run check && npm test && npm run build
```
ارفع محتويات `dist/` إلى أي استضافة ثابتة (nginx، Apache، استضافة مشتركة، GitHub Pages، Cloudflare Pages). يعمل داخل مجلد فرعي.

- استخدم **HTTPS**: بدونه (خارج localhost) لا يعمل التثبيت ولا العمل دون إنترنت.
- `sw.js` و`index.html` و`manifest.webmanifest` بدون تخزين طويل (`Cache-Control: no-cache`)؛ ملفات `assets/` تحمل `?v=` ويمكن تخزينها سنة.
- Apache / استضافة مشتركة: `.htaccess` (من `public/`) يُنسخ مع `dist/` — أنواع MIME، ترويسات الأمان، CSP، و no-cache لـ HTML و `sw.js`.
- إعداد nginx الجاهز: `docker/nginx/default.conf` (مع ترويسات الأمان و CSP).
- البيانات مرتبطة بالعنوان (origin): تغيير النطاق أو المنفذ يبدأ بقاعدة فارغة — انقلها بنسخة احتياطية.
