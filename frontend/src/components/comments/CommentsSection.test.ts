import { describe, expect, it } from 'vitest';
import { buildThreads } from './CommentsSection';
import type { MarketComment } from '../../api/commentsApi';

const c = (id: number, parentId: number | null, score = 0) => ({ id, parentId, score }) as MarketComment;

describe('buildThreads', () => {
  it('nests replies, ranks roots by score then newest, and keeps reply order', () => {
    const { roots, childrenOf } = buildThreads([c(1, null, 0), c(2, null, 3), c(3, 1), c(4, 1), c(5, null, 0), c(6, 3)]);
    expect(roots.map((r) => r.id)).toEqual([2, 5, 1]);
    expect(childrenOf(1).map((r) => r.id)).toEqual([3, 4]);
    expect(childrenOf(3).map((r) => r.id)).toEqual([6]);
  });

  it('shows a reply whose parent is missing as a top-level comment', () => {
    expect(buildThreads([c(7, 99)]).roots.map((r) => r.id)).toEqual([7]);
  });
});
