import { AuthErrorCode } from '@repix/contracts';
import type { KnowledgeEntryDto, KnowledgeEntryType } from '@repix/contracts';
import { useState, type FormEvent, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CloseCircleIcon, RestartIcon, TrashBinMinimalisticIcon } from '@/components/ui/icons';
import { Spinner } from '@/components/ui/spinner';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { EntryFields } from './entry-fields';
import { contentFromForm, emptyForm, formFromEntry, latestOf, type EntryForm } from './entry-form';
import { knowledgeApi, type KnowledgeAction } from './knowledge-api';
import { STATE_BADGES, TYPE_META, entryTitle } from './knowledge-labels';

export type EditorTarget =
  { kind: 'new'; type: KnowledgeEntryType } | { kind: 'existing'; entry: KnowledgeEntryDto };

export interface EntryEditorProps {
  workspaceId: string;
  target: EditorTarget;
  canEdit: boolean;
  today: string;
  branches: readonly { id: string; name: string }[];
  /** Shown once at the top, such as "Saved." after the last action. */
  notice: MessageKey | null;
  onClose: () => void;
  onSaved: (entry: KnowledgeEntryDto, notice: MessageKey) => void;
  onReload: () => void;
}

type Busy = 'save' | 'approve' | KnowledgeAction | null;

const ERROR_MESSAGES: Partial<Record<string, MessageKey>> = {
  [AuthErrorCode.KnowledgeLimitReached]: 'knowledgeLimitReached',
  [AuthErrorCode.KnowledgeBranchInvalid]: 'knowledgeBranchInvalid',
  [AuthErrorCode.InsufficientRole]: 'insufficientRoleError',
  [AuthErrorCode.ValidationError]: 'errorFixFields',
};

function initialForm(target: EditorTarget, today: string): EntryForm {
  if (target.kind === 'new') {
    return emptyForm(target.type, today);
  }
  return formFromEntry(latestOf(target.entry));
}

export function EntryEditor({
  workspaceId,
  target,
  canEdit,
  today,
  branches,
  notice,
  onClose,
  onSaved,
  onReload,
}: EntryEditorProps): ReactElement {
  const { locale, t } = useLocale();
  const [form, setForm] = useState<EntryForm>(() => initialForm(target, today));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<MessageKey | null>(null);
  const [conflict, setConflict] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const entry = target.kind === 'existing' ? target.entry : null;
  const type = target.kind === 'new' ? target.type : target.entry.type;
  const archived = entry?.state === 'archived';
  const editable = canEdit && !archived;
  const dateFormat = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  function fail(error: unknown): void {
    haptic('error');
    if (error instanceof ApiClientError) {
      if (error.code === AuthErrorCode.KnowledgeVersionConflict) {
        setConflict(true);
        return;
      }
      if (error.code === AuthErrorCode.ValidationError && error.details) {
        setErrors(error.details);
      }
      setMessage(ERROR_MESSAGES[error.code] ?? 'genericError');
      return;
    }
    setMessage('genericError');
  }

  function begin(next: Busy): ReturnType<typeof contentFromForm> | null {
    setBusy(next);
    setErrors({});
    setMessage(null);
    const content = contentFromForm(form);
    if (!content.ok) {
      setErrors(content.details);
      setMessage('errorFixFields');
      setBusy(null);
      haptic('error');
      return null;
    }
    return content;
  }

  /** Saves edits when there are any; returns the entry to act on next. */
  async function saveIfNeeded(
    existing: KnowledgeEntryDto,
    content: ReturnType<typeof contentFromForm>,
  ): Promise<KnowledgeEntryDto> {
    if (!dirty || !content.ok) {
      return existing;
    }
    return knowledgeApi.update(workspaceId, existing.id, {
      content: content.entry.content,
      expectedVersion: existing.version,
    });
  }

  async function handleSave(approve: boolean): Promise<void> {
    const content = begin(approve ? 'approve' : 'save');
    if (!content?.ok) {
      return;
    }
    try {
      let saved: KnowledgeEntryDto;
      if (!entry) {
        saved = await knowledgeApi.create(workspaceId, { ...content.entry, approve });
      } else {
        saved = await saveIfNeeded(entry, content);
        const canApprove = saved.state === 'draft' || saved.pendingContent !== null;
        if (approve && canApprove) {
          saved = await knowledgeApi.act(workspaceId, saved.id, 'approve', saved.version);
        }
      }
      haptic('success');
      onSaved(saved, approve ? 'knowledgeApproved' : 'knowledgeSaved');
    } catch (error: unknown) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  async function handleAction(action: KnowledgeAction): Promise<void> {
    if (!entry) {
      return;
    }
    setBusy(action);
    setMessage(null);
    try {
      const saved = await knowledgeApi.act(workspaceId, entry.id, action, entry.version);
      haptic(action === 'archive' ? 'warning' : 'success');
      setConfirmArchive(false);
      onSaved(saved, 'knowledgeSaved');
    } catch (error: unknown) {
      setConfirmArchive(false);
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void handleSave(false);
  }

  const title = entry ? entryTitle(entry) : t(TYPE_META[type].addKey);
  const hasPending = entry?.pendingContent !== null && entry?.pendingContent !== undefined;
  const isBusy = busy !== null;

  return (
    <form noValidate onSubmit={onSubmit} className="flex h-full flex-col">
      <header className="flex items-start gap-3 border-b border-border/70 px-5 py-4 sm:px-6">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground">{t(TYPE_META[type].labelKey)}</p>
          <h2
            dir="auto"
            className="mt-0.5 truncate text-lg font-semibold tracking-tight text-foreground"
          >
            {title}
          </h2>
          {entry ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge variant={STATE_BADGES[entry.state].variant}>
                {t(STATE_BADGES[entry.state].key)}
              </Badge>
              {hasPending ? <Badge variant="info">{t('knowledgePendingBadge')}</Badge> : null}
            </div>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-9 shrink-0 px-0"
          aria-label={t('knowledgeCloseEditor')}
          onClick={onClose}
        >
          <CloseCircleIcon aria-hidden="true" className="size-5" />
        </Button>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
        {notice && !message ? <Alert variant="success">{t(notice)}</Alert> : null}
        {conflict ? (
          <Alert variant="error">
            <p>{t('knowledgeConflict')}</p>
            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={onReload}>
              <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
              <span>{t('businessLoadLatest')}</span>
            </Button>
          </Alert>
        ) : null}
        {message ? <Alert variant="error">{t(message)}</Alert> : null}
        {canEdit && entry?.state === 'draft' ? (
          <Alert variant="info">{t('knowledgeDraftNote')}</Alert>
        ) : null}
        {canEdit && hasPending ? <Alert variant="info">{t('knowledgePendingNote')}</Alert> : null}
        {archived ? <Alert variant="info">{t('knowledgeArchivedNote')}</Alert> : null}

        <EntryFields
          form={form}
          errors={errors}
          disabled={!editable || isBusy}
          branches={branches}
          onChange={(next) => {
            setForm(next);
            setDirty(true);
          }}
        />

        {entry ? (
          <div className="space-y-1 border-t border-border/70 pt-4 text-xs text-muted-foreground">
            <p>
              {t('knowledgeCreatedBy').replace(
                '{name}',
                entry.createdByName ?? t('knowledgeSomeone'),
              )}
            </p>
            {entry.approvedAt ? (
              <p>
                {t('knowledgeApprovedBy')
                  .replace('{name}', entry.approvedByName ?? t('knowledgeSomeone'))
                  .replace('{date}', dateFormat.format(new Date(entry.approvedAt)))}
              </p>
            ) : null}
            {canEdit && entry.pendingAt ? (
              <p>
                {t('knowledgePendingBy')
                  .replace('{name}', entry.pendingByName ?? t('knowledgeSomeone'))
                  .replace('{date}', dateFormat.format(new Date(entry.pendingAt)))}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {canEdit ? (
        <footer className="flex flex-wrap items-center gap-2 border-t border-border/70 px-5 py-4 sm:px-6">
          {archived ? (
            <Button type="button" disabled={isBusy} onClick={() => void handleAction('restore')}>
              {busy === 'restore' ? <Spinner /> : null}
              <span>{t('knowledgeRestore')}</span>
            </Button>
          ) : (
            <>
              {!entry || entry.state === 'draft' || hasPending || dirty ? (
                <Button type="button" disabled={isBusy} onClick={() => void handleSave(true)}>
                  {busy === 'approve' ? <Spinner /> : null}
                  <span>
                    {!entry
                      ? t('knowledgeSaveApprove')
                      : entry.state === 'draft'
                        ? t('knowledgeApprove')
                        : t('knowledgeApproveChanges')}
                  </span>
                </Button>
              ) : null}
              <Button
                type="submit"
                variant="outline"
                disabled={isBusy || (entry !== null && !dirty)}
              >
                {busy === 'save' ? <Spinner /> : null}
                <span>
                  {!entry || entry.state === 'draft'
                    ? t('knowledgeSaveDraft')
                    : t('knowledgeSaveChanges')}
                </span>
              </Button>
              {hasPending && !dirty ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isBusy}
                  onClick={() => void handleAction('discard-changes')}
                >
                  {busy === 'discard-changes' ? <Spinner /> : null}
                  <span>{t('knowledgeDiscard')}</span>
                </Button>
              ) : null}
              {entry ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="ms-auto w-10 px-0 text-error"
                  aria-label={t('knowledgeArchive')}
                  title={t('knowledgeArchive')}
                  disabled={isBusy}
                  onClick={() => setConfirmArchive(true)}
                >
                  <TrashBinMinimalisticIcon aria-hidden="true" className="size-4.5" />
                </Button>
              ) : null}
            </>
          )}
        </footer>
      ) : null}

      <ConfirmDialog
        open={confirmArchive}
        title={t('knowledgeArchiveTitle')}
        description={t('knowledgeArchiveDesc')}
        confirmLabel={t('knowledgeArchive')}
        cancelLabel={t('cancelAction')}
        busy={busy === 'archive'}
        onConfirm={() => void handleAction('archive')}
        onCancel={() => setConfirmArchive(false)}
      />
    </form>
  );
}
