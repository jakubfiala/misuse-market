import React, { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteComment, editComment, listComments, postComment, voteOnComment } from '../../api/commentsApi';
import type { CommentTargetType, MarketComment } from '../../api/commentsApi';
import { queryKeys } from '../../api/queryKeys';
import { useAuth } from '../../helpers/AuthContent';
import { formatDateTime, formatRelative } from '../../utils/format';
import { openLogin } from '../modals/login/LoginModal';
import { Avatar } from '../ui/Market';
import Icon from '../ui/Icon';
import { toast } from '../ui/Toast';

const MAX_LENGTH = 2000;
// Deeper replies stop indenting so long threads stay readable on phones.
const MAX_INDENT = 4;

type Ctx = {
  type: CommentTargetType;
  targetId: number | string;
  token: string | null | undefined;
  isLoggedIn: boolean;
  viewer: string | null | undefined;
  queryKey: readonly unknown[];
};

const replaceComment = (prev: MarketComment[] | undefined, updated: MarketComment) => (prev || []).map((c) => (c.id === updated.id ? updated : c));

// Top-level comments by score, then newest; replies stay in conversation order.
export const buildThreads = (comments: MarketComment[]) => {
  const children = new Map<number | null, MarketComment[]>();
  const ids = new Set(comments.map((c) => c.id));
  for (const c of comments) {
    const parent = c.parentId != null && ids.has(c.parentId) ? c.parentId : null;
    children.set(parent, [...(children.get(parent) || []), c]);
  }
  const roots = [...(children.get(null) || [])].sort((a, b) => b.score - a.score || b.id - a.id);
  return { roots, childrenOf: (id: number) => children.get(id) || [] };
};

type ComposerProps = { ctx: Ctx; parentId?: number | null; editing?: MarketComment; onDone?: () => void; autoFocus?: boolean };

// Posts a new comment or reply, or edits an existing comment when `editing` is set.
const Composer = ({ ctx, parentId = null, editing, onDone, autoFocus = false }: ComposerProps) => {
  const queryClient = useQueryClient();
  const [body, setBody] = useState(editing?.body ?? '');
  const mutation = useMutation({
    mutationFn: () => (editing ? editComment(editing.id, ctx.token, body.trim()) : postComment(ctx.type, ctx.targetId, ctx.token, body.trim(), parentId)),
    onSuccess: (saved) => {
      queryClient.setQueryData<MarketComment[]>(ctx.queryKey, (prev) => (editing ? replaceComment(prev, saved) : [...(prev || []), saved]));
      setBody('');
      onDone?.();
    },
    onError: (error) => toast(error.message, { tone: 'error' }),
  });

  if (!ctx.isLoggedIn) {
    return (
      <p className='text-body-sm text-fg-muted'>
        <button type='button' className='link' onClick={openLogin}>Log in</button> to join the discussion.
      </p>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (body.trim()) mutation.mutate();
  };
  const label = editing ? 'Edit your comment' : parentId ? 'Write a reply' : 'Write a comment';
  const inputId = `comment-input-${editing ? `edit-${editing.id}` : parentId ?? 'root'}`;

  return (
    <form onSubmit={submit} className='space-y-2'>
      <label className='sr-only' htmlFor={inputId}>{label}</label>
      <textarea
        id={inputId}
        className='input min-h-20 w-full resize-y'
        placeholder={parentId ? 'Write a reply…' : 'Share your thoughts…'}
        value={body}
        maxLength={MAX_LENGTH}
        onChange={(e) => setBody(e.target.value)}
        autoFocus={autoFocus}
      />
      <div className='flex items-center justify-end gap-2'>
        {body.length > MAX_LENGTH - 200 && <span className='mr-auto text-caption text-fg-muted tabular'>{body.length}/{MAX_LENGTH}</span>}
        {onDone && <button type='button' className='btn btn-ghost btn-sm' onClick={onDone}>Cancel</button>}
        <button type='submit' className='btn btn-primary btn-sm' disabled={!body.trim() || mutation.isPending || (editing && body.trim() === editing.body)}>
          {mutation.isPending ? 'Saving…' : editing ? 'Save' : parentId ? 'Reply' : 'Post'}
        </button>
      </div>
    </form>
  );
};

const VoteButtons = ({ ctx, comment }: { ctx: Ctx; comment: MarketComment }) => {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (value: -1 | 0 | 1) => voteOnComment(comment.id, ctx.token, value),
    onSuccess: (updated) => {
      queryClient.setQueryData<MarketComment[]>(ctx.queryKey, (prev) => replaceComment(prev, updated));
    },
    onError: (error) => toast(error.message, { tone: 'error' }),
  });
  const vote = (value: -1 | 1) => {
    if (!ctx.isLoggedIn) return openLogin();
    mutation.mutate(comment.myVote === value ? 0 : value);
  };
  const button = (value: -1 | 1) => {
    const active = comment.myVote === value;
    const name = value === 1 ? 'Upvote' : 'Downvote';
    return (
      <button
        type='button'
        className={`inline-flex size-7 items-center justify-center rounded-full hover:bg-surface-2 ${active ? (value === 1 ? 'text-yes' : 'text-no') : 'text-fg-muted'}`}
        aria-label={ctx.isLoggedIn ? name : `Log in to ${name.toLowerCase()}`}
        aria-pressed={active}
        disabled={mutation.isPending}
        onClick={() => vote(value)}
      >
        <Icon name='chevron' size={16} strokeWidth={2.25} className={value === 1 ? 'rotate-180' : ''} />
      </button>
    );
  };

  return (
    <span className='inline-flex items-center gap-0.5'>
      {button(1)}
      <span className='min-w-5 text-center text-caption font-semibold tabular text-fg-secondary' title={`${comment.upvotes} up · ${comment.downvotes} down`}>
        {comment.score}
      </span>
      {button(-1)}
    </span>
  );
};

const CommentItem = ({ ctx, comment, childrenOf, depth }: { ctx: Ctx; comment: MarketComment; childrenOf: (id: number) => MarketComment[]; depth: number }) => {
  const queryClient = useQueryClient();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const replies = childrenOf(comment.id);
  const name = comment.displayName || comment.username;
  const removed = comment.hidden || comment.deleted;
  const isOwn = Boolean(ctx.isLoggedIn && ctx.viewer && ctx.viewer === comment.username && !removed);
  const remove = useMutation({
    mutationFn: () => deleteComment(comment.id, ctx.token),
    onSuccess: (updated) => {
      queryClient.setQueryData<MarketComment[]>(ctx.queryKey, (prev) => replaceComment(prev, updated));
      toast('Comment deleted.');
    },
    onError: (error) => toast(error.message, { tone: 'error' }),
  });
  const actionClass = 'inline-flex items-center gap-1 rounded-full px-2 py-1 text-caption font-medium text-fg-muted hover:bg-surface-2 hover:text-fg';

  return (
    <li id={`comment-${comment.id}`} className='scroll-mt-28 space-y-3'>
      <article aria-label={removed ? 'Removed comment' : `Comment by ${name}`} className='space-y-1.5'>
        {removed ? (
          <p className='text-body-sm italic text-fg-muted'>{comment.hidden ? 'Comment removed by a moderator.' : 'Comment deleted by its author.'}</p>
        ) : editing ? (
          <Composer ctx={ctx} editing={comment} onDone={() => setEditing(false)} autoFocus />
        ) : (
          <>
            <header className='flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm'>
              <Link to={`/user/${comment.username}`} className='inline-flex items-center gap-2 font-semibold text-fg hover:underline'>
                <Avatar emoji={comment.personalEmoji} name={name} size={24} />
                {name}
              </Link>
              <time className='text-caption text-fg-muted' dateTime={comment.createdAt} title={formatDateTime(comment.createdAt)}>
                {formatRelative(comment.createdAt)}
              </time>
              {comment.editedAt && <span className='text-caption text-fg-muted' title={`Edited ${formatDateTime(comment.editedAt)}`}>(edited)</span>}
            </header>
            <p className='whitespace-pre-wrap text-body text-fg-secondary wrap-anywhere'>{comment.body}</p>
            <div className='-ml-1.5 flex items-center gap-2'>
              <VoteButtons ctx={ctx} comment={comment} />
              <button
                type='button'
                className={actionClass}
                onClick={() => (ctx.isLoggedIn ? setReplying((r) => !r) : openLogin())}
                aria-expanded={replying}
              >
                <Icon name='message' size={14} /> Reply
              </button>
              {isOwn && (
                <>
                  <button type='button' className={actionClass} onClick={() => setEditing(true)}>
                    <Icon name='edit' size={14} /> Edit
                  </button>
                  <button
                    type='button'
                    className={actionClass}
                    disabled={remove.isPending}
                    onClick={() => window.confirm('Delete this comment? Replies to it stay visible.') && remove.mutate()}
                  >
                    {remove.isPending ? 'Deleting…' : 'Delete'}
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </article>
      {replying && <Composer ctx={ctx} parentId={comment.id} onDone={() => setReplying(false)} autoFocus />}
      {replies.length > 0 && (
        <ul className={`space-y-4 ${depth < MAX_INDENT ? 'border-l border-border-subtle pl-4 sm:pl-5' : ''}`}>
          {replies.map((reply) => (
            <CommentItem key={reply.id} ctx={ctx} comment={reply} childrenOf={childrenOf} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
};

const CommentsSection = ({ type, targetId, className = '' }: { type: CommentTargetType; targetId: number | string; className?: string }) => {
  const { token, isLoggedIn, username } = useAuth();
  const queryKey = queryKeys.comments(type, targetId, username);
  const query = useQuery({
    queryKey,
    queryFn: () => listComments(type, targetId, token),
  });
  const comments = query.data;
  const threads = useMemo(() => buildThreads(comments || []), [comments]);
  const ctx: Ctx = { type, targetId, token, isLoggedIn: Boolean(isLoggedIn && token), viewer: username, queryKey };
  const count = (comments || []).filter((c) => !c.hidden && !c.deleted).length;

  // Notification links point at #comment-<id>; the target only exists once comments have loaded.
  const { hash } = useLocation();
  const loaded = Boolean(comments);
  useEffect(() => {
    if (loaded && hash.startsWith('#comment-')) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' });
  }, [loaded, hash]);

  return (
    <section aria-labelledby='comments-heading' className={`space-y-5 ${className}`}>
      <h2 id='comments-heading' className='section-title'>
        Comments{count > 0 && <span className='ml-2 text-body font-medium text-fg-muted tabular'>{count}</span>}
      </h2>
      <Composer ctx={ctx} />
      {query.isPending ? (
        <p className='text-body-sm text-fg-muted'>Loading comments…</p>
      ) : query.isError ? (
        <p className='text-body-sm text-no'>{query.error.message}</p>
      ) : threads.roots.length === 0 ? (
        <p className='text-body-sm text-fg-muted'>No comments yet.</p>
      ) : (
        <ul className='space-y-6'>
          {threads.roots.map((c) => (
            <CommentItem key={c.id} ctx={ctx} comment={c} childrenOf={threads.childrenOf} depth={1} />
          ))}
        </ul>
      )}
    </section>
  );
};

export default CommentsSection;
