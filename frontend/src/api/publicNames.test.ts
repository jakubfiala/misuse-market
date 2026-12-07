import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadPublicName } from './publicNames';

afterEach(() => vi.restoreAllMocks());

describe('loadPublicName', () => {
  it('sends every name asked for in the same tick in one request', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true, result: { guest0001: { displayName: 'Lucky Duck', personalEmoji: '🦄' } } }), { status: 200 })
    );
    const [a, b, missing] = await Promise.all([loadPublicName('guest0001'), loadPublicName('guest0001'), loadPublicName('nobody')]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/v0/users/public-names?usernames=guest0001,nobody');
    expect(a).toEqual({ displayName: 'Lucky Duck', personalEmoji: '🦄' });
    expect(b).toEqual(a);
    expect(missing).toBeNull();
  });
});
