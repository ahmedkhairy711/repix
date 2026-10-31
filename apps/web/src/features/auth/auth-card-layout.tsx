import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Globe,
  Layers,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { RepixLogo } from '@/components/brand/repix-logo';
import { Button } from '@/components/ui/button';
import { ThemeToggleButton } from '@/components/ui/theme-toggle';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';

export interface AuthCardLayoutProps {
  title: string;
  subtitle: string;
  eyebrow?: string;
  step?: 1 | 2;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthCardLayout({
  title,
  subtitle,
  eyebrow,
  step,
  children,
  footer,
}: AuthCardLayoutProps) {
  const { toggleLocale, t } = useLocale();
  const [activeSlide, setActiveSlide] = useState<0 | 1 | 2>(0);

  const slides = [
    {
      channel: t('showcaseCustomerChannel'),
      leadText: t('showcaseCustomerMessage'),
      badge: t('showcaseAiBadge'),
      replyText: t('showcaseAiReply'),
      footText: t('showcaseHandoffBadge'),
      icon: MessageSquare,
    },
    {
      channel: t('showcaseSlide2Channel'),
      leadText: t('showcaseSlide2Title'),
      badge: t('showcaseAiBadge'),
      replyText: t('showcaseSlide2Body'),
      footText: t('showcaseSlide2Foot'),
      icon: Sparkles,
    },
    {
      channel: t('showcaseSlide3Channel'),
      leadText: t('showcaseSlide3Title'),
      badge: t('showcaseBadge'),
      replyText: t('showcaseSlide3Body'),
      footText: t('showcaseSlide3Foot'),
      icon: Users,
    },
  ] as const;

  const currentSlide = slides[activeSlide];
  const SlideIcon = currentSlide.icon;

  function goPrevSlide(): void {
    setActiveSlide((prev) => (prev === 0 ? 2 : prev === 1 ? 0 : 1));
  }

  function goNextSlide(): void {
    setActiveSlide((prev) => (prev === 0 ? 1 : prev === 1 ? 2 : 0));
  }

  return (
    <main className="grid min-h-dvh w-full grid-cols-1 bg-card lg:grid-cols-12">
      {/* Full-Height Inset Deep Navy Showcase Half (Desktop) */}
      <div className="hidden p-3 lg:col-span-6 lg:flex lg:p-4">
        <aside className="repix-brand-panel relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-night-700/60 p-8 text-start text-white xl:p-12">
          {/* Atmospheric Vector Contour Lines (Pure SVG, zero raster assets) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 560 640"
            fill="none"
            className="pointer-events-none absolute inset-0 size-full opacity-25"
          >
            <path
              d="M-40 520 C 120 430, 220 590, 390 460 C 490 385, 530 250, 610 190"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeDasharray="5 7"
              className="text-lavender-100"
            />
            <path
              d="M-60 160 C 90 95, 240 210, 420 110 C 495 68, 545 25, 600 -10"
              stroke="currentColor"
              strokeWidth="1"
              className="text-purple-300"
            />
          </svg>

          <div className="relative z-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <RepixLogo variant="inverted" animate="entrance" className="h-9" />
              <span className="inline-flex items-center gap-1.5 rounded-pill border border-purple-300/25 bg-purple-500/20 px-3 py-1 text-xs font-medium text-lavender-100">
                <Sparkles aria-hidden="true" className="size-3.5 text-purple-300" />
                <span>{t('showcaseBadge')}</span>
              </span>
            </div>

            <p className="mt-10 text-3xl font-bold tracking-tight text-white xl:text-4xl">
              {t('brandTagline')}
            </p>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-300 xl:text-base">
              {t('brandSubtitle')}
            </p>

            {/* Concentric Bento Live Preview Card */}
            <div className="mt-8 max-w-xl space-y-3 rounded-xl border border-night-700/80 bg-night-900/85 p-5 shadow-xs">
              <div className="rounded-md border border-night-700/70 bg-navy-950/90 p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                  <span className="inline-flex size-6 items-center justify-center rounded-xs bg-success/15 text-success">
                    <SlideIcon aria-hidden="true" className="size-3.5" />
                  </span>
                  <span>{currentSlide.channel}</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-night-50">
                  {currentSlide.leadText}
                </p>
              </div>

              <div className="rounded-md border border-purple-300/30 bg-purple-500/20 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-lavender-100">
                  <Sparkles aria-hidden="true" className="size-3.5 text-purple-300" />
                  <span>{currentSlide.badge}</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-white">
                  {currentSlide.replyText}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                  <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-success" />
                  <span>{currentSlide.footText}</span>
                </div>

                <span
                  dir="ltr"
                  className="rounded-pill bg-night-700/80 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-lavender-100"
                >
                  {`0${String(activeSlide + 1)} / 03`}
                </span>
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-8 space-y-5">
            {/* Carousel Segmented Bars & Controls */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {([0, 1, 2] as const).map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`${t('showcaseSlideLabel')} ${String(idx + 1)}`}
                    aria-pressed={activeSlide === idx}
                    onClick={() => setActiveSlide(idx)}
                    className={cn(
                      'h-1.5 rounded-pill transition-all',
                      activeSlide === idx
                        ? 'w-8 bg-white'
                        : 'w-3 bg-slate-300/35 hover:bg-slate-300/60',
                    )}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label={t('showcasePrevSlide')}
                  onClick={goPrevSlide}
                  className="inline-flex size-8 items-center justify-center rounded-xs border border-night-700 bg-night-900/70 text-slate-300 transition-colors hover:bg-night-700 hover:text-white"
                >
                  <ChevronLeft aria-hidden="true" className="size-4 rtl:-scale-x-100" />
                </button>
                <button
                  type="button"
                  aria-label={t('showcaseNextSlide')}
                  onClick={goNextSlide}
                  className="inline-flex size-8 items-center justify-center rounded-xs border border-night-700 bg-night-900/70 text-slate-300 transition-colors hover:bg-night-700 hover:text-white"
                >
                  <ChevronRight aria-hidden="true" className="size-4 rtl:-scale-x-100" />
                </button>
              </div>
            </div>

            <ul className="grid grid-cols-1 gap-2.5 border-t border-night-700/70 pt-5 text-xs font-medium text-slate-300 sm:grid-cols-3">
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
          </div>
        </aside>
      </div>

      {/* Full-Height Form & Onboarding Surface Half */}
      <div className="flex min-h-dvh flex-col justify-between px-5 py-6 sm:px-10 lg:col-span-6 lg:px-12 xl:px-16">
        {/* Top Utility Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="lg:hidden">
            <RepixLogo animate="entrance" className="h-8" decorative />
          </div>

          {step ? (
            <div className="hidden items-center gap-1.5 rounded-pill bg-background px-3.5 py-1.5 text-xs font-medium text-muted-foreground sm:inline-flex">
              <span
                className={cn(
                  'inline-flex items-center gap-1',
                  step >= 1 && 'font-semibold text-secondary-foreground',
                )}
              >
                <CheckCircle2
                  aria-hidden="true"
                  className={cn('size-3.5', step > 1 ? 'text-success' : 'text-primary')}
                />
                <span>{t('stepGoogleIdentity')}</span>
              </span>
              <span aria-hidden="true" className="px-1 text-border">
                /
              </span>
              <span
                className={cn(step === 2 ? 'font-semibold text-primary' : 'text-muted-foreground')}
              >
                {t('stepBusinessWorkspace')}
              </span>
            </div>
          ) : null}

          <div className="ms-auto flex items-center gap-2">
            <ThemeToggleButton />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleLocale}
              aria-label={t('switchLanguage')}
              className="bg-background/60"
            >
              <Globe aria-hidden="true" className="size-4" />
              <span>{t('switchLanguage')}</span>
            </Button>
          </div>
        </div>

        {/* Centered Editorial Form Container inside Full-Screen Half */}
        <section className="mx-auto my-auto w-full max-w-lg py-8 text-start">
          <div className="inline-flex items-center gap-1.5 rounded-pill bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
            <ShieldCheck aria-hidden="true" className="size-3.5 text-primary" />
            <span>{eyebrow ?? t('authCardBadge')}</span>
          </div>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-secondary-foreground sm:text-3xl">
            <span>{title}</span>
            <span aria-hidden="true" className="text-primary">
              .
            </span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>

          <div className="mt-7">{children}</div>
        </section>

        {footer ? (
          <div className="mx-auto w-full max-w-lg border-t border-border/60 pt-4 text-start text-sm text-muted-foreground">
            {footer}
          </div>
        ) : (
          <div aria-hidden="true" />
        )}
      </div>
    </main>
  );
}
