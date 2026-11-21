import type { ActionRiskTier, ExecutionMode } from '@repix/contracts';

export type StudioTab = 'systems' | 'actions' | 'approvals' | 'audit';

export const MODE_LABELS: Record<ExecutionMode, { ar: string; en: string }> = {
  browser_proxy: {
    ar: 'المستوى ١ · بروكسي المتصفح (بدون كود)',
    en: 'Level 1 · Browser Proxy (Zero Backend Code)',
  },
  user_token_passthrough: {
    ar: 'المستوى ٢ · تمرير توكن المستخدم',
    en: 'Level 2 · User Token Passthrough',
  },
  server_act_as: {
    ar: 'المستوى ٣ · توقيع السيرفر الكامل (HMAC + JWT)',
    en: 'Level 3 · Signed Server Act-As (HMAC + JWT)',
  },
};

export const RISK_LABELS: Record<ActionRiskTier, { ar: string; en: string }> = {
  tier_0_read: { ar: 'قراءة تلقائية (Tier 0)', en: 'Auto Read (Tier 0)' },
  tier_1_write_low: { ar: 'كتابة بتأكيد الموظف (Tier 1)', en: 'User Confirm Write (Tier 1)' },
  tier_2_write_high: { ar: 'كتابة بموافقة مدير (Tier 2)', en: 'Manager Approval (Tier 2)' },
  tier_3_blocked: { ar: 'محظور للذكاء الاصطناعي (Tier 3)', en: 'Blocked (Tier 3)' },
};

export function splitCsvList(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}
