import { AI_DEFAULT_MODEL, AI_DEFAULT_PROVIDER, AiProviderId, findAiModel } from '@repix/contracts';
import { runToolCallingEvalSuite } from '../modules/ai/eval/tool-calling-eval.runner.js';
import { VercelAiAdapter } from '../modules/ai/providers/vercel-ai.adapter.js';

function parseProvider(raw: string | undefined): AiProviderId | null {
  const candidate = raw?.trim() || AI_DEFAULT_PROVIDER;
  switch (candidate) {
    case AiProviderId.Gemini:
    case AiProviderId.OpenAi:
    case AiProviderId.Anthropic:
    case AiProviderId.OpenAiCompatible:
      return candidate;
    default:
      return null;
  }
}

function resolveKey(provider: AiProviderId): string {
  switch (provider) {
    case AiProviderId.Gemini:
      return process.env.AI_GEMINI_API_KEY ?? '';
    case AiProviderId.OpenAi:
      return process.env.AI_OPENAI_API_KEY ?? '';
    case AiProviderId.Anthropic:
      return process.env.AI_ANTHROPIC_API_KEY ?? '';
    case AiProviderId.OpenAiCompatible:
      return process.env.AI_OPENAI_COMPATIBLE_API_KEY ?? '';
    default: {
      const exhaustive: never = provider;
      throw new Error(`Unsupported provider: ${String(exhaustive)}`);
    }
  }
}

async function main(): Promise<void> {
  const provider = parseProvider(process.env.AI_EVAL_PROVIDER);
  const model = process.env.AI_EVAL_MODEL ?? AI_DEFAULT_MODEL;

  if (provider === null || !findAiModel(provider, model)) {
    process.stderr.write(
      `Invalid provider/model combination: ${String(process.env.AI_EVAL_PROVIDER)} / ${model}\n`,
    );
    process.exitCode = 1;
    return;
  }

  const apiKey = resolveKey(provider).trim();
  if (apiKey.length === 0) {
    process.stderr.write(`Missing API key env var for provider "${provider}".\n`);
    process.exitCode = 1;
    return;
  }

  const adapter = new VercelAiAdapter(provider, apiKey);
  const report = await runToolCallingEvalSuite(adapter, provider, model);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
