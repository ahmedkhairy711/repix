import type { ReactNode } from 'react';
import { RepixLogo } from '@/components/brand/repix-logo';
import { Button } from '@/components/ui/button';
import { CheckCircleIcon, GlobalIcon } from '@/components/ui/icons';
import { ThemeToggleButton } from '@/components/ui/theme-toggle';
import { WaveGridCanvas } from '@/components/ui/wave-grid-canvas';
import { MESSAGING_CHANNELS_ENABLED } from '@/lib/feature-flags';
import { useLocale } from '@/lib/i18n/locale-provider';

export interface AuthCardLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthCardLayout({ title, subtitle, children, footer }: AuthCardLayoutProps) {
  const { toggleLocale, t } = useLocale();

  return (
    <main className="grid min-h-dvh w-full grid-cols-1 bg-card lg:grid-cols-2">
      <div className="hidden p-3 lg:flex">
        <aside className="relative flex w-full flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-[#141526] p-10 text-start text-white xl:p-12">
          <WaveGridCanvas className="opacity-25" gridDensity={16} />

          {/* Top Bar */}
          <div className="pointer-events-none relative z-10 flex items-center justify-between gap-4">
            <RepixLogo variant="inverted" animate="entrance" className="h-8 self-start" />
            <span className="text-xs font-medium tracking-wide text-slate-400">
              {t('loginPreviewWorkspace')}
            </span>
          </div>

          {/* Notion-Style Editorial Character Illustration */}
          <div className="pointer-events-none relative z-10 my-auto flex items-center justify-center py-4">
            <img
              src="/illustrations/login-character.jpg"
              alt=""
              aria-hidden="true"
              className="w-full max-w-[440px] object-contain mix-blend-lighten select-none [mask-image:radial-gradient(ellipse_82%_80%_at_center,black_66%,transparent_100%)]"
            />
          </div>

          {/* Editorial Headline & Quiet Trust Strip */}
          <div className="pointer-events-none relative z-10 space-y-5">
            <div>
              <p className="max-w-lg text-3xl leading-snug font-semibold tracking-tight text-balance text-white xl:text-4xl xl:leading-tight">
                {t(MESSAGING_CHANNELS_ENABLED ? 'brandTagline' : 'brandTaglineAi')}
              </p>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300/90">
                {t(MESSAGING_CHANNELS_ENABLED ? 'brandSubtitle' : 'brandSubtitleAi')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircleIcon aria-hidden="true" className="size-3.5 text-slate-300" />
                <span>{t('loginTrustIsolation')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircleIcon aria-hidden="true" className="size-3.5 text-slate-300" />
                <span>{t('loginTrustApprovals')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircleIcon aria-hidden="true" className="size-3.5 text-slate-300" />
                <span>{t('loginTrustBilingual')}</span>
              </span>
            </div>
          </div>
        </aside>
      </div>

      <div className="flex min-h-dvh flex-col px-5 py-5 sm:px-10 lg:px-14">
        <div className="flex items-center justify-between gap-3">
          <RepixLogo animate="entrance" className="h-8 lg:hidden" decorative />
          <div className="ms-auto flex items-center gap-2">
            <ThemeToggleButton />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleLocale}
              aria-label={t('switchLanguage')}
            >
              <GlobalIcon aria-hidden="true" className="repix-icon-spin size-4" />
              <span>{t('switchLanguage')}</span>
            </Button>
          </div>
        </div>

        <section className="repix-enter mx-auto my-auto w-full max-w-sm py-10 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
          <div className="mt-7">{children}</div>
        </section>

        {footer ? (
          <div className="mx-auto w-full max-w-sm pt-4 text-start text-sm text-muted-foreground">
            {footer}
          </div>
        ) : null}
      </div>
    </main>
  );
}
