import type { ReactNode } from 'react';
import { RepixLogo, RepixMark } from '@/components/brand/repix-logo';
import { Button } from '@/components/ui/button';
import { FlipFadeText } from '@/components/ui/flip-fade-text';
import { GlobalIcon } from '@/components/ui/icons';
import { GradientText } from '@/components/ui/motion-text';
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
        <aside className="repix-brand-panel relative flex w-full flex-col justify-between overflow-hidden rounded-xl p-10 text-start text-white xl:p-14">
          <WaveGridCanvas className="opacity-85" />

          <RepixLogo
            variant="inverted"
            animate="entrance"
            className="pointer-events-none relative z-10 h-9 self-start"
          />

          <RepixMark
            variant="inverted"
            animate="idle"
            decorative
            className="pointer-events-none absolute end-10 top-1/2 h-56 -translate-y-2/3 opacity-90 xl:end-14 xl:h-72"
          />

          <div className="pointer-events-none relative z-10">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 backdrop-blur-xs">
              <span className="relative flex size-2 items-center justify-center">
                <span className="repix-pulse-ring absolute inset-0 rounded-full bg-purple-300/70" />
                <span className="size-1.5 rounded-full bg-purple-300" />
              </span>
              <FlipFadeText
                words={[t('motionHeroTicker1'), t('motionHeroTicker2'), t('motionHeroTicker3')]}
                intervalMs={2600}
                textClassName="text-xs font-semibold tracking-wide text-purple-100"
              />
            </div>
            <p className="max-w-xl text-4xl leading-tight font-semibold tracking-tight text-balance xl:text-5xl xl:leading-tight">
              <GradientText>
                {t(MESSAGING_CHANNELS_ENABLED ? 'brandTagline' : 'brandTaglineAi')}
              </GradientText>
            </p>
            <p className="mt-4 max-w-md text-base leading-relaxed text-slate-300">
              {t(MESSAGING_CHANNELS_ENABLED ? 'brandSubtitle' : 'brandSubtitleAi')}
            </p>
          </div>
        </aside>
      </div>

      <div className="flex min-h-dvh flex-col px-5 py-5 sm:px-10 lg:px-14">
        <div className="flex items-center justify-between gap-3">
          <RepixLogo animate="entrance" className="h-9 lg:hidden" decorative />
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

        <section className="repix-enter mx-auto my-auto w-full max-w-md py-10 text-start">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </section>

        {footer ? (
          <div className="mx-auto w-full max-w-md pt-4 text-start text-sm text-muted-foreground">
            {footer}
          </div>
        ) : null}
      </div>
    </main>
  );
}
