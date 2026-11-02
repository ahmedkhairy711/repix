import { AuthErrorCode, KNOWLEDGE_QUESTION_MAX_LENGTH } from '@repix/contracts';
import type { BusinessProfileDto, KnowledgeEntryDto, KnowledgePreviewDto } from '@repix/contracts';
import { useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { MagnifierIcon, StarsMinimalisticIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { ApiClientError } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { entrySummary } from './entry-summary';
import { highlightParts } from './highlight';
import { knowledgeApi } from './knowledge-api';
import { CLOSURE_STATUS_BADGES, TYPE_META, entryTitle } from './knowledge-labels';

function Highlighted({ text, terms }: { text: string; terms: readonly string[] }): ReactElement {
  return (
    <>
      {highlightParts(text, terms).map((part) =>
        part.match ? (
          // Marked words keep their text; the mark is a visual aid only.
          <mark key={part.start} className="rounded-2xs bg-primary/15 px-0.5 text-foreground">
            {part.text}
          </mark>
        ) : (
          <span key={part.start}>{part.text}</span>
        ),
      )}
    </>
  );
}

function ResultRow({
  entry,
  terms,
  onOpen,
}: {
  entry: KnowledgeEntryDto;
  terms: readonly string[];
  onOpen: (entry: KnowledgeEntryDto) => void;
}): ReactElement {
  const { locale, t } = useLocale();
  const Icon = TYPE_META[entry.type].icon;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(entry)}
        className="repix-press flex w-full items-start gap-3 rounded-sm px-2 py-2.5 text-start transition-colors duration-(--duration-base) hover:bg-muted"
      >
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xs bg-muted text-muted-foreground">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted-foreground">
            {t(TYPE_META[entry.type].labelKey)}
          </span>
          <span dir="auto" className="block text-sm font-medium text-foreground">
            <Highlighted text={entryTitle(entry)} terms={terms} />
          </span>
          <span dir="auto" className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">
            <Highlighted text={entrySummary(entry, t, locale)} terms={terms} />
          </span>
        </span>
        {entry.closureStatus ? (
          <Badge variant={CLOSURE_STATUS_BADGES[entry.closureStatus].variant} className="shrink-0">
            {t(CLOSURE_STATUS_BADGES[entry.closureStatus].key)}
          </Badge>
        ) : null}
      </button>
    </li>
  );
}

export interface QuestionPreviewProps {
  workspaceId: string;
  onOpen: (entry: KnowledgeEntryDto) => void;
}

/** "Test a question": shows which approved knowledge a customer question would find (US4). */
export function QuestionPreview({ workspaceId, onOpen }: QuestionPreviewProps): ReactElement {
  const { locale, t } = useLocale();
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<KnowledgePreviewDto | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [profile, setProfile] = useState<BusinessProfileDto | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const data = await knowledgeApi.profile(workspaceId, controller.signal);
        if (!controller.signal.aborted) {
          setProfile(data);
        }
      } catch {
        // The profile card is a convenience; the preview works without it.
      }
    }
    void load();
    return () => controller.abort();
  }, [workspaceId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!/[\p{L}\p{N}]/u.test(question)) {
      setError('knowledgePreviewEmptyQuestion');
      setResult(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setResult(await knowledgeApi.preview(workspaceId, question));
    } catch (failure: unknown) {
      setResult(null);
      setError(
        failure instanceof ApiClientError && failure.code === AuthErrorCode.ValidationError
          ? 'knowledgePreviewEmptyQuestion'
          : 'knowledgePreviewError',
      );
    } finally {
      setBusy(false);
    }
  }

  const location = [profile?.governorateCity, profile?.streetAddress]
    .filter(Boolean)
    .join(locale === 'ar' ? '، ' : ', ');

  return (
    <Card className="space-y-4">
      <div>
        <CardTitle className="flex items-center gap-2">
          <StarsMinimalisticIcon aria-hidden="true" className="size-4.5 text-primary" />
          {t('knowledgePreviewTitle')}
        </CardTitle>
        <CardDescription>{t('knowledgePreviewDesc')}</CardDescription>
      </div>

      <form
        noValidate
        className="flex gap-2"
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
      >
        <label htmlFor="knowledge-preview-question" className="sr-only">
          {t('knowledgePreviewLabel')}
        </label>
        <Input
          id="knowledge-preview-question"
          dir="auto"
          value={question}
          maxLength={KNOWLEDGE_QUESTION_MAX_LENGTH}
          placeholder={t('knowledgePreviewPlaceholder')}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <Button type="submit" disabled={busy} className="shrink-0">
          {busy ? <Spinner /> : <MagnifierIcon aria-hidden="true" className="size-4" />}
          <span>{t('knowledgePreviewButton')}</span>
        </Button>
      </form>

      <div aria-live="polite" className="space-y-4">
        {error ? <Alert variant="error">{t(error)}</Alert> : null}

        {result ? (
          <section aria-labelledby="knowledge-preview-matches" className="space-y-1">
            <h3 id="knowledge-preview-matches" className="text-sm font-semibold text-foreground">
              {t('knowledgePreviewMatches')}
            </h3>
            {result.matches.length === 0 ? (
              <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                {t('knowledgePreviewNoMatch')}
              </p>
            ) : (
              <ul className="-mx-2">
                {result.matches.map((match) => (
                  <ResultRow
                    key={match.entry.id}
                    entry={match.entry}
                    terms={match.matchedTerms}
                    onOpen={onOpen}
                  />
                ))}
              </ul>
            )}
          </section>
        ) : null}

        <section
          aria-labelledby="knowledge-preview-always"
          className="space-y-2 border-t border-border/70 pt-4"
        >
          <div>
            <h3 id="knowledge-preview-always" className="text-sm font-semibold text-foreground">
              {t('knowledgePreviewAlways')}
            </h3>
            <p className="text-xs text-muted-foreground">{t('knowledgePreviewAlwaysDesc')}</p>
          </div>
          {profile ? (
            <Link
              to="/app/settings/business"
              className="repix-press block rounded-sm border border-border/70 px-3 py-2.5 text-sm transition-colors duration-(--duration-base) hover:bg-muted"
            >
              <span className="block text-xs text-muted-foreground">
                {t('knowledgePreviewProfile')}
              </span>
              <span dir="auto" className="block font-medium text-foreground">
                {profile.displayName}
              </span>
              {location ? (
                <span dir="auto" className="block text-muted-foreground">
                  {location}
                </span>
              ) : null}
            </Link>
          ) : null}
          {result ? (
            result.closures.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t('knowledgePreviewNoClosures')}</p>
            ) : (
              <ul className="-mx-2">
                {result.closures.map((entry) => (
                  <ResultRow key={entry.id} entry={entry} terms={[]} onOpen={onOpen} />
                ))}
              </ul>
            )
          ) : null}
        </section>
      </div>
    </Card>
  );
}
