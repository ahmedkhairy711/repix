/**
 * User-friendly bilingual (AR/EN) field label, enum value, and smart date/time picker helpers
 * for Repix Copilot confirmation cards, result summaries, and approval requests.
 */

export type CopilotLocale = 'ar' | 'en';

export type SmartInputKind =
  'boolean' | 'enum' | 'datetime-local' | 'date' | 'number' | 'textarea' | 'text';

export interface SmartFieldMeta {
  label: string;
  required: boolean;
  inputKind: SmartInputKind;
  enumOptions: Array<{ value: string; label: string }>;
}

const FIELD_LABELS: Readonly<Record<string, { ar: string; en: string }>> = {
  title: { ar: 'العنوان', en: 'Title' },
  task_title: { ar: 'عنوان المهمة', en: 'Task Title' },
  subject: { ar: 'الموضوع', en: 'Subject' },
  name: { ar: 'الاسم', en: 'Name' },
  full_name: { ar: 'الاسم الكامل', en: 'Full Name' },
  client_name: { ar: 'اسم العميل', en: 'Client Name' },
  customer_name: { ar: 'اسم العميل', en: 'Customer Name' },
  company_name: { ar: 'اسم الشركة', en: 'Company Name' },
  type: { ar: 'النوع', en: 'Type' },
  task_type: { ar: 'نوع المهمة', en: 'Task Type' },
  category: { ar: 'التصنيف', en: 'Category' },
  status: { ar: 'الحالة', en: 'Status' },
  priority: { ar: 'الأولوية', en: 'Priority' },
  due_date: { ar: 'تاريخ ووقت الاستحقاق', en: 'Due Date & Time' },
  due_at: { ar: 'تاريخ ووقت الاستحقاق', en: 'Due Date & Time' },
  due_datetime: { ar: 'تاريخ ووقت الاستحقاق', en: 'Due Date & Time' },
  deadline: { ar: 'الموعد النهائي', en: 'Deadline' },
  scheduled_at: { ar: 'موعد الجدولة', en: 'Scheduled Time' },
  start_date: { ar: 'تاريخ البداية', en: 'Start Date' },
  end_date: { ar: 'تاريخ النهاية', en: 'End Date' },
  starts_on: { ar: 'يبدأ في', en: 'Starts On' },
  ends_on: { ar: 'ينتهي في', en: 'Ends On' },
  date: { ar: 'التاريخ', en: 'Date' },
  description: { ar: 'الوصف', en: 'Description' },
  notes: { ar: 'ملاحظات', en: 'Notes' },
  note: { ar: 'ملاحظة', en: 'Note' },
  content: { ar: 'المحتوى', en: 'Content' },
  body: { ar: 'التفاصيل', en: 'Details' },
  comment: { ar: 'تعليق', en: 'Comment' },
  reason: { ar: 'السبب', en: 'Reason' },
  phone: { ar: 'رقم الهاتف', en: 'Phone Number' },
  mobile: { ar: 'رقم الجوال', en: 'Mobile Number' },
  email: { ar: 'البريد الإلكتروني', en: 'Email' },
  address: { ar: 'العنوان', en: 'Address' },
  city: { ar: 'المدينة', en: 'City' },
  country: { ar: 'الدولة', en: 'Country' },
  client_id: { ar: 'رقم العميل', en: 'Client ID' },
  customer_id: { ar: 'رقم العميل', en: 'Customer ID' },
  lead_id: { ar: 'رقم العميل المحتمل', en: 'Lead ID' },
  shipment_id: { ar: 'رقم الشحنة', en: 'Shipment ID' },
  invoice_id: { ar: 'رقم الفاتورة', en: 'Invoice ID' },
  order_id: { ar: 'رقم الطلب', en: 'Order ID' },
  task_id: { ar: 'رقم المهمة', en: 'Task ID' },
  assigned_to: { ar: 'المسؤول', en: 'Assigned To' },
  assignee_id: { ar: 'المسؤول', en: 'Assigned To' },
  owner_id: { ar: 'المالك', en: 'Owner' },
  amount: { ar: 'المبلغ', en: 'Amount' },
  price: { ar: 'السعر', en: 'Price' },
  total: { ar: 'الإجمالي', en: 'Total' },
  discount: { ar: 'الخصم', en: 'Discount' },
  currency: { ar: 'العملة', en: 'Currency' },
  quantity: { ar: 'الكمية', en: 'Quantity' },
  origin: { ar: 'نقطة الانطلاق', en: 'Origin' },
  destination: { ar: 'الوجهة', en: 'Destination' },
  reference: { ar: 'المرجع', en: 'Reference' },
  code: { ar: 'الكود', en: 'Code' },
};

const ENUM_LABELS: Readonly<Record<string, { ar: string; en: string }>> = {
  general: { ar: 'عام', en: 'General' },
  call: { ar: 'مكالمة', en: 'Call' },
  meeting: { ar: 'اجتماع', en: 'Meeting' },
  follow_up: { ar: 'متابعة', en: 'Follow-up' },
  followup: { ar: 'متابعة', en: 'Follow-up' },
  email: { ar: 'بريد إلكتروني', en: 'Email' },
  whatsapp: { ar: 'واتساب', en: 'WhatsApp' },
  visit: { ar: 'زيارة', en: 'Visit' },
  quote: { ar: 'عرض سعر', en: 'Quote' },
  quotation: { ar: 'عرض سعر', en: 'Quotation' },
  documents: { ar: 'مستندات', en: 'Documents' },
  internal: { ar: 'داخلي', en: 'Internal' },
  other: { ar: 'أخرى', en: 'Other' },
  shipment: { ar: 'شحنة', en: 'Shipment' },
  low: { ar: 'منخفضة', en: 'Low' },
  medium: { ar: 'متوسطة', en: 'Medium' },
  normal: { ar: 'عادية', en: 'Normal' },
  high: { ar: 'عالية', en: 'High' },
  urgent: { ar: 'عاجلة', en: 'Urgent' },
  todo: { ar: 'قيد الانتظار', en: 'To Do' },
  pending: { ar: 'معلّقة', en: 'Pending' },
  open: { ar: 'مفتوحة', en: 'Open' },
  in_progress: { ar: 'قيد التنفيذ', en: 'In Progress' },
  done: { ar: 'مكتملة', en: 'Done' },
  completed: { ar: 'مكتملة', en: 'Completed' },
  closed: { ar: 'مغلقة', en: 'Closed' },
  cancelled: { ar: 'ملغاة', en: 'Cancelled' },
  canceled: { ar: 'ملغاة', en: 'Cancelled' },
  active: { ar: 'نشط', en: 'Active' },
  inactive: { ar: 'غير نشط', en: 'Inactive' },
  draft: { ar: 'مسودة', en: 'Draft' },
  approved: { ar: 'معتمد', en: 'Approved' },
  rejected: { ar: 'مرفوض', en: 'Rejected' },
};

const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;
const ISO_DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

function toPlainObject(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return Object.fromEntries(Object.entries(value));
}

function cleanHumanLabel(raw: string): string {
  return raw
    .replace(/\biso[-\s]?8601\b/gi, '')
    .replace(/[.。:：]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function titleCaseKey(key: string): string {
  return key
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function localizeFieldLabel(
  fieldKey: string,
  propObj: Record<string, unknown> | null,
  locale: CopilotLocale,
): string {
  // 1. Explicit bilingual schema extensions (`x-label-ar`, `x-label-en`)
  const explicitKey = locale === 'ar' ? 'x-label-ar' : 'x-label-en';
  const explicit = propObj?.[explicitKey];
  if (typeof explicit === 'string' && explicit.trim().length > 0) {
    return cleanHumanLabel(explicit);
  }

  const title =
    typeof propObj?.title === 'string' && propObj.title.trim().length > 0
      ? cleanHumanLabel(propObj.title)
      : null;

  // 2. If schema provides a localized title matching the active language, respect it
  if (title && (locale === 'en' || /[\u0600-\u06FF]/.test(title))) {
    return title;
  }

  // 3. Curated bilingual CRM dictionary (keeps Arabic UI free of English OpenAPI developer labels)
  const normalizedKey = fieldKey.trim().toLowerCase();
  const known = FIELD_LABELS[normalizedKey];
  if (known) {
    return known[locale];
  }

  // 4. Fallback to cleaned OpenAPI title/description (in EN) or humanized key
  if (title) {
    return title;
  }

  if (locale === 'en') {
    const desc =
      typeof propObj?.description === 'string' && propObj.description.trim().length > 0
        ? cleanHumanLabel(propObj.description)
        : null;
    if (desc && desc.length <= 44) {
      return desc;
    }
  }

  return titleCaseKey(fieldKey);
}

export function localizeEnumValue(rawValue: string, locale: CopilotLocale): string {
  const known = ENUM_LABELS[rawValue.trim().toLowerCase()];
  if (known) {
    return known[locale];
  }
  return titleCaseKey(rawValue);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isoToDateTimeLocal(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  // Already in `YYYY-MM-DDTHH:mm` local format
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed.slice(0, 16);
  }
  const year = parsed.getFullYear();
  const month = pad2(parsed.getMonth() + 1);
  const day = pad2(parsed.getDate());
  const hours = pad2(parsed.getHours());
  const minutes = pad2(parsed.getMinutes());
  return `${String(year)}-${month}-${day}T${hours}:${minutes}`;
}

export function dateTimeLocalToIso(localVal: string): string {
  const trimmed = localVal.trim();
  if (!trimmed) {
    return '';
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }
  return parsed.toISOString();
}

export function isoToDateOnly(raw: string): string {
  const trimmed = raw.trim();
  if (ISO_DATE_ONLY_RE.test(trimmed)) {
    return trimmed;
  }
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  return match?.[1] ?? trimmed;
}

export function resolveSmartFieldMeta(
  previewSchema: Record<string, unknown> | undefined,
  fieldKey: string,
  rawVal: string,
  locale: CopilotLocale,
): SmartFieldMeta {
  const requiredList = Array.isArray(previewSchema?.required)
    ? previewSchema.required.filter((item): item is string => typeof item === 'string')
    : [];
  const props = toPlainObject(previewSchema?.properties);
  const propObj = toPlainObject(props ? props[fieldKey] : null);

  const label = localizeFieldLabel(fieldKey, propObj, locale);
  const rawType = typeof propObj?.type === 'string' ? propObj.type : 'string';
  const format = typeof propObj?.format === 'string' ? propObj.format.toLowerCase() : '';
  const description =
    typeof propObj?.description === 'string' ? propObj.description.toLowerCase() : '';
  const enumRaw = Array.isArray(propObj?.enum) ? propObj.enum.map((v) => String(v)) : [];
  const lowerKey = fieldKey.toLowerCase();

  let inputKind: SmartInputKind = 'text';
  if (rawType === 'boolean') {
    inputKind = 'boolean';
  } else if (enumRaw.length > 0) {
    inputKind = 'enum';
  } else if (rawType === 'number' || rawType === 'integer') {
    inputKind = 'number';
  } else if (
    format === 'date-time' ||
    ISO_DATETIME_RE.test(rawVal.trim()) ||
    lowerKey.endsWith('_at') ||
    lowerKey.endsWith('_datetime') ||
    lowerKey === 'deadline' ||
    description.includes('date/time') ||
    description.includes('datetime') ||
    description.includes('iso-8601') ||
    description.includes('iso 8601') ||
    description.includes('timestamp')
  ) {
    inputKind = 'datetime-local';
  } else if (
    format === 'date' ||
    ISO_DATE_ONLY_RE.test(rawVal.trim()) ||
    lowerKey.endsWith('_date') ||
    lowerKey.endsWith('_on') ||
    lowerKey === 'date' ||
    lowerKey === 'birthday'
  ) {
    inputKind = 'date';
  } else if (
    lowerKey === 'content' ||
    lowerKey === 'description' ||
    lowerKey === 'notes' ||
    lowerKey === 'note' ||
    lowerKey === 'body' ||
    lowerKey === 'comment' ||
    rawVal.length > 60
  ) {
    inputKind = 'textarea';
  }

  return {
    label,
    required: requiredList.includes(fieldKey),
    inputKind,
    enumOptions: enumRaw.map((value) => ({
      value,
      label: localizeEnumValue(value, locale),
    })),
  };
}

export interface OptionalSchemaFieldOption {
  key: string;
  label: string;
  defaultValue: string;
  inputKind: SmartInputKind;
}

function defaultValueForOptionalField(meta: SmartFieldMeta): string {
  if (meta.inputKind === 'enum' && meta.enumOptions.length > 0) {
    const neutralOption = meta.enumOptions.find(
      (opt) => opt.value === 'normal' || opt.value === 'medium' || opt.value === 'general',
    );
    return neutralOption?.value ?? meta.enumOptions[0]?.value ?? '';
  }
  if (meta.inputKind === 'datetime-local') {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    tomorrow.setMinutes(0, 0, 0);
    return tomorrow.toISOString();
  }
  if (meta.inputKind === 'date') {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return tomorrow.toISOString().slice(0, 10);
  }
  if (meta.inputKind === 'boolean') {
    return 'false';
  }
  return '';
}

function optionalFieldPriority(key: string, inputKind: SmartInputKind): number {
  const lower = key.toLowerCase();
  if (inputKind === 'enum') {
    return 1;
  }
  if (inputKind === 'datetime-local' || inputKind === 'date') {
    return 2;
  }
  if (lower === 'notes' || lower === 'note' || lower === 'description') {
    return 3;
  }
  return 4;
}

/**
 * Discovers user-friendly optional fields defined in `previewSchema` that are not yet
 * populated in the current proposal, so employees can add them in 1 tap (`+ Priority`,
 * `+ Due Date & Time`, `+ Notes`) without opening a full form unless desired.
 */
export function listOptionalSchemaFields(
  previewSchema: Record<string, unknown> | undefined,
  presentKeys: ReadonlySet<string>,
  locale: CopilotLocale,
  maxItems = 4,
): OptionalSchemaFieldOption[] {
  const props = toPlainObject(previewSchema?.properties);
  if (!props) {
    return [];
  }
  const candidates: Array<OptionalSchemaFieldOption & { priority: number }> = [];
  for (const key of Object.keys(props)) {
    if (presentKeys.has(key)) {
      continue;
    }
    const lower = key.toLowerCase();
    // Skip raw relational foreign keys that need ID lookups instead of manual typing
    if (lower.endsWith('_id') || lower === 'related_type' || lower === 'related_id') {
      continue;
    }
    const meta = resolveSmartFieldMeta(previewSchema, key, '', locale);
    candidates.push({
      key,
      label: meta.label,
      defaultValue: defaultValueForOptionalField(meta),
      inputKind: meta.inputKind,
      priority: optionalFieldPriority(key, meta.inputKind),
    });
  }

  candidates.sort((a, b) => a.priority - b.priority);
  return candidates.slice(0, maxItems).map(({ priority: _p, ...rest }) => rest);
}

export function formatHumanDisplayValue(rawValue: unknown, locale: CopilotLocale): string {
  if (rawValue === null || rawValue === undefined) {
    return '—';
  }
  if (typeof rawValue === 'boolean') {
    if (locale === 'ar') {
      return rawValue ? 'نعم' : 'لا';
    }
    return rawValue ? 'Yes' : 'No';
  }
  if (typeof rawValue === 'number') {
    return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US').format(rawValue);
  }
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (ISO_DATETIME_RE.test(trimmed)) {
      const parsed = new Date(trimmed);
      if (!Number.isNaN(parsed.getTime())) {
        return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(parsed);
      }
    }
    if (ISO_DATE_ONLY_RE.test(trimmed)) {
      const parsed = new Date(`${trimmed}T00:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
          dateStyle: 'medium',
        }).format(parsed);
      }
    }
    const knownEnum = ENUM_LABELS[trimmed.toLowerCase()];
    if (knownEnum) {
      return knownEnum[locale];
    }
    return trimmed;
  }
  return JSON.stringify(rawValue);
}
