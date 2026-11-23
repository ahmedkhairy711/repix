import { useState, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  AltArrowDownIcon,
  CheckCircleIcon,
  CloseCircleIcon,
  CrownIcon,
  HeadphonesRoundIcon,
  ShieldUserIcon,
} from '@/components/ui/icons';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';

interface PermissionRow {
  id: string;
  labelAr: string;
  labelEn: string;
  owner: 'full';
  admin: 'full' | 'limited';
  agent: 'full' | 'readonly' | 'none';
  agentNoteAr?: string;
  agentNoteEn?: string;
}

const PERMISSION_ROWS: PermissionRow[] = [
  {
    id: 'use-copilot',
    labelAr: 'استخدام المساعد الذكي، قراءة الصفحات، وتعبئة النماذج',
    labelEn: 'Use AI Assistant, Page Reader & Smart Form Auto-Fill',
    owner: 'full',
    admin: 'full',
    agent: 'full',
  },
  {
    id: 'run-actions',
    labelAr: 'تنفيذ أدوات الـ CRM المسموحة حسب دور الموظف',
    labelEn: 'Run allowed CRM actions matching employee role',
    owner: 'full',
    admin: 'full',
    agent: 'full',
    agentNoteAr: 'المسموحة للموظف فقط',
    agentNoteEn: 'Agent-allowed only',
  },
  {
    id: 'approve-tier2',
    labelAr: 'الموافقة أو الرفض على العمليات الحساسة (Tier 2 والخصومات)',
    labelEn: 'Approve or reject sensitive Tier 2 requests & discounts',
    owner: 'full',
    admin: 'full',
    agent: 'none',
  },
  {
    id: 'manage-copilot',
    labelAr: 'إضافة أنظمة CRM، تفعيل الأدوات، ووضع قواعد الموافقة (/app/copilot)',
    labelEn: 'Connect CRMs, configure actions & approval rules (/app/copilot)',
    owner: 'full',
    admin: 'full',
    agent: 'readonly',
    agentNoteAr: 'عرض فقط',
    agentNoteEn: 'View only',
  },
  {
    id: 'manage-kb',
    labelAr: 'إضافة واعتماد معلومات الشركة في قاعدة المعرفة (/app/knowledge)',
    labelEn: 'Create & approve company Knowledge Base entries (/app/knowledge)',
    owner: 'full',
    admin: 'full',
    agent: 'readonly',
    agentNoteAr: 'بحث وعرض فقط',
    agentNoteEn: 'Search & view only',
  },
  {
    id: 'manage-team-ai',
    labelAr: 'دعوة الموظفين وتعديل إعدادات محرك الذكاء الاصطناعي',
    labelEn: 'Invite team members & configure AI provider settings',
    owner: 'full',
    admin: 'full',
    agent: 'none',
  },
];

export function TeamPermissionsMatrix(): ReactElement {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const [expanded, setExpanded] = useState(true);

  return (
    <Card className="overflow-hidden border-primary/20 bg-gradient-to-br from-primary/[0.04] via-card to-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <ShieldUserIcon aria-hidden="true" className="size-4.5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              {isAr
                ? 'دليل الأدوار والصلاحيات (كيف تعمل الصلاحيات بين المالك والمدير والموظف؟)'
                : 'Team Roles & Permissions Guide (Owner vs Admin vs Agent)'}
            </h2>
            <p className="text-xs text-muted-foreground">
              {isAr
                ? 'كل موظف تدعوه يحصل تلقائياً على صلاحياته في البوابة وفي المساعد المدمج.'
                : 'Every invited teammate automatically receives their role permissions in both the portal and embedded Copilot.'}
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setExpanded((prev) => !prev)}
        >
          <span>
            {expanded
              ? isAr
                ? 'إخفاء جدول الصلاحيات'
                : 'Hide Permissions Table'
              : isAr
                ? 'عرض جدول الصلاحيات'
                : 'Show Permissions Table'}
          </span>
          <AltArrowDownIcon
            aria-hidden="true"
            className={cn('size-3.5 transition-transform', expanded ? 'rotate-180' : '')}
          />
        </Button>
      </div>

      {expanded ? (
        <div className="mt-4 space-y-4 border-t border-border/70 pt-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-card p-3">
              <Badge variant="navy">
                <CrownIcon aria-hidden="true" className="size-3.5 text-purple-300" />
                <span>{isAr ? 'المالك (Owner)' : 'Owner'}</span>
              </Badge>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {isAr
                  ? 'صلاحية كاملة على كل الأنظمة، الأدوات، الموافقات، وإدارة المالكين والمديرين.'
                  : 'Full control over systems, actions, approvals, billing, and all team roles.'}
              </p>
            </div>

            <div className="rounded-xl border border-primary/30 bg-primary/[0.03] p-3">
              <Badge variant="secondary">
                <ShieldUserIcon aria-hidden="true" className="size-3.5 text-primary" />
                <span>{isAr ? 'المدير (Admin)' : 'Admin (Manager)'}</span>
              </Badge>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {isAr
                  ? 'يدير الأدوات وقواعد الأمان، يوافق على طلبات الموظفين الحساسة (Tier 2)، ويدعو الموظفين.'
                  : 'Configures actions & policies, approves Tier 2 employee requests, and invites staff.'}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-3">
              <Badge variant="info">
                <HeadphonesRoundIcon aria-hidden="true" className="size-3.5 text-info" />
                <span>{isAr ? 'الموظف (Agent)' : 'Agent (Employee)'}</span>
              </Badge>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {isAr
                  ? 'يستخدم المساعد الذكي وينفذ المهام المسموحة له فقط — وتُرفع عملياته الحساسة للمدير للموافقة.'
                  : 'Uses the AI Assistant and runs permitted tasks — sensitive actions escalate to a manager.'}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                  <th className="px-3 py-2.5 text-start">
                    {isAr ? 'الصلاحية / الميزة' : 'Capability'}
                  </th>
                  <th className="px-3 py-2.5 text-center">{isAr ? 'المالك' : 'Owner'}</th>
                  <th className="px-3 py-2.5 text-center">{isAr ? 'المدير' : 'Admin'}</th>
                  <th className="px-3 py-2.5 text-center">{isAr ? 'الموظف' : 'Agent'}</th>
                </tr>
              </thead>
              <tbody>
                {PERMISSION_ROWS.map((row) => (
                  <tr key={row.id} className="border-b border-border/60 last:border-b-0">
                    <td className="px-3 py-2.5 font-medium text-foreground">
                      {isAr ? row.labelAr : row.labelEn}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <CheckCircleIcon
                        aria-hidden="true"
                        className="mx-auto size-4 text-emerald-600"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <CheckCircleIcon
                        aria-hidden="true"
                        className="mx-auto size-4 text-emerald-600"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {row.agent === 'full' ? (
                        <div className="inline-flex flex-col items-center gap-0.5">
                          <CheckCircleIcon aria-hidden="true" className="size-4 text-emerald-600" />
                          {row.agentNoteAr ? (
                            <span className="text-[10px] text-muted-foreground">
                              {isAr ? row.agentNoteAr : row.agentNoteEn}
                            </span>
                          ) : null}
                        </div>
                      ) : row.agent === 'readonly' ? (
                        <Badge variant="outline">{isAr ? row.agentNoteAr : row.agentNoteEn}</Badge>
                      ) : (
                        <CloseCircleIcon
                          aria-hidden="true"
                          className="mx-auto size-4 text-muted-foreground/60"
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
