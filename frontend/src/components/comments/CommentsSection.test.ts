import { describe, expect, it } from 'vitest';
import { ancestorsOf, buildThreads, collapseThread, expandThread } from './CommentsSection';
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

  it('counts every reply below a comment, at any depth', () => {
    const { replyCount } = buildThreads([c(1, null), c(2, 1), c(3, 2), c(4, 3), c(5, 1), c(6, null)]);
    expect(replyCount(1)).toBe(4);
    expect(replyCount(2)).toBe(2);
    expect(replyCount(6)).toBe(0);
  });
});

describe('expanding and collapsing threads', () => {
  // 1 > 2 > 3 > 4, and 1 > 5
  const comments = [c(1, null), c(2, 1), c(3, 2), c(4, 3), c(5, 1)];
  const { childrenOf } = buildThreads(comments);

  it('expands two levels: the comment and its direct replies', () => {
    const open = expandThread(new Set(), 1, childrenOf);
    expect([...open].sort()).toEqual([1, 2, 5]); // 3's replies (4) stay collapsed
  });

  it('collapses one level only, and re-expanding shows two levels again', () => {
    let open = expandThread(new Set(), 1, childrenOf);
    open = expandThread(open, 3, childrenOf);
    open = collapseThread(open, 2);
    expect(open.has(2)).toBe(false);
    expect(open.has(1)).toBe(true);
    expect([...expandThread(open, 2, childrenOf)].sort()).toEqual([1, 2, 3, 5]);
  });

  it('finds the ancestors to open for a deep link', () => {
    expect(ancestorsOf(comments, 4)).toEqual([3, 2, 1]);
    expect(ancestorsOf(comments, 1)).toEqual([]);
    expect(ancestorsOf(comments, 99)).toEqual([]);
  });
});
