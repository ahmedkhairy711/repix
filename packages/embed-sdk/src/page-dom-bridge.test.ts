import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applySafeFormFill,
  captureSanitizedPageSnapshot,
  isSensitiveField,
} from './page-dom-bridge.js';

describe('page-dom-bridge (044-browser-context-and-safe-automation)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.title = '';
  });

  it('captures sanitized page snapshot and strictly excludes password, hidden, secret fields, and Repix widget DOM', () => {
    document.title = 'New Customer — Acme CRM';
    document.body.innerHTML = `
      <h1>Create Customer</h1>
      <p>Fill in customer contact information below.</p>
      <form id="customer-form">
        <label for="cust-name">Full Name</label>
        <input id="cust-name" name="customer_name" type="text" value="Old Name" required />

        <label for="cust-city">City</label>
        <select id="cust-city" name="city">
          <option value="cairo">Cairo</option>
          <option value="alex">Alexandria</option>
        </select>

        <label for="cust-pass">Password</label>
        <input id="cust-pass" name="password" type="password" value="SuperSecret123!" />

        <input name="otp_code" type="text" value="998877" />
        <input name="csrf_token" type="hidden" value="tok_secret" />
        <input name="avatar" type="file" />
      </form>
      <div data-repix-copilot-root="true">
        <h2>Repix Internal Widget Heading</h2>
        <input name="widget_input" type="text" value="Ignore me" />
      </div>
    `;

    const snapshot = captureSanitizedPageSnapshot(document);
    expect(snapshot.title).toBe('New Customer — Acme CRM');
    expect(snapshot.headings).toEqual(['Create Customer']);
    expect(snapshot.visibleTextExcerpt).toContain('Fill in customer contact information');
    expect(snapshot.visibleTextExcerpt).not.toContain('Repix Internal Widget Heading');

    const keys = (snapshot.fields ?? []).map((f) => f.fieldKey);
    expect(keys).toEqual(['customer_name', 'city']);
    expect(snapshot.fields?.[0]).toMatchObject({
      fieldKey: 'customer_name',
      label: 'Full Name',
      tag: 'input',
      required: true,
      currentValue: 'Old Name',
    });
    expect(snapshot.fields?.[1]?.options).toEqual([
      { value: 'cairo', label: 'Cairo' },
      { value: 'alex', label: 'Alexandria' },
    ]);
  });

  it('fills visible non-sensitive fields with SPA events, matches select labels, skips sensitive fields, and NEVER submits the form', () => {
    document.body.innerHTML = `
      <form id="lead-form">
        <label for="lead-name">Client Name</label>
        <input id="lead-name" name="client_name" type="text" />

        <label for="lead-notes">Notes</label>
        <textarea id="lead-notes" name="notes"></textarea>

        <label for="lead-city">City</label>
        <select id="lead-city" name="city">
          <option value="">Choose</option>
          <option value="EG-C">Cairo</option>
          <option value="EG-A">Alexandria</option>
        </select>

        <input id="lead-pass" name="password" type="password" value="keep-untouched" />
        <button type="submit">Save</button>
      </form>
    `;

    const form = document.querySelector<HTMLFormElement>('#lead-form');
    const submitSpy = vi.fn<() => void>();
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      submitSpy();
    });

    const nameInput = document.querySelector<HTMLInputElement>('#lead-name');
    const inputSpy = vi.fn<() => void>();
    const changeSpy = vi.fn<() => void>();
    nameInput?.addEventListener('input', inputSpy);
    nameInput?.addEventListener('change', changeSpy);

    const outcome = applySafeFormFill(document, [
      { fieldKey: 'client_name', label: 'Client Name', value: 'Ahmed Hassan' },
      { fieldKey: 'notes', label: 'Notes', value: 'VIP customer' },
      { fieldKey: 'city', label: 'City', value: 'Alexandria' },
      { fieldKey: 'password', label: 'Password', value: 'hacked' },
      { fieldKey: 'nonexistent', label: 'Missing Field', value: 'x' },
    ]);

    expect(outcome.filledCount).toBe(3);
    expect(outcome.skippedFields).toEqual(['Password', 'Missing Field']);
    expect(nameInput?.value).toBe('Ahmed Hassan');
    expect(document.querySelector<HTMLTextAreaElement>('#lead-notes')?.value).toBe('VIP customer');
    expect(document.querySelector<HTMLSelectElement>('#lead-city')?.value).toBe('EG-A');
    expect(document.querySelector<HTMLInputElement>('#lead-pass')?.value).toBe('keep-untouched');
    expect(inputSpy).toHaveBeenCalledTimes(1);
    expect(changeSpy).toHaveBeenCalledTimes(1);
    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('flags Arabic and English sensitive field labels cleanly', () => {
    const arInput = document.createElement('input');
    arInput.type = 'text';
    arInput.setAttribute('aria-label', 'كلمة المرور');
    expect(isSensitiveField(arInput)).toBe(true);

    const cardInput = document.createElement('input');
    cardInput.type = 'text';
    cardInput.name = 'credit_card_number';
    expect(isSensitiveField(cardInput)).toBe(true);

    const normalInput = document.createElement('input');
    normalInput.type = 'text';
    normalInput.name = 'company_name';
    expect(isSensitiveField(normalInput)).toBe(false);
  });
});
