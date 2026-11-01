# Quickstart: Add a Channel Provider

1. Implement `ChannelProvider` in `apps/api/src/modules/channels/providers/<provider>/`.
2. Run `runChannelProviderContractSuite` from `apps/api/test/support/channel-provider-contract-suite.ts` against it with recorded fixtures.
3. Add it to the `CHANNEL_PROVIDERS` factory in `channels.module.ts`.
4. Set `CREDENTIALS_ENCRYPTION_KEY` with `openssl rand -base64 32`.
