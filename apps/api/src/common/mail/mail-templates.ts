import type { TenantRole } from '@repix/contracts';
import type {
  ApprovalNotificationMailPayload,
  WorkspaceInvitationMailPayload,
} from './mail-sender.interface.js';

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const ROLE_LABELS_EN: Record<TenantRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  agent: 'Agent',
};

const ROLE_LABELS_AR: Record<TenantRole, string> = {
  owner: 'مالك',
  admin: 'مشرف',
  agent: 'موظف',
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function sanitizeHttpUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

function wrapEmailLayout(options: {
  dir: 'rtl' | 'ltr';
  lang: 'ar' | 'en';
  heading: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  footerNote: string;
}): string {
  const safeUrl = escapeHtml(sanitizeHttpUrl(options.ctaUrl));
  const align = options.dir === 'rtl' ? 'right' : 'left';
  return `<!doctype html>
<html lang="${options.lang}" dir="${options.dir}">
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;text-align:${align};">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:24px 28px;border-bottom:1px solid #e2e8f0;background-color:#0f172a;color:#ffffff;font-size:18px;font-weight:700;letter-spacing:0.2px;">
          Repix
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h1 style="margin:0 0 14px;font-size:20px;line-height:1.4;color:#0f172a;">${escapeHtml(options.heading)}</h1>
          <div style="font-size:15px;line-height:1.65;color:#334155;">
            ${options.bodyHtml}
          </div>
          <div style="margin:24px 0;">
            <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background-color:#6938ef;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;border-radius:10px;">
              ${escapeHtml(options.ctaLabel)}
            </a>
          </div>
          <p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#64748b;">
            ${escapeHtml(options.footerNote)}
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function renderWorkspaceInvitationEmail(
  payload: WorkspaceInvitationMailPayload,
): RenderedEmail {
  const safeUrl = sanitizeHttpUrl(payload.inviteUrl);
  const isArabic = payload.preferredLanguage === 'ar';

  if (isArabic) {
    const roleLabel = ROLE_LABELS_AR[payload.role];
    const subject = `دعوة للانضمام إلى ${payload.workspaceName} على Repix`;
    const bodyHtml = `<p style="margin:0 0 12px;">قام <strong>${escapeHtml(payload.invitedByName)}</strong> بدعوتك للانضمام إلى مساحة عمل <strong>${escapeHtml(payload.workspaceName)}</strong> بصلاحية <strong>${escapeHtml(roleLabel)}</strong>.</p>
<p style="margin:0;">تنتهي صلاحية هذه الدعوة خلال ${payload.expiresInDays} أيام.</p>`;
    const html = wrapEmailLayout({
      dir: 'rtl',
      lang: 'ar',
      heading: `انضم إلى ${payload.workspaceName}`,
      bodyHtml,
      ctaLabel: 'قبول الدعوة',
      ctaUrl: safeUrl,
      footerNote: 'إذا لم تكن تتوقع هذه الدعوة، يمكنك تجاهل هذه الرسالة بأمان.',
    });
    const text = [
      `قام ${payload.invitedByName} بدعوتك للانضمام إلى ${payload.workspaceName} على Repix بصلاحية ${roleLabel}.`,
      `اقبل الدعوة عبر الرابط التالي (صالح لمدة ${payload.expiresInDays} أيام):`,
      safeUrl,
    ].join('\n\n');
    return { subject, html, text };
  }

  const roleLabel = ROLE_LABELS_EN[payload.role];
  const subject = `You're invited to join ${payload.workspaceName} on Repix`;
  const bodyHtml = `<p style="margin:0 0 12px;"><strong>${escapeHtml(payload.invitedByName)}</strong> invited you to join <strong>${escapeHtml(payload.workspaceName)}</strong> as <strong>${escapeHtml(roleLabel)}</strong>.</p>
<p style="margin:0;">This invitation expires in ${payload.expiresInDays} days.</p>`;
  const html = wrapEmailLayout({
    dir: 'ltr',
    lang: 'en',
    heading: `Join ${payload.workspaceName}`,
    bodyHtml,
    ctaLabel: 'Accept Invitation',
    ctaUrl: safeUrl,
    footerNote: 'If you were not expecting this invitation, you can safely ignore this email.',
  });
  const text = [
    `${payload.invitedByName} invited you to join ${payload.workspaceName} on Repix as ${roleLabel}.`,
    `Accept your invitation (expires in ${payload.expiresInDays} days):`,
    safeUrl,
  ].join('\n\n');
  return { subject, html, text };
}

export function renderApprovalNotificationEmail(
  payload: ApprovalNotificationMailPayload,
): RenderedEmail {
  const safeUrl = sanitizeHttpUrl(payload.approvalUrl);
  const subject = `[Repix Approval Required] ${payload.actionDisplayName} — ${payload.workspaceName}`;
  const bodyHtml = `<p style="margin:0 0 12px;">A high-impact Copilot action requires your approval in <strong>${escapeHtml(payload.workspaceName)}</strong>.</p>
<ul style="margin:0 0 12px;padding-left:18px;">
  <li><strong>Action:</strong> ${escapeHtml(payload.actionDisplayName)} (<code>${escapeHtml(payload.actionSlug)}</code>)</li>
  <li><strong>Requested by:</strong> ${escapeHtml(payload.requestedBy)}</li>
</ul>
<p style="margin:0;padding:12px 14px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">${escapeHtml(payload.summaryText)}</p>`;

  const html = wrapEmailLayout({
    dir: 'ltr',
    lang: 'en',
    heading: `Approval required: ${payload.actionDisplayName}`,
    bodyHtml,
    ctaLabel: 'Review & Approve in Repix',
    ctaUrl: safeUrl,
    footerNote: 'No changes have been executed yet. Review the request carefully before approving.',
  });

  const text = [
    `Approval required in ${payload.workspaceName}`,
    `Action: ${payload.actionDisplayName} (${payload.actionSlug})`,
    `Requested by: ${payload.requestedBy}`,
    `Summary: ${payload.summaryText}`,
    `Review request: ${safeUrl}`,
  ].join('\n\n');

  return { subject, html, text };
}
