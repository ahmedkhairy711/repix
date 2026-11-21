import type { ReactElement } from 'react';
import { useLocale } from '@/lib/i18n/locale-provider';
import { getPrivacyPolicyContent } from './legal-content';
import { LegalDocumentLayout } from './legal-document-layout';

export function PrivacyPolicyPage(): ReactElement {
  const { locale, t } = useLocale();
  return (
    <LegalDocumentLayout
      document={getPrivacyPolicyContent(locale)}
      alternateLink={{ to: '/terms', label: t('termsOfServiceLink') }}
    />
  );
}
