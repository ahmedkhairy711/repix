import { CheckCircle2, Globe, Layers, MessageSquare, ShieldCheck, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { RepixLogo } from '@/components/brand/repix-logo';
import { Button } from '@/components/ui/button';
import { ThemeToggleButton } from '@/components/ui/theme-toggle';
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
    <main className="min-h-dvh bg-background px-4 py-8 sm:px-6 lg:py-10">
      <div className="mx-auto grid min-h-[calc(100dvh-5rem)] max-w-6xl grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Brand Identity Showcase Panel (Desktop) */}
        <aside className="repix-brand-panel hidden flex-col justify-between rounded-xl border border-night-700/70 p-8 text-start text-white shadow-sm lg:col-span-6 lg:flex lg:min-h-[36rem] xl:p-10">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <RepixLogo variant="inverted" animate="entrance" className="h-9" />
              <span className="inline-flex items-center gap-1.5 rounded-pill bg-purple-500/25 px-3 py-1 text-xs font-medium text-lavender-100">
                <Sparkles aria-hidden="true" className="size-3.5 text-purple-300" />
                <span>{t('showcaseBadge')}</span>
              </span>
            </div>

            <p className="mt-8 text-2xl font-bold tracking-tight text-white xl:text-3xl">
              {t('brandTagline')}
            </p>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">
              {t('brandSubtitle')}
            </p>

            {/* Grounded AI + Human Handoff Live Preview */}
            <div className="mt-8 space-y-3 rounded-md border border-night-700 bg-night-900/90 p-4">
              <div className="rounded-sm border border-night-700/80 bg-navy-950/80 p-3">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                  <MessageSquare aria-hidden="true" className="size-3.5 text-success" />
                  <span>{t('showcaseCustomerChannel')}</span>
                </div>
                <p className="mt-1.5 text-sm text-night-50">{t('showcaseCustomerMessage')}</p>
              </div>

              <div className="rounded-sm border border-purple-500/40 bg-purple-500/15 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-lavender-100">
                  <Sparkles aria-hidden="true" className="size-3.5 text-purple-300" />
                  <span>{t('showcaseAiBadge')}</span>
                </div>
                <p className="mt-1.5 text-sm text-white">{t('showcaseAiReply')}</p>
              </div>

              <div className="flex items-center gap-2 pt-1 text-xs font-medium text-slate-300">
                <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-success" />
                <span>{t('showcaseHandoffBadge')}</span>
              </div>
            </div>
          </div>

          <ul className="mt-8 grid grid-cols-1 gap-2.5 border-t border-night-700/80 pt-6 text-xs font-medium text-slate-300 sm:grid-cols-3">
            <li className="flex items-center gap-2">
              <Layers aria-hidden="true" className="size-4 shrink-0 text-purple-300" />
              <span>{t('showcasePillarChannels')}</span>
            </li>
            <li className="flex items-center gap-2">
              <Sparkles aria-hidden="true" className="size-4 shrink-0 text-purple-300" />
              <span>{t('showcasePillarGrounded')}</span>
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-purple-300" />
              <span>{t('showcasePillarIsolation')}</span>
            </li>
          </ul>
        </aside>

        {/* Auth Form Card Column */}
        <div className="mx-auto w-full max-w-lg lg:col-span-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div className="lg:hidden">
              <RepixLogo animate="entrance" className="h-8" decorative />
            </div>

            <div className="ms-auto flex items-center gap-2">
              <ThemeToggleButton />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleLocale}
                aria-label={t('switchLanguage')}
              >
                <Globe aria-hidden="true" className="size-4" />
                <span>{t('switchLanguage')}</span>
              </Button>
            </div>
          </div>

          <section className="rounded-xl border border-border bg-card p-6 text-start shadow-sm sm:p-8">
            <div className="inline-flex items-center gap-1.5 rounded-pill bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
              <ShieldCheck aria-hidden="true" className="size-3.5 text-primary" />
              <span>{t('authCardBadge')}</span>
            </div>

            <h1 className="mt-3 text-xl font-bold tracking-tight text-secondary-foreground sm:text-2xl">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>

            <div className="mt-6">{children}</div>
          </section>

          {footer ? (
            <div className="mt-5 text-center text-sm text-muted-foreground">{footer}</div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
