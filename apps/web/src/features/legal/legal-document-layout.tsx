import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { RepixLogo } from '@/components/brand/repix-logo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ThemeToggleButton } from '@/components/ui/theme-toggle';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { LegalDocumentContent } from './legal-content';

interface LegalDocumentLayoutProps {
  document: LegalDocumentContent;
  alternateLink: { to: string; label: string };
}

export function LegalDocumentLayout({
  document,
  alternateLink,
}: LegalDocumentLayoutProps): ReactElement {
  const { toggleLocale, t } = useLocale();

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-6 py-4">
          <Link to="/login" aria-label="Repix">
            <RepixLogo className="h-7" />
          </Link>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={toggleLocale}>
              {t('switchLanguage')}
            </Button>
            <ThemeToggleButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        <Card className="space-y-6 p-6 sm:p-8">
          <div className="space-y-2 border-b border-border pb-5">
            <p className="text-xs font-medium text-muted-foreground">{document.updatedLabel}</p>
            <h1 className="text-2xl font-semibold tracking-tight">{document.title}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">{document.summary}</p>
          </div>

          <div className="space-y-6">
            {document.sections.map((section) => (
              <section key={section.heading} className="space-y-2">
                <h2 className="text-base font-semibold text-foreground">{section.heading}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph} className="text-sm leading-relaxed text-muted-foreground">
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-sm">
            <Link to="/login" className="font-medium text-primary hover:underline">
              {t('backToLoginLink')}
            </Link>
            <Link to={alternateLink.to} className="text-muted-foreground hover:text-foreground">
              {alternateLink.label}
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}
