import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
} from 'react';
import { RepixMark } from '@/components/brand/repix-logo';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CountBadge } from '@/components/ui/count-badge';
import {
  CloseCircleIcon,
  DocumentTextIcon,
  GlobalIcon,
  MicrophoneIcon,
  MoonIcon,
  PlaneIcon,
  RestartIcon,
  StarsMinimalisticIcon,
  SunIcon,
} from '@/components/ui/icons';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { Spinner } from '@/components/ui/spinner';
import { ApprovalsTabPanel } from './approvals-tab-panel';
import { ChatMessageBubble } from './chat-message-bubble';
import { COPILOT_EMBED_COPY, selectContextualStarters } from './copilot-embed-types';
import { useCopilotApprovals } from './use-copilot-approvals';
import { useCopilotChat } from './use-copilot-chat';
import { useCopilotTheme } from './use-copilot-theme';
import { useHostBridge } from './use-host-bridge';
import { useSpeechInput } from './use-speech-input';

export function CopilotEmbedPage(): ReactElement {
  const [localeOverride, setLocaleOverride] = useState<'ar' | 'en' | null>(null);
  const [activeTab, setActiveTab] = useState<'chat' | 'approvals'>('chat');
  const [readPageEnabled, setReadPageEnabled] = useState(true);
  const [promptInput, setPromptInput] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const restoreChatRef = useRef<(publicKey: string) => void>(() => undefined);

  const bridge = useHostBridge(
    useCallback((publicKey: string) => {
      restoreChatRef.current(publicKey);
    }, []),
  );

  const theme = useCopilotTheme(bridge.config?.theme, bridge.notifyThemeChanged);
  const locale = localeOverride ?? bridge.config?.locale ?? 'ar';
  const copy = COPILOT_EMBED_COPY[locale];

  const approvalsState = useCopilotApprovals({
    config: bridge.config,
    locale,
    requestHostIdentity: bridge.requestHostIdentity,
    onError: setErrorBanner,
  });

  const chat = useCopilotChat({
    config: bridge.config,
    locale,
    copy,
    pageContext: bridge.pageContext,
    readPageEnabled,
    requestHostIdentity: bridge.requestHostIdentity,
    requestHostLocalFetch: bridge.requestHostLocalFetch,
    requestPageSnapshot: bridge.requestPageSnapshot,
    requestFormFill: bridge.requestFormFill,
    notifyActionCompleted: bridge.notifyActionCompleted,
    refreshApprovals: approvalsState.refreshApprovals,
    onError: setErrorBanner,
  });

  useEffect(() => {
    restoreChatRef.current = chat.restoreForPublicKey;
  }, [chat.restoreForPublicKey]);

  const appendTranscript = useCallback((transcript: string): void => {
    setPromptInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
  }, []);
  const { voiceSupported, listening, toggleVoice } = useSpeechInput(locale, appendTranscript);

  useEffect(() => {
    if (chat.messages.length === 0 && !chat.statusBanner && !chat.streaming) {
      return;
    }
    const el = messagesEndRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chat.messages.length, chat.statusBanner, chat.streaming]);

  const handleToggleLocale = useCallback((): void => {
    setLocaleOverride((prev) => {
      const current = prev ?? bridge.config?.locale ?? 'ar';
      return current === 'ar' ? 'en' : 'ar';
    });
  }, [bridge.config?.locale]);

  const handleCopyMessage = useCallback((messageId: string, text: string): void => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    async function copyText(): Promise<void> {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedMessageId(messageId);
        window.setTimeout(() => {
          setCopiedMessageId((prev) => (prev === messageId ? null : prev));
        }, 1800);
      } catch {
        // Ignore clipboard permission errors in sandboxed iframes
      }
    }
    void copyText();
  }, []);

  const handleSend = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const text = promptInput;
    setPromptInput('');
    await chat.submitPrompt(text);
  };

  const tabOptions = useMemo(
    () => [
      { value: 'chat' as const, label: copy.tabChat },
      {
        value: 'approvals' as const,
        label: `${copy.tabApprovals} (${String(approvalsState.approvals.length)})`,
      },
    ],
    [approvalsState.approvals.length, copy.tabApprovals, copy.tabChat],
  );

  const themeLabel =
    theme.preference === 'auto'
      ? copy.themeAutoLabel
      : theme.isDarkTheme
        ? copy.themeDarkLabel
        : copy.themeLightLabel;
  const ThemeIcon = theme.isDarkTheme ? SunIcon : MoonIcon;

  return (
    <div
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
      className="flex h-dvh flex-col bg-background text-start text-foreground selection:bg-primary/20"
    >
      <header className="flex items-center justify-between gap-2 border-b border-border/80 bg-card/95 px-4 py-3 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative flex size-9 shrink-0 items-center justify-center rounded-sm border border-primary/25 bg-primary/10 shadow-2xs">
            <RepixMark className="h-5" animate={chat.streaming ? 'idle' : 'none'} decorative />
            <span
              aria-hidden="true"
              className="absolute -end-0.5 -bottom-0.5 size-2.5 rounded-full bg-success ring-2 ring-card"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-sm font-semibold tracking-tight text-foreground">
                {copy.title}
              </h1>
            </div>
            <p className="truncate text-[11px] text-muted-foreground">
              {bridge.pageContext?.activeEntity?.label ?? copy.subtitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {approvalsState.approvals.length > 0 ? (
            <CountBadge count={approvalsState.approvals.length} label={copy.tabApprovals} />
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={themeLabel}
            title={themeLabel}
            onClick={theme.cycleTheme}
            className="relative px-2 text-muted-foreground hover:text-foreground"
          >
            <ThemeIcon aria-hidden="true" className="size-4" />
            {theme.preference === 'auto' ? (
              <span
                aria-hidden="true"
                className="ms-0.5 rounded bg-primary/15 px-1 py-0.2 text-[9px] font-bold uppercase leading-none text-primary"
              >
                A
              </span>
            ) : null}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={copy.switchLangLabel}
            title={copy.switchLangLabel}
            onClick={handleToggleLocale}
            className="gap-1 px-2 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <GlobalIcon aria-hidden="true" className="size-3.5" />
            <span>{copy.switchLangShort}</span>
          </Button>
          {chat.messages.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={copy.newChat}
              title={copy.newChat}
              onClick={chat.handleNewChat}
              className="px-2 text-muted-foreground hover:text-foreground"
            >
              <RestartIcon aria-hidden="true" className="size-4" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={copy.close}
            title={copy.close}
            onClick={bridge.closeWidget}
            className="px-2 text-muted-foreground hover:text-foreground"
          >
            <CloseCircleIcon aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </header>

      <div className="border-b border-border/70 bg-card/50 px-4 py-2">
        <SegmentedTabs
          label={copy.title}
          value={activeTab}
          onChange={setActiveTab}
          options={tabOptions}
        />
      </div>

      {!bridge.config ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <Spinner />
          <p className="text-sm text-muted-foreground">{copy.connecting}</p>
        </div>
      ) : activeTab === 'chat' ? (
        <>
          <div className="flex-1 space-y-3.5 overflow-y-auto px-3.5 py-4">
            {chat.messages.length === 0 ? (
              <div className="relative overflow-hidden rounded-lg border border-border bg-card p-5 text-center shadow-2xs">
                <div className="relative mx-auto mb-3 flex size-12 items-center justify-center rounded-md border border-primary/25 bg-primary/10 shadow-2xs">
                  <RepixMark className="h-6" animate="idle" decorative />
                  <StarsMinimalisticIcon
                    aria-hidden="true"
                    className="absolute -end-1 -top-1 size-3.5 text-primary"
                  />
                </div>
                <p className="text-sm font-semibold text-foreground">{copy.emptyTitle}</p>
                <p className="mx-auto mt-1 max-w-[300px] text-xs leading-relaxed text-muted-foreground">
                  {copy.emptyChat}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                  {selectContextualStarters(locale, bridge.pageContext).map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      disabled={chat.streaming}
                      onClick={() => void chat.submitPrompt(starter)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border/90 bg-background/90 px-3 py-1.5 text-xs font-medium text-foreground shadow-2xs transition-all hover:-translate-y-0.5 hover:border-primary/45 hover:bg-primary/10 hover:text-primary disabled:opacity-50"
                    >
                      <StarsMinimalisticIcon aria-hidden="true" className="size-3.5 text-primary" />
                      <span>{starter}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {chat.messages.map((msg) => (
              <ChatMessageBubble
                key={msg.id}
                message={msg}
                locale={locale}
                copy={copy}
                isDarkTheme={theme.isDarkTheme}
                streaming={chat.streaming}
                isCopied={copiedMessageId === msg.id}
                busyExecutionId={chat.busyExecutionId}
                editedParamsByExecution={chat.editedParamsByExecution}
                editingProposalIds={chat.editingProposalIds}
                onNavigate={bridge.navigateHost}
                onSelectClarification={(prompt) => void chat.submitPrompt(prompt)}
                onCopy={handleCopyMessage}
                onUpdateField={chat.updateProposalField}
                onAddOptionalField={chat.addOptionalProposalField}
                onToggleEdit={chat.toggleProposalEdit}
                onCancelProposal={chat.cancelProposal}
                onConfirmProposal={(id, proposal) => void chat.confirmProposal(id, proposal)}
                onApplyFormFill={chat.applyFormFill}
              />
            ))}

            {chat.streaming || chat.statusBanner ? (
              <div className="flex items-center gap-2 ps-9">
                <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-xs">
                  <Spinner />
                  <span>{chat.statusBanner ?? copy.thinking}</span>
                </div>
              </div>
            ) : null}

            {errorBanner ? (
              <Alert variant="error">
                <div className="flex items-start justify-between gap-2">
                  <span>{errorBanner}</span>
                  <button
                    type="button"
                    aria-label={copy.close}
                    onClick={() => setErrorBanner(null)}
                    className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-xs opacity-70 transition-opacity hover:opacity-100"
                  >
                    <CloseCircleIcon aria-hidden="true" className="size-4" />
                  </button>
                </div>
              </Alert>
            ) : null}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={(e) => void handleSend(e)}
            className="space-y-2 border-t border-border bg-card p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <button
                type="button"
                aria-pressed={readPageEnabled}
                onClick={() => setReadPageEnabled((prev) => !prev)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition-colors ${
                  readPageEnabled
                    ? 'border-primary/35 bg-primary/10 text-primary'
                    : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground'
                }`}
              >
                <DocumentTextIcon aria-hidden="true" className="size-3.5" />
                <span>{readPageEnabled ? copy.readPageOn : copy.readPageOff}</span>
              </button>
              <span className="truncate text-[10px] text-muted-foreground">
                {copy.readPagePrivacyHint}
              </span>
            </div>
            <div className="flex items-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 shadow-2xs transition-all focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
              <input
                type="text"
                aria-label={copy.placeholder}
                placeholder={copy.placeholder}
                value={promptInput}
                disabled={chat.streaming}
                onChange={(e) => setPromptInput(e.target.value)}
                className="min-w-0 flex-1 bg-transparent px-1.5 py-1 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-60"
              />
              {voiceSupported ? (
                <button
                  type="button"
                  aria-label={listening ? copy.voiceStop : copy.voiceStart}
                  title={listening ? copy.voiceStop : copy.voiceStart}
                  disabled={chat.streaming}
                  onClick={toggleVoice}
                  className={
                    listening
                      ? 'inline-flex size-8 shrink-0 animate-pulse items-center justify-center rounded-xl bg-destructive/15 text-destructive ring-2 ring-destructive/30 transition-colors'
                      : 'inline-flex size-8 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
                  }
                >
                  <MicrophoneIcon aria-hidden="true" className="size-4" />
                </button>
              ) : null}
              <Button
                type="submit"
                size="sm"
                aria-label={copy.send}
                disabled={chat.streaming || promptInput.trim().length === 0}
                className="shrink-0 rounded-xl px-3.5 shadow-2xs"
              >
                {chat.streaming ? (
                  <Spinner />
                ) : (
                  <PlaneIcon aria-hidden="true" className="size-4 rtl:-scale-x-100" />
                )}
                <span>{copy.send}</span>
              </Button>
            </div>
          </form>
        </>
      ) : (
        <ApprovalsTabPanel
          approvals={approvalsState.approvals}
          loading={approvalsState.loadingApprovals}
          decidingApprovalId={approvalsState.decidingApprovalId}
          reasonByApprovalId={approvalsState.reasonByApprovalId}
          errorBanner={errorBanner}
          locale={locale}
          copy={copy}
          onRefresh={() => {
            if (bridge.config) {
              void approvalsState.refreshApprovals(bridge.config);
            }
          }}
          onReasonChange={approvalsState.setReason}
          onDecide={(id, decision) => void approvalsState.decideApproval(id, decision)}
        />
      )}
    </div>
  );
}
