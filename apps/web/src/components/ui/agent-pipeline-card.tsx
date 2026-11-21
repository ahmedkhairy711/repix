import { useEffect, useId, useState, type ReactElement } from 'react';
import {
  BoltIcon,
  ChatRoundDotsIcon,
  NotebookBookmarkIcon,
  ShieldUserIcon,
  StarsMinimalisticIcon,
} from '@/components/ui/icons';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';

type PipelineStep = 'request' | 'router' | 'ai' | 'knowledge' | 'actions' | 'reply';

const STEPS: readonly PipelineStep[] = ['request', 'router', 'ai', 'knowledge', 'actions', 'reply'];

interface FlowPath {
  id: string;
  d: string;
  step: PipelineStep;
}

const FLOW_PATHS: readonly FlowPath[] = [
  { id: 'req-router', d: 'M 72 105 L 116 105', step: 'request' },
  { id: 'router-ai', d: 'M 140 105 L 182 105', step: 'ai' },
  { id: 'ai-kb', d: 'M 212 79 L 212 44 L 274 44', step: 'knowledge' },
  { id: 'ai-actions', d: 'M 212 131 L 212 166 L 274 166', step: 'actions' },
  { id: 'reply-back', d: 'M 182 105 L 72 105', step: 'reply' },
];

export interface AgentPipelineCardProps {
  /** Visual surface treatment: `'dark'` for navy hero panels, `'surface'` for light/dark cards. */
  variant?: 'dark' | 'surface';
  className?: string;
}

/**
 * Disciplined architectural node diagram showing Repix's real request lifecycle:
 * Request -> Policy Router -> Repix AI <-> Knowledge Base / CRM Actions & Approvals.
 */
export function AgentPipelineCard({
  variant = 'dark',
  className,
}: AgentPipelineCardProps): ReactElement {
  const { t } = useLocale();
  const patternId = `repix-dot-grid-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [activeIndex, setActiveIndex] = useState(0);
  const [pinnedStep, setPinnedStep] = useState<PipelineStep | null>(null);

  useEffect(() => {
    if (pinnedStep !== null) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % STEPS.length);
    }, 2100);
    return () => window.clearInterval(timer);
  }, [pinnedStep]);

  const step = pinnedStep ?? STEPS[activeIndex] ?? 'request';
  const isDark = variant === 'dark';

  const isNodeLit = (target: PipelineStep): boolean => {
    if (step === 'reply') {
      return target === 'ai' || target === 'router' || target === 'request';
    }
    if (step === 'knowledge' || step === 'actions') {
      return target === step || target === 'ai';
    }
    return step === target;
  };

  const nodeBoxClass = (lit: boolean): string =>
    cn(
      'flex flex-col items-center justify-center rounded-lg border transition-all duration-300',
      isDark
        ? lit
          ? 'border-purple-300/75 bg-purple-500/20 text-white shadow-sm'
          : 'border-white/12 bg-white/[0.04] text-slate-300 hover:border-white/25'
        : lit
          ? 'border-primary/60 bg-accent text-foreground shadow-xs'
          : 'border-border bg-card text-muted-foreground hover:border-border/90',
    );

  const stepCaptionMap: Record<PipelineStep, string> = {
    request: t('pipelineCaptionRequest'),
    router: t('pipelineCaptionRouter'),
    ai: t('pipelineCaptionAi'),
    knowledge: t('pipelineCaptionKnowledge'),
    actions: t('pipelineCaptionActions'),
    reply: t('pipelineCaptionReply'),
  };

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg border p-3 select-none',
        isDark
          ? 'border-white/10 bg-[#141526]/70 text-white'
          : 'border-border bg-muted/25 text-foreground',
        className,
      )}
      onMouseLeave={() => setPinnedStep(null)}
    >
      <div className="relative h-44 w-full">
        <svg className="h-full w-full" viewBox="0 0 360 210" preserveAspectRatio="xMidYMid meet">
          <title>{t('heroFigureLabelAi')}</title>
          <defs>
            <pattern id={patternId} width="16" height="16" patternUnits="userSpaceOnUse">
              <circle
                cx="1.5"
                cy="1.5"
                r="0.7"
                fill="currentColor"
                className={isDark ? 'text-white/10' : 'text-border'}
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />

          {/* Base connector rails */}
          <g
            fill="none"
            stroke="currentColor"
            strokeWidth="1.15"
            className={isDark ? 'text-white/15' : 'text-border'}
          >
            <path d="M 72 105 L 116 105" />
            <path d="M 140 105 L 182 105" />
            <path d="M 212 79 L 212 44 L 274 44" />
            <path d="M 212 131 L 212 166 L 274 166" />
          </g>

          {/* Animated active signal path */}
          {FLOW_PATHS.filter((path) => path.step === step).map((path) => (
            <path
              key={`${path.id}:${step}`}
              d={path.d}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              className={cn(isDark ? 'text-purple-300' : 'text-primary', 'repix-flow-stroke')}
            />
          ))}

          {/* Node: Request */}
          <foreignObject x="16" y="77" width="56" height="56" className="overflow-visible">
            <button
              type="button"
              onMouseEnter={() => setPinnedStep('request')}
              onClick={() => setPinnedStep('request')}
              className={cn('size-14', nodeBoxClass(isNodeLit('request')))}
            >
              <ChatRoundDotsIcon aria-hidden="true" className="size-4" />
              <span className="mt-1 text-[8px] font-medium tracking-wide">
                {t('pipelineNodeRequest')}
              </span>
            </button>
          </foreignObject>

          {/* Node: Router */}
          <foreignObject x="116" y="93" width="24" height="24" className="overflow-visible">
            <button
              type="button"
              aria-label={t('pipelineNodeRouter')}
              onMouseEnter={() => setPinnedStep('router')}
              onClick={() => setPinnedStep('router')}
              className={cn(
                'flex size-6 items-center justify-center rounded-full border transition-all duration-300',
                isNodeLit('router')
                  ? 'border-purple-300 bg-purple-500/25'
                  : isDark
                    ? 'border-white/25 bg-[#141526]'
                    : 'border-border bg-card',
              )}
            >
              <span
                className={cn(
                  'size-2 rounded-full transition-colors',
                  isNodeLit('router') ? 'bg-purple-300' : 'bg-slate-500',
                )}
              />
            </button>
          </foreignObject>

          {/* Node: Repix AI */}
          <foreignObject x="182" y="77" width="60" height="56" className="overflow-visible">
            <button
              type="button"
              onMouseEnter={() => setPinnedStep('ai')}
              onClick={() => setPinnedStep('ai')}
              className={cn('h-14 w-[60px]', nodeBoxClass(isNodeLit('ai')))}
            >
              <StarsMinimalisticIcon aria-hidden="true" className="size-4" />
              <span className="mt-1 text-[8px] font-semibold tracking-wide">Repix AI</span>
            </button>
          </foreignObject>

          {/* Node: Knowledge Base */}
          <foreignObject x="274" y="16" width="70" height="56" className="overflow-visible">
            <button
              type="button"
              onMouseEnter={() => setPinnedStep('knowledge')}
              onClick={() => setPinnedStep('knowledge')}
              className={cn('h-14 w-[70px]', nodeBoxClass(isNodeLit('knowledge')))}
            >
              <NotebookBookmarkIcon aria-hidden="true" className="size-4" />
              <span className="mt-1 text-[8px] font-medium tracking-wide">
                {t('pipelineNodeKnowledge')}
              </span>
            </button>
          </foreignObject>

          {/* Node: CRM Actions & Approvals */}
          <foreignObject x="274" y="138" width="70" height="56" className="overflow-visible">
            <button
              type="button"
              onMouseEnter={() => setPinnedStep('actions')}
              onClick={() => setPinnedStep('actions')}
              className={cn('h-14 w-[70px]', nodeBoxClass(isNodeLit('actions')))}
            >
              <span className="flex items-center gap-0.5">
                <BoltIcon aria-hidden="true" className="size-3.5" />
                <ShieldUserIcon aria-hidden="true" className="size-3.5" />
              </span>
              <span className="mt-1 text-[8px] font-medium tracking-wide">
                {t('pipelineNodeActions')}
              </span>
            </button>
          </foreignObject>
        </svg>
      </div>

      {/* Quiet architectural caption bar */}
      <div
        className={cn(
          'mt-2 flex items-center gap-2 border-t pt-2 text-xs',
          isDark ? 'border-white/10 text-slate-300' : 'border-border/70 text-muted-foreground',
        )}
      >
        <span className="size-1.5 shrink-0 rounded-full bg-emerald-400/90" />
        <span className="truncate font-normal">{stepCaptionMap[step]}</span>
      </div>
    </div>
  );
}
