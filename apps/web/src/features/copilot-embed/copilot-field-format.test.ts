import { describe, expect, it } from 'vitest';
import {
  dateTimeLocalToIso,
  formatHumanDisplayValue,
  isoToDateTimeLocal,
  listOptionalSchemaFields,
  localizeEnumValue,
  resolveSmartFieldMeta,
} from './copilot-field-format';

describe('copilot-field-format', () => {
  it('detects datetime-local picker for ISO-8601 descriptions/values and localizes labels in AR and EN', () => {
    const schema = {
      type: 'object',
      required: ['title', 'type'],
      properties: {
        due_date: { type: 'string', description: 'ISO-8601 due date/time.' },
        type: { type: 'string', enum: ['general', 'call', 'follow_up'] },
        title: { type: 'string', description: 'Task title.' },
      },
    };

    const arDue = resolveSmartFieldMeta(schema, 'due_date', '2026-11-22T12:00:00Z', 'ar');
    expect(arDue.inputKind).toBe('datetime-local');
    expect(arDue.label).toBe('تاريخ ووقت الاستحقاق');

    const enDue = resolveSmartFieldMeta(schema, 'due_date', '2026-11-22T12:00:00Z', 'en');
    expect(enDue.inputKind).toBe('datetime-local');
    expect(enDue.label).toBe('Due Date & Time');

    const arType = resolveSmartFieldMeta(schema, 'type', 'general', 'ar');
    expect(arType.inputKind).toBe('enum');
    expect(arType.label).toBe('النوع');
    expect(arType.enumOptions).toEqual([
      { value: 'general', label: 'عام' },
      { value: 'call', label: 'مكالمة' },
      { value: 'follow_up', label: 'متابعة' },
    ]);

    const arTitle = resolveSmartFieldMeta(schema, 'title', 'اختبار', 'ar');
    expect(arTitle.label).toBe('العنوان');
    expect(arTitle.required).toBe(true);
  });

  it('round-trips ISO-8601 <-> datetime-local cleanly and formats human values', () => {
    const local = isoToDateTimeLocal('2026-11-22T12:30:00.000Z');
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    const iso = dateTimeLocalToIso(local);
    expect(iso).toBe('2026-11-22T12:30:00.000Z');

    expect(localizeEnumValue('in_progress', 'ar')).toBe('قيد التنفيذ');
    expect(localizeEnumValue('in_progress', 'en')).toBe('In Progress');
    expect(formatHumanDisplayValue(true, 'ar')).toBe('نعم');
    expect(formatHumanDisplayValue('general', 'ar')).toBe('عام');
  });

  it('lists user-friendly optional schema fields not yet filled while skipping relational foreign keys', () => {
    const schema = {
      type: 'object',
      required: ['title', 'type'],
      properties: {
        title: { type: 'string' },
        type: { type: 'string', enum: ['general', 'call'] },
        priority: { type: 'string', enum: ['low', 'normal', 'high', 'urgent'] },
        due_at: { type: 'string', description: 'ISO-8601 due date/time.' },
        notes: { type: 'string' },
        related_type: { type: 'string', enum: ['client', 'shipment'] },
        related_id: { type: 'integer' },
      },
    };
    const optional = listOptionalSchemaFields(schema, new Set(['title', 'type']), 'ar');
    expect(optional.map((f) => f.key)).toEqual(['priority', 'due_at', 'notes']);
    expect(optional[0]?.defaultValue).toBe('normal');
    expect(optional[1]?.inputKind).toBe('datetime-local');
  });
});
