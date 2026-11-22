import { KnowledgeEntryState, KnowledgeEntryType, type KnowledgeEntryDto } from '@repix/contracts';
import { describe, expect, it } from 'vitest';
import {
  DETERMINISTIC_SOLVER_MODEL,
  DETERMINISTIC_SOLVER_PROVIDER,
  trySolveKnowledgeDeterministically,
} from './deterministic-knowledge-solver.js';

const NOW = '2026-11-22T08:00:00.000Z';

function makeBase() {
  return {
    state: KnowledgeEntryState.Approved,
    version: 1,
    branchName: null,
    closureStatus: null,
    createdAt: NOW,
    updatedAt: NOW,
    approvedAt: NOW,
    pendingAt: null,
    createdByName: 'Admin',
    updatedByName: 'Admin',
    approvedByName: 'Admin',
    pendingByName: null,
    pendingContent: null,
  };
}

const SAMPLE_ENTRIES: KnowledgeEntryDto[] = [
  {
    ...makeBase(),
    id: 'svc-1',
    type: KnowledgeEntryType.Service,
    content: {
      name: 'Teeth Whitening',
      description: '45-minute laser session',
      group: null,
      price: { kind: 'fixed', amountMinor: 250_000 },
      durationMinutes: 45,
    },
  },
  {
    ...makeBase(),
    id: 'pol-1',
    type: KnowledgeEntryType.Policy,
    content: {
      kind: 'cancellation',
      title: 'Cancellation Policy',
      body: 'Free rescheduling up to 12 hours before the appointment.',
    },
  },
  {
    ...makeBase(),
    id: 'faq-1',
    type: KnowledgeEntryType.Faq,
    content: {
      question: 'Do you accept medical insurance cards?',
      answer: 'Yes, we accept AXA, MetLife, and Bupa medical insurance cards.',
    },
  },
  {
    ...makeBase(),
    id: 'br-1',
    type: KnowledgeEntryType.Branch,
    content: {
      name: 'Maadi Branch',
      area: 'Maadi',
      streetAddress: 'Road 9, Building 14',
      phone: '+201001234567',
      mapLink: null,
      workingHours: null,
    },
  },
];

describe('trySolveKnowledgeDeterministically (039-hybrid-solver-and-open-source-ai)', () => {
  it('answers Arabic policy catalog questions at $0 with exact citations', () => {
    const result = trySolveKnowledgeDeterministically({
      workspaceName: 'Amazon marine CRM',
      locale: 'ar',
      message: 'ما هي سياسات الشركة المعتمدة؟',
      entries: SAMPLE_ENTRIES,
      profileBlock: null,
    });

    expect(result).not.toBeNull();
    expect(result?.provider).toBe(DETERMINISTIC_SOLVER_PROVIDER);
    expect(result?.model).toBe(DETERMINISTIC_SOLVER_MODEL);
    expect(result?.reply).toContain('Cancellation Policy');
    expect(result?.citations).toEqual([
      { id: 'pol-1', title: 'Cancellation Policy', type: 'policy' },
    ]);
  });

  it('answers service & price queries with formatted EGP prices and citations', () => {
    const result = trySolveKnowledgeDeterministically({
      workspaceName: 'Noor Clinic',
      locale: 'en',
      message: 'Summarize our approved services and prices',
      entries: SAMPLE_ENTRIES,
      profileBlock: null,
    });

    expect(result).not.toBeNull();
    expect(result?.reply).toContain('Teeth Whitening');
    expect(result?.reply).toContain('2500 EGP');
    expect(result?.citations).toEqual([{ id: 'svc-1', title: 'Teeth Whitening', type: 'service' }]);
  });

  it('answers high-confidence FAQ questions directly without calling an LLM', () => {
    const result = trySolveKnowledgeDeterministically({
      workspaceName: 'Noor Clinic',
      locale: 'en',
      message: 'Do you accept medical insurance cards here?',
      entries: SAMPLE_ENTRIES,
      profileBlock: null,
    });

    expect(result).not.toBeNull();
    expect(result?.reply).toBe('Yes, we accept AXA, MetLife, and Bupa medical insurance cards.');
    expect(result?.citations).toEqual([
      { id: 'faq-1', title: 'Do you accept medical insurance cards?', type: 'faq' },
    ]);
  });

  it('hands off open-ended drafting or comparison prompts to the LLM', () => {
    const result = trySolveKnowledgeDeterministically({
      workspaceName: 'Noor Clinic',
      locale: 'en',
      message: 'Write an email comparing our services and policies for a VIP client',
      entries: SAMPLE_ENTRIES,
      profileBlock: null,
    });

    expect(result).toBeNull();
  });
});
