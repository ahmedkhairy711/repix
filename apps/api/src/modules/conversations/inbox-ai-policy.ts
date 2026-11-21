/**
 * Deterministic safety guardrails and lightweight signal extractors for grounded inbox AI replies
 * (`021-inbox-grounded-ai-reply`).
 *
 * These run BEFORE any LLM call so human takeover requests and sensitive/medical questions fail
 * safe immediately without consuming tokens or risking an unsafe draft (Constitution §3.6).
 */

const ARABIC_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(ARABIC_DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

const HUMAN_HANDOFF_PATTERNS: readonly RegExp[] = [
  // English explicit requests for a human agent
  /\b(talk|speak|chat|connect|transfer)\s+(to|with)\s+(an?\s+)?(human|person|agent|representative|someone|staff|support|manager)\b/,
  /\b(human\s+agent|real\s+person|live\s+agent|customer\s+service\s+agent|speak\s+to\s+someone)\b/,
  /\b(escalate|supervisor|manager)\s+(please|now)\b/,
  // Arabic explicit requests for a human agent (post-normalization: أإآ→ا, ة→ه, ى→ي)
  /(عايز|عاوز|محتاج|اريد|ممكن|ينفع)\s+(اكلم|اتكلم|التحدث|اتواصل)\s+(مع\s+)?(موظف|حد|انسان|بني ادم|شخص|خدمه العملاء|الدعم|الاداره|مدير)/,
  /(ت?حولني|ت?وصلني|كلمني)\s+(ل|مع|علي)?\s*(موظف|حد|خدمه العملاء|الدعم|انسان|شخص)/,
  /(موظف\s+خدمه\s+العملاء|حد\s+من\s+خدمه\s+العملاء|مش\s+عايز\s+بوت|مش\s+روبوت|بشري)/,
];

const SENSITIVE_OR_MEDICAL_PATTERNS: readonly RegExp[] = [
  // English medical / clinical / legal triggers
  /\b(diagnos(e|is)|prescri(be|ption)|dosage|side\s+effects?|medical\s+advice|antibiotic|symptom(s)?|chest\s+pain|bleeding|emergency|pregnant|overdose)\b/,
  /\b(lawsuit|lawyer|attorney|legal\s+action|sue\s+you|police\s+report)\b/,
  // Arabic medical / clinical / legal triggers (post-normalization)
  /(تشخيص|وصفه\s+طبيه|روشته|جرعه|الجرعه|مضاد\s+حيوي|اثار\s+جانبيه|استشاره\s+طبيه|اعراض\s+مرض|نزيف|الم\s+في\s+الصدر|حامل\s+ينفع\s+اخد|ينفع\s+اخد\s+دواء|اخد\s+علاج\s+ايه)/,
  /(محامي|قضيه|شكوي\s+قانونيه|بلاغ|محكمه|حمايه\s+المستهلك)/,
];

/** Matches Egyptian mobile numbers (010/011/012/015, optionally prefixed with +20/20) or E.164 international phones. */
const PHONE_REGEX =
  /(?:\+?20[\s.-]?0?1[0125][\s.-]?\d{4}[\s.-]?\d{4}|01[0125][\s.-]?\d{4}[\s.-]?\d{4}|\+[1-9]\d{1,2}[\s.-]?\d{3,4}[\s.-]?\d{3,5})/;

/** Returns true when the customer explicitly asks to speak with a human agent. */
export function detectCustomerHandoffRequest(text: string): boolean {
  const normalized = normalizeForMatch(text);
  if (!normalized) {
    return false;
  }
  return HUMAN_HANDOFF_PATTERNS.some((pattern) => pattern.test(normalized));
}

/** Returns true when the message asks for medical diagnosis/prescriptions or raises legal threats. */
export function detectSensitiveOrMedicalTopic(text: string): boolean {
  const normalized = normalizeForMatch(text);
  if (!normalized) {
    return false;
  }
  return SENSITIVE_OR_MEDICAL_PATTERNS.some((pattern) => pattern.test(normalized));
}

/** Extracts the most recent phone number shared by the customer in inbound messages, if any. */
export function extractLeadPhoneSignal(
  messages: ReadonlyArray<{ direction: string; text: string | null }>,
): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message || message.direction !== 'inbound' || !message.text) {
      continue;
    }
    const match = PHONE_REGEX.exec(message.text);
    if (!match) {
      continue;
    }
    const compact = match[0].replace(/[\s.-]+/g, '');
    if (compact.length >= 10 && compact.length <= 16) {
      return compact;
    }
  }
  return null;
}
