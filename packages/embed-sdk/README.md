# `@repix/copilot-widget`

Lightweight host loader, strict-origin `postMessage` bridge, and Level 1 (`browser_proxy`) same-origin fetch adapter for the Repix Embedded AI Copilot.

## Usage (`<script>` tag)

```html
<script src="https://cdn.repix.ai/copilot-widget.v1.js"></script>
<script>
  window.RepixCopilot.init({
    publicKey: 'pk_live_...',
    widgetBaseUrl: 'https://app.repix.ai',
    apiBaseUrl: 'https://api.repix.ai',
    locale: 'ar',
    // Omit for Level 1 (browser_proxy), or provide Sanctum/Host JWT for Levels 2-3:
    getAuthToken: async () => null,
    onActionCompleted: () => window.location.reload(),
  });
</script>
```
