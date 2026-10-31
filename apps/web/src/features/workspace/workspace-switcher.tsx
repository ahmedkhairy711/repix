import type { TenantRole, WorkspaceSummaryDto } from '@repix/contracts';
import { Building2, Check, ChevronDown, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { ApiClientError } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';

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
      setOpen(false);
    } catch (error: unknown) {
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
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="workspace-switcher-menu"
        aria-label={`${t('switchWorkspaceLabel')}: ${activeWorkspace.name}`}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-10 items-center gap-2.5 rounded-sm border border-border bg-card px-3 text-start text-sm font-medium text-foreground transition-colors hover:bg-muted"
      >
        <Building2 aria-hidden="true" className="size-4 shrink-0 text-primary" />
        <span className="max-w-44 truncate">{activeWorkspace.name}</span>
        <span className="rounded-pill bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
          {t(ROLE_LABEL_KEYS[activeWorkspace.role])}
        </span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>

      {open ? (
        <div
          ref={menuRef}
          id="workspace-switcher-menu"
          role="menu"
          tabIndex={-1}
          aria-label={t('switchWorkspaceLabel')}
          onKeyDown={handleMenuKeyDown}
          className="absolute start-0 z-20 mt-2 w-72 rounded-md border border-border bg-popover p-2 text-start text-popover-foreground shadow-md"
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
                    'flex w-full items-center justify-between gap-2 rounded-xs px-2.5 py-2 text-start text-sm transition-colors hover:bg-muted disabled:opacity-50',
                    isActive && 'bg-secondary/60 font-medium text-secondary-foreground',
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{ws.name}</span>
                    <span className="block truncate text-xs text-muted-foreground" dir="ltr">
                      {ws.slug}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="rounded-pill bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                      {t(ROLE_LABEL_KEYS[ws.role])}
                    </span>
                    {isActive && !isBusy ? (
                      <Check aria-hidden="true" className="size-4 text-primary" />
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
              className="flex w-full items-center gap-2 rounded-xs px-2.5 py-2 text-start text-sm font-medium text-primary hover:bg-muted"
            >
              <Plus aria-hidden="true" className="size-4 shrink-0" />
              <span>{t('addWorkspaceAction')}</span>
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
