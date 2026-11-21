import { ExecutionMode } from '@repix/contracts';

export type SnippetStack =
  | 'html_one_liner'
  | 'chrome_extension'
  | 'nginx_cloudflare'
  | 'react_spa'
  | 'widget_script'
  | 'laravel'
  | 'nodejs'
  | 'dotnet'
  | 'spring_boot';

export function generateSetupSnippet(
  stack: SnippetStack,
  publicKey: string,
  executionMode: ExecutionMode,
  widgetOrigin: string,
  apiOrigin: string,
): string {
  if (stack === 'html_one_liner') {
    const tokenAttr =
      executionMode === ExecutionMode.UserTokenPassthrough
        ? `\n  data-repix-auth-token-key="crm_api_token"`
        : executionMode === ExecutionMode.BrowserProxy
          ? `\n  data-repix-token-key="auth_token"`
          : '';
    return `<!-- Deploy ONCE in your CRM master layout (index.html / app.blade.php) or Google Tag Manager.
     Instantly live for all 50–5,000 employees on every browser and device — zero per-user setup! -->
<script
  src="${widgetOrigin}/copilot-widget.v1.js"
  data-repix-key="${publicKey}"
  data-repix-api-url="${apiOrigin}"
  data-repix-locale="ar"${tokenAttr}
  defer
></script>`;
  }

  if (stack === 'chrome_extension') {
    return `// Enterprise Zero-Touch Rollout (Google Workspace Admin / Microsoft Intune Managed Policy)
// Deploy ONCE centrally to 50–5,000 employees on closed SaaS CRMs (Odoo, Zoho, Legacy ERP)
// Policy Target: Repix Copilot Chrome/Edge Extension (packages/chrome-extension)
{
  "widgetBaseUrl": "${widgetOrigin}",
  "apiBaseUrl": "${apiOrigin}",
  "systems": [
    {
      "domain": "crm.yourcompany.com",
      "publicKey": "${publicKey}",
      "locale": "ar",
      "theme": "auto",
      "tokenStorageKey": "auth_token"
    }
  ]
}`;
  }

  if (stack === 'nginx_cloudflare') {
    return `# Option A — Nginx Reverse Proxy (Zero CRM Code Changes — 1 config for all employees)
location / {
  proxy_pass http://your_crm_upstream;
  proxy_set_header Accept-Encoding "";
  sub_filter_once on;
  sub_filter '</body>' '<script src="${widgetOrigin}/copilot-widget.v1.js" data-repix-key="${publicKey}" data-repix-api-url="${apiOrigin}" data-repix-locale="ar" defer></script></body>';
}

# Option B — Cloudflare Worker HTMLRewriter (Zero CRM Code Changes)
# class RepixInjector {
#   element(el) {
#     el.append('<script src="${widgetOrigin}/copilot-widget.v1.js" data-repix-key="${publicKey}" data-repix-api-url="${apiOrigin}" data-repix-locale="ar" defer></script>', { html: true });
#   }
# }`;
  }

  if (stack === 'react_spa') {
    return `// Mount ONCE inside your AuthenticatedLayout.jsx / AppShell.tsx so Copilot appears everywhere
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export function useRepixCopilot(currentUser) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!currentUser) return;
    let instance;
    const mount = () => {
      instance = window.RepixCopilot?.init({
        publicKey: '${publicKey}',
        widgetBaseUrl: '${widgetOrigin}',
        apiBaseUrl: '${apiOrigin}',
        locale: 'ar',
        autoTrackRoute: true,
        getBrowserActorContext: () => ({
          externalUserId: String(currentUser.id),
          name: currentUser.name,
          email: currentUser.email,
          roles: currentUser.roles ?? [],
          permissions: currentUser.permissions ?? [],
        }),
        getLocalFetchHeaders: () => {
          const token = localStorage.getItem('auth_token');
          return token ? { Authorization: \`Bearer \${token}\` } : {};
        },
        onNavigate: (path) => navigate(path),
        onActionCompleted: () => window.dispatchEvent(new CustomEvent('repix:refresh')),
      });
    };
    if (window.RepixCopilot) {
      mount();
    } else {
      const s = document.createElement('script');
      s.src = '${widgetOrigin}/copilot-widget.v1.js';
      s.onload = mount;
      document.head.appendChild(s);
    }
    return () => instance?.destroy();
  }, [currentUser, navigate]);
}`;
  }

  if (stack === 'widget_script') {
    if (executionMode === ExecutionMode.BrowserProxy) {
      return `<!-- Level 1: Browser Proxy (Custom JS SDK) -->
<script src="${widgetOrigin}/copilot-widget.v1.js"></script>
<script>
  window.RepixCopilot.init({
    publicKey: '${publicKey}',
    widgetBaseUrl: '${widgetOrigin}',
    apiBaseUrl: '${apiOrigin}',
    locale: 'ar',
    getBrowserActorContext: () => ({
      externalUserId: window.__CURRENT_USER__?.id,
      name: window.__CURRENT_USER__?.name,
      roles: window.__CURRENT_USER__?.roles ?? [],
    }),
    onActionCompleted: () => window.location.reload(),
  });
</script>`;
    }

    if (executionMode === ExecutionMode.UserTokenPassthrough) {
      return `<!-- Level 2: User Token Passthrough (Custom JS SDK) -->
<script src="${widgetOrigin}/copilot-widget.v1.js"></script>
<script>
  window.RepixCopilot.init({
    publicKey: '${publicKey}',
    widgetBaseUrl: '${widgetOrigin}',
    apiBaseUrl: '${apiOrigin}',
    locale: 'ar',
    getAuthToken: async () => localStorage.getItem('crm_api_token'),
    onActionCompleted: () => window.location.reload(),
  });
</script>`;
    }

    return `<!-- Level 3: Signed Server-to-Server Act-As -->
<script src="${widgetOrigin}/copilot-widget.v1.js"></script>
<script>
  window.RepixCopilot.init({
    publicKey: '${publicKey}',
    widgetBaseUrl: '${widgetOrigin}',
    apiBaseUrl: '${apiOrigin}',
    locale: 'ar',
    getAuthToken: async () => {
      const res = await fetch('/api/repix/host-token', { credentials: 'include' });
      const { token } = await res.json();
      return token;
    },
    onActionCompleted: () => window.location.reload(),
  });
</script>`;
  }

  if (stack === 'laravel') {
    return `// routes/api.php (Laravel Level 3 Adapter)
// .env: REPIX_JWT_SECRET, REPIX_SIGNING_SECRET, REPIX_SERVICE_API_KEY
Route::middleware('auth:sanctum')->get('/repix/host-token', function (Request $req) {
    $user = $req->user();
    $token = Firebase\\JWT\\JWT::encode([
        'sub' => (string) $user->id,
        'email' => $user->email,
        'name' => $user->name,
        'roles' => $user->getRoleNames()->toArray(),
        'permissions' => $user->getAllPermissions()->pluck('name')->toArray(),
        'iat' => time(),
        'exp' => time() + 600,
    ], config('services.repix.jwt_secret'), 'HS256');
    return response()->json(['token' => $token]);
});`;
  }

  if (stack === 'nodejs') {
    return `// Express / NestJS (Level 3 Adapter)
// Verify HMAC: v1=HMAC_SHA256("<ts>.<METHOD>.<path>.<actAsUserId>.<sha256(rawBody)>", REPIX_SIGNING_SECRET)
app.get('/api/repix/host-token', requireAuth, (req, res) => {
  const token = jwt.sign(
    {
      sub: String(req.user.id),
      email: req.user.email,
      name: req.user.name,
      roles: req.user.roles,
      permissions: req.user.permissions,
    },
    process.env.REPIX_JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '10m' },
  );
  res.json({ token });
});`;
  }

  if (stack === 'dotnet') {
    return `// ASP.NET Core Minimal API (Level 3 Adapter)
app.MapGet("/api/repix/host-token", (ClaimsPrincipal user, IConfiguration cfg) => {
    var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(cfg["Repix:JwtSecret"]!));
    var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
    var jwt = new JwtSecurityToken(
        claims: user.Claims,
        expires: DateTime.UtcNow.AddMinutes(10),
        signingCredentials: creds
    );
    return Results.Ok(new { token = new JwtSecurityTokenHandler().WriteToken(jwt) });
}).RequireAuthorization();`;
  }

  return `// Spring Boot Controller (Level 3 Adapter)
@GetMapping("/api/repix/host-token")
public Map<String, String> issueHostToken(Authentication auth) {
    String token = Jwts.builder()
        .subject(auth.getName())
        .claim("roles", auth.getAuthorities().stream().map(GrantedAuthority::getAuthority).toList())
        .issuedAt(new Date())
        .expiration(Date.from(Instant.now().plusSeconds(600)))
        .signWith(Keys.hmacShaKeyFor(repixJwtSecret.getBytes(StandardCharsets.UTF_8)))
        .compact();
    return Map.of("token", token);
}`;
}
