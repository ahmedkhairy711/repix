import type { LanguageCode } from '@repix/contracts';

export interface LegalSection {
  heading: string;
  paragraphs: readonly string[];
}

export interface LegalDocumentContent {
  title: string;
  updatedLabel: string;
  summary: string;
  sections: readonly LegalSection[];
}

export function getPrivacyPolicyContent(locale: LanguageCode): LegalDocumentContent {
  if (locale === 'ar') {
    return {
      title: 'سياسة الخصوصية',
      updatedLabel: 'آخر تحديث: نوفمبر ٢٠٢٦',
      summary:
        'توضح هذه السياسة كيف تجمع منصة Repix بيانات حسابك وبيانات مساحة العمل ورسائل القنوات المتصلة وتُعالجها وتحميها.',
      sections: [
        {
          heading: '١. البيانات التي نجمعها',
          paragraphs: [
            'عند تسجيل الدخول عبر Google OAuth 2.0، نحصل فقط على اسمك وبريدك الإلكتروني الموثّق وصورة ملفك الشخصي لإنشاء حسابك وربطه بمساحة عملك.',
            'عند ربط قنوات WhatsApp Business Cloud API أو Facebook Messenger أو أنظمة CRM عبر Embedded Copilot، نعالج فقط الرسائل وسجلات التشغيل اللازمة لتقديم خدمة صندوق الوارد الموحّد والرد الذكي.',
          ],
        },
        {
          heading: '٢. عزل البيانات والتشفير',
          paragraphs: [
            'تخضع كل مساحة عمل لعزل تام على مستوى قاعدة البيانات (Tenant Isolation)، ولا يمكن لأي شركة أو مستخدم غير مصرح له الوصول إلى محادثات أو عملاء شركة أخرى.',
            'تُشفَّر مفاتيح القنوات وأسرار التكامل ومفاتيح الذكاء الاصطناعي الخاصة بالعميل (BYO-Key) في حالة السكون باستخدام AES-256-GCM بمفتاح تشفير منفصل خارج قاعدة البيانات، ولا نُخزِّن أو نُسجّل توكنات الجلسات المؤقتة للموظفين.',
          ],
        },
        {
          heading: '٣. معالجة الذكاء الاصطناعي والخصوصية',
          paragraphs: [
            'تعتمد ردود الذكاء الاصطناعي في صندوق الوارد على قاعدة المعرفة المعتمدة داخل مساحة عملك فقط، وتخضع ردود الـ Copilot لقوائم حقول مسموحة صريحة (Output Allowlist) لحجب الحقول الحساسة قبل إرسالها إلى مزوّد الذكاء الاصطناعي.',
            'لا تستخدم Repix بيانات عملائك لتدريب نماذج ذكاء اصطناعي عامة.',
          ],
        },
        {
          heading: '٤. الاحتفاظ بالبيانات وحقوقك',
          paragraphs: [
            'يمكن لمالك مساحة العمل حذف قنوات الاتصال أو تعديل قاعدة المعرفة أو طلب تصدير أو حذف بيانات مساحة العمل في أي وقت بالتواصل مع فريق الدعم عبر البريد الرسمي المعتمد لمساحة العمل.',
          ],
        },
      ],
    };
  }

  return {
    title: 'Privacy Policy',
    updatedLabel: 'Last updated: November 2026',
    summary:
      'This Privacy Policy explains how Repix collects, processes, and protects account information, workspace records, and connected channel messages.',
    sections: [
      {
        heading: '1. Information We Collect',
        paragraphs: [
          'When you sign in with Google OAuth 2.0, we receive your verified email address, display name, and profile avatar to authenticate your account and manage workspace membership.',
          'When your workspace connects official WhatsApp Business Cloud API, Meta Messenger Platform, or an external CRM via Embedded Copilot, we process only the messages, leads, and action execution metadata required to operate your inbox and assistant.',
        ],
      },
      {
        heading: '2. Tenant Isolation & Encryption',
        paragraphs: [
          'Every tenant record is strictly isolated by workspace membership and role-based access control (Owner, Admin, Agent). Cross-tenant access is blocked at the API layer.',
          'Channel access tokens, CRM signing secrets, and customer BYO-LLM keys are encrypted at rest with AES-256-GCM using keys stored outside PostgreSQL. Ephemeral employee passthrough tokens are never persisted or logged.',
        ],
      },
      {
        heading: '3. Grounded AI Processing',
        paragraphs: [
          'Inbox AI replies are strictly grounded in your approved Knowledge Base entries and halt immediately upon human takeover. Embedded Copilot responses pass through fail-closed field allowlists before reaching any AI model provider.',
          'Repix does not use customer conversations or workspace data to train foundation models.',
        ],
      },
      {
        heading: '4. Data Retention & Deletion',
        paragraphs: [
          'Workspace Owners can disconnect channels, revoke team access, or request full workspace data export and deletion at any time in accordance with applicable data protection laws.',
        ],
      },
    ],
  };
}

export function getTermsOfServiceContent(locale: LanguageCode): LegalDocumentContent {
  if (locale === 'ar') {
    return {
      title: 'شروط الاستخدام',
      updatedLabel: 'آخر تحديث: نوفمبر ٢٠٢٦',
      summary:
        'تحكم هذه الشروط استخدامك لمنصة Repix لإدارة محادثات العملاء والرد الذكي وتكاملات Embedded Copilot.',
      sections: [
        {
          heading: '١. نطاق الخدمة والاستخدام المشروع',
          paragraphs: [
            'توفّر Repix منصة B2B لإدارة محادثات WhatsApp Business Cloud API و Meta Messenger Platform ومساعد Copilot مدمج للأنظمة الداخلية عبر واجهات رسمية فقط.',
            'يلتزم العميل بالحصول على موافقات عملائه اللازمة قبل مراسلتهم والالتزام الكامل بسياسات Meta ومنع الرسائل المزعجة (Spam).',
          ],
        },
        {
          heading: '٢. مسؤولية الحساب والصلاحيات',
          paragraphs: [
            'يتحمل مالك مساحة العمل مسؤولية إدارة أدوار الفريق (مالك، مشرف، موظف)، ومراجعة محتوى قاعدة المعرفة المعتمدة، وتحديد مستويات الخطورة وقواعد الموافقات لإجراءات Embedded Copilot.',
          ],
        },
        {
          heading: '٣. الحدود الأمنية للذكاء الاصطناعي',
          paragraphs: [
            'أدوات الذكاء الاصطناعي في Repix مصممة كمساعد تشغيلي خاضع لإشراف بشري. يجب مراجعة الإجراءات عالية التأثير (Tier 2) عبر نظام الموافقات قبل تنفيذها، ولا تُعد ردود الذكاء الاصطناعي استشارة طبية أو قانونية أو مالية ملزمة.',
          ],
        },
        {
          heading: '٤. التوافر والتحديثات',
          paragraphs: [
            'تُقدَّم النسخة التجريبية (Pilot) بجهد تجاري معقول لتحسين الاستقرار والأمان، وقد نُحدِّث هذه الشروط مع إشعار مالكي مساحات العمل بأي تغييرات جوهرية.',
          ],
        },
      ],
    };
  }

  return {
    title: 'Terms of Service',
    updatedLabel: 'Last updated: November 2026',
    summary:
      'These Terms of Service govern your organization’s use of Repix for unified customer messaging, grounded AI replies, and Embedded Copilot integrations.',
    sections: [
      {
        heading: '1. Authorized Use & Official APIs',
        paragraphs: [
          'Repix is a B2B customer conversation and operations platform built exclusively on official Meta WhatsApp Cloud API, Messenger Platform, and authorized customer REST APIs.',
          'You agree to obtain all required customer opt-ins and comply with Meta messaging policies and applicable anti-spam and data protection regulations.',
        ],
      },
      {
        heading: '2. Workspace Governance & Security',
        paragraphs: [
          'Workspace Owners and Admins are responsible for managing team access, approving Knowledge Base entries, configuring Action Studio risk tiers, and maintaining accurate role permissions on connected CRM systems.',
        ],
      },
      {
        heading: '3. Human Oversight for AI Features',
        paragraphs: [
          'AI replies and Copilot actions operate as supervised operational assistants. High-impact actions require explicit human confirmation or manager approval, and AI outputs do not constitute medical, legal, or financial advice.',
        ],
      },
      {
        heading: '4. Pilot Availability & Updates',
        paragraphs: [
          'During Pilot deployments, services are provided on a commercially reasonable basis while we refine integrations with early partner workspaces. Material updates to these terms will be communicated to workspace owners.',
        ],
      },
    ],
  };
}
