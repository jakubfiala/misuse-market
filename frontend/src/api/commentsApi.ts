import { apiRequest, authenticatedApiRequest } from './httpClient';

export type CommentTargetType = 'market' | 'group';

export interface MarketComment {
  id: number;
  targetType: CommentTargetType;
  targetId: number;
  targetTitle?: string;
  parentId: number | null;
  username: string;
  displayName: string;
  personalEmoji: string;
  body: string;
  hidden: boolean;
  deleted: boolean;
  editedAt?: string | null;
  hiddenBy?: string;
  hiddenAt?: string | null;
  score: number;
  upvotes: number;
  downvotes: number;
  myVote: -1 | 0 | 1;
  createdAt: string;
}

const reasonMessages = {
  VALIDATION_FAILED: 'Comments must be 1–2000 characters.',
  INVALID_STATE: 'This comment was deleted or removed.',
  AUTHORIZATION_DENIED: 'You can’t change this comment.',
};

const commentsPath = (type: CommentTargetType, id: number | string) =>
  type === 'group' ? `/v0/market-groups/${id}/comments` : `/v0/markets/${id}/comments`;

// Public; a token only adds the caller's own votes.
export const listComments = (type: CommentTargetType, id: number | string, token?: string | null) =>
  apiRequest<MarketComment[]>(commentsPath(type, id), { authenticated: Boolean(token), authToken: token, fallbackMessage: 'Unable to load comments.' });

const send = <T>(path: string, method: string, token: string | null | undefined, body: unknown, fallbackMessage: string) =>
  authenticatedApiRequest<T>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    authToken: token,
    fallbackMessage,
    reasonMessages,
  });

export const postComment = (type: CommentTargetType, id: number | string, token: string | null | undefined, body: string, parentId: number | null = null) =>
  send<MarketComment>(commentsPath(type, id), 'POST', token, { body, parentId }, 'Unable to post comment.');

export const voteOnComment = (commentId: number, token: string | null | undefined, value: -1 | 0 | 1) =>
  send<MarketComment>(`/v0/comments/${commentId}/vote`, 'PUT', token, { value }, 'Unable to record vote.');

export const listAdminComments = (token: string | null | undefined, hiddenOnly: boolean) =>
  authenticatedApiRequest<MarketComment[]>(`/v0/admin/comments?status=${hiddenOnly ? 'hidden' : 'all'}`, { authToken: token, fallbackMessage: 'Unable to load comments.', reasonMessages });

export const moderateComment = (commentId: number, token: string | null | undefined, hidden: boolean) =>
  send<MarketComment>(`/v0/admin/comments/${commentId}`, 'PATCH', token, { hidden }, 'Unable to update comment.');

export const editComment = (commentId: number, token: string | null | undefined, body: string) =>
  send<MarketComment>(`/v0/comments/${commentId}`, 'PATCH', token, { body }, 'Unable to save comment.');

export const deleteComment = (commentId: number, token: string | null | undefined) =>
  authenticatedApiRequest<MarketComment>(`/v0/comments/${commentId}`, { method: 'DELETE', authToken: token, fallbackMessage: 'Unable to delete comment.', reasonMessages });

// Visible comment counts per page, keyed by id; pages without comments are absent.
export interface CommentCounts {
  markets: Record<string, number>;
  groups: Record<string, number>;
}

export const getCommentCounts = (marketIds: number[], groupIds: number[], signal?: AbortSignal) =>
  apiRequest<CommentCounts>(`/v0/comments/counts?markets=${marketIds.join(',')}&groups=${groupIds.join(',')}`, {
    signal,
    fallbackMessage: 'Unable to load comment counts.',
  });
