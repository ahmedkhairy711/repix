import { TenantRole, type WorkspaceMemberDto } from '@repix/contracts';
import type { ReactElement } from 'react';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, InsetRowCard } from '@/components/ui/card';
import {
  CrownIcon,
  HeadphonesRoundIcon,
  ShieldUserIcon,
  TrashBinMinimalisticIcon,
} from '@/components/ui/icons';
import { Listbox } from '@/components/ui/listbox';
import { LtrLine } from '@/components/ui/ltr-line';
import { SegmentedTabs, type SegmentedTabOption } from '@/components/ui/segmented-tabs';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import type { RoleFilter } from './use-team-roster';

export const TEAM_ROLE_LABEL_KEYS: Record<TenantRole, MessageKey> = {
  [TenantRole.Owner]: 'roleOwner',
  [TenantRole.Admin]: 'roleAdmin',
  [TenantRole.Agent]: 'roleAgent',
};

function RoleBadge({ role, label }: { role: TenantRole; label: string }): ReactElement {
  if (role === TenantRole.Owner) {
    return (
      <Badge variant="navy">
        <CrownIcon aria-hidden="true" className="size-3.5 text-purple-300" />
        <span>{label}</span>
      </Badge>
    );
  }
  if (role === TenantRole.Admin) {
    return (
      <Badge variant="secondary">
        <ShieldUserIcon aria-hidden="true" className="size-3.5 text-primary" />
        <span>{label}</span>
      </Badge>
    );
  }
  return (
    <Badge variant="info">
      <HeadphonesRoundIcon aria-hidden="true" className="size-3.5 text-info" />
      <span>{label}</span>
    </Badge>
  );
}

interface TeamMembersCardProps {
  callerRole: TenantRole;
  currentUserId: string;
  canManageTeam: boolean;
  members: WorkspaceMemberDto[];
  ownerCount: number;
  roleFilter: RoleFilter;
  roleCounts: Record<RoleFilter, number>;
  updatingMemberId: string | null;
  removingMemberId: string | null;
  onRoleFilterChange: (next: RoleFilter) => void;
  onRoleChange: (memberId: string, nextRole: TenantRole) => void;
  onRequestRemove: (member: WorkspaceMemberDto) => void;
}

export function TeamMembersCard({
  callerRole,
  currentUserId,
  canManageTeam,
  members,
  ownerCount,
  roleFilter,
  roleCounts,
  updatingMemberId,
  removingMemberId,
  onRoleFilterChange,
  onRoleChange,
  onRequestRemove,
}: TeamMembersCardProps): ReactElement {
  const { t } = useLocale();

  const roleFilterOptions: SegmentedTabOption<RoleFilter>[] = [
    { value: 'all', label: t('filterAllRoles'), count: roleCounts.all },
    { value: TenantRole.Owner, label: t('roleOwner'), count: roleCounts[TenantRole.Owner] },
    { value: TenantRole.Admin, label: t('roleAdmin'), count: roleCounts[TenantRole.Admin] },
    { value: TenantRole.Agent, label: t('roleAgent'), count: roleCounts[TenantRole.Agent] },
  ];

  const memberRoleOptions = [
    ...(callerRole === TenantRole.Owner
      ? [{ value: TenantRole.Owner, label: t('roleOwner') }]
      : []),
    { value: TenantRole.Admin, label: t('roleAdmin') },
    { value: TenantRole.Agent, label: t('roleAgent') },
  ];

  return (
    <Card className={cn(canManageTeam ? 'xl:col-span-7' : 'xl:col-span-12')}>
      <CardHeader>
        <CardTitle>{t('activeMembersHeading')}</CardTitle>
        <SegmentedTabs
          layout="scroll"
          label={t('roleFilterLabel')}
          value={roleFilter}
          options={roleFilterOptions}
          onChange={onRoleFilterChange}
        />
      </CardHeader>

      {members.length === 0 ? (
        <p className="mt-4 rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {t('emptyRoleFilter')}
        </p>
      ) : (
        <ul className="repix-enter-list mt-4 space-y-2">
          {members.map((member) => {
            const isSelf = member.userId === currentUserId;
            const isSoleOwner = member.role === TenantRole.Owner && ownerCount <= 1;
            const canEditThisMember =
              canManageTeam &&
              !(callerRole === TenantRole.Admin && member.role === TenantRole.Owner);
            const isUpdating = updatingMemberId === member.id;
            const isRemoving = removingMemberId === member.id;

            return (
              <li key={member.id}>
                <InsetRowCard>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
                      <UserAvatar
                        fullName={member.fullName}
                        avatarUrl={member.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-foreground">
                            {member.fullName}
                          </span>
                          {isSelf ? (
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {`(${t('youBadge')})`}
                            </span>
                          ) : null}
                        </div>
                        <LtrLine className="text-xs text-muted-foreground">{member.email}</LtrLine>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {canEditThisMember ? (
                        <>
                          <Listbox
                            aria-label={`${t('memberRoleAriaLabel')} ${member.fullName}`}
                            value={member.role}
                            size="sm"
                            className="w-28"
                            title={isSoleOwner ? t('soleOwnerProtectedHint') : undefined}
                            disabled={isSoleOwner || isUpdating || isRemoving}
                            options={memberRoleOptions}
                            onChange={(nextRole) => onRoleChange(member.id, nextRole)}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title={
                              isSoleOwner ? t('soleOwnerProtectedHint') : t('removeMemberButton')
                            }
                            disabled={isSoleOwner || isUpdating || isRemoving}
                            aria-label={`${t('removeMemberButton')} ${member.fullName}`}
                            className="w-9 px-0"
                            onClick={() => onRequestRemove(member)}
                          >
                            <TrashBinMinimalisticIcon
                              aria-hidden="true"
                              className="repix-icon-pop size-4 text-error"
                            />
                          </Button>
                        </>
                      ) : (
                        <RoleBadge
                          role={member.role}
                          label={t(TEAM_ROLE_LABEL_KEYS[member.role])}
                        />
                      )}
                    </div>
                  </div>
                </InsetRowCard>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
