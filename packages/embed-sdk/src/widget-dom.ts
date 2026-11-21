/** Official Repix Pixel-R vector mark with AI Sparkle accent (keeps viewBox="0 0 240 208"). */
export const REPIX_MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 208" width="26" height="23" aria-hidden="true" fill="none"><rect class="repix-px-1" x="4" y="59" width="55" height="51" rx="12" fill="#EDE9FE"/><rect class="repix-px-2" x="4" y="151" width="55" height="53" rx="12" fill="#C4B5FD"/><rect class="repix-px-3" x="92" y="104" width="32" height="47" rx="8" opacity="0.5" fill="#DDD6FE"/><rect class="repix-px-3" x="57" y="104" width="56" height="47" rx="11" fill="#DDD6FE"/><path d="M 68 3 H 156 C 203 3 235 35 235 81 C 235 114 216 138 187 148 L 233 197 A 5 5 0 0 1 229 204 H 171 A 10 10 0 0 1 163 200 L 116 147 A 10 10 0 0 1 113 140 V 114 A 10 10 0 0 1 123 104 H 151 A 25 25 0 0 0 151 54 H 68 A 12 12 0 0 1 56 42 V 15 A 12 12 0 0 1 68 3 Z" fill="#FFFFFF"/><path class="repix-ai-spark" d="M28 8L32 20L44 24L32 28L28 40L24 28L12 24L24 20L28 8Z" fill="#FDE68A"/></svg>`;

export const CLOSE_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"><path d="M6 6L18 18M18 6L6 18"/></svg>`;

const DEFAULT_REPIX_GRADIENT = 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 52%, #4338CA 100%)';

const WIDGET_ANIMATION_CSS = `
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

export interface WidgetDomElements {
  root: HTMLDivElement;
  panel: HTMLDivElement;
  iframe: HTMLIFrameElement;
  launcher: HTMLButtonElement;
  launcherIconWrap: HTMLSpanElement;
  statusDot: HTMLSpanElement;
  applyTheme: (theme: 'light' | 'dark') => void;
  onLauncherEnter: () => void;
  onLauncherLeave: () => void;
}

function getRestingLauncherShadow(theme: 'light' | 'dark'): string {
  return theme === 'dark'
    ? '0 14px 32px -4px rgba(109, 40, 217, 0.58), 0 4px 12px -2px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.28)'
    : '0 12px 28px -4px rgba(109, 40, 217, 0.45), 0 4px 10px -2px rgba(15, 23, 42, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.28)';
}

export function createWidgetDom(params: {
  iframeUrl: string;
  locale: 'ar' | 'en';
  position: 'bottom-start' | 'bottom-end';
  resolvedTheme: 'light' | 'dark';
  customAccent?: string;
}): WidgetDomElements {
  const { iframeUrl, locale, position, resolvedTheme, customAccent } = params;

  const root = document.createElement('div');
  root.setAttribute('data-repix-copilot-root', 'true');
  root.setAttribute('data-repix-theme', resolvedTheme);
  root.style.position = 'fixed';
  root.style.bottom = '20px';
  root.style.zIndex = '2147483000';
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.alignItems = position === 'bottom-start' ? 'flex-start' : 'flex-end';
  root.style.gap = '14px';
  if (position === 'bottom-start') {
    root.style.insetInlineStart = '20px';
  } else {
    root.style.insetInlineEnd = '20px';
  }

  const styleEl = document.createElement('style');
  styleEl.setAttribute('data-repix-copilot-style', 'true');
  styleEl.textContent = WIDGET_ANIMATION_CSS;
  root.append(styleEl);

  const panel = document.createElement('div');
  panel.setAttribute('data-repix-copilot-panel', 'true');
  panel.style.display = 'none';
  panel.style.width = 'min(424px, calc(100vw - 28px))';
  panel.style.height = 'min(668px, calc(100vh - 104px))';
  panel.style.borderRadius = '22px';
  panel.style.overflow = 'hidden';
  panel.style.transition = 'background-color 180ms ease, box-shadow 180ms ease';

  const iframe = document.createElement('iframe');
  iframe.src = iframeUrl;
  iframe.title = locale === 'ar' ? 'مساعد Repix الذكي' : 'Repix AI Copilot';
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.style.border = '0';
  iframe.setAttribute('allow', 'clipboard-write');
  panel.append(iframe);

  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.setAttribute('data-repix-copilot-launcher', 'true');
  launcher.setAttribute('aria-label', locale === 'ar' ? 'فتح مساعد Repix' : 'Open Repix Copilot');
  launcher.setAttribute('aria-expanded', 'false');
  launcher.title = locale === 'ar' ? 'مساعد Repix الذكي (⌘K)' : 'Repix AI Copilot (⌘K)';
  launcher.style.position = 'relative';
  launcher.style.width = '58px';
  launcher.style.height = '58px';
  launcher.style.borderRadius = '19px';
  launcher.style.border = '1.5px solid rgba(255, 255, 255, 0.28)';
  launcher.style.cursor = 'pointer';
  launcher.style.display = 'inline-flex';
  launcher.style.alignItems = 'center';
  launcher.style.justifyContent = 'center';
  launcher.style.background = customAccent ? customAccent : DEFAULT_REPIX_GRADIENT;
  launcher.style.color = '#ffffff';
  launcher.style.transition =
    'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease';

  const haloRing = document.createElement('span');
  haloRing.setAttribute('aria-hidden', 'true');
  haloRing.setAttribute('data-repix-launcher-halo', 'true');
  haloRing.style.position = 'absolute';
  haloRing.style.inset = '-4px';
  haloRing.style.borderRadius = '22px';
  haloRing.style.border = '2px solid rgba(139, 92, 246, 0.45)';
  haloRing.style.pointerEvents = 'none';
  haloRing.style.animation = 'repix-launcher-halo 2.8s cubic-bezier(0.22, 1, 0.36, 1) infinite';

  const launcherIconWrap = document.createElement('span');
  launcherIconWrap.style.display = 'inline-flex';
  launcherIconWrap.style.alignItems = 'center';
  launcherIconWrap.style.justifyContent = 'center';
  launcherIconWrap.style.transition = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)';
  launcherIconWrap.innerHTML = REPIX_MARK_SVG;

  const statusDot = document.createElement('span');
  statusDot.setAttribute('aria-hidden', 'true');
  statusDot.style.position = 'absolute';
  statusDot.style.top = '-3px';
  statusDot.style.insetInlineEnd = '-3px';
  statusDot.style.width = '13px';
  statusDot.style.height = '13px';
  statusDot.style.borderRadius = '9999px';
  statusDot.style.backgroundColor = '#10B981';
  statusDot.style.boxShadow = '0 2px 8px rgba(16, 185, 129, 0.55)';

  let activeTheme = resolvedTheme;

  const applyTheme = (theme: 'light' | 'dark'): void => {
    activeTheme = theme;
    root.setAttribute('data-repix-theme', theme);
    panel.style.backgroundColor = theme === 'dark' ? '#0b0f19' : '#ffffff';
    panel.style.boxShadow =
      theme === 'dark'
        ? '0 28px 68px -12px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(139, 92, 246, 0.28)'
        : '0 24px 60px -12px rgba(15, 23, 42, 0.24), 0 0 0 1px rgba(109, 40, 217, 0.14)';
    statusDot.style.border = theme === 'dark' ? '2px solid #0b0f19' : '2px solid #ffffff';
    launcher.style.boxShadow = getRestingLauncherShadow(theme);
  };

  applyTheme(resolvedTheme);

  launcher.append(haloRing, launcherIconWrap, statusDot);
  root.append(panel, launcher);

  const onLauncherEnter = (): void => {
    launcher.style.transform = 'translateY(-2px) scale(1.05)';
    launcher.style.boxShadow =
      activeTheme === 'dark'
        ? '0 18px 38px -4px rgba(124, 58, 237, 0.7), 0 6px 16px -2px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.36)'
        : '0 16px 34px -4px rgba(109, 40, 217, 0.54), 0 6px 14px -2px rgba(15, 23, 42, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.36)';
  };

  const onLauncherLeave = (): void => {
    launcher.style.transform = 'translateY(0) scale(1)';
    launcher.style.boxShadow = getRestingLauncherShadow(activeTheme);
  };

  return {
    root,
    panel,
    iframe,
    launcher,
    launcherIconWrap,
    statusDot,
    applyTheme,
    onLauncherEnter,
    onLauncherLeave,
  };
}
