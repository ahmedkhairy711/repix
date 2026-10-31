# Security Policy

## Core Security Commitments

Repix processes multi-tenant business conversations and channel credentials. Every contributor and AI agent MUST uphold [`.specify/memory/constitution.md`](./.specify/memory/constitution.md) (§I Tenant Isolation, §II Security & Privacy by Default):

- **Strict Tenant Isolation:** Every tenant-owned query/mutation is scoped by verified backend membership; cross-tenant negative tests are mandatory.
- **Zero Secrets in Git:** Credentials, API keys, webhook secrets, and encryption keys are injected via environment / secret manager only.
- **Credential Encryption at Rest:** Channel tokens and secrets are stored encrypted using a key held outside PostgreSQL.
- **Redacted Observability:** Tokens, cookies, secrets, and unnecessary personal data are redacted from logs and error telemetry.

## Reporting a Vulnerability

Do **not** open a public GitHub issue for security vulnerabilities, cross-tenant data exposure risks, or leaked credentials. Report privately via GitHub Security Advisories on this repository so the issue can be triaged and patched before disclosure.
