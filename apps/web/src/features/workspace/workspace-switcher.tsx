import type { TenantRole, WorkspaceSummaryDto } from '@repix/contracts';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { AddCircleIcon, AltArrowDownIcon, BuildingsIcon, CheckIcon } from '@/components/ui/icons';
import { Spinner } from '@/components/ui/spinner';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { LtrLine } from '@/components/ui/ltr-line';

export interface WorkspaceSwitcherProps {
  activeWorkspace: WorkspaceSummaryDto;
  workspaces: WorkspaceSummaryDto[];
  onSwitchWorkspace: (workspaceId: string) => Promise<unknown>;
}

const ROLE_LABEL_KEYS: Record<TenantRole, MessageKey> = {
  owner: 'roleOwner',
  admin: 'roleAdmin',
  agent: 'roleAgent',
};

export function WorkspaceSwitcher({
  activeWorkspace,
  workspaces,
  onSwitchWorkspace,
}: WorkspaceSwitcherProps) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handlePointerDown(event: MouseEvent): void {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const firstItem = menuRef.current?.querySelector<HTMLElement>('[data-menu-item="true"]');
    firstItem?.focus();
  }, [open]);

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }

    event.preventDefault();
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[data-menu-item="true"]') ?? [],
    );
    if (items.length === 0) {
      return;
    }

    const activeElement = document.activeElement;
    const currentIndex = items.findIndex((item) => item === activeElement);
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex =
      currentIndex === -1 ? 0 : (currentIndex + delta + items.length) % items.length;
    items[nextIndex]?.focus();
  }

  async function selectWorkspace(workspaceId: string): Promise<void> {
    if (workspaceId === activeWorkspace.id) {
      setOpen(false);
      return;
    }

    setErrorMessage(null);
    setSwitchingId(workspaceId);
    try {
      await onSwitchWorkspace(workspaceId);
      haptic('success');
      setOpen(false);
    } catch (error: unknown) {
      haptic('error');
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage(t('genericError'));
      }
    } finally {
      setSwitchingId(null);
    }
  }

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="workspace-switcher-menu"
        aria-label={`${t('switchWorkspaceLabel')}: ${activeWorkspace.name}`}
        onClick={() => {
          haptic('tap');
          setOpen((prev) => !prev);
        }}
        className="repix-press inline-flex h-10 max-w-full min-w-0 items-center gap-2 rounded-sm border border-border bg-card px-2.5 text-start text-sm font-medium text-foreground transition-[background-color,border-color,transform] duration-(--duration-base) hover:border-primary/40 hover:bg-muted"
      >
        <BuildingsIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
        {/* Keeps the name at the start edge while it truncates in its own direction. */}
        <span className="flex min-w-0 sm:max-w-44">
          <span dir="auto" className="truncate">
            {activeWorkspace.name}
          </span>
        </span>
        <AltArrowDownIcon
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform duration-(--duration-base)',
            open && 'rotate-180',
          )}
        />
      </button>

      {open ? (
        <div
          ref={menuRef}
          id="workspace-switcher-menu"
          role="menu"
          tabIndex={-1}
          aria-label={t('switchWorkspaceLabel')}
          onKeyDown={handleMenuKeyDown}
          className="repix-pop absolute start-0 z-20 mt-2 w-72 max-w-[calc(100vw-2.5rem)] rounded-md border border-border bg-popover p-2 text-start text-popover-foreground shadow-md"
        >
          {errorMessage ? (
            <div className="mb-2">
              <Alert variant="error">{errorMessage}</Alert>
            </div>
          ) : null}

          <div className="space-y-1">
            {workspaces.map((ws) => {
              const isActive = ws.id === activeWorkspace.id;
              const isBusy = switchingId === ws.id;
              return (
                <button
                  key={ws.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  data-menu-item="true"
                  disabled={switchingId !== null}
                  onClick={() => {
                    void selectWorkspace(ws.id);
                  }}
                  className={cn(
                    'repix-press flex w-full items-center justify-between gap-2 rounded-xs px-2.5 py-2 text-start text-sm transition-colors duration-(--duration-base) hover:bg-muted disabled:opacity-50',
                    isActive && 'bg-secondary/60 font-medium text-secondary-foreground',
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex">
                      <span dir="auto" className="truncate">
                        {ws.name}
                      </span>
                    </span>
                    <LtrLine className="text-xs text-muted-foreground">{ws.slug}</LtrLine>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground">
                      {t(ROLE_LABEL_KEYS[ws.role])}
                    </span>
                    {isBusy ? <Spinner className="text-primary" /> : null}
                    {isActive && !isBusy ? (
                      <CheckIcon aria-hidden="true" className="size-4 text-primary" />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-2 border-t border-border pt-2">
            <Link
              to="/onboarding/workspace"
              role="menuitem"
              data-menu-item="true"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 rounded-xs px-2.5 py-2 text-start text-sm font-medium text-primary transition-colors duration-(--duration-base) hover:bg-muted"
            >
              <AddCircleIcon aria-hidden="true" className="repix-icon-spin size-4 shrink-0" />
              <span>{t('addWorkspaceAction')}</span>
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
