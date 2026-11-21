# Laravel CRM Starter Pack — Repix Embedded Copilot (Levels 1 → 2 → 3)

هذا المجلد يحتوي على الملفات الجاهزة للنسخ مباشرةً داخل مشروع **Laravel CRM** الخاص بك لتجربة المستويات الثلاثة بالترتيب بدون أي تعقيد.

## خريطة التدرّج السريع

### 1. المستوى الأول (`REPIX_MODE=1` — صفر كود Backend!)

1. افتح Repix Dashboard على `/app/copilot` وأضف نظامك بوضع **Level 1 (`browser_proxy`)**.
2. انسخ [repix-copilot.blade.php](./repix-copilot.blade.php) داخل `resources/views/partials/repix-copilot.blade.php`.
3. أضف `@include('partials.repix-copilot')` قبل `</body>` في الـ Layout الرئيسي.
4. ضع في `.env` الخاص بـ Laravel:
   ```env
   REPIX_MODE=1
   REPIX_PUBLIC_KEY=pk_live_...
   REPIX_WIDGET_URL=http://localhost:5173
   REPIX_API_URL=http://localhost:3000
   ```
5. اضغط `Cmd+K` أو `Ctrl+K` داخل الـ CRM وجرّب أول مهمة!

---

### 2. المستوى الثاني (`REPIX_MODE=2` — تمرير توكن المستخدم بدون كود Backend!)

1. من `/app/copilot` اضغط **ترقية للمستوى ٢ (`user_token_passthrough`)** وضع مسار الهوية `/api/me`.
2. غيّر في `.env`:
   ```env
   REPIX_MODE=2
   ```
3. تأكد أن `window.__CRM_API_TOKEN__` (أو `localStorage.getItem('crm_api_token')`) يحتوي على توكن Sanctum/Passport الخاص بالموظف.

---

### 3. المستوى الثالث (`REPIX_MODE=3` — Full Server-to-Server `HMAC + Host JWT`)

1. ثبّت حزمة JWT في Laravel:
   ```bash
   composer require firebase/php-jwt
   ```
2. انسخ:
   - [RepixHostTokenController.php](./RepixHostTokenController.php) → `app/Http/Controllers/RepixHostTokenController.php`
   - [VerifyRepixSignature.php](./VerifyRepixSignature.php) → `app/Http/Middleware/VerifyRepixSignature.php`
3. أضف المفاتيح التي ولّدها Repix في `.env` الخاص بـ Laravel:
   ```env
   REPIX_MODE=3
   REPIX_JWT_SECRET=...
   REPIX_SIGNING_SECRET=...
   REPIX_SERVICE_API_KEY=...
   ```
4. سجّل المسارات في `routes/api.php`:
   ```php
   Route::middleware('auth:sanctum')->get('/repix/host-token', [RepixHostTokenController::class, 'issue']);

   Route::middleware([VerifyRepixSignature::class])->group(function () {
       Route::get('/repix/handshake', fn () => response()->json(['ok' => true, 'app' => config('app.name')]));
       // ضع هنا الـ Endpoints التي سيستدعيها Repix نيابةً عن الموظف
   });
   ```
5. اضغط **اختبار الاتصال (Test connection)** في Repix Action Studio — سترى `200 OK` والزمن بالمللي ثانية!

---

### 4. استخراج كل Endpoints النظام تلقائياً (Zero-Manual-YAML)

بدلاً من كتابة ملف OpenAPI يدوياً، انسخ [RepixExportOpenApiCommand.php](./RepixExportOpenApiCommand.php) إلى `app/Console/Commands/RepixExportOpenApiCommand.php` وشغّل:

```bash
php artisan repix:export-openapi --prefix=api/v1 --output=storage/app/repix-openapi.json
```

سيقرأ الأمر جميع الـ Routes و`FormRequest::rules()` تلقائياً ويولّد ملف OpenAPI 3.0.3 JSON جاهز للصق في **Repix Action Studio → استيراد OpenAPI / Postman**.
