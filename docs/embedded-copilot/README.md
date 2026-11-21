# Repix Embedded AI Copilot & Action Engine — الدليل المرجعي الكامل

يجمع هذا المجلد جميع الخطط المعمارية، القرارات المحسومة، العقود التقنية، أدلة الربط العملي (Laravel / Node / .NET / Spring Boot)، وخارطة المبرمج التعليمية لبناء موديول **Repix Embedded AI Copilot & Action Engine** داخل منظومة **Repix**.

> **المرجع الدستوري:** جميع التصاميم هنا ملتزمة بالكامل بـ [دستور Repix](../../.specify/memory/constitution.md) (Modular Monolith، عزل إلزامي للـ `tenant_id`، تشفير الأسرار بـ `AES-256-GCM`، دعم `RTL/LTR`، وتتبّع دقيق للـ Audit والتكلفة).

---

## فهرس الملفات وترتيب القراءة الموصى به

|   #   | الملف                                                                                                  | محتواه ومتى ترجع إليه                                                                                                                                                                                                   |
| :---: | :----------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | [`01-architecture-blueprint.md`](./01-architecture-blueprint.md)                                       | **المخطط المعماري والمنتجي الكامل:** الرؤية، أسباب فشل وكلاء الـ AI التقليديين، المعمارية الشاملة، نظام التحكم المتدرج (Tier 0–3)، نموذج بيانات Prisma، مصفوفة المخاطر، والتسعير واستراتيجية البيع.                     |
| **2** | [`02-decisions-and-contracts.md`](./02-decisions-and-contracts.md)                                     | **القرارات المحسومة والعقود التقنية:** سجل الـ 10 قرارات نهائية، عقود الـ Host JWT و `HMAC Act-As` و `postMessage` و `SSE`، طبقة `AiProvider` (مع BYO-Key)، وخارطة الـ Specs (`014` → `018`) والجدول الزمني والمتطلبات. |
| **3** | [`03-integration-guide-laravel-and-multi-stack.md`](./03-integration-guide-laravel-and-multi-stack.md) | **دليل الربط العملي (Laravel + Node + .NET + Spring Boot):** التدرّج عبر المستويات الـ 3 (بدءاً من صفر كود Backend)، كود Laravel الكامل، تتبّع مهمة حقيقية ثانية بثانية، الحالات الحرجة، والتكافؤ عبر كل اللغات.        |
| **4** | [`04-developer-mastery-roadmap.md`](./04-developer-mastery-roadmap.md)                                 | **خطة المبرمج (المرجع التعليمي والهندسي):** شرح تفصيلي لكل خطوة في التنفيذ — ما اسم المفهوم الهندسي العالمي؟ ماذا نبني؟ ما الأدوات والمكتبات المستخدمة؟ **ولماذا اخترنا هذا الحل تحديداً؟** وكيف تختبر إتقانك لها.      |
| **5** | [`laravel-starter/README.md`](./laravel-starter/README.md)                                             | **حزمة البدء الجاهزة لـ Laravel CRM:** ملفات PHP/Blade جاهزة للنسخ مباشرة (`repix-copilot.blade.php` + `RepixHostTokenController.php` + `VerifyRepixSignature.php`) تدعم التدرّج من المستوى 1 → 2 → 3 عبر `REPIX_MODE`. |

---

## ملخص سريع للفكرة في 30 ثانية

- **المشكلة:** شركات لديها أنظمة ويب أو Custom CRMs وتريد إضافة مساعد ذكي مُدمج داخل نظامها يتيح لكل موظف تنفيذ مهام حقيقية بالمحادثة (عربي/إنجليزي) مع احترام كامل لصلاحياته وسجل تدقيق وموافقات للمهام الحساسة.
- **الحل داخل Repix:**
  - نبني نواة **AI + Action Engine** مشتركة (تخدم الـ Embedded Copilot الآن وتُشغّل WhatsApp/Messenger AI لاحقاً).
  - العميل يربط نظامه عبر **3 مستويات متدرجة** حسب جاهزيته:
    1. **Level 1 (`BROWSER_PROXY`):** صفر كود Backend — لصق `<script>` فقط والتنفيذ من متصفح الموظف بـ Session Cookie.
    2. **Level 2 (`USER_TOKEN_PASSTHROUGH`):** صفر كود Backend — تمرير توكن اليوزر الموجود والتحقق عبر `/api/me`.
    3. **Level 3 (`SERVER_ACT_AS`):** Host JWT + `HMAC Act-As` Middleware — يفتح **Tier 2 Background Manager Approvals** و `Server-Bound Params` و **WhatsApp AI**.
  - تنفيذ الـ MVP مقسّم إلى **5 Specs متسلسلة ونظيفة**: `014` → `015` → `016` → `017` → `018` وفق سير عمل Spec Kit.

---

## حالة التنفيذ (Implementation Status — مكتمل بالكامل)

| Spec                              | النطاق                                                                                                                                                          | الحالة | المسارات الرئيسية في الكود                                                                                           |
| :-------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----: | :------------------------------------------------------------------------------------------------------------------- |
| **`014-ai-provider-core`**        | نواة الـ AI متعددة المزودين (Gemini / OpenAI / Anthropic) + BYO-Key + Token Quotas + صفحة `/app/settings/ai` + 16 سيناريو Eval عربي/إنجليزي                     | مكتمل  | `apps/api/src/modules/ai/`, `apps/web/src/features/ai-settings/`, `packages/contracts/src/ai.ts`                     |
| **`015-action-catalog-egress`**   | تسجيل الأنظمة (المستويات 1–3) + Action Catalog + OpenAPI 3.x Importer + SSRF Guard + HMAC-SHA256 + Output Redactor                                              | مكتمل  | `apps/api/src/modules/action-catalog/`, `apps/api/src/modules/action-executor/`, `packages/contracts/src/actions.ts` |
| **`016-policy-and-approvals`**    | محرك السياسات الحتمي (PolicyEngine) + Tier 0–3 + طلبات موافقات المديرين + Canonical SHA-256 Payload Hash                                                        | مكتمل  | `apps/api/src/modules/policy-engine/`, `packages/contracts/src/policy.ts`                                            |
| **`017-copilot-runtime-sse`**     | محرك التشغيل الحي عبر SSE + التحقق من الهوية للمستويات 1–3 + Lookup Loop + Confirm & Local-Result + Widget Approvals                                            | مكتمل  | `apps/api/src/modules/copilot/`, `packages/contracts/src/copilot.ts`                                                 |
| **`018-embedded-copilot-widget`** | حزمة `@repix/copilot-widget` (`copilot-widget.v1.js`) + واجهة الـ Iframe `/embed/copilot` + استوديو الإدارة `/app/copilot` بأكواد Laravel/Node/.NET/Spring Boot | مكتمل  | `packages/embed-sdk/`, `apps/web/src/features/copilot-embed/`, `apps/web/src/features/action-studio/`                |

---

## حالة التنفيذ (Implementation Status — مكتمل بالكامل)

| Spec                              | النطاق                                                                                                                                                          | الحالة | المسارات الرئيسية في الكود                                                                                           |
| :-------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----: | :------------------------------------------------------------------------------------------------------------------- |
| **`014-ai-provider-core`**        | نواة الـ AI متعددة المزودين (Gemini / OpenAI / Anthropic) + BYO-Key + Token Quotas + صفحة `/app/settings/ai` + 16 سيناريو Eval عربي/إنجليزي                     | مكتمل  | `apps/api/src/modules/ai/`, `apps/web/src/features/ai-settings/`, `packages/contracts/src/ai.ts`                     |
| **`015-action-catalog-egress`**   | تسجيل الأنظمة (المستويات 1–3) + Action Catalog + OpenAPI 3.x Importer + SSRF Guard + HMAC-SHA256 + Output Redactor                                              | مكتمل  | `apps/api/src/modules/action-catalog/`, `apps/api/src/modules/action-executor/`, `packages/contracts/src/actions.ts` |
| **`016-policy-and-approvals`**    | محرك السياسات الحتمي (PolicyEngine) + Tier 0–3 + طلبات موافقات المديرين + Canonical SHA-256 Payload Hash                                                        | مكتمل  | `apps/api/src/modules/policy-engine/`, `packages/contracts/src/policy.ts`                                            |
| **`017-copilot-runtime-sse`**     | محرك التشغيل الحي عبر SSE + التحقق من الهوية للمستويات 1–3 + Lookup Loop + Confirm & Local-Result + Widget Approvals                                            | مكتمل  | `apps/api/src/modules/copilot/`, `packages/contracts/src/copilot.ts`                                                 |
| **`018-embedded-copilot-widget`** | حزمة `@repix/copilot-widget` (`copilot-widget.v1.js`) + واجهة الـ Iframe `/embed/copilot` + استوديو الإدارة `/app/copilot` بأكواد Laravel/Node/.NET/Spring Boot | مكتمل  | `packages/embed-sdk/`, `apps/web/src/features/copilot-embed/`, `apps/web/src/features/action-studio/`                |
