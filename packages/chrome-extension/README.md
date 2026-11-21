# Repix Enterprise Chrome / Edge Extension (`@repix/chrome-extension`)

Deploy Repix AI Copilot centrally across **50–5,000 employees** on closed SaaS CRMs (Odoo, Zoho, Salesforce, legacy ERPs) with **zero CRM code edits** and **zero per-employee desk visits**.

## Build

```bash
pnpm --filter @repix/chrome-extension build
```

Output is emitted to `packages/chrome-extension/dist/` (ready for `chrome://extensions` → **Load unpacked** or packaging for Chrome Web Store / Edge Add-ons).

## Enterprise Rollout (Zero-Touch for 50–5,000 Employees)

1. **Google Workspace Admin Console:**
   - Navigate to _Devices → Chrome → Apps & extensions → Users & browsers_.
   - Add the Repix Extension ID with **Force install**.
   - Paste the **Policy for extensions** JSON generated in Repix Action Studio (`Chrome Enterprise` tab) matching `managed_schema.json`.
2. **Microsoft Intune (Edge / Chrome on Windows):**
   - Configure `ExtensionInstallForcelist` + `3rdparty/extensions/<EXTENSION_ID>/policy` with the same JSON policy.

When an IT-managed policy is active, the extension popup locks into read-only mode so employees cannot accidentally misconfigure or break their Copilot connection, and every employee's CRM tab mounts the isolated Repix widget automatically.
