# Quickstart: Business Knowledge Base

## Prerequisites

- `pnpm infra:up`, then `pnpm --filter @repix/api prisma:migrate` to apply the knowledge migration.
- A workspace with an Owner and an Agent (see `003-team-rbac` quickstart).

## Automated checks

```bash
pnpm --filter @repix/api test -- knowledge          # normaliser, content policy, closure status
DATABASE_URL=postgresql://repix:repix@localhost:5433/repix_test?schema=public \
  pnpm --filter @repix/api test:e2e -- knowledge     # API, roles, tenancy, preview
pnpm --filter @repix/web test -- knowledge           # page states, editor, preview
pnpm check
```

## Manual walkthrough

1. As Owner, open **Knowledge**. The empty state invites you to add a first service; the onboarding step reads "To do".
2. Add a service "تنظيف بشرة" at a fixed 850 EGP and save as draft. It shows **Draft**. In **Test a question**, ask "بكام تنظيف البشره؟". Nothing is found.
3. Approve the service. Ask again: it is the first match, with "تنظيف" and "بشره" highlighted. The onboarding step is done.
4. Edit the price to 900 and save. The entry shows **Approved** with **Pending changes**; the preview still shows 850. Approve: it shows 900.
5. Add an FAQ and a cancellation policy with **Save and approve**; ask "ممكن الغي الحجز؟" and see the policy.
6. Add a branch "فرع شبين" without hours ("Same hours as main location") and a closure for it covering tomorrow. The preview lists the closure under **Always included** for any question.
7. Archive the branch. The closure disappears from the preview.
8. Sign in as the Agent. Knowledge shows approved entries only, with no edit actions, and the preview works.
9. Open the same entry in two Owner tabs, save in both: the second save shows the conflict message and the latest version.
10. Switch the interface to English and back to Arabic: layout flips, labels translate, and states are written in words.
