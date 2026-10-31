import { Eye, EyeOff, Lock } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import { Input, type InputProps } from './input';

export type SecretInputProps = Omit<InputProps, 'type'>;

export function SecretInput({ className, disabled, ...props }: SecretInputProps): ReactElement {
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? t('hideSecret') : t('showSecret');

  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
        <Lock aria-hidden="true" className="size-4" />
      </span>
      <Input
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={cn('ps-9 pe-10', className)}
        {...props}
      />
      <button
        type="button"
        disabled={disabled}
        aria-label={toggleLabel}
        title={toggleLabel}
        onClick={() => setVisible((prev) => !prev)}
        className="absolute inset-y-0 end-0 flex items-center rounded-xs px-2.5 text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
      >
        {visible ? (
          <EyeOff aria-hidden="true" className="size-4" />
        ) : (
          <Eye aria-hidden="true" className="size-4" />
        )}
      </button>
    </div>
  );
}
