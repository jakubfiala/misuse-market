import { queryOptions } from '@tanstack/react-query';
import { authenticatedApiRequest } from './httpClient';
import type { ChartPoint } from '../components/charts/ProbabilityChart';

// Staff tags: free-form tags only admins and active moderators can see and set.
export type TagTarget = 'market' | 'group';
type Token = string | null | undefined;

export const isStaff = (usertype?: string | null, moderatorStatus?: string | null) =>
  usertype === 'ADMIN' || (usertype === 'MODERATOR' && moderatorStatus === 'active');

export interface BoardAnswer {
  marketId: number;
  label: string;
  probability: number;
  history: ChartPoint[];
}

export interface BoardItem {
  targetType: TagTarget;
  targetId: number;
  title: string;
  yesLabel?: string;
  noLabel?: string;
  closesAt: string;
  isResolved: boolean;
  resolutionResult?: string;
  volume: number;
  traders: number;
  answers: BoardAnswer[];
}

const targetPath = (type: TagTarget, id: number | string) => `/v0/${type === 'group' ? 'market-groups' : 'markets'}/${id}/staff-tags`;
const reasonMessages = { AUTHORIZATION_DENIED: 'Only admins and active moderators can use tags.' };

export const staffTagKeys = {
  all: ['staff-tags'] as const,
  list: () => ['staff-tags', 'list'] as const,
  target: (type: TagTarget, id: number | string) => ['staff-tags', type, String(id)] as const,
  board: (tag: string) => ['staff-tags', 'board', tag] as const,
};

export const staffTagsQuery = (token: Token, enabled = true) => queryOptions({
  queryKey: staffTagKeys.list(),
  queryFn: () => authenticatedApiRequest<Array<{ tag: string; count: number }>>('/v0/staff-tags', { authToken: token, fallbackMessage: 'Unable to load tags.', reasonMessages }),
  enabled: enabled && Boolean(token),
});

export const targetTagsQuery = (type: TagTarget, id: number | string, token: Token, enabled = true) => queryOptions({
  queryKey: staffTagKeys.target(type, id),
  queryFn: () => authenticatedApiRequest<{ tags: string[] }>(targetPath(type, id), { authToken: token, fallbackMessage: 'Unable to load tags.', reasonMessages }).then((r) => r.tags),
  enabled: enabled && Boolean(token),
});

export const setTargetTags = (type: TagTarget, id: number | string, tags: string[], token: Token) =>
  authenticatedApiRequest<{ tags: string[] }>(targetPath(type, id), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tags }),
    authToken: token,
    fallbackMessage: 'Unable to save the tags.',
    reasonMessages,
  }).then((r) => r.tags);

export const boardQuery = (tag: string, token: Token, live: boolean) => queryOptions({
  queryKey: staffTagKeys.board(tag),
  queryFn: () => authenticatedApiRequest<BoardItem[]>(`/v0/staff-tags/${encodeURIComponent(tag)}/board`, { authToken: token, fallbackMessage: 'Unable to load the markets.', reasonMessages }),
  enabled: Boolean(tag && token),
  refetchInterval: live ? 5000 : false,
  refetchIntervalInBackground: live,
});
