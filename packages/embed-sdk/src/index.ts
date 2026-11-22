import { autoInitFromScriptTag } from './loader.js';

export { autoInitFromScriptTag, init } from './loader.js';
export type {
  RepixActionCompletedPayload,
  RepixCopilotInitOptions,
  RepixCopilotInstance,
} from './loader.js';
export {
  assertSafeSameOriginPath,
  executeLocalFetch,
  redactLocalResponse,
  type LocalFetchResult,
} from './local-fetch-bridge.js';
export {
  applySafeFormFill,
  captureSanitizedPageSnapshot,
  isSensitiveField,
  type SafeFormFillOutcome,
} from './page-dom-bridge.js';

// Automatically mount when embedded declaratively via `<script src="..." data-repix-key="...">`.
if (typeof document !== 'undefined' && document.currentScript instanceof HTMLScriptElement) {
  autoInitFromScriptTag(document.currentScript);
}
