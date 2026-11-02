import { AuthErrorCode, LEAD_INTEREST_MAX_LENGTH, LEAD_NOTE_MAX_LENGTH } from '@repix/contracts';
import type { LeadActivityDto, LeadDetailDto, LeadStatus } from '@repix/contracts';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CloseCircleIcon, NotesIcon, RestartIcon, UserHandUpIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { leadsApi } from './leads-api';
import { LEAD_STATUS_KEYS, LEAD_STATUS_ORDER } from './lead-status';

type PanelState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'none' }
  | { kind: 'lead'; detail: LeadDetailDto };

function formatActivityTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

function ActivityRow({ activity }: { activity: LeadActivityDto }): ReactElement {
  const { locale, t } = useLocale();
  let summary: string;
  switch (activity.type) {
    case 'created':
      summary = t('leadActivityCreated');
      break;
    case 'status_changed':
      summary = `${t('leadActivityStatusTo')} ${activity.toStatus ? t(LEAD_STATUS_KEYS[activity.toStatus]) : ''}`;
      break;
    case 'interest_changed':
      summary = t('leadActivityInterest');
      break;
    case 'note_added':
      summary = t('leadActivityNote');
      break;
    default: {
      const unreachable: never = activity.type;
      summary = unreachable;
    }
  }
  return (
    <li className="space-y-1 border-b border-border/60 py-3 last:border-b-0">
      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{activity.actorName ?? '-'}</span>
        <span aria-hidden="true"> · </span>
        <time dateTime={activity.createdAt}>{formatActivityTime(activity.createdAt, locale)}</time>
      </p>
      <p className="text-sm text-foreground">{summary}</p>
      {activity.body ? (
        <p dir="auto" className="text-sm break-words whitespace-pre-wrap text-muted-foreground">
          {activity.body}
        </p>
      ) : null}
    </li>
  );
}

export function LeadPanel({
  workspaceId,
  conversationId,
  onClose,
}: {
  workspaceId: string;
  conversationId: string;
  onClose: () => void;
}): ReactElement {
  const { t } = useLocale();
  const formId = useId();
  const reloadRef = useRef<(() => void) | null>(null);
  const [state, setState] = useState<PanelState>({ kind: 'loading' });
  const [interest, setInterest] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const result = await leadsApi.forConversation(
          workspaceId,
          conversationId,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setState(result.lead ? { kind: 'lead', detail: result.lead } : { kind: 'none' });
          setInterest(result.lead?.lead.interest ?? '');
        }
      } catch {
        if (!controller.signal.aborted) {
          setState({ kind: 'error' });
        }
      }
    }
    reloadRef.current = () => {
      void load();
    };
    void load();
    return () => {
      controller.abort();
      reloadRef.current = null;
    };
  }, [workspaceId, conversationId]);

  function applied(detail: LeadDetailDto): void {
    setState({ kind: 'lead', detail });
    setInterest(detail.lead.interest ?? '');
    haptic('success');
  }

  async function run(work: () => Promise<LeadDetailDto>): Promise<boolean> {
    setBusy(true);
    setNotice(null);
    try {
      applied(await work());
      return true;
    } catch (error: unknown) {
      haptic('error');
      const conflict =
        error instanceof ApiClientError && error.code === AuthErrorCode.LeadVersionConflict;
      setNotice(conflict ? 'leadConflict' : 'leadSaveError');
      if (conflict) {
        reloadRef.current?.();
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  function handleCreate(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void run(() =>
      leadsApi.create(workspaceId, conversationId, { interest: interest.trim() || undefined }),
    );
  }

  function changeStatus(lead: LeadDetailDto['lead'], status: LeadStatus): void {
    if (status === lead.status) {
      return;
    }
    void run(() =>
      leadsApi.update(workspaceId, lead.id, { status, expectedVersion: lead.version }),
    );
  }

  function saveInterest(lead: LeadDetailDto['lead']): void {
    void run(() =>
      leadsApi.update(workspaceId, lead.id, {
        interest: interest.trim() || null,
        expectedVersion: lead.version,
      }),
    );
  }

  async function addNote(leadId: string): Promise<void> {
    const body = note.trim();
    if (!body) {
      return;
    }
    if (await run(() => leadsApi.addNote(workspaceId, leadId, { body }))) {
      setNote('');
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-border/70 p-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <UserHandUpIcon aria-hidden="true" className="size-5 text-primary" />
          <span>{t('leadPanelTitle')}</span>
        </h2>
        <button
          type="button"
          aria-label={t('leadClosePanel')}
          onClick={onClose}
          className="repix-press inline-flex size-10 items-center justify-center rounded-sm text-muted-foreground transition-colors duration-(--duration-base) hover:bg-muted hover:text-foreground"
        >
          <CloseCircleIcon aria-hidden="true" className="size-5" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {notice ? (
          <Alert variant={notice === 'leadConflict' ? 'info' : 'error'}>{t(notice)}</Alert>
        ) : null}

        {state.kind === 'loading' ? (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        ) : null}

        {state.kind === 'error' ? (
          <div className="space-y-3">
            <Alert variant="error">{t('leadLoadError')}</Alert>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setState({ kind: 'loading' });
                reloadRef.current?.();
              }}
            >
              <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
              <span>{t('retryAction')}</span>
            </Button>
          </div>
        ) : null}

        {state.kind === 'none' ? (
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">{t('leadCreateTitle')}</p>
              <p className="text-sm text-muted-foreground">{t('leadCreateDesc')}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${formId}-interest`}>{t('leadInterestLabel')}</Label>
              <Input
                id={`${formId}-interest`}
                value={interest}
                maxLength={LEAD_INTEREST_MAX_LENGTH}
                placeholder={t('leadInterestPlaceholder')}
                onChange={(event) => setInterest(event.target.value)}
                disabled={busy}
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? <Spinner /> : <UserHandUpIcon aria-hidden="true" className="size-4" />}
              <span>{t('leadCreateButton')}</span>
            </Button>
          </form>
        ) : null}

        {state.kind === 'lead' ? (
          <>
            <div className="space-y-1.5">
              <Label htmlFor={`${formId}-status`}>{t('leadStatusLabel')}</Label>
              <Listbox
                id={`${formId}-status`}
                value={state.detail.lead.status}
                disabled={busy}
                options={LEAD_STATUS_ORDER.map((status) => ({
                  value: status,
                  label: t(LEAD_STATUS_KEYS[status]),
                }))}
                onChange={(status) => changeStatus(state.detail.lead, status)}
              />
            </div>

            <form
              className="space-y-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                saveInterest(state.detail.lead);
              }}
            >
              <Label htmlFor={`${formId}-interest`}>{t('leadInterestLabel')}</Label>
              <div className="flex gap-2">
                <Input
                  id={`${formId}-interest`}
                  value={interest}
                  maxLength={LEAD_INTEREST_MAX_LENGTH}
                  placeholder={t('leadInterestPlaceholder')}
                  onChange={(event) => setInterest(event.target.value)}
                  disabled={busy}
                  dir={interest ? 'auto' : undefined}
                />
                {interest.trim() !== (state.detail.lead.interest ?? '') ? (
                  <Button type="submit" variant="outline" disabled={busy} className="shrink-0">
                    {t('leadSaveInterest')}
                  </Button>
                ) : null}
              </div>
            </form>

            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                void addNote(state.detail.lead.id);
              }}
            >
              <Label htmlFor={`${formId}-note`}>{t('leadNoteLabel')}</Label>
              <Textarea
                id={`${formId}-note`}
                rows={3}
                value={note}
                maxLength={LEAD_NOTE_MAX_LENGTH}
                placeholder={t('leadNotePlaceholder')}
                dir={note ? 'auto' : undefined}
                disabled={busy}
                onChange={(event) => setNote(event.target.value)}
                className="resize-none"
              />
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={busy || note.trim().length === 0}
              >
                <NotesIcon aria-hidden="true" className="size-4" />
                <span>{t('leadAddNote')}</span>
              </Button>
            </form>

            <section className="space-y-1">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {t('leadHistoryTitle')}
              </h3>
              <ol>
                {state.detail.activities.map((activity) => (
                  <ActivityRow key={activity.id} activity={activity} />
                ))}
              </ol>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
