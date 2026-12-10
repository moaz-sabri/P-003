<!-- Managed by Foundation — identical in every full-stack project. -->
# النشر — Knowledge Cards

## Docker (التطوير)
```bash
cp .env.example .env
docker compose up -d       # http://127.0.0.1:8003 · phpMyAdmin http://127.0.0.1:9003
docker compose logs -f app-003
docker compose exec app-003 composer test
docker compose down        # docker compose down -v يحذف القاعدة
```
الخدمات: `app-003` (PHP-FPM، يشغّل `composer install` ويبني قاعدة فارغة من `database/schema.sql` عند البدء)، `web-003` (nginx)، `mysql-003`، `phpmyadmin-003`، `node-003` (بناء ومراقبة الأصول).

## استضافة PHP (الإنتاج)
```bash
composer install --no-dev -o     # أو داخل حاوية app-003
npm ci && npm run package        # ← release/knowledge-cards-<الوقت>.zip
```
ارفع الزيب وفكّه، ثم اتبع `DEPLOY.txt` الموجود داخله (فيه أيضاً `deploy/nginx.conf`).

**HTTPS** إلزامي للكوكيز الآمنة والتثبيت والعمل دون إنترنت.
