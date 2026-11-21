import { Injectable } from '@nestjs/common';
import {
  KnowledgeEntryType,
  LanguageCode,
  PolicyKind,
  type CreateKnowledgeEntryInput,
  type SeedSampleKnowledgeResultDto,
  type WorkspaceSummaryDto,
} from '@repix/contracts';
import {
  KnowledgeService,
  type KnowledgeActor,
  type KnowledgeViewer,
} from './knowledge.service.js';

function sampleEntriesFor(language: LanguageCode): CreateKnowledgeEntryInput[] {
  if (language === LanguageCode.English) {
    return [
      {
        type: KnowledgeEntryType.Service,
        approve: true,
        content: {
          name: 'Initial Consultation',
          description: 'Full assessment and tailored action plan with a specialist.',
          group: 'Consultations',
          durationMinutes: 30,
          price: { kind: 'fixed', amountMinor: 35000 },
        },
      },
      {
        type: KnowledgeEntryType.Service,
        approve: true,
        content: {
          name: 'Standard Service Package',
          description: 'Complete end-to-end delivery including follow-up support.',
          group: 'Packages',
          durationMinutes: 60,
          price: { kind: 'range', minMinor: 150000, maxMinor: 250000 },
        },
      },
      {
        type: KnowledgeEntryType.Policy,
        approve: true,
        content: {
          kind: PolicyKind.Cancellation,
          title: 'Cancellation & Rescheduling Policy',
          body: 'Appointments can be rescheduled or cancelled free of charge up to 24 hours in advance. Discounts above 10% require manager approval.',
        },
      },
      {
        type: KnowledgeEntryType.Faq,
        approve: true,
        content: {
          question: 'How do I book an appointment or request a quote?',
          answer:
            'Share your preferred date, service name, and phone number. Our team confirms bookings within 2 business hours.',
        },
      },
    ];
  }

  return [
    {
      type: KnowledgeEntryType.Service,
      approve: true,
      content: {
        name: 'جلسة استشارة وتقييم مبدئي',
        description: 'فحص شامل وخطة عمل مخصصة حسب احتياج العميل.',
        group: 'الاستشارات',
        durationMinutes: 30,
        price: { kind: 'fixed', amountMinor: 35000 },
      },
    },
    {
      type: KnowledgeEntryType.Service,
      approve: true,
      content: {
        name: 'الباقة الأساسية المتكاملة',
        description: 'تنفيذ كامل للخدمة مع متابعة مجانية بعد التسليم.',
        group: 'الباقات',
        durationMinutes: 60,
        price: { kind: 'range', minMinor: 150000, maxMinor: 250000 },
      },
    },
    {
      type: KnowledgeEntryType.Policy,
      approve: true,
      content: {
        kind: PolicyKind.Cancellation,
        title: 'سياسة الإلغاء وتعديل المواعيد',
        body: 'يمكن تعديل أو إلغاء الحجز مجاناً قبل الموعد بـ 24 ساعة على الأقل. أي خصم يتجاوز 10% يتطلب موافقة المدير.',
      },
    },
    {
      type: KnowledgeEntryType.Faq,
      approve: true,
      content: {
        question: 'كيف يمكنني الحجز أو طلب عرض سعر؟',
        answer:
          'أرسل اسم الخدمة المطلوبة والموعد المناسب ورقم التواصل، وسيتم تأكيد الحجز خلال ساعتي عمل.',
      },
    },
  ];
}

/**
 * Seeds realistic, approved sample knowledge entries for a brand-new workspace so owners
 * can test grounded AI answers and citations in under 15 seconds. Idempotent when approved
 * entries already exist.
 */
@Injectable()
export class KnowledgeDemoSeederService {
  constructor(private readonly knowledge: KnowledgeService) {}

  async seedSample(
    workspace: WorkspaceSummaryDto,
    actor: KnowledgeActor,
    viewer: KnowledgeViewer,
  ): Promise<SeedSampleKnowledgeResultDto> {
    const alreadyHasKnowledge = await this.knowledge.hasApprovedEntry(workspace.id);
    if (alreadyHasKnowledge) {
      return { createdCount: 0, skipped: true };
    }

    const entries = sampleEntriesFor(workspace.defaultLanguage);
    await Promise.all(
      entries.map((input) => this.knowledge.create(workspace.id, actor, viewer, input)),
    );
    return { createdCount: entries.length, skipped: false };
  }
}
