import { TenantRole } from '@repix/contracts';
import { useState, type FormEvent, type ReactElement } from 'react';
import { Link } from 'react-router';
import { RepixMark } from '@/components/brand/repix-logo';
import { AiStepProgressStack } from '@/components/ui/ai-step-progress-stack';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { BoltIcon, PlaneIcon, RestartIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { ThinkingOrb } from '@/components/ui/thinking-orb';
import { useAuth } from '@/features/auth/auth-provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import { AssistantMessageBubble } from './assistant-message-bubble';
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
                  <div className="relative flex size-16 items-center justify-center">
                    <ThinkingOrb state="breathing" size={64} className="absolute inset-0" />
                    <RepixMark className="relative h-7" animate="idle" decorative />
                  </div>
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
                portal.messages.map((msg, idx) => {
                  const prevUserText =
                    idx > 0
                      ? portal.messages
                          .slice(0, idx)
                          .toReversed()
                          .find((m) => m.role === 'user')?.text
                      : undefined;

                  return (
                    <AssistantMessageBubble
                      key={msg.id}
                      message={msg}
                      canSend={portal.canSend}
                      canManage={canManage}
                      workspaceId={workspace?.id ?? null}
                      confirmingId={portal.confirmingId}
                      onSendPrompt={(nextText) => void portal.sendPromptText(nextText)}
                      onConfirmProposal={(proposal) => void portal.confirmProposal(proposal)}
                      onSeedNotice={setSeedNotice}
                      onRetry={
                        prevUserText ? () => void portal.sendPromptText(prevUserText) : undefined
                      }
                    />
                  );
                })
              )}

              {portal.running ? (
                <div className="max-w-md ps-9">
                  <AiStepProgressStack statusBanner={portal.statusBanner} locale={locale} />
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
