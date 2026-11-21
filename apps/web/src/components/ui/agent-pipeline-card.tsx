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
  strokeClass: string;
}

const FLOW_PATHS: readonly FlowPath[] = [
  { id: 'req-router', d: 'M 72 105 L 116 105', step: 'request', strokeClass: 'text-sky-400' },
  { id: 'router-ai', d: 'M 140 105 L 182 105', step: 'ai', strokeClass: 'text-violet-400' },
  {
    id: 'ai-kb',
    d: 'M 212 79 L 212 44 L 274 44',
    step: 'knowledge',
    strokeClass: 'text-fuchsia-400',
  },
  {
    id: 'ai-actions',
    d: 'M 212 131 L 212 166 L 274 166',
    step: 'actions',
    strokeClass: 'text-emerald-400',
  },
  { id: 'reply-back', d: 'M 182 105 L 72 105', step: 'reply', strokeClass: 'text-sky-400' },
];

export interface AgentPipelineCardProps {
  /** Visual surface treatment: `'dark'` for navy hero panels, `'surface'` for light/dark cards. */
  variant?: 'dark' | 'surface';
  className?: string;
}

/**
 * Interactive Repix AI Agent Pipeline diagram inspired by live node-graph bento cards.
 * Cycles smoothly across Request -> Router -> Repix AI <-> Knowledge Base / CRM Actions,
 * and allows hovering or clicking any node to inspect that stage.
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
    }, 1850);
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
          ? 'border-white/12 bg-white/[0.04] text-white'
          : 'border-border bg-muted/30 text-foreground',
        className,
      )}
      onMouseLeave={() => setPinnedStep(null)}
    >
      <div className="relative h-44 w-full">
        <svg className="h-full w-full" viewBox="0 0 360 210" preserveAspectRatio="xMidYMid meet">
          <title>{t('heroFigureLabelAi')}</title>
          <defs>
            <pattern id={patternId} width="14" height="14" patternUnits="userSpaceOnUse">
              <circle
                cx="1.5"
                cy="1.5"
                r="0.8"
                fill="currentColor"
                className={isDark ? 'text-white/12' : 'text-border'}
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />

          {/* Base connector rails */}
          <g
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            className={isDark ? 'text-white/18' : 'text-border'}
          >
            <path d="M 72 105 L 116 105" />
            <path d="M 140 105 L 182 105" />
            <path d="M 212 79 L 212 44 L 274 44" />
            <path d="M 212 131 L 212 166 L 274 166" />
          </g>

          {/* Animated active signal path */}
          {FLOW_PATHS.filter((path) => path.step === step).map((path) => (
            <g key={`${path.id}:${step}`}>
              <path
                d={path.d}
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeOpacity="0.25"
                className={cn(path.strokeClass, 'repix-flow-stroke')}
              />
              <path
                d={path.d}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                className={cn(path.strokeClass, 'repix-flow-stroke')}
              />
            </g>
          ))}

          {/* Node: Request */}
          <foreignObject x="16" y="77" width="56" height="56" className="overflow-visible">
            <button
              type="button"
              onMouseEnter={() => setPinnedStep('request')}
              onClick={() => setPinnedStep('request')}
              className={cn(
                'flex size-14 flex-col items-center justify-center rounded-xl border text-white transition-transform duration-300',
                'border-sky-400/70 bg-gradient-to-b from-sky-400 to-sky-600 shadow-sm',
                isNodeLit('request') ? 'scale-105 ring-2 ring-sky-300/60' : 'opacity-75',
              )}
            >
              <ChatRoundDotsIcon aria-hidden="true" className="size-5" />
              <span className="mt-0.5 text-[8px] font-semibold tracking-wide">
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
                'flex size-6 items-center justify-center rounded-full border-2 transition-all duration-300',
                isNodeLit('router')
                  ? 'scale-110 border-amber-400 bg-amber-400/25'
                  : isDark
                    ? 'border-white/30 bg-navy-950'
                    : 'border-border bg-card',
              )}
            >
              <span
                className={cn(
                  'size-2.5 rounded-full border border-dashed motion-safe:animate-spin',
                  isNodeLit('router') ? 'border-amber-300' : 'border-muted-foreground/60',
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
              className={cn(
                'flex h-14 w-[60px] flex-col items-center justify-center rounded-xl border text-white transition-transform duration-300',
                'border-purple-400/80 bg-gradient-to-b from-purple-500 to-indigo-700 shadow-md',
                isNodeLit('ai') ? 'scale-105 ring-2 ring-purple-300/70' : 'opacity-80',
              )}
            >
              <StarsMinimalisticIcon aria-hidden="true" className="size-5" />
              <span className="mt-0.5 text-[8px] font-semibold tracking-wide">Repix AI</span>
            </button>
          </foreignObject>

          {/* Node: Knowledge Base */}
          <foreignObject x="274" y="16" width="70" height="56" className="overflow-visible">
            <button
              type="button"
              onMouseEnter={() => setPinnedStep('knowledge')}
              onClick={() => setPinnedStep('knowledge')}
              className={cn(
                'flex h-14 w-[70px] flex-col items-center justify-center rounded-xl border text-white transition-transform duration-300',
                'border-fuchsia-400/70 bg-gradient-to-b from-fuchsia-500 to-purple-700 shadow-sm',
                isNodeLit('knowledge') ? 'scale-105 ring-2 ring-fuchsia-300/60' : 'opacity-75',
              )}
            >
              <NotebookBookmarkIcon aria-hidden="true" className="size-5" />
              <span className="mt-0.5 text-[8px] font-semibold tracking-wide">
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
              className={cn(
                'flex h-14 w-[70px] flex-col items-center justify-center rounded-xl border text-white transition-transform duration-300',
                'border-emerald-400/70 bg-gradient-to-b from-emerald-500 to-teal-700 shadow-sm',
                isNodeLit('actions') ? 'scale-105 ring-2 ring-emerald-300/60' : 'opacity-75',
              )}
            >
              <span className="flex items-center gap-0.5">
                <BoltIcon aria-hidden="true" className="size-4" />
                <ShieldUserIcon aria-hidden="true" className="size-3.5" />
              </span>
              <span className="mt-0.5 text-[8px] font-semibold tracking-wide">
                {t('pipelineNodeActions')}
              </span>
            </button>
          </foreignObject>
        </svg>
      </div>

      {/* Live pipeline telemetry bar */}
      <div
        className={cn(
          'mt-2 flex items-center gap-2 border-t pt-2 text-xs',
          isDark ? 'border-white/10 text-slate-200' : 'border-border/70 text-muted-foreground',
        )}
      >
        <span className="relative flex size-2 shrink-0 items-center justify-center">
          <span className="repix-pulse-ring absolute inset-0 rounded-full bg-emerald-400/60" />
          <span className="size-1.5 rounded-full bg-emerald-400" />
        </span>
        <span className="truncate font-medium">{stepCaptionMap[step]}</span>
      </div>
    </div>
  );
}
