import { queryOptions } from '@tanstack/react-query';
import { apiRequest } from './httpClient';
import { queryKeys } from './queryKeys';

// What the UI shows for a user instead of their username, which is their login name.
export interface PublicName {
  displayName: string;
  personalEmoji: string;
}

const MAX_PER_REQUEST = 200;
type Waiter = { resolve: (name: PublicName | null) => void; reject: (error: unknown) => void };
const queue = new Map<string, Waiter[]>();
let scheduled = false;

// Every name asked for in the same tick goes out in one request, so a 50-row leaderboard
// costs one call rather than 50 (guests at the venue share one rate-limited IP).
const flush = () => {
  scheduled = false;
  const batch = [...queue];
  queue.clear();
  for (let i = 0; i < batch.length; i += MAX_PER_REQUEST) {
    const chunk = batch.slice(i, i + MAX_PER_REQUEST);
    apiRequest<Record<string, PublicName>>(`/v0/users/public-names?usernames=${chunk.map(([u]) => encodeURIComponent(u)).join(',')}`, {
      fallbackMessage: 'Unable to load names.',
    }).then(
      (names) => chunk.forEach(([u, waiters]) => waiters.forEach((w) => w.resolve(names[u] ?? null))),
      (error) => chunk.forEach(([, waiters]) => waiters.forEach((w) => w.reject(error)))
    );
  }
};

export const loadPublicName = (username: string) =>
  new Promise<PublicName | null>((resolve, reject) => {
    queue.set(username, [...(queue.get(username) || []), { resolve, reject }]);
    if (!scheduled) {
      scheduled = true;
      setTimeout(flush, 0);
    }
  });

// Under ['user', username], so saving a profile change refreshes the name everywhere.
export const publicNameQuery = (username: string | null | undefined) => queryOptions({
  queryKey: [...queryKeys.user(username), 'public-name'],
  queryFn: () => loadPublicName(username!),
  enabled: Boolean(username),
  staleTime: 5 * 60_000,
});
