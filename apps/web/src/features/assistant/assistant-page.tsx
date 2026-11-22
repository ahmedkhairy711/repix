import { TenantRole } from '@repix/contracts';
import { useState, type FormEvent, type ReactElement } from 'react';
import { Link } from 'react-router';
import { RepixMark } from '@/components/brand/repix-logo';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FlipFadeText } from '@/components/ui/flip-fade-text';
import {
  ArrowRightIcon,
  BoltIcon,
  CheckCircleIcon,
  NotebookBookmarkIcon,
  PlaneIcon,
  RestartIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/features/auth/auth-provider';
import {
  formatHumanDisplayValue,
  localizeFieldLabel,
} from '@/features/copilot-embed/copilot-field-format';
import { CopilotMarkdown } from '@/features/copilot-embed/copilot-markdown';
import { SeedSampleButton } from '@/features/knowledge/seed-sample-button';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import { AssistantSkeleton, AssistantThreadsSidebar } from './assistant-threads-sidebar';
import { WORKSPACE_KNOWLEDGE_SYSTEM_ID, useAssistantPortal } from './use-assistant-portal';

export function AssistantPage(): ReactElement {
  const { session } = useAuth();
  const { locale, t } = useLocale();
  const workspace = session?.activeWorkspace ?? null;
  const canManage = workspace?.role === TenantRole.Owner || workspace?.role === TenantRole.Admin;
  const [prompt, setPrompt] = useState('');
  const [seedNotice, setSeedNotice] = useState<string | null>(null);

  const portal = useAssistantPortal(workspace?.id ?? null);

  const handleSend = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const text = prompt;
    setPrompt('');
    setSeedNotice(null);
    await portal.sendPromptText(text);
  };

  if (portal.loading) {
    return <AssistantSkeleton />;
  }

  const selectorOptions = [
    { value: WORKSPACE_KNOWLEDGE_SYSTEM_ID, label: t('assistantKnowledgeModeLabel') },
    ...portal.systems.map((sys) => ({ value: sys.id, label: sys.name })),
  ];
  const knowledgeSuggestions = [
    t('assistantPromptSuggestion1'),
    t('assistantPromptSuggestion2'),
    t('assistantPromptSuggestion3'),
  ];

  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col gap-4 p-4 text-start sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-foreground">
            <RepixMark className="h-6 shrink-0" decorative />
            <span>{t('assistantTitle')}</span>
            {portal.isKnowledgeMode ? (
              <Badge variant="outline">{t('assistantKnowledgeModeBadge')}</Badge>
            ) : null}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('assistantSubtitle')}</p>
        </div>

        <div className="flex items-center gap-2">
          <Listbox
            size="sm"
            align="end"
            title={t('assistantSelectSystem')}
            value={portal.selectedSystemId}
            className="w-60"
            options={selectorOptions}
            onChange={portal.setSelectedSystemId}
          />
          {!portal.isKnowledgeMode && portal.messages.length > 0 ? (
            <Button type="button" variant="outline" size="sm" onClick={portal.resetChat}>
              <RestartIcon aria-hidden="true" className="size-4" />
              <span>{t('assistantNewChat')}</span>
            </Button>
          ) : null}
        </div>
      </header>

      {portal.loadError ? <Alert variant="error">{t('assistantLoadError')}</Alert> : null}
      {seedNotice ? <Alert variant="success">{seedNotice}</Alert> : null}
      {portal.errorMsg ? (
        <Alert variant="error">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{portal.errorMsg}</span>
            {portal.needsAiConfig ? (
              <Link
                to="/app/settings/ai"
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                {t('assistantConfigureAiLink')}
              </Link>
            ) : null}
          </div>
        </Alert>
      ) : null}

      {!portal.isKnowledgeMode &&
      (portal.bootstrapping || (!portal.portalSession && !portal.errorMsg)) ? (
        <div className="flex min-h-48 items-center justify-center gap-3">
          <Spinner />
          <span className="text-sm text-muted-foreground">{t('assistantConnecting')}</span>
        </div>
      ) : !portal.isKnowledgeMode && portal.portalSession && !portal.portalSession.portalReady ? (
        <Card className="space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Badge variant="outline">{portal.portalSession.executionMode}</Badge>
            <span className="text-sm font-semibold text-foreground">
              {portal.portalSession.systemName}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t('assistantBrowserProxyNote')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link to="/app/copilot" className={buttonVariants({ variant: 'primary', size: 'sm' })}>
              <BoltIcon aria-hidden="true" className="size-4" />
              <span>{t('assistantOpenStudioButton')}</span>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="flex flex-1 flex-col gap-4 lg:flex-row">
          {portal.isKnowledgeMode ? (
            <AssistantThreadsSidebar
              threads={portal.threads}
              loading={portal.threadsLoading}
              activeThreadId={portal.activeThreadId}
              onSelectThread={(threadId) => void portal.selectThread(threadId)}
              onNewChat={portal.resetChat}
              onDeleteThread={(threadId) => void portal.deleteThread(threadId)}
            />
          ) : null}

          <Card className="flex min-h-[28rem] flex-1 flex-col overflow-hidden">
            {!portal.isKnowledgeMode && portal.portalSession?.requiresUserToken ? (
              <div className="border-b border-border/70 bg-muted/30 p-3">
                <label
                  htmlFor="portal-user-token"
                  className="mb-1 block text-xs font-medium text-foreground"
                >
                  {t('assistantUserTokenLabel')}
                </label>
                <Input
                  id="portal-user-token"
                  type="password"
                  dir="ltr"
                  value={portal.userTokenInput}
                  onChange={(e) => portal.setUserTokenInput(e.target.value)}
                  placeholder={t('assistantUserTokenPlaceholder')}
                />
              </div>
            ) : null}

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {portal.messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-4 py-8 text-center">
                  <RepixMark className="h-10" animate="idle" decorative />
                  <p className="max-w-md text-sm text-muted-foreground">
                    {portal.isKnowledgeMode
                      ? t('assistantKnowledgeEmptyHint')
                      : t('assistantEmptyHint')}
                  </p>
                  {portal.isKnowledgeMode ? (
                    <>
                      <div className="flex max-w-lg flex-wrap justify-center gap-2">
                        {knowledgeSuggestions.map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            disabled={!portal.canSend}
                            onClick={() => void portal.sendPromptText(suggestion)}
                            className="inline-flex items-center rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-accent disabled:opacity-50"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                      {portal.systems.length === 0 ? (
                        <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
                          <span>{t('assistantConnectCrmHint')}</span>
                          <Link
                            to="/app/copilot"
                            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                          >
                            <BoltIcon aria-hidden="true" className="size-3.5" />
                            <span>{t('navCopilotStudio')}</span>
                          </Link>
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </div>
              ) : (
                portal.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      'flex flex-col gap-1.5',
                      msg.role === 'user' ? 'items-end' : 'items-start',
                    )}
                  >
                    <div
                      className={cn(
                        'max-w-[85%] rounded-md px-3.5 py-2.5 text-sm',
                        msg.role === 'user'
                          ? 'bg-primary text-primary-foreground'
                          : 'border border-border/70 bg-muted/40 text-foreground',
                      )}
                    >
                      {msg.role === 'user' ? (
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      ) : (
                        <CopilotMarkdown content={msg.text} locale={locale} />
                      )}

                      {msg.instantSolver || (msg.citations && msg.citations.length > 0) ? (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2">
                          {msg.instantSolver ? (
                            <span className="inline-flex items-center gap-1 rounded-pill border border-success/30 bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success">
                              <BoltIcon aria-hidden="true" className="size-3" />
                              <span>{t('assistantInstantSolverBadge')}</span>
                            </span>
                          ) : null}
                          {msg.citations && msg.citations.length > 0 ? (
                            <>
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                                <NotebookBookmarkIcon aria-hidden="true" className="size-3" />
                                <span>{t('assistantKnowledgeCitationsLabel')}</span>
                              </span>
                              {msg.citations.map((citation) => (
                                <Link
                                  key={citation.id}
                                  to={
                                    citation.type === 'profile'
                                      ? '/app/settings/business'
                                      : '/app/knowledge'
                                  }
                                  className="inline-flex items-center rounded-pill border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                                >
                                  {citation.title}
                                </Link>
                              ))}
                            </>
                          ) : null}
                        </div>
                      ) : null}

                      {msg.actions && msg.actions.length > 0 ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
                          {msg.actions.map((action) => (
                            <Link
                              key={`${action.to}:${action.label}`}
                              to={action.to}
                              className={buttonVariants({
                                variant: action.variant === 'primary' ? 'primary' : 'outline',
                                size: 'sm',
                              })}
                            >
                              <span>{action.label}</span>
                              <ArrowRightIcon
                                aria-hidden="true"
                                className="size-3.5 shrink-0 rtl:-scale-x-100"
                              />
                            </Link>
                          ))}
                          {msg.grounded === false && canManage && workspace ? (
                            <SeedSampleButton
                              workspaceId={workspace.id}
                              label={t('seedSampleAssistantButton')}
                              variant="outline"
                              onSeeded={(count, skipped) => {
                                setSeedNotice(
                                  skipped
                                    ? t('seedSampleAlreadyReady')
                                    : t('seedSampleSuccess').replace('{count}', String(count)),
                                );
                              }}
                              onError={(err) => setSeedNotice(err)}
                            />
                          ) : null}
                        </div>
                      ) : null}

                      {msg.clarificationOptions && msg.clarificationOptions.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {msg.clarificationOptions.map((opt) => (
                            <button
                              key={`${opt.label}:${opt.prompt}`}
                              type="button"
                              disabled={!portal.canSend}
                              onClick={() => void portal.sendPromptText(opt.prompt)}
                              className="inline-flex items-center rounded-full border border-primary/35 bg-primary/10 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-primary/20 disabled:opacity-50"
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {msg.proposal ? (
                        <div className="mt-3 space-y-2 rounded-sm border border-border bg-background p-3">
                          <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                            {Object.entries(msg.proposal.previewParams).map(([key, val]) => (
                              <div key={key} className="min-w-0">
                                <dt className="text-[11px] text-muted-foreground">
                                  {localizeFieldLabel(key, null, locale)}
                                </dt>
                                <dd className="truncate font-medium text-foreground">
                                  {formatHumanDisplayValue(val, locale)}
                                </dd>
                              </div>
                            ))}
                          </dl>
                          <Button
                            type="button"
                            size="sm"
                            disabled={portal.confirmingId === msg.proposal.executionId}
                            onClick={() => {
                              if (msg.proposal) {
                                void portal.confirmProposal(msg.proposal);
                              }
                            }}
                          >
                            {portal.confirmingId === msg.proposal.executionId ? <Spinner /> : null}
                            <span>{t('assistantConfirmAction')}</span>
                          </Button>
                        </div>
                      ) : null}

                      {msg.statusBadge === 'completed' ? (
                        <div className="mt-2 inline-flex items-center gap-1 text-xs text-primary">
                          <CheckCircleIcon aria-hidden="true" className="size-3.5" />
                          <span>{t('assistantActionCompleted')}</span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))
              )}

              {portal.running ? (
                <div className="flex items-start">
                  <div className="inline-flex items-center gap-2.5 rounded-md border border-primary/25 bg-accent/60 px-3.5 py-2.5 text-xs">
                    <span className="relative flex size-2 shrink-0 items-center justify-center">
                      <span className="repix-pulse-ring absolute inset-0 rounded-full bg-primary/60" />
                      <span className="size-1.5 rounded-full bg-primary" />
                    </span>
                    <FlipFadeText
                      words={[
                        t('motionThinkingWord1'),
                        t('motionThinkingWord2'),
                        t('motionThinkingWord3'),
                      ]}
                      intervalMs={1900}
                      textClassName="text-xs font-semibold tracking-wide text-primary"
                    />
                  </div>
                </div>
              ) : null}
            </div>

            <form
              onSubmit={(e) => void handleSend(e)}
              className="flex items-center gap-2 border-t border-border/70 p-3"
            >
              <Input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={t('assistantInputPlaceholder')}
                disabled={!portal.canSend}
                className="flex-1"
              />
              <Button type="submit" disabled={!portal.canSend || prompt.trim().length === 0}>
                {portal.running ? (
                  <Spinner />
                ) : (
                  <PlaneIcon aria-hidden="true" className="size-4 rtl:-scale-x-100" />
                )}
                <span>{t('inboxSendButton')}</span>
              </Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
