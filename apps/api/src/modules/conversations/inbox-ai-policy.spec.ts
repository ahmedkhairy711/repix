import { describe, expect, it } from 'vitest';
import {
  detectCustomerHandoffRequest,
  detectSensitiveOrMedicalTopic,
  extractLeadPhoneSignal,
} from './inbox-ai-policy.js';

describe('inbox-ai-policy', () => {
  describe('detectCustomerHandoffRequest', () => {
    it('detects Arabic requests to speak with a human agent', () => {
      expect(detectCustomerHandoffRequest('عايز أكلم موظف لو سمحت')).toBe(true);
      expect(detectCustomerHandoffRequest('ممكن تحولني لخدمة العملاء؟')).toBe(true);
      expect(detectCustomerHandoffRequest('حولني لخدمة العملاء')).toBe(true);
      expect(detectCustomerHandoffRequest('أريد التحدث مع موظف')).toBe(true);
      expect(detectCustomerHandoffRequest('مش عايز بوت عايز حد بشري')).toBe(true);
    });

    it('detects English requests to speak with a human agent', () => {
      expect(detectCustomerHandoffRequest('Can I talk to a human please?')).toBe(true);
      expect(detectCustomerHandoffRequest('Please connect me with a real person')).toBe(true);
      expect(detectCustomerHandoffRequest('Speak to an agent')).toBe(true);
    });

    it('does not flag ordinary business questions', () => {
      expect(detectCustomerHandoffRequest('بكام كشف الأسنان ومواعيدكم إيه؟')).toBe(false);
      expect(detectCustomerHandoffRequest('What are your opening hours on Friday?')).toBe(false);
      expect(detectCustomerHandoffRequest('')).toBe(false);
    });
  });

  describe('detectSensitiveOrMedicalTopic', () => {
    it('detects Arabic medical and legal topics', () => {
      expect(detectSensitiveOrMedicalTopic('ينفع آخد مضاد حيوي والجرعة كام؟')).toBe(true);
      expect(detectSensitiveOrMedicalTopic('عندي ألم في الصدر ومحتاج تشخيص')).toBe(true);
      expect(detectSensitiveOrMedicalTopic('هقدم شكوى في حماية المستهلك')).toBe(true);
    });

    it('detects English medical and legal topics', () => {
      expect(detectSensitiveOrMedicalTopic('What dosage of antibiotic should I take?')).toBe(true);
      expect(detectSensitiveOrMedicalTopic('I will contact my lawyer and file a lawsuit')).toBe(
        true,
      );
    });

    it('does not flag clinic pricing or booking questions', () => {
      expect(detectSensitiveOrMedicalTopic('سعر تنظيف الأسنان كام؟')).toBe(false);
      expect(detectSensitiveOrMedicalTopic('Do you have a branch in Nasr City?')).toBe(false);
    });
  });

  describe('extractLeadPhoneSignal', () => {
    it('extracts the latest Egyptian mobile number from inbound messages only', () => {
      const phone = extractLeadPhoneSignal([
        { direction: 'inbound', text: 'رقمي القديم 01011112222' },
        { direction: 'outbound', text: 'كلمنا على 01299998888' },
        { direction: 'inbound', text: 'لا كلمني على 011-2345-6789' },
      ]);
      expect(phone).toBe('01123456789');
    });

    it('supports +20 international formatting and returns null when absent', () => {
      expect(
        extractLeadPhoneSignal([{ direction: 'inbound', text: 'Reach me at +20 10 9876 5432' }]),
      ).toBe('+201098765432');
      expect(
        extractLeadPhoneSignal([{ direction: 'inbound', text: 'What is the price?' }]),
      ).toBeNull();
    });
  });
});
