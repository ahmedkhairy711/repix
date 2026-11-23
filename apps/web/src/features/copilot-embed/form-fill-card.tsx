import type { CopilotFormFillItemDto, CopilotFormFillProposalDto } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BoltIcon, CheckCircleIcon, CheckIcon, VerifiedCheckIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import type { CopilotEmbedCopy, HostFormFillResult } from './copilot-embed-types';

interface FormFillCardProps {
  proposal: CopilotFormFillProposalDto;
  result?: HostFormFillResult;
  locale: 'ar' | 'en';
  copy: CopilotEmbedCopy;
  onApply: (fields: CopilotFormFillItemDto[]) => Promise<void>;
}

export function FormFillCard({
  proposal,
  result,
  locale,
  copy,
  onApply,
}: FormFillCardProps): ReactElement {
  const isAr = locale === 'ar';
  const [draftFields, setDraftFields] = useState<CopilotFormFillItemDto[]>(() => proposal.fields);
  const [applying, setApplying] = useState(false);

  const handleChange = (fieldKey: string, nextValue: string): void => {
    setDraftFields((prev) =>
      prev.map((item) => (item.fieldKey === fieldKey ? { ...item, value: nextValue } : item)),
    );
  };

  const handleApply = async (): Promise<void> => {
    setApplying(true);
    try {
      await onApply(draftFields);
    } finally {
      setApplying(false);
    }
  };

  const applied = Boolean(result && result.filledCount > 0);

  return (
    <div className="space-y-3 rounded-2xl border border-border/90 bg-card p-3.5 text-xs shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-bold text-foreground">
          {applied ? (
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success text-white">
              <CheckIcon aria-hidden="true" className="size-3.5" />
            </span>
          ) : (
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-border text-[11px] font-bold text-foreground tabular-nums">
              1
            </span>
          )}
          <span>{copy.formFillTitle}</span>
        </span>
        <Badge variant={applied ? 'success' : 'outline'}>
          {applied
            ? copy.doneShortBadge
            : `${String(draftFields.length)} ${isAr ? 'حقول' : 'fields'}`}
        </Badge>
      </div>

      <div className="space-y-2 rounded-xl border border-border/75 bg-muted/35 p-3">
        {draftFields.map((item) => (
          <label key={item.fieldKey} className="block space-y-1">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              {applied ? (
                <CheckIcon aria-hidden="true" className="size-3 text-success" />
              ) : (
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full border border-muted-foreground/50"
                />
              )}
              <span>{item.label}</span>
            </span>
            <Input
              value={item.value}
              disabled={applying}
              onChange={(e) => handleChange(item.fieldKey, e.target.value)}
              className="h-8 bg-background text-xs"
            />
          </label>
        ))}
      </div>

      {result ? (
        <div className="space-y-1">
          {applied ? (
            <Badge variant="success">
              <CheckCircleIcon aria-hidden="true" className="size-3.5" />
              <span>
                {copy.formFillApplied} ({String(result.filledCount)})
              </span>
            </Badge>
          ) : null}
          {result.skippedFields.length > 0 ? (
            <p className="text-[11px] text-muted-foreground">
              {copy.formFillSkipped}: {result.skippedFields.join(', ')}
            </p>
          ) : null}
          {result.errorMessage ? (
            <p className="text-[11px] font-medium text-destructive">{result.errorMessage}</p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <VerifiedCheckIcon aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
          <span>{copy.formFillSafeNote}</span>
        </p>

        <Button
          type="button"
          size="sm"
          disabled={applying}
          onClick={() => void handleApply()}
          className="rounded-full bg-success px-4 text-xs font-bold text-white hover:bg-success/90"
        >
          {applying ? <Spinner /> : <BoltIcon aria-hidden="true" className="size-3.5" />}
          <span>{copy.formFillApply}</span>
        </Button>
      </div>
    </div>
  );
}
