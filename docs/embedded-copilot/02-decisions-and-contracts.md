# 02 — القرارات المحسومة، العقود التقنية، وخارطة الـ Specs (`014` → `018`)

> هذا المستند يوثّق **القرارات الـ 10 النهائية** المحسومة بعد جلسة التصميم، والعقود التقنية الدقيقة (Wire Protocols)، وخطة تقسيم الـ Specs، والجدول الزمني، والمتطلبات الخارجية.

---

## 1. سجل القرارات المحسومة (Locked Decisions Matrix)

|   #    | المجال                                                | القرار النهائي المعتمد                                                                                                                                                                                                                                                                                                                        | الأثر المعماري المباشر                                                                                                                       |
| :----: | :---------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| **1**  | **التكامل مع Repix**                                  | بناء نواة **AI + Action Engine** مشتركة من اليوم الأول.                                                                                                                                                                                                                                                                                       | موديول `ai/` يخدم Embedded Copilot الآن، ويُشغّل WhatsApp/Messenger AI لاحقاً بنفس البنية والـ Metering.                                     |
| **2**  | **أول نظام للتجربة**                                  | الربط المباشر على الـ **Laravel Custom CRM** الحقيقي ثم **Node.js CRM** الثاني.                                                                                                                                                                                                                                                               | إثبات التجربة على أنظمة حقيقية والتأكد من حيادية البروتوكول عبر أكثر من لغة.                                                                 |
| **3**  | **تمرير الهوية وطريقة التنفيذ (Progressive 3-Level)** | دعم 3 مستويات متدرجة على نفس الـ `ActionCatalog`:<br>• **Level 1 (`BROWSER_PROXY`):** صفر كود Backend — التنفيذ من متصفح الموظف بـ Session Cookie.<br>• **Level 2 (`USER_TOKEN_PASSTHROUGH`):** صفر كود Backend — توكن اليوزر + `/api/me` في الذاكرة فقط.<br>• **Level 3 (`SERVER_ACT_AS`):** Host JWT + `X-Repix-Act-As-User` موقّع بـ HMAC. | يتيح تجربة العميل في 5 دقائق بدون مبرمج Backend، ثم الترقية السلسة لـ Tier 2 Background Approvals و WhatsApp AI بدون إعادة بناء الـ Actions. |
| **4**  | **تعريف الـ Actions (MVP)**                           | **Manual Action Builder** + **OpenAPI 3.x Importer** يغذيان نفس الـ Model (و MCP في المرحلة 2).                                                                                                                                                                                                                                               | يعمل مع أي Custom CRM سواء عنده Swagger أو لا؛ كل الـ Endpoints المستوردة تبدأ `disabled` افتراضياً.                                         |
| **5**  | **الـ Embedded Widget**                               | **`<iframe>` معزول** + `<script>` Loader خفيف (`~5KB`) + `postMessage` Bridge + React Wrapper اختياري.                                                                                                                                                                                                                                        | توافق 100% مع أي Frontend (Blade/Razor/Thymeleaf/React/Angular/Vue)، عزل كامل للـ CSS والـ Tokens، ودعم RTL/LTR.                             |
| **6**  | **حدود التنفيذ (MVP)**                                | **Multi-Read (Lookups) + Single-Write** في كل خطة؛ **Multi-Step Write Chains** عبر BullMQ في المرحلة 2.                                                                                                                                                                                                                                       | ثبات عالٍ وسهولة مراجعة في الـ MVP، وتغطية ~85% من المهام اليومية بأمان.                                                                     |
| **7**  | **موافقات المديرين (Tier 2)**                         | تبويب **الموافقات (Approvals)** داخل **نفس الـ Embedded Widget** للمديرين (عبر Host JWT) + لوحة Repix + Webhook/Email.                                                                                                                                                                                                                        | المدير يوافق من داخل الـ CRM مباشرة بدون الحاجة لإنشاء حساب على Repix.                                                                       |
| **8**  | **مزود الـ LLM و BYO-Key**                            | طبقة `AiProvider` متعددة المزودين (الأعلى دقة افتراضياً) + خيار **BYO-LLM-Key** لكل Tenant (مشفّر بـ `AES-256-GCM`).                                                                                                                                                                                                                          | مرونة كاملة للعميل في اختيار المزود والموديل أو استخدام مفتاحه الخاص، مع قياس الدقة والتكلفة لكل Run.                                        |
| **9**  | **الشبكة والاستضافة**                                 | **HTTPS عام** مع Safe Egress SSRF Guard في الـ MVP + تجريد `ExecutionTransport` لإضافة **Tunnel Agent** في المرحلة 2 (مع عمل Level 1 على الشبكات الداخلية فوراً!).                                                                                                                                                                            | جاهزية فورية للسحاب والأنظمة الداخلية (عبر Level 1)، وتصميم نظيف للـ Tunnel لاحقاً بدون إعادة كتابة.                                         |
| **10** | **الاستجابة اللحظية (UX)**                            | **SSE (Server-Sent Events)** لبث خطوات التفكير والـ Lookup والبطاقات + Polling خفيف لشارة الموافقات.                                                                                                                                                                                                                                          | تجربة سلسة وسريعة للموظف بدون تعقيد WebSockets.                                                                                              |

---

## 2. العقود التقنية الأساسية (Wire Protocols)

### أ) عقد توقيع هوية الموظف (Host-to-Repix JWT — Level 3)

سيرفر العميل يُصدر JWT بمدة صلاحية قصوى **10 دقائق** (`HS256` أو `RS256`):

```json
{
  "iss": "customer-crm",
  "sub": "emp_482",
  "name": "سارة أحمد",
  "email": "sara@client.com",
  "roles": ["sales_agent"],
  "permissions": ["customers:read", "quotes:create"],
  "attributes": {
    "branch_id": "cairo_01",
    "max_discount_pct": 10
  },
  "locale": "ar",
  "iat": 1763636400,
  "exp": 1763637000
}
```

- **قاعدة أمان إلزامية:** أي حقل معرّف كـ `serverBoundParam` في الـ `ActionDefinition` (مثل `branch_id` أو `created_by`) يُحقن من الـ JWT في الباك إند فقط ولا يظهر في الـ Tool Schema المرسل للـ LLM.

---

### ب) عقد الطلبات الصادرة من Repix لسيستم العميل (Level 3: Signed `Act-As`)

| Header                    | القيمة / الغرض                                                                                   |
| :------------------------ | :----------------------------------------------------------------------------------------------- |
| `Authorization`           | `Bearer <decrypted_service_key>` (مشفّر في PostgreSQL بـ AES-256-GCM).                           |
| `X-Repix-Act-As-User`     | قيمة `jwt.sub` (معرّف الموظف داخل CRM العميل).                                                   |
| `X-Repix-Act-As-Roles`    | قائمة الأدوار مفصولة بفاصلة للتحقق الإضافي.                                                      |
| `X-Repix-Approved-By`     | معرّف المدير الموافق (في حالة Tier 2 فقط — للـ Audit Log عند العميل).                            |
| `X-Repix-Timestamp`       | Unix timestamp بالثواني (لمنع Replay Attacks بنافذة ±300 ثانية).                                 |
| `X-Repix-Idempotency-Key` | `exec_<uuid>` فريد لكل عملية تنفيذ (يمنع تكرار الفواتير/الطلبات عند Retry).                      |
| `X-Repix-Signature`       | `v1=hmac_sha256(signing_secret, "${timestamp}.${method}.${path}.${actAsUser}.${sha256(body)}")`. |

---

### ج) عقد `postMessage` بين موقع العميل و الـ `<iframe>` (`@repix/copilot-widget`)

التحقق من `event.origin` إلزامي في كل رسالة:

- **Host → Widget:**
  - `REPIX_INIT`: إعدادات المظهر، اللغة (`ar`/`en`)، و `publicKey`.
  - `REPIX_CONTEXT_UPDATE`: الكيان المفتوح حالياً في صفحة العميل (مثلاً `{ entityType: 'customer', entityId: '402' }`).
  - `REPIX_TOKEN_RESPONSE`: إعادة الـ Host JWT (Level 3) أو User Bearer Token (Level 2).
  - `REPIX_LOCAL_FETCH_RESULT` _(Level 1 فقط)_: إعادة النتيجة المنقّاة (`Redacted`) من `same-origin fetch`.
- **Widget → Host:**
  - `REPIX_TOKEN_REQUEST`: طلب تجديد التوكن قبل انتهائه بـ 60 ثانية.
  - `REPIX_LOCAL_FETCH_REQUEST` _(Level 1 فقط)_: أمر تنفيذ آمن على نفس الدومين (`same-origin` + CSRF token) لمسار مُدرج حصراً في الـ `ActionDefinition` Allowlist، مع `Output Redaction` داخل الـ Bridge قبل الإرسال لـ Repix.
  - `REPIX_ACTION_COMPLETED`: إشعار لصفحة العميل بنجاح Write Action (`{ actionSlug, entityId, status }`) لتحديث الجدول/الصفحة تلقائياً.
  - `REPIX_RESIZE_STATE`: فتح/إغلاق اللوحة الجانبية أو `Cmd+K` Modal.

---

### د) عقد بث الأحداث عبر SSE (`POST /v1/copilot/runs/stream`)

| نوع الحدث (`event`)           | الحمولة (Payload Summary)                                                               | ماذا يعرض الـ Widget؟                                                           |
| :---------------------------- | :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------ |
| `run.started`                 | `{ runId, sessionId }`                                                                  | يبدأ مؤشر الجلسة.                                                               |
| `step.lookup`                 | `{ actionSlug, displayName, state: "running" \| "done" }`                               | شريط حالة حي: _"جاري البحث في قائمة العملاء..."_                                |
| `step.local_fetch`            | `{ executionId, method, path, query, body, allowedResponseFields }`                     | _(Level 1 فقط)_ يوجّه الـ Host Loader لتنفيذ الـ `fetch` المحلي وإرسال النتيجة. |
| `run.clarification`           | `{ message, missingFields: [...] }`                                                     | رسالة توضيحية + نموذج مصغّر أو أزرار اختيارات سريعة.                            |
| `run.action_proposed`         | `{ executionId, actionName, riskTier: 1, previewFields, confirmationToken, expiresAt }` | **بطاقة تأكيد تفاعلية** (Action Preview Card) مع أزرار تأكيد/تعديل/إلغاء.       |
| `run.approval_pending`        | `{ executionId, approvalRequestId, requiredRoles, summary }`                            | **بطاقة انتظار موافقة مدير** مع رقم الطلب.                                      |
| `run.message_delta`           | `{ delta }`                                                                             | بث النص العربي/الإنجليزي للإجابة النهائية لحظياً.                               |
| `run.completed` / `run.error` | `{ status, resultSummary, usage }`                                                      | إغلاق الـ Stream وإرسال `REPIX_ACTION_COMPLETED` عند نجاح Write.                |

---

### هـ) طبقتا التجريد الأساسيتان (Extensibility Boundaries)

1. **`AiProvider` (`apps/api/src/modules/ai/`):**
   - واجهة موحدة تدعم `generatePlanWithTools()` و `streamText()`.
   - `TenantAiConfig`: يدعم `MANAGED` (مفاتيح Repix) أو `BYO_KEY` (مفتاح العميل مشفّراً بـ `AES-256-GCM`) مع اختيار `provider` (`gemini` / `openai` / `anthropic`) و `model`.
   - `AiUsageEvent`: يسجّل Tokens والتكلفة المقدّرة والـ Latency لكل Run.
2. **`ExecutionTransport` (`apps/api/src/modules/action-executor/`):**
   - `BrowserProxyTransport` (Level 1 — صفر كود Backend).
   - `SafeHttpTransport` (Level 2 `USER_TOKEN_PASSTHROUGH` + Level 3 `SERVER_ACT_AS` مع SSRF Guard و `/api/me` Verifier و HMAC `Act-As`).
   - `PrivateTunnelTransport` (Phase 2 — للأنظمة الداخلية المغلقة في وضع Server-to-Server).

---

## 3. خارطة الـ Specs والجدول الزمني (`014` → `018`)

```mermaid
flowchart LR
    ADR["ADR-0003 & ADR-0004"] --> S014["014-ai-provider-core"]
    ADR --> S015["015-action-catalog-egress"]
    S015 --> S016["016-policy-and-approvals"]
    S014 --> S017["017-copilot-runtime-sse"]
    S016 --> S017
    S017 --> S018["018-embedded-copilot-widget"]
```

| المرحلة / الـ Spec                | النطاق الأساسي                                                                                                                                                                                             | اختبارات إلزامية                                                                    | المدة التقديرية (AI-Assisted) |
| :-------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------- | :---------------------------: |
| **`ADR-0003` + `ADR-0004`**       | قرار طبقة Multi-Provider AI + قرار عزل `<iframe>` وضوابط `BROWSER_PROXY` + تحديث [`decisions.md`](../product/decisions.md).                                                                                | مراجعة التوافق مع الدستور                                                           |            ~1 ساعة            |
| **`014-ai-provider-core`**        | `AiProvider` abstraction + `TenantAiConfig` (Managed/BYO-Key) + `AiUsageEvent` metering + Arabic Tool-Calling Eval Harness.                                                                                | Unit + Contract + Cross-tenant tests                                                |           1 – 2 يوم           |
| **`015-action-catalog-egress`**   | `ExternalSystem` (المستويات الـ 3) + `ActionDefinition` + Manual Builder + OpenAPI 3.x Importer + `Output Redactor` + `SafeHttpTransport` (SSRF + HMAC + Idempotency) + `BrowserProxyTransport`.           | SSRF negative + OpenAPI + HMAC + Cross-tenant tests                                 |          2 – 3 أيام           |
| **`016-policy-and-approvals`**    | `PolicyEngine` الحتمي (Pre-LLM RBAC + `ActionPolicyRule` escalation) + `Tier 0/1/2/3` + `confirmationToken` (SHA-256) + `ApprovalRequest` + Webhook/Email.                                                 | Policy matrix + Tampered payload + Stale permission tests                           |             2 يوم             |
| **`017-copilot-runtime-sse`**     | التحقق من الهوية للمستويات الـ 3 + `CopilotSession`/`CopilotRun` + Planner Loop (Multi-Read + Clarification + Single-Write) + SSE Stream + Audit Trail.                                                    | Prompt-injection policy + Mocked CRM E2E للمستويات الـ 3 + SSE tests                |          2 – 3 أيام           |
| **`018-embedded-copilot-widget`** | `packages/embed-sdk` (`<script>` + `<iframe>` + `postMessage` + Local Fetch Bridge + React Wrapper) + واجهة الشات وبطاقة التأكيد وتبويب الموافقات (RTL/LTR) + `Action Studio` و `Audit Log` في `apps/web`. | Playwright E2E متدرّج (`Level 1` → `Level 2` → `Level 3`) بحساب `agent` و `manager` |          3 – 4 أيام           |

- **أول تجربة حقيقية شغالة على الـ Laravel CRM (`Level 1`):** بعد ~**7 إلى 10 أيام** عمل مركّز.
- **الـ MVP الكامل بكل المستويات الـ 3:** ~**2 إلى 3 أسابيع** عمل مركّز.

---

## 4. المتطلبات الخارجية (Prerequisites)

- **البنية التحتية الحالية كافية 100%:** نفس PostgreSQL 17 و Redis 8 + BullMQ الموجودين في `pnpm infra:up` (لا Vector DB، لا Microservices).
- **للتطوير الآن:**
  1. API Key واحد على الأقل لمزود LLM (Gemini أو OpenAI أو Anthropic) للتجربة الحية (والاختبارات الآلية تستخدم Mock Provider مجاني).
  2. حزم Open-Source خفيفة: AI SDK موحّد + `jose` + `yaml` (تُوثّق في `ADR-0003`).
  3. نسخة الـ Laravel CRM على `localhost` أو Staging HTTPS (+ حزمة `firebase/php-jwt` المجانية عند الانتقال لـ Level 3).
- **للإطلاق التجاري لاحقاً (Production):**
  1. دومين + HTTPS + CDN خفيف لملف الـ Widget (مثل Cloudflare).
  2. خدمة Transactional Email (اختيارية لإشعارات Tier 2 بجانب الـ Widget والـ Webhook).
  3. مراجعة قانون حماية البيانات المصري (PDPL 151/2020) المسجّلة في [`decisions.md`](../product/decisions.md).
