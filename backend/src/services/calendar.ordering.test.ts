import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { CalendarService } from './calendar.js';

describe('CalendarService.getCalendarEvents ordering', () => {
  it('breaks start-time ties by id so paged results are stable', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const service = CalendarService.getInstance({ calendarEvent: { findMany } } as unknown as PrismaClient);

    await service.getCalendarEvents(1, new Date('2026-12-01T00:00:00Z'), new Date('2026-12-31T00:00:00Z'));

    expect(findMany).toHaveBeenCalledOnce();
    const { orderBy } = findMany.mock.calls[0][0];
    expect(orderBy).toEqual([{ startTime: 'asc' }, { id: 'asc' }]);
  });
});
