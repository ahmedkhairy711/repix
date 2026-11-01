import { SetMetadata } from '@nestjs/common';

export const SKIP_CSRF_KEY = 'repix:skipCsrf';

/** For server-to-server routes with their own authentication, such as signed webhooks. */
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);
