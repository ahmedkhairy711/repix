import type { ReactElement } from 'react';
import { RepixMark } from '@/components/brand/repix-logo';
import { Button } from '@/components/ui/button';
import { CountBadge } from '@/components/ui/count-badge';
import {
  CloseCircleIcon,
  GlobalIcon,
  MoonIcon,
  RestartIcon,
  ShieldUserIcon,
  SunIcon,
} from '@/components/ui/icons';
import { SegmentedTabs, type SegmentedTabOption } from '@/components/ui/segmented-tabs';
import type { CopilotEmbedCopy } from './copilot-embed-types';
import type { WidgetSimulatedRole } from './use-repix-session-actor';

interface CopilotEmbedHeaderProps {
  copy: CopilotEmbedCopy;
  locale: 'ar' | 'en';
  subtitle: string;
  streaming: boolean;
  hasMessages: boolean;
  approvalsCount: number;
  activeTab: 'chat' | 'approvals';
  tabOptions: SegmentedTabOption<'chat' | 'approvals'>[];
  themePreference: 'auto' | 'light' | 'dark';
  isDarkTheme: boolean;
  activeActorName: string | null;
  activeActorRole: WidgetSimulatedRole;
  onChangeTab: (tab: 'chat' | 'approvals') => void;
  onCycleTheme: () => void;
  onToggleLocale: () => void;
  onNewChat: () => void;
  onClose: () => void;
  onCycleRole: () => void;
}

export function CopilotEmbedHeader({
  copy,
  locale,
  subtitle,
  streaming,
  hasMessages,
  approvalsCount,
  activeTab,
  tabOptions,
  themePreference,
  isDarkTheme,
  activeActorName,
  activeActorRole,
  onChangeTab,
  onCycleTheme,
  onToggleLocale,
  onNewChat,
  onClose,
  onCycleRole,
}: CopilotEmbedHeaderProps): ReactElement {
  const themeLabel =
    themePreference === 'auto'
      ? copy.themeAutoLabel
      : isDarkTheme
        ? copy.themeDarkLabel
        : copy.themeLightLabel;
  const ThemeIcon = isDarkTheme ? SunIcon : MoonIcon;

  return (
    <>
      <header className="flex items-center justify-between gap-2 border-b border-border/80 bg-card/95 px-4 py-3 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative flex size-9 shrink-0 items-center justify-center rounded-sm border border-primary/25 bg-primary/10 shadow-2xs">
            <RepixMark className="h-5" animate={streaming ? 'idle' : 'none'} decorative />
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
            <p className="truncate text-[11px] text-muted-foreground">{subtitle}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {approvalsCount > 0 ? (
            <CountBadge count={approvalsCount} label={copy.tabApprovals} />
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={themeLabel}
            title={themeLabel}
            onClick={onCycleTheme}
            className="relative px-2 text-muted-foreground hover:text-foreground"
          >
            <ThemeIcon aria-hidden="true" className="size-4" />
            {themePreference === 'auto' ? (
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
            onClick={onToggleLocale}
            className="gap-1 px-2 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <GlobalIcon aria-hidden="true" className="size-3.5" />
            <span>{copy.switchLangShort}</span>
          </Button>
          {hasMessages ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={copy.newChat}
              title={copy.newChat}
              onClick={onNewChat}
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
            onClick={onClose}
            className="px-2 text-muted-foreground hover:text-foreground"
          >
            <CloseCircleIcon aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </header>

      <div className="space-y-1.5 border-b border-border/70 bg-card/50 px-4 py-2">
        <SegmentedTabs
          label={copy.title}
          value={activeTab}
          onChange={onChangeTab}
          options={tabOptions}
        />
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="truncate text-muted-foreground">
            {activeActorName
              ? activeActorName
              : locale === 'ar'
                ? 'وضع تجربة الصلاحيات:'
                : 'Role simulator:'}
          </span>
          <button
            type="button"
            onClick={onCycleRole}
            title={
              locale === 'ar'
                ? 'اضغط لتبديل الصلاحية وتجربة الفرق بين المالك والمدير والموظف'
                : 'Click to switch role and test Owner vs Admin vs Agent permissions'
            }
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 font-medium text-primary transition-colors hover:bg-primary/20"
          >
            <ShieldUserIcon aria-hidden="true" className="size-3" />
            <span>
              {activeActorRole === 'owner'
                ? locale === 'ar'
                  ? 'الصلاحية: مالك (Owner) ↻'
                  : 'Role: Owner ↻'
                : activeActorRole === 'admin'
                  ? locale === 'ar'
                    ? 'الصلاحية: مدير (Admin) ↻'
                    : 'Role: Admin ↻'
                  : locale === 'ar'
                    ? 'الصلاحية: موظف (Agent) ↻'
                    : 'Role: Agent ↻'}
            </span>
          </button>
        </div>
      </div>
    </>
  );
}
