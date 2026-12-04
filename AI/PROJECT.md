# P-003 — Knowledge Cards

## ما هو
تطبيق بطاقات معرفة شخصي (PWA) محلي أولاً: بطاقات، مجموعات، مراجعة يومية، إحصائيات، مكتبة حزم جاهزة، استيراد/تصدير. بلا خادم ولا حسابات.

## النوع
`frontend` — راجع `foundation.json`. التخزين: IndexedDB فقط. اللغات: ar / en / de.

## المجالات
| المجال | الملفات |
|---|---|
| منطق نقي (تواريخ، نص، بحث، إحصاء، CSV، أخطاء) | `src/js/domain/*.js` |
| التخزين والمعاملات | `src/js/repositories/db.js` + مستودع لكل جدول (`cards`, `collections`, `reviews`, `labels`, `settings`, `backup`) |
| قواعد العمل | `src/js/services/{cards,collections,review,stats,backup,package,library,overview}.js` |
| الواجهة | `src/js/ui/*.js`، الشاشات `src/js/ui/pages/*.js`، التوجيه `ui/router.js` (`#/…`) |
| المكتبة العامة | `public/library/index.json` + `public/library/packs/*.json` |

## خاص بهذا المشروع
- كل بطاقة تظهر **مرة واحدة في اليوم المحلي** للمراجعة — مفروض في طبقة البيانات.
- الإحصائيات مشتقة من سجلات المراجعة فقط، لا تُخزَّن.
- الاستيراد ذرّي (`runTransaction`): أي خطأ = لا تغيير.
- `key` في حزم المكتبة هو هوية الاستيراد: لا يُعاد استخدامه ولا يُغيَّر اسمه.
- اللغة والمظهر محفوظان في إعدادات IndexedDB (`settings`)؛ القيمة القديمة `system` للمظهر = `auto`.
- لا `innerHTML` مع بيانات — استخدم `h()` من `ui/dom.js`.
- اختبر الواجهة يدوياً بقائمة `docs/DEVELOPMENT.md` قبل كل إصدار.
