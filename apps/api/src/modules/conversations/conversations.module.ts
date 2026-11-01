import { Module } from '@nestjs/common';
import { ConversationIngestionService } from './conversation-ingestion.service.js';

@Module({
  providers: [ConversationIngestionService],
  exports: [ConversationIngestionService],
})
export class ConversationsModule {}
