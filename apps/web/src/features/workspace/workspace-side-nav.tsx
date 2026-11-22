import type { TenantRole } from '@repix/contracts';
import { useId, useState, type ReactElement } from 'react';
import { Link, NavLink } from 'react-router';
import { RepixLogo } from '@/components/brand/repix-logo';
import { UserAvatar } from '@/components/ui/avatar';
import { CountBadge } from '@/components/ui/count-badge';
import {
  AltArrowDownIcon,
  BoltIcon,
  BuildingsIcon,
  ChatRoundDotsIcon,
  ChatSquareCodeIcon,
  CpuBoltIcon,
  CrownIcon,
  GlobalIcon,
  HomeSmileIcon,
  NotebookBookmarkIcon,
  UserHandUpIcon,
  UsersGroupRoundedIcon,
} from '@/components/ui/icons';
import { LtrLine } from '@/components/ui/ltr-line';
import { MESSAGING_CHANNELS_ENABLED } from '@/lib/feature-flags';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';

const ALL_NAV_ITEMS = [
  {
    to: '/app',
    end: true,
    labelKey: 'navOverview',
    icon: HomeSmileIcon,
    requiresChannels: false,
  },
  {
    to: '/app/assistant',
    end: false,
    labelKey: 'navAssistant',
    icon: ChatSquareCodeIcon,
    requiresChannels: false,
  },
  {
    to: '/app/copilot',
    end: false,
    labelKey: 'navCopilotStudio',
    icon: BoltIcon,
    requiresChannels: false,
  },
  {
    to: '/app/inbox',
    end: false,
    labelKey: 'navInbox',
    icon: ChatRoundDotsIcon,
    requiresChannels: true,
  },
  {
    to: '/app/leads',
    end: false,
    labelKey: 'navLeads',
    icon: UserHandUpIcon,
    requiresChannels: true,
  },
  {
    to: '/app/knowledge',
    end: false,
    labelKey: 'navKnowledge',
    icon: NotebookBookmarkIcon,
    requiresChannels: false,
  },
  {
    to: '/app/team',
    end: false,
    labelKey: 'navTeam',
    icon: UsersGroupRoundedIcon,
    requiresChannels: false,
  },
  {
    to: '/app/settings/business',
    end: false,
    labelKey: 'navBusiness',
    icon: BuildingsIcon,
    requiresChannels: true,
  },
  {
    to: '/app/settings/channels',
    end: false,
    labelKey: 'navChannels',
    icon: GlobalIcon,
    requiresChannels: true,
  },
  {
    to: '/app/settings/ai',
    end: false,
    labelKey: 'navAiSettings',
    icon: CpuBoltIcon,
    requiresChannels: false,
  },
] as const;

const NAV_ITEMS = ALL_NAV_ITEMS.filter(
  (item) => MESSAGING_CHANNELS_ENABLED || !item.requiresChannels,
);

export const WORKSPACE_ROLE_LABEL_KEYS: Record<TenantRole, MessageKey> = {
  owner: 'roleOwner',
  admin: 'roleAdmin',
  agent: 'roleAgent',
};

interface SideNavContentProps {
  unreadCount: number;
  roleLabel: string;
  workspaceName: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  isPlatformAdmin?: boolean;
  onNavigate?: () => void;
  closeAction?: ReactElement;
  footerActions?: ReactElement;
}

export function WorkspaceSideNav({
  fullName,
  email,
  avatarUrl,
  isPlatformAdmin = false,
  onNavigate,
  closeAction,
  footerActions,
  unreadCount,
  roleLabel,
  workspaceName,
}: SideNavContentProps): ReactElement {
  const { t } = useLocale();
  const accountId = useId();
  const [accountOpen, setAccountOpen] = useState(false);

  return (
    <div className="flex h-full flex-col justify-between p-4 text-start">
      <div>
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/app"
            aria-label={t('navOverview')}
            onClick={onNavigate}
            className="inline-block rounded-xs p-2"
          >
            <RepixLogo variant="inverted" animate="entrance" className="h-9" decorative />
          </Link>
          {closeAction}
        </div>

        <nav aria-label={t('workspaceNavLabel')} className="mt-6 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => {
                  haptic('selection');
                  onNavigate?.();
                }}
                className={({ isActive }) =>
                  cn(
                    'repix-press flex min-h-11 items-center gap-3 rounded-sm px-3 py-2.5 text-sm font-medium transition-colors duration-(--duration-base)',
                    isActive
                      ? 'bg-white/12 text-white'
                      : 'text-slate-300 hover:bg-white/8 hover:text-white',
                  )
                }
              >
                <Icon aria-hidden="true" className="repix-icon-pop size-5 shrink-0" />
                <span className="truncate">{t(item.labelKey)}</span>
                {item.to === '/app/inbox' && unreadCount > 0 ? (
                  <CountBadge
                    count={unreadCount}
                    label={t('unreadConversationsLabel')}
                    className="ms-auto"
                  />
                ) : null}
              </NavLink>
            );
          })}
          {isPlatformAdmin ? (
            <NavLink
              to="/app/platform-admin"
              onClick={() => {
                haptic('selection');
                onNavigate?.();
              }}
              className={({ isActive }) =>
                cn(
                  'repix-press mt-2 flex min-h-11 items-center gap-3 rounded-sm border-t border-white/10 px-3 py-2.5 pt-3 text-sm font-medium transition-colors duration-(--duration-base)',
                  isActive
                    ? 'bg-white/12 text-white'
                    : 'text-amber-300/90 hover:bg-white/8 hover:text-amber-200',
                )
              }
            >
              <CrownIcon aria-hidden="true" className="repix-icon-pop size-5 shrink-0" />
              <span className="truncate">{t('navPlatformAdmin')}</span>
            </NavLink>
          ) : null}
        </nav>
      </div>

      <div className="space-y-3 border-t border-white/10 px-1 pt-4">
        {accountOpen ? (
          <dl id={accountId} className="repix-pop space-y-2 rounded-sm bg-white/8 p-3 text-xs">
            <div>
              <dt className="text-slate-300">{t('accountEmailLabel')}</dt>
              <dd className="mt-0.5 font-medium text-white">
                <LtrLine>{email}</LtrLine>
              </dd>
            </div>
            <div>
              <dt className="text-slate-300">{t('accountWorkspaceLabel')}</dt>
              <dd className="mt-0.5 truncate font-medium text-white">{workspaceName}</dd>
            </div>
          </dl>
        ) : null}
        <button
          type="button"
          aria-expanded={accountOpen}
          aria-controls={accountId}
          onClick={() => {
            haptic('tap');
            setAccountOpen((open) => !open);
          }}
          className="repix-press flex w-full items-center gap-2.5 rounded-sm p-1 text-start transition-colors duration-(--duration-base) hover:bg-white/8"
        >
          <UserAvatar fullName={fullName} avatarUrl={avatarUrl} size="md" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-white">{fullName}</span>
            <span className="block truncate text-xs text-slate-300">{roleLabel}</span>
          </span>
          <AltArrowDownIcon
            aria-hidden="true"
            className={cn(
              'size-4 shrink-0 text-slate-300 transition-transform duration-(--duration-base)',
              accountOpen ? 'rotate-0' : 'rotate-180',
            )}
          />
        </button>
        {footerActions}
      </div>
    </div>
  );
}
