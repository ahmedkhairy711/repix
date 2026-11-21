import type { ReactNode } from 'react';
import { RepixLogo, RepixMark } from '@/components/brand/repix-logo';
import { Button } from '@/components/ui/button';
import { GlobalIcon } from '@/components/ui/icons';
import { ThemeToggleButton } from '@/components/ui/theme-toggle';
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
          <RepixLogo
            variant="inverted"
            animate="entrance"
            className="relative z-10 h-9 self-start"
          />

          <RepixMark
            variant="inverted"
            animate="idle"
            decorative
            className="absolute end-10 top-1/2 h-56 -translate-y-2/3 xl:end-14 xl:h-72"
          />

          <div className="relative z-10">
            <p className="max-w-xl text-4xl leading-tight font-semibold tracking-tight text-balance xl:text-5xl xl:leading-tight">
              {t(MESSAGING_CHANNELS_ENABLED ? 'brandTagline' : 'brandTaglineAi')}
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
