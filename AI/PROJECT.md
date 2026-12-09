# P-003 — Knowledge Cards

## ما هو
تطبيق بطاقات معرفة شخصي (PWA) محلي أولاً: بطاقات، مجموعات، مراجعة يومية، إحصائيات، مكتبة حزم جاهزة، استيراد/تصدير. يعمل كاملاً بلا حساب. الدخول عبر TAM **اختياري** ولغرض واحد: مزامنة البيانات بين أجهزة المستخدم.

## النوع
`full-stack` — راجع `foundation.json`. التخزين الأساسي: IndexedDB. الخادم (PHP + MySQL) يحفظ للحساب: `tam_uid` والاسم والخطة وrefresh token، ونسخة من سجلاته للمزامنة. لا كلمات مرور. اللغات: ar / en / de.

## المجالات
| المجال | الملفات |
|---|---|
| منطق نقي (تواريخ، نص، بحث، إحصاء، CSV، أخطاء) | `src/js/domain/*.js` |
| التخزين والمعاملات | `src/js/repositories/db.js` + مستودع لكل جدول (`cards`, `collections`, `reviews`, `labels`, `settings`, `backup`) |
| قواعد العمل | `src/js/services/{cards,collections,review,stats,backup,package,library,overview}.js` |
| الواجهة | `src/js/ui/*.js`، الشاشات `src/js/ui/pages/*.js`، التوجيه `ui/router.js` (`#/…`) |
| المكتبة العامة | `public/library/index.json` + `public/library/packs/*.json` |
| الحساب والمزامنة (عميل) | `src/js/services/{account,sync}.js`، `src/js/ui/account.js`، التتبّع في `repositories/db.js` (`tracked`، `syncStorage`) |
| الحساب والمزامنة (خادم) | `app/Services/{AuthService,SyncService,PlanLimits}.php`، `app/Repositories/{UserRepository,RecordRepository}.php`، `private/tam-connect` (خاص، git-ignored) |

## خاص بهذا المشروع
- كل بطاقة تظهر **مرة واحدة في اليوم المحلي** للمراجعة — مفروض في طبقة البيانات.
- الإحصائيات مشتقة من سجلات المراجعة فقط، لا تُخزَّن.
- الاستيراد ذرّي (`runTransaction`): أي خطأ = لا تغيير.
- `key` في حزم المكتبة هو هوية الاستيراد: لا يُعاد استخدامه ولا يُغيَّر اسمه.
- اللغة والمظهر محفوظان في إعدادات IndexedDB (`settings`)؛ القيمة القديمة `system` للمظهر = `auto`.
- المزامنة: كل كتابة في مخزن من `SYNCED` (كل المخازن عدا `settings`) داخل `runTransaction` تُسجَّل في `outbox` في المعاملة نفسها. آخر تعديل يفوز. المفاتيح المركبة (`collection_cards`، `card_tags`) هويتها في المزامنة الأجزاء مفصولة بـ `:`.
- **هويات ثابتة** (`domain/id.js`) لما له هوية طبيعية، حتى تندمج الأجهزة بلا تكرار ولا كسر الفهارس الفريدة: التصنيف والوسم بالاسم (`labelId`)، سجل المراجعة بالبطاقة واليوم (`logId`)، بطاقة ومجموعة المكتبة بالمصدر (`stableId`). الترحيل 2 حوّل البيانات القديمة.
- الدخول والمزامنة من وحدة Foundation `tam-sync` (`foundation/{sync,account}.js` وملفات الخادم المُدارة). مخزن جديد يُضاف إلى `app/Config/sync.php` (والمفتاح المركب بـ `composite`). الحدود في `PlanLimits`.
- لا `innerHTML` مع بيانات — استخدم `h()` من `ui/dom.js`.
- اختبر الواجهة يدوياً بقائمة `docs/DEVELOPMENT.md` قبل كل إصدار.
