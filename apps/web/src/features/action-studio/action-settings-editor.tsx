import { ActionRiskTier } from '@repix/contracts';
import type { ActionDefinitionDto } from '@repix/contracts';
import { useState, type FormEvent, type ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TrashBinMinimalisticIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { actionStudioApi } from './action-studio-api';
import { RISK_LABELS, splitCsvList } from './action-studio-constants';

interface ActionSettingsEditorProps {
  workspaceId: string;
  systemId: string;
  action: ActionDefinitionDto;
  onUpdated: () => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}

/**
 * Mount with `key={`${action.id}:${action.version}`}` so state resets cleanly
 * when switching actions or after optimistic-lock updates (no useEffect sync!).
 */
export function ActionSettingsEditor({
  workspaceId,
  systemId,
  action,
  onUpdated,
  onError,
  onSuccess,
}: ActionSettingsEditorProps): ReactElement {
  const { t, locale } = useLocale();
  const [nameAr, setNameAr] = useState(action.displayNameAr);
  const [nameEn, setNameEn] = useState(action.displayNameEn);
  const [description, setDescription] = useState(action.description);
  const [riskTier, setRiskTier] = useState<ActionRiskTier>(action.riskTier);
  const [rootPath, setRootPath] = useState(action.responseRootPath ?? '');
  const [allowlist, setAllowlist] = useState(action.outputAllowlist.join(', '));
  const [roles, setRoles] = useState(action.requiredRoles.join(', '));
  const [perms, setPerms] = useState(action.requiredPermissions.join(', '));
  const [saving, setSaving] = useState(false);

  const handleSave = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setSaving(true);
    onError(null);
    onSuccess(null);
    try {
      await actionStudioApi.updateAction(workspaceId, systemId, action.id, {
        displayNameAr: nameAr.trim(),
        displayNameEn: nameEn.trim(),
        description: description.trim(),
        riskTier,
        responseRootPath: rootPath.trim() || null,
        outputAllowlist: splitCsvList(allowlist),
        requiredRoles: splitCsvList(roles),
        requiredPermissions: splitCsvList(perms),
        expectedVersion: action.version,
      });
      await onUpdated();
      onSuccess(locale === 'ar' ? 'تم حفظ إعدادات الأداة بنجاح.' : 'Action settings saved.');
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    onError(null);
    onSuccess(null);
    try {
      await actionStudioApi.deleteAction(workspaceId, systemId, action.id);
      await onUpdated();
      onSuccess(locale === 'ar' ? 'تم حذف الأداة بنجاح.' : 'Action deleted.');
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    }
  };

  return (
    <Card className="space-y-4 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <CardHeader className="p-0">
          <CardTitle className="text-base">
            {locale === 'ar'
              ? `إعدادات الأداة والخصوصية — ${action.slug}`
              : `Action Settings & Privacy — ${action.slug}`}
          </CardTitle>
          <CardDescription className="mt-1">
            {locale === 'ar'
              ? 'حدّد الاسم العربي، مستوى الخطورة، الحقول المسموح بعرضها للذكاء الاصطناعي (outputAllowlist)، والأدوار المصرح لها.'
              : 'Configure Arabic/English labels, risk tier, response root path, LLM outputAllowlist, and required RBAC roles.'}
          </CardDescription>
        </CardHeader>
        <Button type="button" size="sm" variant="outline" onClick={() => void handleDelete()}>
          <TrashBinMinimalisticIcon aria-hidden="true" className="size-4" />
          <span>{locale === 'ar' ? 'حذف الأداة' : 'Delete Action'}</span>
        </Button>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            {locale === 'ar' ? 'الاسم بالعربية' : 'Display Name (Arabic)'}
          </span>
          <Input required value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            {locale === 'ar' ? 'الاسم بالإنجليزية' : 'Display Name (English)'}
          </span>
          <Input required dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        </label>
        <label className="block space-y-1 sm:col-span-2">
          <span className="text-xs font-medium text-muted-foreground">
            {locale === 'ar' ? 'وصف الأداة للذكاء الاصطناعي' : 'Description for AI'}
          </span>
          <Input required value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            {t('copilotRiskTierLabel')}
          </span>
          <Listbox
            aria-label={t('copilotRiskTierLabel')}
            value={riskTier}
            onChange={setRiskTier}
            options={[
              { value: ActionRiskTier.Tier0Read, label: RISK_LABELS.tier_0_read[locale] },
              { value: ActionRiskTier.Tier1WriteLow, label: RISK_LABELS.tier_1_write_low[locale] },
              {
                value: ActionRiskTier.Tier2WriteHigh,
                label: RISK_LABELS.tier_2_write_high[locale],
              },
              { value: ActionRiskTier.Tier3Blocked, label: RISK_LABELS.tier_3_blocked[locale] },
            ]}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            {locale === 'ar' ? 'مسار جذر البيانات (responseRootPath)' : 'Response Root Path'}
          </span>
          <Input
            dir="ltr"
            value={rootPath}
            onChange={(e) => setRootPath(e.target.value)}
            placeholder="data"
          />
        </label>
        <label className="block space-y-1 sm:col-span-2">
          <span className="text-xs font-medium text-muted-foreground">
            {locale === 'ar'
              ? 'الحقول المسموح بها للـ AI فقط (outputAllowlist — مفصولة بفاصلة)'
              : 'Output Allowlist (comma-separated fields visible to AI)'}
          </span>
          <Input
            dir="ltr"
            value={allowlist}
            onChange={(e) => setAllowlist(e.target.value)}
            placeholder="id, name, phone, email, status"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            {locale === 'ar' ? 'الأدوار المطلوبة (requiredRoles)' : 'Required Roles'}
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
            {locale === 'ar' ? 'الصلاحيات المطلوبة (requiredPermissions)' : 'Required Permissions'}
          </span>
          <Input
            dir="ltr"
            value={perms}
            onChange={(e) => setPerms(e.target.value)}
            placeholder="clients.view"
          />
        </label>
        <div className="flex items-center justify-end sm:col-span-2">
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? <Spinner /> : null}
            <span>{locale === 'ar' ? 'حفظ إعدادات الأداة' : 'Save Action Settings'}</span>
          </Button>
        </div>
      </form>
    </Card>
  );
}
