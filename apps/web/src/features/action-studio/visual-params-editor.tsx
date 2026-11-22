import type { ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { AddCircleIcon, TrashBinMinimalisticIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { VisualParamLocation, VisualParamRow, VisualParamType } from './action-schema-helpers';

interface VisualParamsEditorProps {
  rows: readonly VisualParamRow[];
  onChange: (nextRows: VisualParamRow[]) => void;
}

export function VisualParamsEditor({ rows, onChange }: VisualParamsEditorProps): ReactElement {
  const { locale } = useLocale();
  const isAr = locale === 'ar';

  const handleAddRow = (): void => {
    onChange([
      ...rows,
      {
        id: `param-${String(Date.now())}-${String(rows.length)}`,
        name: '',
        type: 'string',
        location: 'query',
        required: false,
        description: '',
      },
    ]);
  };

  const handleUpdate = (id: string, patch: Partial<VisualParamRow>): void => {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const handleRemove = (id: string): void => {
    onChange(rows.filter((row) => row.id !== id));
  };

  return (
    <div className="space-y-2.5 rounded-lg border border-border bg-muted/25 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-foreground">
            {isAr ? 'معاملات الإدخال (Visual Parameters)' : 'Input Parameters (Visual Builder)'}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {isAr
              ? 'حدّد الحقول التي يمررها المساعد للنظام بدون كتابة JSON.'
              : 'Define fields the assistant can pass to your API without writing raw JSON.'}
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={handleAddRow}>
          <AddCircleIcon aria-hidden="true" className="size-3.5" />
          <span>{isAr ? 'إضافة معامل' : 'Add Parameter'}</span>
        </Button>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {isAr
            ? 'لا توجد معاملات بعد — يمكنك إضافة معاملات البحث أو الإدخال بالضغط على «إضافة معامل».'
            : 'No parameters yet — click "Add Parameter" to define query, path, or body fields.'}
        </p>
      ) : (
        <div className="space-y-2">
          {rows.map((row) => (
            <div
              key={row.id}
              className="grid grid-cols-1 gap-2 rounded-md border border-border/80 bg-card p-2.5 sm:grid-cols-12 sm:items-center"
            >
              <div className="sm:col-span-3">
                <Input
                  dir="ltr"
                  value={row.name}
                  onChange={(e) => handleUpdate(row.id, { name: e.target.value })}
                  placeholder={isAr ? 'اسم الحقل (مثل query)' : 'Field name'}
                  aria-label={isAr ? 'اسم المعامل' : 'Parameter name'}
                />
              </div>
              <div className="sm:col-span-2">
                <Listbox<VisualParamType>
                  aria-label={isAr ? 'نوع المعامل' : 'Parameter type'}
                  value={row.type}
                  onChange={(nextType) => handleUpdate(row.id, { type: nextType })}
                  options={[
                    { value: 'string', label: 'Text' },
                    { value: 'integer', label: 'Integer' },
                    { value: 'number', label: 'Number' },
                    { value: 'boolean', label: 'Boolean' },
                  ]}
                />
              </div>
              <div className="sm:col-span-2">
                <Listbox<VisualParamLocation>
                  aria-label={isAr ? 'مكان المعامل' : 'Parameter location'}
                  value={row.location}
                  onChange={(nextLoc) => handleUpdate(row.id, { location: nextLoc })}
                  options={[
                    { value: 'query', label: 'Query' },
                    { value: 'path', label: 'Path' },
                    { value: 'body', label: 'Body' },
                    { value: 'header', label: 'Header' },
                  ]}
                />
              </div>
              <div className="sm:col-span-3">
                <Input
                  value={row.description}
                  onChange={(e) => handleUpdate(row.id, { description: e.target.value })}
                  placeholder={isAr ? 'وصف مختصر للـ AI' : 'Hint for AI'}
                  aria-label={isAr ? 'وصف المعامل' : 'Parameter description'}
                />
              </div>
              <div className="flex items-center justify-between gap-2 sm:col-span-2 sm:justify-end">
                <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={row.required || row.location === 'path'}
                    disabled={row.location === 'path'}
                    onChange={(e) => handleUpdate(row.id, { required: e.target.checked })}
                    className="size-3.5 accent-primary"
                  />
                  <span>{isAr ? 'مطلوب' : 'Req'}</span>
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={isAr ? 'حذف المعامل' : 'Remove parameter'}
                  onClick={() => handleRemove(row.id)}
                >
                  <TrashBinMinimalisticIcon aria-hidden="true" className="size-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
