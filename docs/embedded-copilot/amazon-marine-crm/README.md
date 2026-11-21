# دليل ربط Amazon Marine CRM بـ Repix Embedded Copilot (المستويات 1 → 2 → 3)

> تم تحليل الـ Backend (`amazon_marine_crm_backend` — Laravel 12 + Sanctum + Spatie Permission) والـ Frontend (`amazon_marine_crm_frontend` — React 19 + Vite SPA) **للقراءة فقط** دون تعديل أي ملف هناك.

---

## ملخص البنية المكتشفة في Amazon Marine CRM

| الخاصية               | القيمة الفعلية في Amazon Marine CRM                                                                                                    |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------- |
| **Backend**           | Laravel 12 · Sanctum Personal Access Tokens (`Authorization: Bearer <token>`)                                                          |
| **Identity Endpoint** | `GET /api/v1/auth/me` → يرجع `{ user: { id, name, email, roles }, permissions, page_access }`                                          |
| **RBAC / الصلاحيات**  | Spatie Permission (`$user->getRoleNames()`) + تجاوزات فردية (`$user->getEffectivePermissionNames()`) + `page_permission:*`             |
| **Frontend**          | React 19 + Vite SPA · التوكن محفوظ في `localStorage.getItem('auth_token')`                                                             |
| **Production API**    | `https://crm-backend.amazonmarine.ltd/api/v1` (وفي التطوير: نفس الـ Origin عبر Vite proxy `/api/v1` أو `http://localhost:8000/api/v1`) |

> **تشغيل الاختبار على Dev محليًا (`http://localhost:8000`):** في بيئة التطوير المحلية فقط، أضف `ALLOW_LOCAL_DEV_EGRESS=true` في `apps/api/.env` داخل Repix ليسمح بالاتصال بـ `localhost` / `127.0.0.1` في المستويات 1 و2 و3 مع الاستمرار في حظر `169.254.169.254` والشبكات الخاصة (`10.x` / `192.168.x`) — وهذا الخيار مرفوض برمجيًا في `NODE_ENV=production`.

---

## خطوة 0: استيراد أكشنز Amazon Marine CRM في Repix (30 ثانية)

1. افتح Repix على `/app/copilot` وأنشئ نظامًا جديدًا باسم **`Amazon Marine CRM`**.
2. اذهب إلى تبويب **الأكشنز والسياسات** → الصق محتوى [amazon-marine-openapi.yaml](./amazon-marine-openapi.yaml) واضغط **استيراد الأكشنز**.
3. ستظهر لك **14 أكشن جاهزة** (معطّلة افتراضيًا للأمان):
   - فعّل مبدئيًا للتجربة:
     - `global_search` (`GET /api/v1/search` — Tier 0 Read)
     - `list_clients` (`GET /api/v1/clients` — Tier 0 Read)
     - `list_shipments` (`GET /api/v1/shipments` — Tier 0 Read)
     - `add_client_note` (`POST /api/v1/clients/{client}/notes` — Tier 1 User Confirm)
     - `create_sales_task` (`POST /api/v1/tasks` — Tier 1 User Confirm)

---

## المستوى 1 (`browser_proxy` — صفر تعديل في Backend!)

لأن Amazon Marine CRM Frontend يعمل بـ Vite proxy (`/api/v1`) وبـ `localStorage.getItem('auth_token')`، أضف هذا الـ Hook فقط في `App.jsx` (بعد تسجيل الدخول — بدون أي تعديل في Laravel):

```jsx
// داخل مكون مسجّل الدخول في amazon_marine_crm_frontend (مثل AuthenticatedLayout)
import { useEffect } from 'react';

export function useRepixCopilotLevel1({ user, roles, lang }) {
  useEffect(() => {
    const token = localStorage.getItem('auth_token');
    if (!token || !user) return;

    const script = document.createElement('script');
    script.src = 'http://localhost:5174/copilot-widget.v1.js';
    script.async = true;
    let instance = null;

    script.onload = () => {
      instance = window.RepixCopilot?.init({
        publicKey: 'pk_live_...', // من Repix Action Studio
        widgetBaseUrl: 'http://localhost:5174',
        apiBaseUrl: 'http://localhost:3000',
        locale: lang === 'en' ? 'en' : 'ar',
        getBrowserActorContext: () => ({
          externalUserId: String(user.id),
          name: user.name,
          email: user.email,
          roles: roles ?? [],
        }),
        // يرسل Authorization محليًا فقط على نفس الدومين (لا يخرج لـ Repix!)
        getLocalFetchHeaders: () => {
          const currentToken = localStorage.getItem('auth_token');
          return currentToken
            ? { Authorization: `Bearer ${currentToken}`, 'X-App-Locale': lang || 'ar' }
            : {};
        },
        onActionCompleted: () => {
          window.dispatchEvent(new CustomEvent('repix:action-completed'));
        },
      });
    };

    document.body.appendChild(script);
    return () => {
      instance?.destroy();
      script.remove();
    };
  }, [user?.id, lang]);
}
```

---

## المستوى 2 (`user_token_passthrough` — صفر تعديل في Backend!)

Amazon Marine CRM مثالي جدًا للمستوى 2 لأن لديه `GET /api/v1/auth/me` جاهزًا بالفعل ويرجع `user.id` و`user.roles` و`permissions`!

1. من Repix `/app/copilot` اضغط **ترقية للمستوى ٢ (`user_token_passthrough`)** وضع:
   - **Base URL:** رابط الـ Laravel Backend (`https://crm-backend.amazonmarine.ltd` أو رابط Staging)
   - **Identity Endpoint:** `/api/v1/auth/me`
2. في React SPA استبدل `getLocalFetchHeaders` بـ:
   ```js
   getAuthToken: () => localStorage.getItem('auth_token'),
   ```
3. الآن يتحقق Repix من هوية الموظف وصلاحياته الفعلية (`permissions`) مباشرةً من `/api/v1/auth/me` في الذاكرة دون حفظ التوكن أبدًا!

---

## المستوى 3 (`server_act_as` — Full HMAC + Host JWT + Tier 2 Manager Approvals)

عند الرغبة في الترقية للمستوى 3 في `amazon_marine_crm_backend`:

1. ثبّت `composer require firebase/php-jwt`.
2. استخدم `$user->getEffectivePermissionNames()` (الموجودة بالفعل في `App\Models\User`) داخل `RepixHostTokenController` لإصدار الـ Host JWT بمدة 10 دقائق.
3. أضف Middleware [VerifyRepixSignature.php](../laravel-starter/VerifyRepixSignature.php) (المطابق بايت ببايت لـ `hmac-signer.ts`) على مسار `/api/v1/repix/handshake` وأي Routes يطلبها Repix في وضع `Act-As`.
4. في React SPA غيّر `getAuthToken` إلى:
   ```js
   getAuthToken: async () => {
     const res = await fetch('/api/v1/repix/host-token', {
       headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` },
     });
     const { token } = await res.json();
     return token;
   };
   ```
