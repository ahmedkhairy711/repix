import { Globe } from 'lucide-react';
import type { ReactNode } from 'react';
import { RepixLogo } from '@/components/brand/repix-logo';
import { Button } from '@/components/ui/button';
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
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between gap-4">
          <RepixLogo className="h-9" />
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

        <section className="rounded-lg border border-border bg-card p-6 text-start shadow-sm sm:p-8">
          <p className="text-xs font-medium tracking-wide text-primary">{t('brandTagline')}</p>
          <h1 className="mt-1.5 text-xl font-semibold text-secondary-foreground sm:text-2xl">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>

          <div className="mt-6">{children}</div>
        </section>

        {footer ? (
          <div className="mt-5 text-center text-sm text-muted-foreground">{footer}</div>
        ) : null}
      </div>
    </main>
  );
}
