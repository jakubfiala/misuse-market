import React, { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, authenticatedApiRequest } from '../../api/httpClient';
import { queryKeys } from '../../api/queryKeys';
import { InlineAlert } from '../trade/TradeFields';
import { toast } from '../ui/Toast';
import UserName from '../users/UserName';
import Dialog from '../ui/Dialog';
import Icon from '../ui/Icon';
import { formatDateTime } from '../../utils/format';

type Target = 'market' | 'group';

interface MarketEdit {
  id: number;
  editedBy: string;
  oldTitle: string;
  newTitle: string;
  oldDescription: string;
  newDescription: string;
  createdAt: string;
}

const basePath = (type: Target, id: number | string) => (type === 'group' ? `/v0/market-groups/${id}` : `/v0/markets/${id}`);
const historyKey = (type: Target, id: number | string) => ['market-edits', type, String(id)];

// Public: what the creator changed, so traders can see the wording they bet on.
const EditHistory = ({ type, id }: { type: Target; id: number | string }) => {
  const { data: edits = [] } = useQuery({
    queryKey: historyKey(type, id),
    queryFn: () => apiRequest<MarketEdit[]>(`${basePath(type, id)}/edits`, { fallbackMessage: 'Unable to load the edit history.' }),
  });
  if (edits.length === 0) return null;
  return (
    <details className='group rounded-md bg-surface-2 px-4 py-3 text-body-sm'>
      <summary className='cursor-pointer text-fg-secondary'>
        Edited by the creator {edits.length === 1 ? 'once' : `${edits.length} times`}, last {formatDateTime(edits[0].createdAt)} · <span className='link'>show changes</span>
      </summary>
      <ol className='mt-3 space-y-4'>
        {edits.map((e) => (
          <li key={e.id} className='space-y-1.5 border-t border-border-subtle pt-3 first:border-t-0 first:pt-0'>
            <p className='text-caption text-fg-muted'>
              {formatDateTime(e.createdAt)} · <UserName username={e.editedBy} />
            </p>
            {e.oldTitle !== e.newTitle && (
              <p className='wrap-anywhere'>
                <span className='text-fg-muted'>Title: </span>
                <del className='text-fg-muted'>{e.oldTitle}</del> → <ins className='no-underline text-fg'>{e.newTitle}</ins>
              </p>
            )}
            {e.oldDescription !== e.newDescription && (
              <div className='grid gap-2 sm:grid-cols-2'>
                <div>
                  <p className='text-caption text-fg-muted'>Description before</p>
                  <p className='whitespace-pre-wrap text-fg-muted wrap-anywhere'>{e.oldDescription || '(empty)'}</p>
                </div>
                <div>
                  <p className='text-caption text-fg-muted'>After</p>
                  <p className='whitespace-pre-wrap text-fg wrap-anywhere'>{e.newDescription || '(empty)'}</p>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
};

interface EditMarketButtonProps {
  type: Target;
  id: number | string;
  title: string;
  description: string;
  token?: string | null;
}

// Header button for the creator (the page decides who: the market's creator, as an active
// moderator, while unresolved; the server checks again). Opens the edit form in a dialog.
export const EditMarketButton = ({ type, id, title, description, token }: EditMarketButtonProps) => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftDescription, setDraftDescription] = useState(description);
  const save = useMutation({
    mutationFn: () => authenticatedApiRequest(basePath(type, id), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionTitle: draftTitle.trim(), description: draftDescription.trim() }),
      authToken: token,
      fallbackMessage: 'Unable to save the changes.',
      reasonMessages: {
        AUTHORIZATION_DENIED: 'Only the market’s creator, as an active moderator, can edit it.',
        INVALID_STATE: 'This market can’t be edited any more.',
      },
    }),
    onSuccess: () => {
      // A group's answer markets change with it, so refresh every market on the page.
      queryClient.invalidateQueries({ queryKey: type === 'group' ? ['market'] : queryKeys.market(id) });
      if (type === 'group') queryClient.invalidateQueries({ queryKey: queryKeys.group(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.feeds() });
      queryClient.invalidateQueries({ queryKey: historyKey(type, id) });
      setOpen(false);
      toast('Market updated.');
    },
  });

  const show = () => {
    setDraftTitle(title);
    setDraftDescription(description);
    save.reset();
    setOpen(true);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draftTitle.trim()) save.mutate();
  };
  const unchanged = draftTitle.trim() === title.trim() && draftDescription.trim() === description.trim();
  const formId = `edit-market-${type}-${id}`;

  return (
    <>
      <button type='button' onClick={show} className='inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-fg-secondary hover:bg-surface-2 hover:text-fg' title='Edit title and description'>
        <Icon name='edit' size={18} />
        <span className='sr-only'>Edit title and description</span>
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title='Edit title & description'
        description='For fixing typos and unclear wording. Changes apply immediately and everyone can see the old and new text, so don’t change what the market is about.'
        size='lg'
        footer={
          <div className='flex justify-end gap-2'>
            <button type='button' className='btn btn-ghost' onClick={() => setOpen(false)}>Cancel</button>
            <button type='submit' form={formId} className='btn btn-primary' disabled={save.isPending || !draftTitle.trim() || unchanged}>
              {save.isPending ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        }
      >
        <form id={formId} onSubmit={submit} className='space-y-4'>
          <div>
            <label htmlFor={`${formId}-title`} className='field-label'>Title</label>
            <input id={`${formId}-title`} className='input' value={draftTitle} maxLength={160} onChange={(e) => setDraftTitle(e.target.value)} required />
          </div>
          <div>
            <label htmlFor={`${formId}-description`} className='field-label'>Description</label>
            <textarea id={`${formId}-description`} className='input min-h-40 resize-y' value={draftDescription} maxLength={2000} onChange={(e) => setDraftDescription(e.target.value)} />
            {type === 'group' && <p className='field-hint'>Every answer’s market gets the new title and description too.</p>}
          </div>
          {save.isError && <InlineAlert>{save.error.message}</InlineAlert>}
        </form>
      </Dialog>
    </>
  );
};

// The public edit history, for the About section.
export default EditHistory;
