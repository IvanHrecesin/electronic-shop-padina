import { Global, Injectable, Module } from '@nestjs/common';
import { Tx } from '../prisma/prisma.service';

/**
 * Gap-free, concurrency-safe document numbering (e.g. "PRD-2026-000001").
 * Must be called inside a transaction; the upsert row lock serialises callers.
 */
@Injectable()
export class SequenceService {
  async next(tx: Tx, companyId: string, type: string, prefix: string, year = new Date().getFullYear()) {
    const seq = await tx.documentSequence.upsert({
      where: { companyId_type_year: { companyId, type, year } },
      create: { companyId, type, year, lastValue: 1 },
      update: { lastValue: { increment: 1 } },
    });
    return `${prefix}-${year}-${String(seq.lastValue).padStart(6, '0')}`;
  }
}

@Global()
@Module({ providers: [SequenceService], exports: [SequenceService] })
export class SequenceModule {}
