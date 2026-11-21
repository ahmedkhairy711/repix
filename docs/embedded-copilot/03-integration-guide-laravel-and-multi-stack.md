# 03 — دليل الربط العملي: التدرّج عبر المستويات الـ 3 (Laravel + Node + .NET + Spring Boot)

> هذا المستند يوضح بالتفصيل العملي **كيف يربط أي عميل نظامه بـ Repix** بدءاً من **صفر كود Backend** وصولاً للمستوى الـ Enterprise، مع مثال كود كامل لـ **Laravel** ومقارنة مباشرة مع **Node.js و .NET و Spring Boot**.

---

## 1. التدرّج الذكي عبر المستويات الـ 3 (Progressive Integration)

في Repix، **كل الـ Actions و الـ Policy Engine و الـ Widget UI واحدة تماماً** في المستويات الثلاثة؛ الاختلاف الوحيد هو إعداد `executionMode` في `ExternalSystem`:

| المعيار                                   |                  Level 1: `BROWSER_PROXY`                  |                            Level 2: `USER_TOKEN_PASSTHROUGH`                            |                      Level 3: `SERVER_ACT_AS`                       |
| :---------------------------------------- | :--------------------------------------------------------: | :-------------------------------------------------------------------------------------: | :-----------------------------------------------------------------: |
| **تدخل مبرمج Backend و `.env`**           |                    **صفر (لا يحتاج!)**                     |                                   **صفر (لا يحتاج!)**                                   |                 مرة واحدة (~30 دقيقة أو SDK 5 سطور)                 |
| **طريقة التنفيذ**                         | `<script>` ينفّذ `fetch` من متصفح الموظف بـ Session Cookie | سيرفر Repix ينادي API العميل بتوكن الموظف الحالي (في الذاكرة فقط) + يتحقق عبر `/api/me` | سيرفر Repix يوقّع `HMAC` + `X-Repix-Act-As-User` بناءً على Host JWT |
| **شغال مع Laravel Blade Cookies**         |                          **نعم**                           |                                لا (يحتاج Bearer/Sanctum)                                |                               **نعم**                               |
| **شغال على شبكة داخلية (Intranet)**       |                      **نعم تلقائياً**                      |                                           لا                                            |                       يحتاج Tunnel (Phase 2)                        |
| **احترام صلاحيات الـ CRM الحقيقية**       |                          **100%**                          |                                        **100%**                                         |                              **100%**                               |
| **موافقات Tier 2 في الخلفية**             |                   محدودة (بمتصفح المدير)                   |                                         محدودة                                          |                **كاملة (حتى لو الموظف قفل الجهاز)**                 |
| **Server-Bound Params غير قابلة للتلاعب** |                 يعتمد على Session السيرفر                  |                                 يعتمد على Token السيرفر                                 |                    **كاملة وموقّعة من السيرفر**                     |
| **تشغيل WhatsApp/Messenger AI لاحقاً**    |                             لا                             |                                           لا                                            |                               **نعم**                               |

### خطة الاختبار المتدرجة على الـ Laravel CRM الخاص بك:

1. **ابدأ بـ Level 1 (`BROWSER_PROXY`):** الصق الـ `<script>` فقط في Staging بتاع Laravel واختبر Read + Tier 1 Write في 5 دقائق!
2. **رقِّ إلى Level 2 (`USER_TOKEN_PASSTHROUGH`):** اربط Sanctum/Bearer Token + `/api/me` وتأكد من الـ Server-to-Server Redaction و Audit Log.
3. **رقِّ إلى Level 3 (`SERVER_ACT_AS`):** أضف الملفين الصغيرين في Laravel (`Host JWT` + `VerifyRepixActionRequest`) واختبر **Tier 2 Background Manager Approvals** و `Server-Bound Params`.
4. **كرر على الـ Node.js CRM الثاني** بدون تغيير حرف واحد في Repix!

---

## 2. الدليل العملي الكامل على Laravel

### الخطوة أ: تركيب الـ Widget في الـ Layout (مطلوب في Level 1 و 2 و 3)

```blade
{{-- resources/views/layouts/app.blade.php --}}
@auth
<script src="https://cdn.repix.app/copilot-widget.v1.js" defer></script>
<script>
  window.addEventListener('DOMContentLoaded', () => {
    window.RepixCopilot.init({
      publicKey: @json(config('services.repix.public_key')),
      locale: @json(app()->getLocale()), // 'ar' يعرض RTL تلقائياً

      // في Level 1 (BROWSER_PROXY): لا تحتاج getIdentityToken، فقط تمرير CSRF header اختياري
      // في Level 2: ترجع توكن Sanctum/Bearer الموجود في الواجهة
      // في Level 3: تجلب Host JWT الموقّع من سيرفر Laravel:
      getIdentityToken: async () => {
        const res = await fetch('/repix/copilot-token', {
          method: 'POST',
          headers: {
            'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]').content,
            'Accept': 'application/json',
          },
          credentials: 'same-origin',
        });
        return (await res.json()).token;
      },

      // تمرير سياق الصفحة الحالية (العميل/الفاتورة المفتوحة حالياً)
      getPageContext: () => ({
        route: window.location.pathname,
        activeEntity: window.__CRM_CONTEXT__ ?? null,
      }),

      // عند نجاح أي Write Action، تحدّث واجهة الـ CRM تلقائياً
      onActionCompleted: (event) => {
        if (window.Livewire) window.Livewire.dispatch('repix-action-completed', event);
      },
    });
  });
</script>
@endauth
```

---

### الخطوة ب (للترقية إلى Level 3 فقط): Endpoint توليد الـ Host JWT في Laravel

```php
<?php
// app/Http/Controllers/RepixCopilotTokenController.php

namespace App\Http\Controllers;

use Firebase\JWT\JWT;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RepixCopilotTokenController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        $now = time();
        $payload = [
            'iss' => config('app.url'),
            'sub' => (string) $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'roles' => $user->getRoleNames()->values()->all(),
            'permissions' => $user->getAllPermissions()->pluck('name')->values()->all(),
            'attributes' => [
                'branch_id' => (string) $user->branch_id,
            ],
            'locale' => app()->getLocale(),
            'iat' => $now,
            'exp' => $now + 600,
        ];

        $token = JWT::encode($payload, config('services.repix.jwt_secret'), 'HS256');

        return response()->json(['token' => $token, 'expires_at' => $now + 600]);
    }
}
```

---

### الخطوة ج (للترقية إلى Level 3 فقط): Middleware استقبال وتنفيذ أوامر Repix بـ `Auth::setUser`

> **لماذا هذا السطر عبقري في Laravel؟** استدعاء `Auth::setUser($user)` (stateless لهذا الطلب فقط) يُفعّل تلقائياً كل الـ **Policies و Gates و Spatie Permissions و Global Scopes و Activity Logs** الموجودة أصلاً في مشروعك!

```php
<?php
// app/Http/Middleware/VerifyRepixActionRequest.php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

class VerifyRepixActionRequest
{
    public function handle(Request $request, Closure $next): Response
    {
        // 1. التحقق من Service API Key
        $bearer = (string) $request->bearerToken();
        $expectedKey = (string) config('services.repix.service_api_key');
        if ($bearer === '' || ! hash_equals($expectedKey, $bearer)) {
            return response()->json(['error' => 'Unauthorized service key'], 401);
        }

        // 2. منع Replay Attacks (±5 دقائق)
        $timestamp = (int) $request->header('X-Repix-Timestamp', '0');
        if (abs(time() - $timestamp) > 300) {
            return response()->json(['error' => 'Expired request timestamp'], 401);
        }

        // 3. التحقق من توقيع HMAC-SHA256
        $actAsUserId = (string) $request->header('X-Repix-Act-As-User', '');
        $signatureHeader = (string) $request->header('X-Repix-Signature', '');
        $bodyHash = hash('sha256', $request->getContent());

        $signingBase = implode('.', [
            $timestamp,
            strtoupper($request->method()),
            '/' . ltrim($request->path(), '/'),
            $actAsUserId,
            $bodyHash,
        ]);

        $expectedSig = 'v1=' . hash_hmac('sha256', $signingBase, config('services.repix.signing_secret'));
        if (! hash_equals($expectedSig, $signatureHeader)) {
            return response()->json(['error' => 'Invalid HMAC signature'], 401);
        }

        // 4. منع التكرار (Idempotency) لعمليات الكتابة
        $idempotencyKey = (string) $request->header('X-Repix-Idempotency-Key', '');
        if ($idempotencyKey !== '' && ! $request->isMethodSafe()) {
            $cacheKey = 'repix:idem:' . $idempotencyKey;
            if (Cache::has($cacheKey)) {
                $cached = Cache::get($cacheKey);
                return response()->json($cached['body'], $cached['status']);
            }
        }

        // 5. تشغيل الطلب بهوية وصلاحيات الموظف الحقيقية في Laravel
        $user = User::query()->where('id', $actAsUserId)->where('is_active', true)->first();
        if (! $user) {
            return response()->json(['error' => 'Target user not found or inactive'], 403);
        }

        Auth::setUser($user);
        $request->attributes->set('repix_approved_by', $request->header('X-Repix-Approved-By'));
        $request->attributes->set('repix_execution_id', $request->header('X-Repix-Execution-Id'));

        /** @var Response $response */
        $response = $next($request);

        if ($idempotencyKey !== '' && ! $request->isMethodSafe() && $response->getStatusCode() < 500) {
            Cache::put('repix:idem:' . $idempotencyKey, [
                'status' => $response->getStatusCode(),
                'body' => json_decode($response->getContent(), true),
            ], now()->addHours(24));
        }

        return $response;
    }
}
```

---

## 3. رحلة مهمة حقيقية ثانية بثانية (Tier 1 & Tier 2)

```mermaid
sequenceDiagram
    actor Sara as سارة (Sales Agent)
    participant Widget as Embedded Widget
    participant Repix as Repix Copilot + Policy
    actor Ahmed as أحمد (Sales Manager inside CRM)
    participant CRM as Laravel CRM API

    Sara->>Widget: "اعمل عرض سعر لشركة النور بخصم 15%"
    Widget->>Repix: POST /v1/copilot/runs/stream (SSE)
    Repix->>Repix: PolicyEngine: فلترة الأدوات المسموحة لسارة فقط (قبل الـ LLM)
    Repix->>CRM: Tier 0 Lookup: search_customers("شركة النور") + search_products(...)
    CRM-->>Repix: customer_id=402, product_id=99 (Redacted)
    Repix->>Repix: PolicyEngine: حقن branch_id + فحص discount_pct (15 > 10) -> Tier 2!
    Repix-->>Widget: عرض بطاقة "بانتظار موافقة مدير المبيعات (#APR-77)"
    Ahmed->>Widget: يفتح تبويب "الموافقات (1)" داخل نفس الـ Widget في الـ CRM
    Ahmed->>Repix: يراجع التفاصيل ويضغط "موافقة"
    Repix->>CRM: POST /api/repix/quotes (Act-As: Sara + Approved-By: Ahmed + Idempotency-Key)
    CRM-->>Repix: 201 Created (#Q-1053)
    Repix-->>Widget: تحديث الحالة + REPIX_ACTION_COMPLETED
```

---

## 4. كيف يتكيف نفس الحل فوراً مع Node.js و .NET و Spring Boot؟

في **Repix** لا يتغير **ولا سطر كود واحد** لأن البروتوكول محايد للغة 100% (`HTTP/JSON + JWT + HMAC + Iframe`).
في ناحية العميل (عند استخدام Level 3)، كل ما يختلف فعلياً هو **سطران فقط** (قراءة وحقن سياق المستخدم في الـ Framework):

| التقنية (Backend Stack)        | 1. قراءة اليوزر الحالي (لتوقيع JWT)                      | 2. حقن اليوزر القادم من Repix (`Act-As`)                     | نظام الصلاحيات الذي يعمل تلقائياً                            |
| :----------------------------- | :------------------------------------------------------- | :----------------------------------------------------------- | :----------------------------------------------------------- |
| **Laravel (PHP)**              | `$request->user()`                                       | `Auth::setUser($user)`                                       | Policies, Gates, Spatie Permissions, Global Scopes           |
| **Node.js (Express / NestJS)** | `req.user`                                               | `req.user = user`                                            | Express Auth Middlewares / NestJS `@UseGuards()`             |
| **ASP.NET Core (.NET)**        | `HttpContext.User`                                       | `context.User = new ClaimsPrincipal(identity)`               | `[Authorize(Roles = "...")]` و `[Authorize(Policy = "...")]` |
| **Spring Boot (Java)**         | `SecurityContextHolder.getContext().getAuthentication()` | `SecurityContextHolder.getContext().setAuthentication(auth)` | `@PreAuthorize("hasAuthority('...')")` و Spring Security     |

### 3 آليات تجعل الربط "Plug-and-Play" في 5 دقائق لكل اللغات:

1. **Declarative Mapping في `Action Studio`:** تحديد `requestMapping` و `responseRoot` (مثلاً `$.Data.Items` في .NET أو `$.data` في Laravel) و `errorMessagePath` (`$.title` لـ RFC 7807 أو `$.errors`) بدون تعديل كود العميل.
2. **Setup Wizard + Thin Official SDKs:** قوالب جاهزة للنسخ في الـ MVP، ثم حزم خفيفة (~200 سطر): `@repix/server-sdk` (Node)، `repix/laravel-copilot` (PHP)، `Repix.Copilot.AspNetCore` (.NET)، `repix-spring-boot-starter` (Java).
3. **زر `Test Handshake & HMAC Ping`:** يختبر الاتصال والتوقيع و `Act-As` في ثانية واحدة بعلامات خضراء قبل التشغيل الفعلي.

---

## 5. الحالات الحرجة (Edge Cases) وكيف نتعامل معها

| الحالة الحرجة                                                          | كيف يتعامل معها النظام؟                                                                                |
| :--------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------- |
| **الموظف يعدّل قيمة في بطاقة التأكيد (مثلاً رفع الخصم من 8% إلى 15%)** | يُعاد تمرير القيم المعدّلة عبر `PolicyEngine` فوراً؛ لو تجاوزت الحد يتحول من Tier 1 إلى Tier 2.        |
| **حساب الموظف تم إيقافه بين الاقتراح وموافقة المدير**                  | سيرفر الـ CRM يتحقق من `is_active = true` ويرفض بـ `403`، ويُسجّل التنفيذ كـ `FAILED (USER_INACTIVE)`. |
| **أخطاء التحقق (`422 Validation Error`)**                              | `Error Extractor` يلتقط الرسالة المنظمة ويصيغها للموظف بوضوح بالعربي بدون كشف Stack Trace.             |
| **انقطاع الشبكة أو Timeout أثناء إنشاء فاتورة**                        | `X-Repix-Idempotency-Key` يمنع إنشاء فاتورتين عند إعادة المحاولة.                                      |
| **انتهاء JWT أثناء محادثة طويلة**                                      | الـ `<iframe>` يطلب تجديداً صامتاً عبر `postMessage` قبل الانتهاء بـ 60 ثانية.                         |
