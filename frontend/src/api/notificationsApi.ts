import { queryOptions } from '@tanstack/react-query';
import { authenticatedApiRequest } from './httpClient';
import { queryKeys } from './queryKeys';

export interface AppNotification {
  id: number;
  kind: 'comment_reply' | 'market_resolved' | string;
  actorUsername: string;
  actorDisplayName: string;
  actorEmoji: string;
  targetType: 'market' | 'group';
  targetId: number;
  targetTitle: string;
  commentId?: number;
  // Single-market resolutions only, already in the market's own answer labels.
  outcome?: string;
  excerpt: string;
  read: boolean;
  readAt?: string | null;
  createdAt: string;
}

type UnreadCount = { count: number };

const opts = (token: string | null | undefined, fallbackMessage: string, method = 'GET') => ({ method, authToken: token, fallbackMessage });

export const notificationsQuery = (username: string | null | undefined, token: string | null | undefined) => queryOptions({
  queryKey: queryKeys.notifications(username),
  queryFn: () => authenticatedApiRequest<AppNotification[]>('/v0/notifications', opts(token, 'Unable to load notifications.')),
  enabled: Boolean(token && username),
});

// Polled for the header badge until Web Push can announce new notifications.
export const unreadCountQuery = (username: string | null | undefined, token: string | null | undefined, enabled = true) => queryOptions({
  queryKey: queryKeys.notificationsUnread(username),
  queryFn: () => authenticatedApiRequest<UnreadCount>('/v0/notifications/unread-count', opts(token, 'Unable to load notifications.')),
  enabled: enabled && Boolean(token && username),
  refetchInterval: 60_000,
  refetchOnWindowFocus: true,
});

export const markNotificationRead = (id: number, token: string | null | undefined) =>
  authenticatedApiRequest<UnreadCount>(`/v0/notifications/${id}/read`, opts(token, 'Unable to update notification.', 'POST'));

export const markAllNotificationsRead = (token: string | null | undefined) =>
  authenticatedApiRequest<UnreadCount>('/v0/notifications/read-all', opts(token, 'Unable to update notifications.', 'POST'));

// Where a notification leads: the market page, scrolled to the comment when there is one.
export const notificationPath = (n: AppNotification) =>
  `${n.targetType === 'group' ? `/markets/group/${n.targetId}` : `/markets/${n.targetId}`}${n.commentId ? `#comment-${n.commentId}` : ''}`;
