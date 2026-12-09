import React, { useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { staffTagsQuery } from '../../api/staffTagsApi';
import { useAuth } from '../../helpers/AuthContent';
import Icon from '../ui/Icon';

// Same rules as the server, which lowercases and checks them again.
export const normalizeTag = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 40);

interface TagInputProps {
  id?: string;
  value: string[];
  onChange: (tags: string[]) => void;
}

// Chips with a remove button, plus a text field that suggests tags already in use.
const TagInput = ({ id, value, onChange }: TagInputProps) => {
  const { token } = useAuth();
  const listId = useId();
  const fallbackId = useId();
  const inputId = id || fallbackId;
  const [draft, setDraft] = useState('');
  const suggestions = useQuery(staffTagsQuery(token)).data || [];

  const add = (raw: string) => {
    const tag = normalizeTag(raw);
    if (tag && !value.includes(tag)) onChange([...value, tag]);
    setDraft('');
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(draft);
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className='input flex h-auto min-h-10 flex-wrap items-center gap-1.5 py-1.5'>
      {value.map((tag) => (
        <span key={tag} className='inline-flex h-7 items-center gap-1 rounded-full bg-surface-3 pl-2.5 pr-1 text-body-sm text-fg'>
          {tag}
          <button type='button' onClick={() => onChange(value.filter((t) => t !== tag))} className='inline-flex h-5 w-5 items-center justify-center rounded-full text-fg-muted hover:bg-border-subtle hover:text-fg'>
            <Icon name='close' size={12} />
            <span className='sr-only'>Remove tag {tag}</span>
          </button>
        </span>
      ))}
      <input
        id={inputId}
        list={listId}
        value={draft}
        maxLength={40}
        onChange={(e) => {
          // Picking a suggestion fills the field with it whole: add it right away.
          const next = e.target.value;
          if ((e.nativeEvent as InputEvent).inputType === undefined || (e.nativeEvent as InputEvent).inputType === 'insertReplacementText') {
            if (suggestions.some((s) => s.tag === next)) return add(next);
          }
          setDraft(next);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => draft && add(draft)}
        placeholder={value.length ? '' : 'Add a tag and press Enter'}
        className='min-w-[8rem] flex-1 bg-transparent py-1 text-body-sm outline-none'
        autoComplete='off'
      />
      <datalist id={listId}>
        {suggestions.filter((s) => !value.includes(s.tag)).map((s) => <option key={s.tag} value={s.tag} />)}
      </datalist>
    </div>
  );
};

export default TagInput;
