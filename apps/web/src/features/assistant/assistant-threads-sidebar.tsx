import type { AssistantThreadSummaryDto } from '@repix/contracts';
import type { ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AddCircleIcon, TrashBinMinimalisticIcon } from '@/components/ui/icons';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';

export interface AssistantThreadsSidebarProps {
  threads: AssistantThreadSummaryDto[];
  loading: boolean;
  activeThreadId: string | null;
  onSelectThread: (threadId: string) => void;
  onNewChat: () => void;
  onDeleteThread: (threadId: string) => void;
}

export function AssistantThreadsSidebar({
  threads,
  loading,
  activeThreadId,
  onSelectThread,
  onNewChat,
  onDeleteThread,
}: AssistantThreadsSidebarProps): ReactElement {
  const { t } = useLocale();

  return (
    <Card className="flex flex-col gap-3 p-3 lg:w-64 lg:shrink-0">
      <div className="flex items-center justify-between gap-2">
        <h2 className="whitespace-nowrap text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t('assistantThreadsHeading')}
        </h2>
        <Button type="button" variant="outline" size="sm" onClick={onNewChat}>
          <AddCircleIcon aria-hidden="true" className="size-3.5" />
          <span>{t('assistantNewChat')}</span>
        </Button>
      </div>

      {loading ? (
        <div aria-hidden="true" className="space-y-2">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="repix-skeleton h-9 w-full rounded-sm" />
          ))}
        </div>
      ) : threads.length === 0 ? (
        <p className="py-4 text-center text-xs text-muted-foreground">
          {t('assistantThreadsEmpty')}
        </p>
      ) : (
        <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto lg:max-h-[26rem]">
          {threads.map((thread) => {
            const active = thread.id === activeThreadId;
            return (
              <li
                key={thread.id}
                className={cn(
                  'group flex items-center gap-1 rounded-sm transition-colors',
                  active ? 'bg-accent text-foreground' : 'hover:bg-muted/70',
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelectThread(thread.id)}
                  className="min-w-0 flex-1 truncate px-2.5 py-2 text-start text-xs font-medium"
                >
                  {thread.title}
                </button>
                <button
                  type="button"
                  aria-label={t('assistantDeleteThread')}
                  title={t('assistantDeleteThread')}
                  onClick={() => onDeleteThread(thread.id)}
                  className="me-1 inline-flex size-7 shrink-0 items-center justify-center rounded-xs text-muted-foreground opacity-70 transition-colors hover:bg-destructive/10 hover:text-destructive hover:opacity-100"
                >
                  <TrashBinMinimalisticIcon aria-hidden="true" className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function AssistantSkeleton(): ReactElement {
  return (
    <div aria-hidden="true" className="mx-auto flex h-full max-w-5xl flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="repix-skeleton h-7 w-52" />
          <div className="repix-skeleton h-4 w-80 max-w-full" />
        </div>
        <div className="repix-skeleton h-9 w-56" />
      </div>
      <div className="flex flex-1 flex-col gap-4 lg:flex-row">
        <Card className="hidden space-y-2 p-3 lg:block lg:w-64 lg:shrink-0">
          <div className="repix-skeleton h-8 w-full" />
          <div className="repix-skeleton h-8 w-5/6" />
          <div className="repix-skeleton h-8 w-4/5" />
        </Card>
        <Card className="flex min-h-[28rem] flex-1 flex-col justify-between p-4">
          <div className="space-y-4">
            <div className="ms-auto repix-skeleton h-10 w-48 rounded-md" />
            <div className="repix-skeleton h-24 w-3/4 rounded-md" />
            <div className="repix-skeleton h-16 w-2/3 rounded-md" />
          </div>
          <div className="flex items-center gap-2 border-t border-border/60 pt-3">
            <div className="repix-skeleton h-11 flex-1" />
            <div className="repix-skeleton h-10 w-24" />
          </div>
        </Card>
      </div>
    </div>
  );
}
