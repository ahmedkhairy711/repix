import type { ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { UsersGroupRoundedIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import { splitCsvList } from './action-studio-constants';

const QUICK_ROLES: Array<{ key: string; labelAr: string; labelEn: string }> = [
  { key: 'owner', labelAr: 'المالك (owner)', labelEn: 'Owner (owner)' },
  { key: 'admin', labelAr: 'المدير (admin)', labelEn: 'Admin (admin)' },
  { key: 'agent', labelAr: 'الموظف (agent)', labelEn: 'Agent (agent)' },
  { key: 'sales_manager', labelAr: 'مدير مبيعات (sales_manager)', labelEn: 'Sales Manager' },
  { key: 'finance_admin', labelAr: 'مدير مالي (finance_admin)', labelEn: 'Finance Admin' },
];

function toggleRoleInCsv(rawCsv: string, roleKey: string): string {
  const list = splitCsvList(rawCsv);
  const exists = list.includes(roleKey);
  const next = exists ? list.filter((r) => r !== roleKey) : [...list, roleKey];
  return next.join(', ');
}

interface ActionRoleAccessPickerProps {
  rolesCsv: string;
  onChange: (nextCsv: string) => void;
}

export function ActionRoleAccessPicker({
  rolesCsv,
  onChange,
}: ActionRoleAccessPickerProps): ReactElement {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const currentList = splitCsvList(rolesCsv);
  const isAllTeam = currentList.length === 0;
  const isManagersOnly =
    currentList.length === 2 && currentList.includes('owner') && currentList.includes('admin');

  return (
    <div className="space-y-2.5 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-1.5">
        <UsersGroupRoundedIcon aria-hidden="true" className="size-4 text-primary" />
        <span className="text-xs font-semibold text-foreground">
          {isAr
            ? 'من يُسمح له بتشغيل هذه الأداة؟ (صلاحيات الموظفين)'
            : 'Who Can Run This Action? (Employee Permissions)'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onChange('')}
          className={cn(
            'cursor-pointer rounded-lg border p-3 text-start transition-all',
            isAllTeam
              ? 'border-primary bg-primary/[0.05] ring-1 ring-primary/30'
              : 'border-border bg-card hover:border-primary/40',
          )}
        >
          <Badge variant="success">
            {isAr ? 'كل الفريق (المالك، المدير، والموظف)' : 'All Team Members'}
          </Badge>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {isAr
              ? 'متاحة لكل أعضاء مساحة العمل مع تطبيق مستوى الأمان وقواعد الموافقة.'
              : 'Available to all workspace members while enforcing safety tiers & approval rules.'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onChange('owner, admin')}
          className={cn(
            'cursor-pointer rounded-lg border p-3 text-start transition-all',
            isManagersOnly
              ? 'border-primary bg-primary/[0.05] ring-1 ring-primary/30'
              : 'border-border bg-card hover:border-primary/40',
          )}
        >
          <Badge variant="warning">
            {isAr ? 'المديرون والمالك فقط (بدون الموظف)' : 'Owners & Admins Only'}
          </Badge>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {isAr
              ? 'تُحجب تلقائياً عن الموظف العادي (Agent) ولا يمكنه تشغيلها من المساعد.'
              : 'Hidden and blocked from standard Agents — only Owners and Admins can run it.'}
          </p>
        </button>
      </div>

      <div className="space-y-1.5 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground">
            {isAr ? 'أو اختر أدواراً محددة بالنقر:' : 'Or click specific roles:'}
          </span>
          {QUICK_ROLES.map((r) => {
            const active = currentList.includes(r.key);
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => onChange(toggleRoleInCsv(rolesCsv, r.key))}
                className={cn(
                  'cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                  active
                    ? 'border-primary bg-primary/15 text-primary'
                    : 'border-border bg-muted/40 text-muted-foreground hover:border-primary/40',
                )}
              >
                {isAr ? r.labelAr : r.labelEn}
              </button>
            );
          })}
        </div>
        <Input
          dir="ltr"
          value={rolesCsv}
          onChange={(e) => onChange(e.target.value)}
          placeholder={
            isAr
              ? 'اتركه فارغاً لإتاحتها لكل الفريق، أو اكتب الأدوار مفصولة بفاصلة (owner, admin)'
              : 'Leave empty for all team members, or enter comma-separated roles (owner, admin)'
          }
        />
      </div>
    </div>
  );
}

interface ApproverRoleChipsProps {
  value: string;
  onChange: (nextCsv: string) => void;
}

export function ApproverRoleChips({ value, onChange }: ApproverRoleChipsProps): ReactElement {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const currentList = splitCsvList(value);
  const approverOptions = QUICK_ROLES.filter((r) => r.key !== 'agent');

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      <span className="text-[11px] text-muted-foreground">
        {isAr ? 'اختر بالنقر:' : 'Quick pick:'}
      </span>
      {approverOptions.map((r) => {
        const active = currentList.includes(r.key);
        return (
          <button
            key={r.key}
            type="button"
            onClick={() => onChange(toggleRoleInCsv(value, r.key))}
            className={cn(
              'cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
              active
                ? 'border-primary bg-primary/15 text-primary'
                : 'border-border bg-card text-muted-foreground hover:border-primary/40',
            )}
          >
            {isAr ? r.labelAr : r.labelEn}
          </button>
        );
      })}
    </div>
  );
}
