import type { ReactElement } from 'react';
import { useLocale } from '@/lib/i18n/locale-provider';
import { getTermsOfServiceContent } from './legal-content';
import { LegalDocumentLayout } from './legal-document-layout';

export function TermsOfServicePage(): ReactElement {
  const { locale, t } = useLocale();
  return (
    <LegalDocumentLayout
      document={getTermsOfServiceContent(locale)}
      alternateLink={{ to: '/privacy', label: t('privacyPolicyLink') }}
    />
  );
}
