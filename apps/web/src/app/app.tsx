import { ChannelProvider } from '@repix/contracts';
import { MessageSquare } from 'lucide-react';
import { RepixLogo } from '@/components/brand/repix-logo';

const CHANNEL_LABELS: Record<ChannelProvider, string> = {
  [ChannelProvider.WhatsApp]: 'WhatsApp',
  [ChannelProvider.Messenger]: 'Messenger',
};

/**
 * Temporary landing shell. Real routing, auth and layout arrive with the
 * F01 (Authentication & Workspace) spec — see specs/.
 */
export function App() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <section className="w-full max-w-lg rounded-lg bg-card p-8 shadow-sm">
        <RepixLogo className="h-10" />
        <h1 className="mt-6 text-2xl font-semibold text-secondary-foreground">
          Conversations into Customers.
        </h1>
        <p className="mt-2 text-muted-foreground">
          One inbox for your customer conversations, with grounded AI and human handoff.
        </p>
        <ul className="mt-6 flex flex-wrap gap-2" aria-label="Supported channels">
          {Object.values(ChannelProvider).map((channel) => (
            <li
              key={channel}
              className="inline-flex items-center gap-2 rounded-pill bg-accent px-3 py-1 text-sm text-accent-foreground"
            >
              <MessageSquare aria-hidden="true" className="size-4" />
              {CHANNEL_LABELS[channel]}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
