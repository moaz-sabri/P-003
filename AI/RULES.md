<!-- Managed by Foundation (kit/common/AI/RULES.md) — identical in every project. Change it in Foundation only. -->
# RULES — قواعد العمل (Foundation Standard v2)

المرجع الكامل: `MVP-Development-Foundation/STANDARD.md`. هذا الملف هو الخلاصة الملزمة.

## 1. قبل أي تعديل
1. اقرأ `AI/PROJECT.md` ثم `foundation.json`.
2. افهم الطبقة التي ستعدّلها قبل أن تلمسها.
3. لا تغيّر التقنيات المعتمدة، ولا تضف مكتبة — هذه قرارات عامة تُتخذ في Foundation (`decisions/`).

## 2. الملفات المُدارة — لا تُعدَّل هنا
`AI/RULES.md`, `AI/WORKFLOW.md`, `AGENTS.md`, `LICENSE`, `CONTRIBUTING.md`, `SECURITY.md`, `docs/DEPLOYMENT.md`,
`.editorconfig`, `.gitattributes`, `.gitignore`, `eslint.config.js`, `scripts/*.mjs` (build, serve, check, package),
`src/js/foundation/**`, `src/sass/foundation/*`, `docker-compose.yml`, `docker/nginx/default.conf`, `.github/*`
و(full-stack) `app/Core/*`, `docker/php/*`, `docker/mysql/my.cnf`.
إن احتاج أحدها تغييراً: اقترح القرار في Foundation، ثم `node tools/sync.mjs` لكل المشاريع.

## 3. البنية
- الواجهة: `src/js/` بطبقات `ui → services → repositories`، و`domain/` نقي بلا I/O.
- محركات الألعاب/المحاكاة: `src/js/engine/`.
- **التصميم واحد لكل المشاريع**: `src/sass/app.scss` يبدأ بـ `@import "foundation/index";` ويستعمل المتغيرات فقط (`--ink`, `--paper`, `--muted`, `--line`, `--soft`). لا لوحات ألوان خاصة.
- الواجهة تُبنى بمكوّنات `src/js/foundation/ui/` (`h`, `card`, `row`, `menu`, `toast` …) وهيكل `app-header` / `app-nav` / `page-head`.
- الترجمة: `src/i18n/<lang>.json` فقط.
- التوثيق بالأقسام الثابتة (STANDARD §14). لا ملفات قديمة ولا كود توافق — احذف فوراً.
- ملفات ثابتة: `public/`. الناتج: `dist/` أو `public/assets/` — لا تُعدَّل يدوياً ولا تُرفع.
- (full-stack) `Route → Middleware → Controller → Service → Repository → Model`:
  - لا منطق أعمال في Controller، لا استعلام في Service، الاستعلامات في Repository عبر Eloquent.
  - `public/` هو Document Root الوحيد، و`public/index.php` نقطة الدخول الوحيدة.
  - ردود JSON: `{ "ok": true, "data": … }` / `{ "ok": false, "error": { "code", "message" } }`.

## 4. الكود
- JavaScript ES modules فقط (لا TypeScript، لا IIFE globals جديدة).
- PHP: `declare(strict_types=1);`، type declarations، PSR-4 (`App\` → `app/`)، PSR-12.
- التسمية: ملفات JS/SCSS/Twig kebab-case، PHP classes PascalCase، مفاتيح التخزين `p{id}.{name}`.
- لا نصوص واجهة داخل الكود: كل نص عبر `t("key")` ومفتاحه موجود في **كل** لغات `src/i18n/`.
- الألوان عبر CSS variables — والوضع الداكن يعمل لكل عنصر جديد.
- لا `innerHTML` لبيانات المستخدم بدون تهريب. لا أسرار في Git. Prepared statements / Eloquent دائماً.

## 5. بعد التنفيذ
1. `npm run check` و `npm test` و `npm run build` — يجب أن تنجح كلها.
2. حدّث `CHANGELOG.md` والتوثيق إن تغيّر سلوك أو بنية.
3. **لا تدّعِ نجاح شيء لم تشغّله فعلاً.**

## 6. Docker
- `docker compose up -d` · `docker compose stop` · `docker compose logs -f` · phpMyAdmin: `docker compose --profile tools up -d`
- الخدمات `{service}-{id}`، المنفذ `8{id}`، phpMyAdmin `9{id}`.
