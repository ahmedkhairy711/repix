import type { ReactElement, ReactNode } from 'react';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { InfoTip } from './info-tip';
import { Label } from './label';

export interface FormFieldProps {
  id: string;
  label: string;
  errorKey: MessageKey | null;
  required?: boolean;
  /** A short clarification behind an info icon, only for fields that need one. */
  hint?: string;
  children: ReactNode;
}

/** Label, control, and a translated error the control can point to with `aria-describedby`. */
export function FormField({
  id,
  label,
  errorKey,
  required,
  hint,
  children,
}: FormFieldProps): ReactElement {
  const { t } = useLocale();
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <Label htmlFor={id} required={required}>
          {label}
        </Label>
        {hint ? <InfoTip label={`${t('moreInfoAbout')} ${label}`}>{hint}</InfoTip> : null}
      </div>
      {children}
      {errorKey ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-foreground">
          {t(errorKey)}
        </p>
      ) : null}
    </div>
  );
}
