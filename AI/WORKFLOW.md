<!-- Managed by Foundation (kit/common/AI/WORKFLOW.md) — identical in every project. Change it in Foundation only. -->
# WORKFLOW — طريقة العمل

## مهمة عادية (ميزة / إصلاح)
1. **افهم**: اقرأ `AI/PROJECT.md` وحدد الطبقة (ui / services / repositories / domain — أو Controller / Service / Repository).
2. **خطط**: اكتب الخطوات باختصار. إن كانت المهمة تمس ملفاً مُداراً أو مكتبة جديدة → توقف واطلب قراراً عاماً.
3. **نفّذ** على خطوات صغيرة، كل خطوة قابلة للتشغيل.
4. **ترجم**: أي نص جديد → مفتاح في كل ملفات `src/i18n/`.
5. **تحقق**: `npm run check` → `npm test` → `npm run build`.
6. **وثّق**: `CHANGELOG.md` (قسم Unreleased) + docs عند تغيّر السلوك.
7. **Commit**: Conventional Commits — `feat:`, `fix:`, `refactor:`, `docs:`, `chore:`.

## قرار عام (يمس كل المشاريع)
1. اكتب `decisions/NNNN-title.md` في Foundation (السياق، القرار، الأثر على كل مشروع).
2. حدّث `STANDARD.md` و/أو `kit/`.
3. ارفع `STANDARD_VERSION` (SemVer) في `STANDARD.md` و`tools/projects.json`.
4. `node tools/sync.mjs` ثم `node tools/audit.mjs` — صفر مخالفات قبل الإغلاق.

## الإصدار
1. `npm run check && npm test && npm run build`
2. ارفع `version` في `package.json`، انقل Unreleased في `CHANGELOG.md` إلى رقم الإصدار.
3. `git tag vX.Y.Z`
