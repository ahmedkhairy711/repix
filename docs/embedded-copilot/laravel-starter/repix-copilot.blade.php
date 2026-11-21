{{-- resources/views/partials/repix-copilot.blade.php --}}
{{-- يدعم المستويات 1 → 2 → 3 تلقائيًا عبر متغير REPIX_MODE في .env --}}
@auth
@php
    $repixMode = (int) env('REPIX_MODE', 1);
    $repixUser = auth()->user();
    $repixRoles = method_exists($repixUser, 'getRoleNames')
        ? $repixUser->getRoleNames()->values()->all()
        : array_values(array_filter([$repixUser->role ?? null]));
@endphp

<script src="{{ rtrim(env('REPIX_WIDGET_URL', 'http://localhost:5173'), '/') }}/copilot-widget.v1.js"></script>
<script>
  (function () {
    if (!window.RepixCopilot) return;

    const mode = {{ $repixMode }};
    const widgetBaseUrl = @json(rtrim(env('REPIX_WIDGET_URL', 'http://localhost:5173'), '/'));
    const apiBaseUrl = @json(rtrim(env('REPIX_API_URL', 'http://localhost:3000'), '/'));
    const publicKey = @json(env('REPIX_PUBLIC_KEY', ''));

    if (!publicKey) return;

    window.RepixCopilot.init({
      publicKey,
      widgetBaseUrl,
      apiBaseUrl,
      locale: document.documentElement.lang === 'en' ? 'en' : 'ar',
      initialContext: {
        route: window.location.pathname,
      },
      getBrowserActorContext: () => ({
        externalUserId: @json((string) $repixUser->getAuthIdentifier()),
        name: @json((string) ($repixUser->name ?? '')),
        email: @json((string) ($repixUser->email ?? '')),
        roles: @json($repixRoles),
      }),
      getAuthToken: async () => {
        if (mode === 1) {
          return null;
        }
        if (mode === 2) {
          return window.__CRM_API_TOKEN__ || localStorage.getItem('crm_api_token');
        }
        // Mode 3: Fetch short-lived (<= 10 min) signed HS256 Host JWT from Laravel
        const res = await fetch('/api/repix/host-token', {
          credentials: 'include',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return null;
        const body = await res.json();
        return body.token ?? null;
      },
      onActionCompleted: (event) => {
        if (event.status === 'completed') {
          window.dispatchEvent(new CustomEvent('repix:action-completed', { detail: event }));
        }
      },
    });
  })();
</script>
@endauth
