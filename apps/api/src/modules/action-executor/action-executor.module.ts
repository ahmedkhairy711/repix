import { Module } from '@nestjs/common';
import { BrowserProxyTransport } from './browser-proxy.transport.js';
import { SafeHttpTransport } from './safe-http.transport.js';

@Module({
  providers: [SafeHttpTransport, BrowserProxyTransport],
  exports: [SafeHttpTransport, BrowserProxyTransport],
})
export class ActionExecutorModule {}
