import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { buildCsvFromTable, CopilotMarkdown } from './copilot-markdown';

describe('CopilotMarkdown', () => {
  it('renders bold labels, bullet lists, inline code, and isolates BiDi tokens without raw asterisks', () => {
    const content = [
      'دي قائمة بكل المهام المفتوحة عندك:',
      '- **العنوان:** اختبار المساعد `repix` (Todo)',
      '- **الهاتف:** +20 1150007236',
    ].join('\n');

    const { container } = render(<CopilotMarkdown content={content} />);

    expect(screen.getByText('العنوان:').tagName).toBe('STRONG');
    expect(screen.getByText('repix').tagName).toBe('CODE');
    expect(container.textContent).not.toContain('**');
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelectorAll('bdi').length).toBeGreaterThanOrEqual(2);
  });

  it('renders markdown tables with CSV export button and builds UTF-8 BOM CSV cleanly', () => {
    const content = ['| العميل | الحالة |', '| --- | --- |', '| **أحمد** | Active |'].join('\n');

    const { container } = render(<CopilotMarkdown content={content} locale="ar" />);

    expect(container.querySelector('table')).not.toBeNull();
    expect(screen.getByText('العميل').tagName).toBe('TH');
    expect(screen.getByText('أحمد').tagName).toBe('STRONG');
    expect(screen.getByText('Active').tagName).toBe('TD');
    expect(screen.getByRole('button', { name: 'تصدير CSV' })).toBeInTheDocument();

    const csv = buildCsvFromTable(['العميل', 'الحالة'], [['**أحمد**', 'Active']]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('العميل,الحالة');
    expect(csv).toContain('أحمد,Active');
  });

  it('renders safe relative links as interactive navigation buttons invoking onNavigate', async () => {
    const onNavigate = vi.fn<(path: string) => void>();
    render(
      <CopilotMarkdown
        content="افتح ملف العميل [أحمد جابر](/clients/42) للمتابعة."
        onNavigate={onNavigate}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'أحمد جابر' }));
    expect(onNavigate).toHaveBeenCalledWith('/clients/42');
  });
});
