import { BadRequestException, Injectable } from '@nestjs/common';
import {
  AuthErrorCode,
  KNOWLEDGE_PREVIEW_CLOSURE_DAYS,
  KNOWLEDGE_PREVIEW_RESULTS,
} from '@repix/contracts';
import type { KnowledgePreviewDto } from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { addDays, todayIn } from './closure-status.js';
import { knowledgeInclude, KnowledgeService, type KnowledgeViewer } from './knowledge.service.js';
import { searchTerms } from './text-normalizer.js';

/**
 * Finds approved knowledge for a customer question. The match preview uses it today; the F11
 * assistant will use the same search, so what owners test is what the assistant sees.
 */
@Injectable()
export class KnowledgeSearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly knowledge: KnowledgeService,
  ) {}

  async preview(
    tenantId: string,
    viewer: KnowledgeViewer,
    question: string,
  ): Promise<KnowledgePreviewDto> {
    const terms = searchTerms(question);
    if (terms.length === 0) {
      throw new BadRequestException({
        code: AuthErrorCode.ValidationError,
        message: 'Request validation failed.',
        details: { question: ['QUESTION_EMPTY'] },
      });
    }
    const today = todayIn(viewer.timezone);

    // Terms are quoted with quote_literal before becoming prefix queries, so no input can change
    // the query's meaning. Only approved, current entries of this workspace are searched (FR-022).
    const ranked = await this.prisma.$queryRaw<{ id: string }[]>`
      WITH q AS (
        SELECT to_tsquery('simple', array_to_string(
          ARRAY(SELECT quote_literal(term) || ':*' FROM unnest(${terms}::text[]) AS term), ' | '
        )) AS query
      )
      SELECT e.id
      FROM knowledge_entries e
      CROSS JOIN q
      LEFT JOIN knowledge_entries b ON b.id = e.branch_entry_id
      WHERE e.tenant_id = ${tenantId}::uuid
        AND e.state = 'approved'
        AND to_tsvector('simple', e.search_text) @@ q.query
        AND (e.type <> 'closure' OR e.ends_on >= ${today}::date)
        AND (b.id IS NULL OR b.state <> 'archived')
      ORDER BY ts_rank_cd(to_tsvector('simple', e.search_text), q.query) DESC, e.updated_at DESC
      LIMIT ${KNOWLEDGE_PREVIEW_RESULTS}`;

    const ids = ranked.map((row) => row.id);
    const [rows, closures] = await Promise.all([
      this.prisma.knowledgeEntry.findMany({
        where: { tenantId, id: { in: ids } },
        include: knowledgeInclude,
      }),
      this.prisma.knowledgeEntry.findMany({
        where: {
          tenantId,
          type: 'closure',
          state: 'approved',
          endsOn: { gte: new Date(`${today}T00:00:00Z`) },
          startsOn: {
            lte: new Date(`${addDays(today, KNOWLEDGE_PREVIEW_CLOSURE_DAYS)}T00:00:00Z`),
          },
          OR: [{ branchEntryId: null }, { branch: { state: { not: 'archived' } } }],
        },
        include: knowledgeInclude,
        orderBy: [{ startsOn: 'asc' }, { id: 'asc' }],
      }),
    ]);

    const byId = new Map(rows.map((row) => [row.id, row]));
    const matches = ids.flatMap((id) => {
      const row = byId.get(id);
      if (!row) {
        return [];
      }
      const words = row.searchText.split(' ');
      return [
        {
          entry: this.knowledge.toDto(row, viewer, today),
          matchedTerms: terms.filter((term) => words.some((word) => word.startsWith(term))),
        },
      ];
    });

    return {
      terms,
      matches,
      closures: closures.map((row) => this.knowledge.toDto(row, viewer, today)),
    };
  }
}
