import { ActionRiskTier } from '@repix/contracts';
import type { ActionDefinitionDto } from '@repix/contracts';
import { useState, type FormEvent, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  AltArrowDownIcon,
  ShieldUserIcon,
  StarsMinimalisticIcon,
  TrashBinMinimalisticIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import {
  buildSchemaAndMappingFromVisualParams,
  extractVisualParamsFromAction,
  type VisualParamRow,
} from './action-schema-helpers';
import { actionStudioApi } from './action-studio-api';
import { splitCsvList } from './action-studio-constants';
import { VisualParamsEditor } from './visual-params-editor';

interface ActionSettingsEditorProps {
  workspaceId: string;
  systemId: string;
  action: ActionDefinitionDto;
  onUpdated: () => Promise<void>;
  onOpenDryRun?: () => void;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}

interface RiskOptionCard {
  tier: ActionRiskTier;
  badgeVariant: 'success' | 'info' | 'warning' | 'error';
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
}

const RISK_CARDS: RiskOptionCard[] = [
  {
    tier: ActionRiskTier.Tier0Read,
    badgeVariant: 'success',
    titleAr: 'قراءة آمنة فورية',
    titleEn: 'Instant Safe Read',
    descAr: 'للبحث والعرض فقط — تُنفذ فوراً بدون إزعاج الموظف.',
    descEn: 'View or search only — runs instantly with zero friction.',
  },
  {
    tier: ActionRiskTier.Tier1WriteLow,
    badgeVariant: 'info',
    titleAr: 'تعديل بتأكيد الموظف',
    titleEn: 'Employee Confirmation',
    descAr: 'يعرض المساعد التفاصيل أولاً ويطلب ضغط «تأكيد» قبل التنفيذ.',
    descEn: 'Shows a summary card and asks the employee to click Confirm.',
  },
  {
    tier: ActionRiskTier.Tier2WriteHigh,
    badgeVariant: 'warning',
    titleAr: 'تعديل حساس (موافقة مدير)',
    titleEn: 'Manager Approval Required',
    descAr: 'يوقف التنفيذ ويرسل طلباً للمدير في تبويب «الموافقات».',
    descEn: 'Pauses execution and routes a request to the Approvals tab.',
  },
  {
    tier: ActionRiskTier.Tier3Blocked,
    badgeVariant: 'error',
    titleAr: 'ممنوع على المساعد',
    titleEn: 'Blocked from AI',
    descAr: 'لا يمكن للمساعد تشغيل هذه الأداة تحت أي ظرف.',
    descEn: 'The AI assistant can never run this action.',
  },
];

/**
 * Mount with `key={`${action.id}:${action.version}`}` so state resets cleanly
 * when switching actions or after optimistic-lock updates (no useEffect sync!).
 */
export function ActionSettingsEditor({
  workspaceId,
  systemId,
  action,
  onUpdated,
  onOpenDryRun,
  onError,
  onSuccess,
}: ActionSettingsEditorProps): ReactElement {
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';
  const [nameAr, setNameAr] = useState(action.displayNameAr);
  const [nameEn, setNameEn] = useState(action.displayNameEn);
  const [description, setDescription] = useState(action.description);
  const [riskTier, setRiskTier] = useState<ActionRiskTier>(action.riskTier);
  const [rootPath, setRootPath] = useState(action.responseRootPath ?? '');
  const [allowlist, setAllowlist] = useState(action.outputAllowlist.join(', '));
  const [roles, setRoles] = useState(action.requiredRoles.join(', '));
  const [perms, setPerms] = useState(action.requiredPermissions.join(', '));
  const [paramRows, setParamRows] = useState<VisualParamRow[]>(() =>
    extractVisualParamsFromAction(
      action.inputSchemaJson,
      action.requestMappingJson,
      action.pathTemplate,
    ),
  );
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSave = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setSaving(true);
    onError(null);
    onSuccess(null);
    try {
      const { inputSchemaJson, requestMappingJson } =
        buildSchemaAndMappingFromVisualParams(paramRows);
      await actionStudioApi.updateAction(workspaceId, systemId, action.id, {
        displayNameAr: nameAr.trim(),
        displayNameEn: nameEn.trim(),
        description: description.trim(),
        riskTier,
        inputSchemaJson,
        requestMappingJson: requestMappingJson.length > 0 ? requestMappingJson : null,
        responseRootPath: rootPath.trim() || null,
        outputAllowlist: splitCsvList(allowlist),
        requiredRoles: splitCsvList(roles),
        requiredPermissions: splitCsvList(perms),
        expectedVersion: action.version,
      });
      await onUpdated();
      onSuccess(isAr ? 'تم حفظ إعدادات الأداة بنجاح.' : 'Action settings saved.');
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (): Promise<void> => {
    setDeleting(true);
    onError(null);
    onSuccess(null);
    try {
      await actionStudioApi.deleteAction(workspaceId, systemId, action.id);
      await onUpdated();
      onSuccess(isAr ? 'تم حذف الأداة بنجاح.' : 'Action deleted.');
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  };

  return (
    <Card className="space-y-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <CardHeader className="p-0">
          <CardTitle className="text-base">
            {isAr
              ? `إعدادات الأداة والخصوصية — ${action.displayNameAr}`
              : `Action Settings & Privacy — ${action.displayNameEn}`}
          </CardTitle>
          <CardDescription className="mt-1">
            {isAr
              ? 'اشرح للمساعد متى يستخدم هذه الأداة، واختر مستوى الأمان والبيانات المسموح بعرضها فقط.'
              : 'Tell the assistant when to use this tool, pick its safety level, and limit visible fields.'}
          </CardDescription>
        </CardHeader>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setConfirmDeleteOpen(true)}
        >
          <TrashBinMinimalisticIcon aria-hidden="true" className="size-4" />
          <span>{isAr ? 'حذف الأداة' : 'Delete Action'}</span>
        </Button>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
        {/* Section 1: Plain Labels & Description */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-foreground">
              {isAr ? 'الاسم بالعربية (يظهر لموظفيك)' : 'Display Name (Arabic)'}
            </span>
            <Input required value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-foreground">
              {isAr ? 'الاسم بالإنجليزية' : 'Display Name (English)'}
            </span>
            <Input required dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          </label>
          <label className="block space-y-1 sm:col-span-2">
            <span className="text-xs font-medium text-foreground">
              {isAr
                ? 'متى يستخدم المساعد هذه الأداة؟ (جملة بسيطة)'
                : 'When should the AI use this action?'}
            </span>
            <Input required value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
        </div>

        {/* Section 2: Visual 4-Level Safety Selector */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <ShieldUserIcon aria-hidden="true" className="size-4 text-primary" />
            <span className="text-xs font-semibold text-foreground">
              {isAr ? 'مستوى الأمان والموافقة لهذه الأداة' : 'Safety & Approval Level'}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {RISK_CARDS.map((card) => {
              const selected = riskTier === card.tier;
              return (
                <button
                  key={card.tier}
                  type="button"
                  onClick={() => setRiskTier(card.tier)}
                  className={cn(
                    'cursor-pointer rounded-xl border p-3 text-start transition-all',
                    selected
                      ? 'border-primary bg-primary/[0.05] ring-1 ring-primary/30'
                      : 'border-border bg-card hover:border-primary/40',
                  )}
                >
                  <Badge variant={card.badgeVariant}>{isAr ? card.titleAr : card.titleEn}</Badge>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                    {isAr ? card.descAr : card.descEn}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 3: Data Privacy (Allowed Fields) */}
        <div className="space-y-2 rounded-xl border border-border bg-muted/25 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-foreground">
                {isAr
                  ? 'حماية الخصوصية: الحقول المسموح للمساعد بقراءتها فقط'
                  : 'Privacy Shield: Fields Allowed to Be Shown to AI'}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {isAr
                  ? 'أي حقل غير مكتوب هنا (مثل الأرباح أو التكلفة) يتم إخفاؤه تلقائياً قبل وصوله للذكاء الاصطناعي.'
                  : 'Any field not listed here (like profit or secrets) is automatically hidden from the AI.'}
              </p>
            </div>
            {onOpenDryRun ? (
              <Button type="button" size="sm" variant="outline" onClick={onOpenDryRun}>
                <StarsMinimalisticIcon aria-hidden="true" className="size-3.5 text-primary" />
                <span>{isAr ? 'اختيار الحقول بالنقر بدون كتابة' : 'Pick Fields Visually'}</span>
              </Button>
            ) : null}
          </div>
          <Input
            dir="ltr"
            value={allowlist}
            onChange={(e) => setAllowlist(e.target.value)}
            placeholder="id, name, phone, email, status"
          />
        </div>

        {/* Collapsible Developer Advanced Options */}
        <div className="rounded-xl border border-border/80">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <span>
              {isAr
                ? 'خيارات متقدمة للمطورين (مسار البيانات، الأدوار، والمعاملات) — اختياري'
                : 'Advanced developer options (Root path, RBAC roles, parameters) — optional'}
            </span>
            <AltArrowDownIcon
              aria-hidden="true"
              className={cn('size-4 transition-transform', showAdvanced ? 'rotate-180' : '')}
            />
          </button>

          {showAdvanced ? (
            <div className="grid grid-cols-1 gap-3 border-t border-border p-4 sm:grid-cols-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {isAr ? 'مسار جذر البيانات (responseRootPath)' : 'Response Root Path'}
                </span>
                <Input
                  dir="ltr"
                  value={rootPath}
                  onChange={(e) => setRootPath(e.target.value)}
                  placeholder="data"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {isAr ? 'الأدوار المسموح لها (Roles)' : 'Required Roles'}
                </span>
                <Input
                  dir="ltr"
                  value={roles}
                  onChange={(e) => setRoles(e.target.value)}
                  placeholder="sales, admin"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {isAr ? 'الصلاحيات المطلوبة (Permissions)' : 'Required Permissions'}
                </span>
                <Input
                  dir="ltr"
                  value={perms}
                  onChange={(e) => setPerms(e.target.value)}
                  placeholder="clients.view"
                />
              </label>
              <div className="sm:col-span-3">
                <VisualParamsEditor rows={paramRows} onChange={setParamRows} />
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-end">
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? <Spinner /> : null}
            <span>{isAr ? 'حفظ إعدادات الأداة' : 'Save Action Settings'}</span>
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={isAr ? 'حذف هذه الأداة؟' : 'Delete this action?'}
        description={
          isAr
            ? `سيتم حذف الأداة «${action.displayNameAr}» (${action.slug}) نهائياً ولن يتمكن المساعد من استدعائها.`
            : `Action "${action.displayNameEn}" (${action.slug}) will be permanently removed.`
        }
        confirmLabel={isAr ? 'حذف الأداة' : 'Delete Action'}
        cancelLabel={t('aiCancel')}
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </Card>
  );
}
