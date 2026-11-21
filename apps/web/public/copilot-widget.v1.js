var RepixCopilot = (function (e) {
  Object.defineProperty(e, Symbol.toStringTag, { value: `Module` });
  function t(e) {
    return e === `en` ? `en` : `ar`;
  }
  function n(e) {
    return e === `bottom-start` ? `bottom-start` : `bottom-end`;
  }
  function r(e) {
    return e === `light` || e === `dark` ? e : `auto`;
  }
  function i(e) {
    let t = e.getAttribute(`src`);
    if (!t) return null;
    try {
      return new URL(t, window.location.href).origin;
    } catch {
      return null;
    }
  }
  function a(e, a) {
    if (typeof document > `u` || document.querySelector(`[data-repix-copilot-root="true"]`))
      return null;
    let o =
      a ??
      (document.currentScript instanceof HTMLScriptElement ? document.currentScript : null) ??
      document.querySelector(`script[data-repix-key]`);
    if (!o) return null;
    let s = o.getAttribute(`data-repix-key`)?.trim();
    if (!s) return null;
    let c =
      o.getAttribute(`data-repix-widget-url`)?.trim() ||
      o.getAttribute(`data-repix-widget-origin`)?.trim() ||
      i(o);
    if (!c) return null;
    let l = o.getAttribute(`data-repix-api-url`)?.trim() || void 0,
      u = o.getAttribute(`data-repix-accent`)?.trim() || void 0,
      d = o.getAttribute(`data-repix-token-key`)?.trim() || null,
      f = o.getAttribute(`data-repix-token-prefix`)?.trim() || `Bearer`,
      p = o.getAttribute(`data-repix-auth-token-key`)?.trim() || null,
      m = {
        publicKey: s,
        widgetBaseUrl: c,
        ...(l ? { apiBaseUrl: l } : {}),
        locale: t(o.getAttribute(`data-repix-locale`)),
        position: n(o.getAttribute(`data-repix-position`)),
        theme: r(o.getAttribute(`data-repix-theme`)),
        ...(u ? { accentColor: u } : {}),
        ...(d
          ? {
              getLocalFetchHeaders: () => {
                try {
                  let e = window.localStorage.getItem(d);
                  return e ? { Authorization: `${f} ${e}` } : {};
                } catch {
                  return {};
                }
              },
            }
          : {}),
        ...(p
          ? {
              getAuthToken: () => {
                try {
                  return window.localStorage.getItem(p);
                } catch {
                  return null;
                }
              },
            }
          : {}),
      };
    return document.body
      ? e(m)
      : (document.addEventListener(
          `DOMContentLoaded`,
          () => {
            document.querySelector(`[data-repix-copilot-root="true"]`) || e(m);
          },
          { once: !0 },
        ),
        null);
  }
  var o = /^\/(?!\/)[^\s\\<>"]*$/;
  function s(e) {
    let t = e.trim();
    if (!o.test(t))
      throw Error(`Blocked unsafe local fetch path: must start with a single leading slash.`);
    if (t.includes(`..`) || t.includes(`://`) || t.includes(`@`))
      throw Error(`Blocked unsafe local fetch path: traversal or authority syntax detected.`);
    return t;
  }
  function c(e) {
    if (typeof document > `u` || !document.cookie) return null;
    let t = document.cookie.split(`;`);
    for (let n of t) {
      let [t, ...r] = n.trim().split(`=`);
      if (t === e)
        try {
          return decodeURIComponent(r.join(`=`));
        } catch {
          return r.join(`=`);
        }
    }
    return null;
  }
  function l() {
    return typeof document > `u`
      ? null
      : (document.querySelector(`meta[name="csrf-token"]`)?.getAttribute(`content`) ?? null);
  }
  function u(e) {
    return typeof e == `object` && !!e && !Array.isArray(e);
  }
  function d(e, t) {
    let n = t
        .split(`.`)
        .map((e) => e.trim())
        .filter((e) => e.length > 0),
      r = e;
    for (let e of n) {
      if (!u(r) || !(e in r)) return;
      r = r[e];
    }
    return r;
  }
  function f(e, t) {
    let n = {};
    for (let r of t) {
      let t = r.includes(`.`) ? d(e, r) : e[r];
      t !== void 0 && (n[r] = t);
    }
    return n;
  }
  function p(e, t, n) {
    let r = t && t.trim().length > 0 ? d(e, t) : e;
    return n.length === 0
      ? (r ?? null)
      : Array.isArray(r)
        ? r.map((e) => (u(e) ? f(e, n) : { value: e }))
        : u(r)
          ? f(r, n)
          : (r ?? null);
  }
  function m(e, t) {
    if (u(e)) {
      let t = u(e.errors)
        ? Object.values(e.errors)
            .flatMap((e) => (Array.isArray(e) ? e : [e]))
            .find((e) => typeof e == `string` && e.trim().length > 0)
        : void 0;
      if (t) return t.trim().slice(0, 220);
      if (typeof e.message == `string` && e.message.trim().length > 0)
        return e.message.trim().slice(0, 220);
      if (typeof e.error == `string` && e.error.trim().length > 0)
        return e.error.trim().slice(0, 220);
    }
    return `Host API responded with HTTP ${String(t)}.`;
  }
  async function h(e, t = globalThis.fetch, n) {
    try {
      let r = s(e.path),
        i = new URLSearchParams();
      for (let [t, n] of Object.entries(e.query)) i.set(t, n);
      let a = i.toString(),
        o = a.length > 0 ? `${r}?${a}` : r,
        u = {
          Accept: `application/json`,
          ...n,
          ...e.headers,
          'X-Requested-With': `XMLHttpRequest`,
          'X-Repix-Idempotency-Key': e.idempotencyKey,
        },
        d = e.method !== `GET`;
      if (d) {
        let t = c(`XSRF-TOKEN`);
        t && !u[`X-XSRF-TOKEN`] && (u[`X-XSRF-TOKEN`] = t);
        let n = l();
        (n && !u[`X-CSRF-TOKEN`] && (u[`X-CSRF-TOKEN`] = n),
          e.body !== null && (u[`Content-Type`] = `application/json`));
      }
      let f = await t(o, {
          method: e.method,
          headers: u,
          credentials: `same-origin`,
          body: d && e.body !== null ? JSON.stringify(e.body) : void 0,
        }),
        h = f.headers.get(`content-type`) ?? ``,
        g = null;
      if (h.includes(`application/json`)) g = await f.json();
      else {
        let e = await f.text();
        g = e.length > 0 ? { text: e.slice(0, 500) } : null;
      }
      if (!f.ok)
        return {
          executionId: e.executionId,
          ok: !1,
          httpStatus: f.status,
          redactedData: null,
          errorMessage: m(g, f.status),
        };
      let _ = p(g, e.responseRootPath, e.outputAllowlist);
      return {
        executionId: e.executionId,
        ok: !0,
        httpStatus: f.status,
        redactedData: _,
        errorMessage: null,
      };
    } catch (t) {
      return {
        executionId: e.executionId,
        ok: !1,
        httpStatus: null,
        redactedData: null,
        errorMessage: t instanceof Error ? t.message : `Local fetch execution failed.`,
      };
    }
  }
  var g = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 208" width="26" height="23" aria-hidden="true" fill="none"><rect class="repix-px-1" x="4" y="59" width="55" height="51" rx="12" fill="#EDE9FE"/><rect class="repix-px-2" x="4" y="151" width="55" height="53" rx="12" fill="#C4B5FD"/><rect class="repix-px-3" x="92" y="104" width="32" height="47" rx="8" opacity="0.5" fill="#DDD6FE"/><rect class="repix-px-3" x="57" y="104" width="56" height="47" rx="11" fill="#DDD6FE"/><path d="M 68 3 H 156 C 203 3 235 35 235 81 C 235 114 216 138 187 148 L 233 197 A 5 5 0 0 1 229 204 H 171 A 10 10 0 0 1 163 200 L 116 147 A 10 10 0 0 1 113 140 V 114 A 10 10 0 0 1 123 104 H 151 A 25 25 0 0 0 151 54 H 68 A 12 12 0 0 1 56 42 V 15 A 12 12 0 0 1 68 3 Z" fill="#FFFFFF"/><path class="repix-ai-spark" d="M28 8L32 20L44 24L32 28L28 40L24 28L12 24L24 20L28 8Z" fill="#FDE68A"/></svg>`,
    _ = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"><path d="M6 6L18 18M18 6L6 18"/></svg>`,
    v = `linear-gradient(135deg, #8B5CF6 0%, #6D28D9 52%, #4338CA 100%)`,
    y = `
@keyframes repix-launcher-halo {
  0%, 100% { transform: scale(1); opacity: 0.38; }
  50% { transform: scale(1.14); opacity: 0; }
}
@keyframes repix-spark-twinkle {
  0%, 100% { transform: scale(1) rotate(0deg); opacity: 0.95; }
  50% { transform: scale(1.18) rotate(12deg); opacity: 1; }
}
@keyframes repix-panel-enter {
  from { opacity: 0; transform: translateY(10px) scale(0.975); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
[data-repix-copilot-launcher="true"] .repix-ai-spark {
  transform-origin: 28px 24px;
  animation: repix-spark-twinkle 3.2s ease-in-out infinite;
}
[data-repix-copilot-launcher="true"] .repix-px-1,
[data-repix-copilot-launcher="true"] .repix-px-2,
[data-repix-copilot-launcher="true"] .repix-px-3 {
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
[data-repix-copilot-launcher="true"]:hover .repix-px-1 {
  transform: translate(-2px, -2px);
}
[data-repix-copilot-launcher="true"]:hover .repix-px-2 {
  transform: translate(-2px, 2px);
}
[data-repix-copilot-panel="true"][data-open="true"] {
  animation: repix-panel-enter 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
@media (prefers-reduced-motion: reduce) {
  [data-repix-copilot-launcher="true"] .repix-ai-spark,
  [data-repix-copilot-panel="true"][data-open="true"],
  [data-repix-launcher-halo="true"] {
    animation: none !important;
  }
}
`;
  function b(e) {
    return e === `dark`
      ? `0 14px 32px -4px rgba(109, 40, 217, 0.58), 0 4px 12px -2px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.28)`
      : `0 12px 28px -4px rgba(109, 40, 217, 0.45), 0 4px 10px -2px rgba(15, 23, 42, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.28)`;
  }
  function x(e) {
    let { iframeUrl: t, locale: n, position: r, resolvedTheme: i, customAccent: a } = e,
      o = document.createElement(`div`);
    (o.setAttribute(`data-repix-copilot-root`, `true`),
      o.setAttribute(`data-repix-theme`, i),
      (o.style.position = `fixed`),
      (o.style.bottom = `20px`),
      (o.style.zIndex = `2147483000`),
      (o.style.display = `flex`),
      (o.style.flexDirection = `column`),
      (o.style.alignItems = r === `bottom-start` ? `flex-start` : `flex-end`),
      (o.style.gap = `14px`),
      r === `bottom-start`
        ? (o.style.insetInlineStart = `20px`)
        : (o.style.insetInlineEnd = `20px`));
    let s = document.createElement(`style`);
    (s.setAttribute(`data-repix-copilot-style`, `true`), (s.textContent = y), o.append(s));
    let c = document.createElement(`div`);
    (c.setAttribute(`data-repix-copilot-panel`, `true`),
      (c.style.display = `none`),
      (c.style.width = `min(424px, calc(100vw - 28px))`),
      (c.style.height = `min(668px, calc(100vh - 104px))`),
      (c.style.borderRadius = `22px`),
      (c.style.overflow = `hidden`),
      (c.style.transition = `background-color 180ms ease, box-shadow 180ms ease`));
    let l = document.createElement(`iframe`);
    ((l.src = t),
      (l.title = n === `ar` ? `مساعد Repix الذكي` : `Repix AI Copilot`),
      (l.style.width = `100%`),
      (l.style.height = `100%`),
      (l.style.border = `0`),
      l.setAttribute(`allow`, `clipboard-write`),
      c.append(l));
    let u = document.createElement(`button`);
    ((u.type = `button`),
      u.setAttribute(`data-repix-copilot-launcher`, `true`),
      u.setAttribute(`aria-label`, n === `ar` ? `فتح مساعد Repix` : `Open Repix Copilot`),
      u.setAttribute(`aria-expanded`, `false`),
      (u.title = n === `ar` ? `مساعد Repix الذكي (⌘K)` : `Repix AI Copilot (⌘K)`),
      (u.style.position = `relative`),
      (u.style.width = `58px`),
      (u.style.height = `58px`),
      (u.style.borderRadius = `19px`),
      (u.style.border = `1.5px solid rgba(255, 255, 255, 0.28)`),
      (u.style.cursor = `pointer`),
      (u.style.display = `inline-flex`),
      (u.style.alignItems = `center`),
      (u.style.justifyContent = `center`),
      (u.style.background = a || v),
      (u.style.color = `#ffffff`),
      (u.style.transition = `transform 200ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease`));
    let d = document.createElement(`span`);
    (d.setAttribute(`aria-hidden`, `true`),
      d.setAttribute(`data-repix-launcher-halo`, `true`),
      (d.style.position = `absolute`),
      (d.style.inset = `-4px`),
      (d.style.borderRadius = `22px`),
      (d.style.border = `2px solid rgba(139, 92, 246, 0.45)`),
      (d.style.pointerEvents = `none`),
      (d.style.animation = `repix-launcher-halo 2.8s cubic-bezier(0.22, 1, 0.36, 1) infinite`));
    let f = document.createElement(`span`);
    ((f.style.display = `inline-flex`),
      (f.style.alignItems = `center`),
      (f.style.justifyContent = `center`),
      (f.style.transition = `transform 200ms cubic-bezier(0.22, 1, 0.36, 1)`),
      (f.innerHTML = g));
    let p = document.createElement(`span`);
    (p.setAttribute(`aria-hidden`, `true`),
      (p.style.position = `absolute`),
      (p.style.top = `-3px`),
      (p.style.insetInlineEnd = `-3px`),
      (p.style.width = `13px`),
      (p.style.height = `13px`),
      (p.style.borderRadius = `9999px`),
      (p.style.backgroundColor = `#10B981`),
      (p.style.boxShadow = `0 2px 8px rgba(16, 185, 129, 0.55)`));
    let m = i,
      h = (e) => {
        ((m = e),
          o.setAttribute(`data-repix-theme`, e),
          (c.style.backgroundColor = e === `dark` ? `#0b0f19` : `#ffffff`),
          (c.style.boxShadow =
            e === `dark`
              ? `0 28px 68px -12px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(139, 92, 246, 0.28)`
              : `0 24px 60px -12px rgba(15, 23, 42, 0.24), 0 0 0 1px rgba(109, 40, 217, 0.14)`),
          (p.style.border = e === `dark` ? `2px solid #0b0f19` : `2px solid #ffffff`),
          (u.style.boxShadow = b(e)));
      };
    return (
      h(i),
      u.append(d, f, p),
      o.append(c, u),
      {
        root: o,
        panel: c,
        iframe: l,
        launcher: u,
        launcherIconWrap: f,
        statusDot: p,
        applyTheme: h,
        onLauncherEnter: () => {
          ((u.style.transform = `translateY(-2px) scale(1.05)`),
            (u.style.boxShadow =
              m === `dark`
                ? `0 18px 38px -4px rgba(124, 58, 237, 0.7), 0 6px 16px -2px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.36)`
                : `0 16px 34px -4px rgba(109, 40, 217, 0.54), 0 6px 14px -2px rgba(15, 23, 42, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.36)`));
        },
        onLauncherLeave: () => {
          ((u.style.transform = `translateY(0) scale(1)`), (u.style.boxShadow = b(m)));
        },
      }
    );
  }
  var S = `#6D28D9`;
  function C(e) {
    if (typeof e != `object` || !e || !(`type` in e)) return !1;
    let { type: t } = e;
    return (
      t === `REPIX_READY` ||
      t === `REPIX_TOKEN_REQUEST` ||
      t === `REPIX_LOCAL_FETCH_REQUEST` ||
      t === `REPIX_ACTION_COMPLETED` ||
      t === `REPIX_NAVIGATE` ||
      t === `REPIX_THEME_CHANGED` ||
      t === `REPIX_RESIZE_STATE`
    );
  }
  function w(e) {
    return e.startsWith(`/`) && !e.startsWith(`//`) && !e.includes(`\\`);
  }
  function T(e) {
    let t = e.split(`?`)[0] ?? `/`,
      n = t.split(`/`).filter(Boolean);
    if (n.length >= 2) {
      let e = n[n.length - 2],
        r = n[n.length - 1];
      if (e && r && /^(\d+|[a-f0-9-]{8,}|[A-Z]{2,5}-\d+)$/i.test(r))
        return { route: t, activeEntity: { type: e.replace(/s$/i, ``), id: r } };
    }
    return { route: t };
  }
  function E(e) {
    let t = new URL(e),
      n = e.replace(/\/+$/, ``),
      r = n.endsWith(`/embed/copilot`) ? n : `${n}/embed/copilot`;
    return { origin: t.origin, iframeUrl: r };
  }
  function D(e) {
    if (!e) return null;
    let t =
      e.getAttribute(`data-theme`) ??
      e.getAttribute(`data-bs-theme`) ??
      e.getAttribute(`data-color-mode`);
    return t === `dark` || e.classList.contains(`dark`)
      ? `dark`
      : t === `light` || e.classList.contains(`light`)
        ? `light`
        : null;
  }
  function O(e) {
    if (e === `light` || e === `dark`) return e;
    if (typeof document < `u`) {
      let e = D(document.documentElement);
      if (e) return e;
      let t = D(document.body);
      if (t) return t;
    }
    return typeof window < `u` &&
      typeof window.matchMedia == `function` &&
      window.matchMedia(`(prefers-color-scheme: dark)`).matches
      ? `dark`
      : `light`;
  }
  function k(e) {
    let t = e.locale ?? `ar`,
      n = e.position ?? `bottom-end`,
      r = O(e.theme),
      i = e.accentColor?.trim(),
      a = i || S,
      { origin: o, iframeUrl: s } = E(e.widgetBaseUrl || e.widgetOrigin || ``),
      c = (e.apiBaseUrl ?? o).replace(/\/+$/, ``),
      l = e.autoTrackRoute !== !1,
      u = !1,
      d = !1,
      f =
        e.initialContext ??
        (l && typeof window < `u` ? (e.resolvePageContext ?? T)(window.location.pathname) : null),
      p = x({ iframeUrl: s, locale: t, position: n, resolvedTheme: r, customAccent: i });
    document.body.append(p.root);
    function m(e) {
      p.iframe.contentWindow?.postMessage(e, o);
    }
    function v(e) {
      ((u = e),
        (p.panel.style.display = u ? `block` : `none`),
        p.panel.setAttribute(`data-open`, u ? `true` : `false`),
        p.launcher.setAttribute(`aria-expanded`, u ? `true` : `false`),
        p.launcher.setAttribute(
          `aria-label`,
          u
            ? t === `ar`
              ? `إغلاق مساعد Repix`
              : `Close Repix Copilot`
            : t === `ar`
              ? `فتح مساعد Repix`
              : `Open Repix Copilot`,
        ),
        (p.launcherIconWrap.innerHTML = u ? _ : g),
        (p.launcherIconWrap.style.transform = u ? `rotate(90deg)` : `rotate(0deg)`),
        (p.statusDot.style.display = u ? `none` : `block`),
        d && m({ type: `REPIX_TOGGLE_OPEN`, open: u }));
    }
    async function y(t) {
      let n = null,
        r;
      try {
        (e.getAuthToken && (n = await e.getAuthToken()),
          e.getBrowserActorContext && (r = await e.getBrowserActorContext()));
      } catch {
        n = null;
      }
      m({ type: `REPIX_TOKEN_RESPONSE`, requestId: t, token: n, browserActorContext: r });
    }
    async function b(t) {
      let n;
      if (e.getLocalFetchHeaders)
        try {
          n = await e.getLocalFetchHeaders();
        } catch {
          n = void 0;
        }
      let r = await h(t, e.fetchImpl, n);
      m({
        type: `REPIX_LOCAL_FETCH_RESULT`,
        executionId: r.executionId,
        ok: r.ok,
        httpStatus: r.httpStatus,
        redactedData: r.redactedData,
        errorMessage: r.errorMessage,
      });
    }
    function D(i) {
      if (i.origin !== o || !C(i.data)) return;
      let s = i.data;
      switch (s.type) {
        case `REPIX_READY`:
          ((d = !0),
            m({
              type: `REPIX_INIT`,
              publicKey: e.publicKey,
              locale: t,
              apiBaseUrl: c,
              accentColor: a,
              position: n,
              theme: r,
            }),
            f && m({ type: `REPIX_CONTEXT_UPDATE`, context: f }),
            m({ type: `REPIX_TOGGLE_OPEN`, open: u }));
          break;
        case `REPIX_TOKEN_REQUEST`:
          y(s.requestId);
          break;
        case `REPIX_LOCAL_FETCH_REQUEST`:
          b(s.instruction);
          break;
        case `REPIX_ACTION_COMPLETED`:
          e.onActionCompleted?.({
            actionSlug: s.actionSlug,
            executionId: s.executionId,
            status: s.status,
            resultData: s.resultData,
          });
          break;
        case `REPIX_NAVIGATE`:
          typeof s.path == `string` &&
            w(s.path) &&
            (e.onNavigate ? e.onNavigate(s.path) : window.location.assign(s.path));
          break;
        case `REPIX_THEME_CHANGED`:
          p.applyTheme(s.theme);
          break;
        case `REPIX_RESIZE_STATE`:
          v(s.open);
      }
    }
    function k(e) {
      (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === `k`
        ? (e.preventDefault(), v(!u))
        : e.key === `Escape` && u && v(!1);
    }
    function A() {
      v(!u);
    }
    function j() {
      if (e.theme === `light` || e.theme === `dark`) return;
      let t = O(`auto`);
      t !== r && ((r = t), p.applyTheme(t), d && m({ type: `REPIX_THEME_UPDATE`, theme: t }));
    }
    let M = null;
    if (e.theme !== `light` && e.theme !== `dark` && typeof window < `u`) {
      let e = typeof MutationObserver < `u` ? new MutationObserver(j) : null;
      e &&
        typeof document < `u` &&
        (e.observe(document.documentElement, {
          attributes: !0,
          attributeFilter: [`class`, `data-theme`, `data-bs-theme`, `data-color-mode`],
        }),
        document.body &&
          e.observe(document.body, {
            attributes: !0,
            attributeFilter: [`class`, `data-theme`, `data-bs-theme`, `data-color-mode`],
          }));
      let t =
        typeof window.matchMedia == `function`
          ? window.matchMedia(`(prefers-color-scheme: dark)`)
          : null;
      (t?.addEventListener?.(`change`, j),
        (M = () => {
          (e?.disconnect(), t?.removeEventListener?.(`change`, j));
        }));
    }
    function N() {
      let t = (e.resolvePageContext ?? T)(window.location.pathname);
      (f?.route !== t.route || f?.activeEntity?.id !== t.activeEntity?.id) &&
        ((f = t), d && m({ type: `REPIX_CONTEXT_UPDATE`, context: t }));
    }
    let P = null;
    if (l && typeof window < `u` && window.history !== void 0) {
      let e = window.history.pushState.bind(window.history),
        t = window.history.replaceState.bind(window.history);
      ((window.history.pushState = (...t) => {
        (e(...t), N());
      }),
        (window.history.replaceState = (...e) => {
          (t(...e), N());
        }),
        window.addEventListener(`popstate`, N),
        window.addEventListener(`hashchange`, N),
        (P = () => {
          ((window.history.pushState = e),
            (window.history.replaceState = t),
            window.removeEventListener(`popstate`, N),
            window.removeEventListener(`hashchange`, N));
        }));
    }
    return (
      window.addEventListener(`message`, D),
      window.addEventListener(`keydown`, k),
      p.launcher.addEventListener(`click`, A),
      p.launcher.addEventListener(`mouseenter`, p.onLauncherEnter),
      p.launcher.addEventListener(`mouseleave`, p.onLauncherLeave),
      {
        open: () => v(!0),
        close: () => v(!1),
        toggle: () => v(!u),
        setContext: (e) => {
          ((f = e), d && m({ type: `REPIX_CONTEXT_UPDATE`, context: e }));
        },
        destroy: () => {
          (M?.(),
            P?.(),
            window.removeEventListener(`message`, D),
            window.removeEventListener(`keydown`, k),
            p.launcher.removeEventListener(`click`, A),
            p.launcher.removeEventListener(`mouseenter`, p.onLauncherEnter),
            p.launcher.removeEventListener(`mouseleave`, p.onLauncherLeave),
            p.root.remove());
        },
      }
    );
  }
  function A(e) {
    return a(k, e);
  }
  return (
    typeof document < `u` &&
      document.currentScript instanceof HTMLScriptElement &&
      A(document.currentScript),
    (e.assertSafeSameOriginPath = s),
    (e.autoInitFromScriptTag = A),
    (e.executeLocalFetch = h),
    (e.init = k),
    (e.redactLocalResponse = p),
    e
  );
})({});
