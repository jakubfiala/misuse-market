import React, { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listAdminComments, moderateComment } from '../../api/commentsApi';
import type { MarketComment } from '../../api/commentsApi';
import { queryKeys } from '../../api/queryKeys';
import { useAuth } from '../../helpers/AuthContent';
import { InlineAlert } from '../../components/trade/TradeFields';
import { Avatar } from '../../components/ui/Market';
import { toast } from '../../components/ui/Toast';
import { formatDateTime } from '../../utils/format';

const pagePath = (c: MarketComment) => (c.targetType === 'group' ? `/markets/group/${c.targetId}` : `/markets/${c.targetId}`);

function CommentModeration() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [hiddenOnly, setHiddenOnly] = useState(false);
  const query = useQuery({
    queryKey: queryKeys.adminComments(hiddenOnly),
    queryFn: () => listAdminComments(token, hiddenOnly),
    enabled: Boolean(token),
  });
  const mutation = useMutation({
    mutationFn: ({ id, hidden }: { id: number; hidden: boolean }) => moderateComment(id, token, hidden),
    onSuccess: (updated) => {
      // Refreshes both admin lists and any open market page's thread.
      queryClient.invalidateQueries({ queryKey: ['comments'] });
      toast(updated.hidden ? 'Comment hidden.' : 'Comment restored.');
    },
    onError: (error) => toast(error.message, { tone: 'error' }),
  });

  return (
    <section className='min-w-0 space-y-4' aria-labelledby='comment-moderation-heading'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <h3 id='comment-moderation-heading' className='section-title'>Comments</h3>
          <p className='mt-1 max-w-prose text-body-sm text-fg-secondary'>
            Comments are published immediately. Hiding one removes its text and author from the market page; replies stay visible.
          </p>
        </div>
        <label className='inline-flex items-center gap-2 text-body-sm text-fg-secondary'>
          <input type='checkbox' checked={hiddenOnly} onChange={(e) => setHiddenOnly(e.target.checked)} />
          Hidden only
        </label>
      </div>

      {query.isPending ? (
        <p className='text-body-sm text-fg-muted'>Loading comments…</p>
      ) : query.isError ? (
        <InlineAlert>{query.error.message}</InlineAlert>
      ) : query.data.length === 0 ? (
        <p className='text-body-sm text-fg-muted'>{hiddenOnly ? 'No hidden comments.' : 'No comments yet.'}</p>
      ) : (
        <ul className='divide-y divide-border-subtle rounded-2xl border border-border-subtle bg-surface-1'>
          {query.data.map((c) => (
            <li key={c.id} className={`grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] ${c.hidden ? 'bg-surface-2' : ''}`}>
              <div className='min-w-0 space-y-1.5'>
                <p className='flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm'>
                  <Link to={`/user/${c.username}`} className='inline-flex items-center gap-2 font-semibold text-fg hover:underline'>
                    <Avatar emoji={c.personalEmoji} name={c.displayName || c.username} size={22} />
                    {c.displayName || c.username}
                  </Link>
                  <span className='text-caption text-fg-muted'>@{c.username} · {formatDateTime(c.createdAt)} · score {c.score}{c.parentId ? ' · reply' : ''}</span>
                </p>
                {c.deleted ? <p className='text-body-sm italic text-fg-muted'>Deleted by its author.</p> : <p className='whitespace-pre-wrap text-body-sm text-fg-secondary wrap-anywhere'>{c.body}</p>}
                <p className='text-caption text-fg-muted'>
                  on <Link to={pagePath(c)} className='link'>{c.targetTitle || `${c.targetType} #${c.targetId}`}</Link>
                  {c.hidden && ` · hidden by @${c.hiddenBy || 'admin'}${c.hiddenAt ? ` at ${formatDateTime(c.hiddenAt)}` : ''}`}
                </p>
              </div>
              <div className='flex items-start'>
                <button
                  type='button'
                  className={`btn btn-sm ${c.hidden ? 'btn-secondary' : 'btn-danger'}`}
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ id: c.id, hidden: !c.hidden })}
                >
                  {c.hidden ? 'Restore' : 'Hide'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {!query.isPending && query.data?.length === 200 && <p className='text-caption text-fg-muted'>Showing the newest 200.</p>}
    </section>
  );
}

export default CommentModeration;
