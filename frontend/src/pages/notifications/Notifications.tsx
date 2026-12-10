import React from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { markAllNotificationsRead, markNotificationRead, notificationPath, notificationsQuery } from '../../api/notificationsApi';
import type { AppNotification } from '../../api/notificationsApi';
import { queryKeys } from '../../api/queryKeys';
import { useAuth } from '../../helpers/AuthContent';
import LoadingSpinner from '../../components/loaders/LoadingSpinner';
import { InlineAlert } from '../../components/trade/TradeFields';
import { PushSettings } from '../../components/notifications/PushSettings';
import { Avatar } from '../../components/ui/Market';
import { toast } from '../../components/ui/Toast';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';
import { formatDateTime, formatRelative } from '../../utils/format';

const describe = (n: AppNotification) => {
  const actor = n.actorDisplayName || n.actorUsername || 'Someone';
  const page = <span className='font-semibold text-fg'>{n.targetTitle || 'A market'}</span>;
  if (n.kind === 'comment_reply') return { actor, text: <><span className='font-semibold text-fg'>{actor}</span> replied to your comment on {page}</> };
  if (n.kind === 'market_resolved') {
    return { actor, text: <>{page} resolved{n.outcome ? <> as <span className='font-semibold text-fg'>{n.outcome}</span></> : ''}. See how your bets did.</> };
  }
  return { actor, text: <>New notification</> };
};

function Notifications() {
  const { username, token } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery(notificationsQuery(username, token));
  useDocumentMeta({ title: 'Notifications | Casino Transmediale' });

  // Every read endpoint returns the new unread count, which feeds the header badge directly.
  const applyRead = (ids: number[] | 'all', count: number) => {
    queryClient.setQueryData(queryKeys.notificationsUnread(username), { count });
    queryClient.setQueryData<AppNotification[]>(queryKeys.notifications(username), (prev) =>
      (prev || []).map((n) => (ids === 'all' || ids.includes(n.id) ? { ...n, read: true } : n)));
  };
  const markOne = useMutation({
    mutationFn: (id: number) => markNotificationRead(id, token),
    onSuccess: (res, id) => applyRead([id], res.count),
    onError: (error) => toast(error.message, { tone: 'error' }),
  });
  const markAll = useMutation({
    mutationFn: () => markAllNotificationsRead(token),
    onSuccess: (res) => applyRead('all', res.count),
    onError: (error) => toast(error.message, { tone: 'error' }),
  });

  if (query.isPending) return <LoadingSpinner label='Loading notifications' />;

  const items = query.data || [];
  const unread = items.filter((n) => !n.read).length;

  return (
    <div className='mx-auto max-w-3xl space-y-6'>
      <header className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <h1 className='page-title'>Notifications</h1>
          <p className='mt-1 text-body-sm text-fg-muted'>{unread > 0 ? `${unread} unread` : 'You’re all caught up.'}</p>
        </div>
        <button type='button' className='btn btn-secondary btn-sm' disabled={unread === 0 || markAll.isPending} onClick={() => markAll.mutate()}>
          Mark all as read
        </button>
      </header>

      <PushSettings />

      {query.isError ? (
        <InlineAlert>{query.error.message}</InlineAlert>
      ) : items.length === 0 ? (
        <p className='rounded-2xl border border-border-subtle bg-surface-1 px-4 py-10 text-center text-body-sm text-fg-muted'>
          No notifications yet.
        </p>
      ) : (
        <ul className='divide-y divide-border-subtle rounded-2xl border border-border-subtle bg-surface-1'>
          {items.map((n) => {
            const { actor, text } = describe(n);
            return (
              <li key={n.id} className={`relative flex gap-3 px-4 py-4 ${n.read ? '' : 'bg-accent-subtle'}`}>
                <Avatar emoji={n.actorEmoji} name={actor} size={32} />
                <div className='min-w-0 flex-1 space-y-1'>
                  <p className='text-body-sm text-fg-secondary'>
                    {!n.read && <span className='sr-only'>Unread: </span>}
                    {/* Opening a notification counts as reading it. */}
                    <Link to={notificationPath(n)} onClick={() => !n.read && markOne.mutate(n.id)} className='after:absolute after:inset-0'>
                      {text}
                    </Link>
                  </p>
                  {n.excerpt && <p className='line-clamp-2 text-body-sm text-fg-muted wrap-anywhere'>“{n.excerpt}”</p>}
                  <time className='text-caption text-fg-muted' dateTime={n.createdAt} title={formatDateTime(n.createdAt)}>{formatRelative(n.createdAt)}</time>
                </div>
                {!n.read && (
                  <button
                    type='button'
                    className='relative z-10 self-start rounded-full px-2 py-1 text-caption font-medium text-fg-muted hover:bg-surface-2 hover:text-fg'
                    disabled={markOne.isPending && markOne.variables === n.id}
                    onClick={() => markOne.mutate(n.id)}
                  >
                    Mark as read
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default Notifications;
