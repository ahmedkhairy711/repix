import { randomUUID } from 'node:crypto';
import { CopilotPageContextDto, CopilotRunStatus, CopilotSseEvent } from '@repix/contracts';
import type { PrismaService } from '../../common/prisma/prisma.service.js';
import type { AiChatMessage, AiToolCall } from '../ai/ai-provider.port.js';
import {
  parseClarificationOptions,
  parseFormFillItems,
  toPrismaJson,
} from './copilot-prompt-helpers.js';

export async function handleChoiceToolStep(params: {
  prisma: PrismaService;
  runId: string;
  locale: 'ar' | 'en';
  call: AiToolCall;
  workingMessages: AiChatMessage[];
}): Promise<CopilotSseEvent> {
  const { prisma, runId, locale, call, workingMessages } = params;
  const question =
    typeof call.arguments.question === 'string' && call.arguments.question.trim().length > 0
      ? call.arguments.question.trim()
      : locale === 'ar'
        ? 'أي خيار تقصد؟'
        : 'Which option did you mean?';
  const options = parseClarificationOptions(call.arguments.options);
  const choiceSummary = options.length > 0 ? ` (${options.map((o) => o.label).join(' / ')})` : '';
  workingMessages.push({ role: 'assistant', content: `${question}${choiceSummary}` });
  await prisma.copilotRun.update({
    where: { id: runId },
    data: {
      status: CopilotRunStatus.NeedsClarification,
      messagesJson: toPrismaJson(workingMessages),
      decisionSummary: question.slice(0, 500),
    },
  });
  return {
    event: 'run.clarification',
    data: { runId, message: question, ...(options.length > 0 ? { options } : {}) },
  };
}

export async function handleFormFillToolStep(params: {
  prisma: PrismaService;
  runId: string;
  locale: 'ar' | 'en';
  call: AiToolCall;
  pageContext?: CopilotPageContextDto;
  workingMessages: AiChatMessage[];
}): Promise<CopilotSseEvent> {
  const { prisma, runId, locale, call, pageContext, workingMessages } = params;
  const fields = parseFormFillItems(call.arguments.fields, pageContext?.pageSnapshot?.fields);
  if (fields.length === 0) {
    const emptyMsg =
      locale === 'ar'
        ? 'لم أجد حقولاً مناسبة لتعبئتها في النموذج المفتوح حالياً.'
        : 'I could not match any fillable fields on the current page.';
    workingMessages.push({ role: 'assistant', content: emptyMsg });
    await prisma.copilotRun.update({
      where: { id: runId },
      data: {
        status: CopilotRunStatus.Completed,
        messagesJson: toPrismaJson(workingMessages),
        decisionSummary: emptyMsg,
      },
    });
    return {
      event: 'run.completed',
      data: { runId, status: CopilotRunStatus.Completed, message: emptyMsg },
    };
  }

  const summary =
    typeof call.arguments.summary === 'string' && call.arguments.summary.trim().length > 0
      ? call.arguments.summary.trim().slice(0, 300)
      : locale === 'ar'
        ? `جهّزت ${String(fields.length)} حقل لتعبئة النموذج المفتوح — راجع القيم واضغط تعبئة.`
        : `Prepared ${String(fields.length)} fields to fill in the open form — review and click Fill.`;
  const proposalId = `ff_${randomUUID()}`;
  workingMessages.push({ role: 'assistant', content: summary });
  await prisma.copilotRun.update({
    where: { id: runId },
    data: {
      status: CopilotRunStatus.Completed,
      messagesJson: toPrismaJson(workingMessages),
      decisionSummary: `Proposed browser form fill (${String(fields.length)} fields)`,
    },
  });
  return {
    event: 'run.form_fill_proposed',
    data: { proposalId, summary, fields },
  };
}
