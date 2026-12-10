import React, { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { checkNickname, claimOnboardingCode, onboardingStatus } from '../../api/onboardingApi';
import type { ApiError } from '../../api/types';
import { useAuth } from '../../helpers/AuthContent';
import EmojiPickerInput from '../../components/inputs/EmojiPicker';
import LoadingSpinner from '../../components/loaders/LoadingSpinner';
import { openLogin } from '../../components/modals/login/LoginModal';
import { InlineAlert } from '../../components/trade/TradeFields';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';

type Field = 'displayName' | 'personalEmoji' | 'password';

const Notice = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className='mx-auto max-w-md space-y-3 py-10 text-center'>
    <h1 className='page-title'>{title}</h1>
    <div className='text-body text-fg-secondary'>{children}</div>
  </div>
);

function Onboard() {
  useDocumentMeta({ title: 'Welcome | Casino Transmediale' });
  const [params] = useSearchParams();
  const code = (params.get('id') || '').trim();
  const { username: currentUser, startSession } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [displayName, setDisplayName] = useState('');
  const [emoji, setEmoji] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});

  const status = useQuery({
    queryKey: ['onboarding', code],
    queryFn: () => onboardingStatus(code),
    enabled: Boolean(code),
    retry: false,
  });

  const claim = useMutation({
    mutationFn: () => claimOnboardingCode({ code, displayName: displayName.trim(), personalEmoji: emoji.trim(), password }),
    onSuccess: (session) => {
      queryClient.clear(); // drop anything cached for a previous visitor on this phone
      startSession?.(session);
      navigate('/markets', { replace: true, state: { pushTip: true } });
    },
    onError: (error: ApiError) => {
      const field = (error.details as { field?: Field } | null)?.field;
      if (field) setFieldErrors({ [field]: error.message });
    },
  });

  // Checks the nickname once typing pauses; claiming checks again on the server.
  const typedNickname = useDebouncedValue(displayName.trim(), 400);
  const nickname = useQuery({
    queryKey: ['onboarding', 'nickname', typedNickname.toLowerCase()],
    queryFn: ({ signal }) => checkNickname(typedNickname, signal),
    enabled: Boolean(typedNickname) && Boolean(status.data && !status.data.claimed),
    staleTime: 30_000,
  });
  const nicknameCurrent = typedNickname === displayName.trim() && nickname.data;
  const nicknameTaken = nicknameCurrent && !nicknameCurrent.available ? nicknameCurrent.message || 'That nickname is already taken.' : '';

  if (!code) {
    return <Notice title='Card code missing'>This link has no card code. Scan the QR code on your card again.</Notice>;
  }
  if (status.isPending) return <LoadingSpinner label='Checking your card' />;
  if (status.isError) {
    return (status.error as ApiError).status === 404 ? (
      <Notice title='We don’t recognise this card'>Scan the QR code on your card again, or ask a host for help.</Notice>
    ) : (
      <Notice title='Something went wrong'>{status.error.message}</Notice>
    );
  }

  const { username, claimed } = status.data;
  if (claimed) {
    if (currentUser === username) return <Navigate replace to='/markets' />;
    return (
      <Notice title='This card is already in the market'>
        <p>Log in as <strong className='font-mono text-fg'>{username}</strong> with the password you chose.</p>
        <button type='button' className='btn btn-primary mt-5' onClick={openLogin}>Log in</button>
      </Notice>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errors: Partial<Record<Field, string>> = {};
    if (!displayName.trim()) errors.displayName = 'Choose a nickname.';
    else if (nicknameTaken) errors.displayName = nicknameTaken;
    if (!emoji.trim()) errors.personalEmoji = 'Pick an emoji.';
    if (!password) errors.password = 'Choose a password.';
    setFieldErrors(errors);
    if (Object.keys(errors).length === 0) claim.mutate();
  };
  const otherError = claim.isError && !(claim.error as ApiError).details ? claim.error.message : '';
  const errorFor = (field: Field) => fieldErrors[field] && <p id={`${field}-error`} className='mt-1 text-body-sm text-no'>{fieldErrors[field]}</p>;

  return (
    <div className='mx-auto max-w-md space-y-6 py-4'>
      <header className='space-y-2'>
        <h1 className='page-title'>Welcome to Casino Transmediale. Ready to get rich?</h1>
        <p className='text-body-sm text-fg-secondary'>
          Your login name is <strong className='font-mono text-fg'>{username}</strong>. It’s printed on your card, so keep it.
        </p>
      </header>

      <form onSubmit={submit} className='space-y-5' noValidate>
        <div>
          <label htmlFor='onboard-nickname' className='field-label'>Choose your nickname</label>
          <p id='onboard-nickname-hint' className='field-hint -mt-0.5 mb-1.5'>(please don’t use your real name)</p>
          <input
            id='onboard-nickname'
            className='input'
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              setFieldErrors((f) => ({ ...f, displayName: undefined }));
            }}
            maxLength={50}
            autoComplete='nickname'
            aria-invalid={Boolean(fieldErrors.displayName || nicknameTaken)}
            aria-describedby='onboard-nickname-hint onboard-nickname-status'
          />
          <p id='onboard-nickname-status' aria-live='polite' className='mt-1 text-body-sm empty:hidden'>
            {fieldErrors.displayName ? (
              <span className='text-no'>{fieldErrors.displayName}</span>
            ) : nicknameTaken ? (
              <span className='text-no'>{nicknameTaken}</span>
            ) : nicknameCurrent && nicknameCurrent.available ? (
              <span className='text-yes'>✓ That nickname is free.</span>
            ) : null}
          </p>
        </div>

        <div>
          <label htmlFor='onboard-emoji' className='field-label'>Choose your emoji</label>
          <EmojiPickerInput
            id='onboard-emoji'
            type='text'
            value={emoji}
            onChange={(e) => setEmoji(e.target.value)}
            placeholder='Pick an emoji'
            maxLength={20}
            replaceValueOnEmojiSelect
            className='input'
            aria-describedby={fieldErrors.personalEmoji ? 'personalEmoji-error' : undefined}
          />
          {errorFor('personalEmoji')}
        </div>

        <div>
          <label htmlFor='onboard-password' className='field-label'>Choose a password</label>
          <input
            id='onboard-password'
            className='input'
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete='new-password'
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={`onboard-password-hint${fieldErrors.password ? ' password-error' : ''}`}
          />
          <p id='onboard-password-hint' className='field-hint'>At least 8 characters, with an uppercase letter, a lowercase letter and a number.</p>
          <label className='mt-1.5 inline-flex items-center gap-2 text-body-sm text-fg-secondary'>
            <input type='checkbox' checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
            Show password
          </label>
          {errorFor('password')}
        </div>

        {otherError && <InlineAlert>{otherError}</InlineAlert>}

        <button type='submit' className='btn btn-primary btn-lg w-full' disabled={claim.isPending}>
          {claim.isPending ? 'Entering…' : 'Enter the Market'}
        </button>
      </form>

      <aside className='rounded-2xl border border-border-subtle bg-surface-1 p-4 text-body-sm text-fg-secondary'>
        <h2 className='mb-1 font-semibold text-fg'>Your privacy</h2>
        <p>
          We don’t ask for your email address or any other personal information. Your account is tied only to this card.
          Because there’s no email, we can’t send you a password reset, so remember your password and keep your card.
        </p>
      </aside>

      <p className='text-center text-caption text-fg-muted'>
        Already set up? <Link to='/' onClick={(e) => { e.preventDefault(); openLogin(); }} className='link'>Log in</Link>
      </p>
    </div>
  );
}

export default Onboard;
