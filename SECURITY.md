<!-- Managed by Foundation — identical in every project. -->
# الأمان — Knowledge Cards

- أبلغ عن أي ثغرة برسالة خاصة لصاحب المستودع، لا بـ issue عامة.
- لا أسرار في Git: القيم الحساسة في `.env` فقط (`.env.example` بلا قيم حقيقية).
- ترويسات الأمان و CSP: `docker/nginx/default.conf` (و`app/Config/app.php` في full-stack).
- نص المستخدم يُدرج كنص دائماً (`h()` من `src/js/foundation/ui/dom.js`)، لا `innerHTML`.
