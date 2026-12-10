import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { disablePush, enablePush, needsHomeScreen, pushState, pushSupported } from '../../api/pushApi';
import { useAuth } from '../../helpers/AuthContent';
import Dialog from '../ui/Dialog';
import Icon from '../ui/Icon';
import { toast } from '../ui/Toast';

const pushKey = (username: string | null | undefined) => ['push', username] as const;

// The tip passes checkState=false: it lives in the app shell and only needs the switch.
const usePush = (checkState = true) => {
  const { username, token } = useAuth();
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: pushKey(username), queryFn: () => pushState(token), enabled: checkState && Boolean(token && username) });
  const toggle = useMutation({
    mutationFn: (on: boolean) => (on ? enablePush(token) : disablePush(token)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: pushKey(username) }),
    onError: (error) => toast(error.message, { tone: 'error' }),
  });
  return { state: state.data, toggle };
};

const HomeScreenSteps = ({ username }: { username?: string | null }) => (
  <div className='space-y-3 text-body-sm text-fg-secondary'>
    <ol className='list-decimal space-y-2 pl-5'>
      <li>
        Tap the Share button <Icon name='share' size={16} className='inline align-text-bottom' /> in Safari’s toolbar
        (in the address bar on iPad).
      </li>
      <li>Scroll down and tap <strong className='text-fg'>Add to Home Screen</strong>, then <strong className='text-fg'>Add</strong>.</li>
      <li>Open Casino Transmediale from your Home Screen.</li>
      <li>Go to Notifications (the bell) and tap <strong className='text-fg'>Turn on</strong>.</li>
    </ol>
    {username && (
      <p>
        If the Home Screen app asks you to log in, your login is <strong className='text-fg'>{username}</strong> with the password you chose.
      </p>
    )}
  </div>
);

// The push switch on the notifications page.
export const PushSettings = () => {
  const { username } = useAuth();
  const { state, toggle } = usePush();
  const [showSteps, setShowSteps] = useState(false);
  if (!state || state === 'unsupported') return null;

  const text = {
    'home-screen': 'To get notifications on iPhone or iPad, add Casino Transmediale to your Home Screen first.',
    denied: 'Notifications are blocked for this site. Allow them in your browser’s site settings to get them here.',
    off: 'Get a notification on this device when someone replies to you or a market you bet on resolves.',
    on: 'Push notifications are on for this device.',
  }[state];

  return (
    <section aria-label='Push notifications' className='flex flex-wrap items-center gap-3 rounded-2xl border border-border-subtle bg-surface-1 px-4 py-3'>
      <Icon name='bell' size={18} className='text-fg-muted' />
      <p className='min-w-0 flex-1 text-body-sm text-fg-secondary'>{text}</p>
      {state === 'home-screen' && <button type='button' className='btn btn-secondary btn-sm' onClick={() => setShowSteps(true)}>Show me how</button>}
      {(state === 'off' || state === 'on') && (
        <button type='button' className={`btn btn-sm ${state === 'on' ? 'btn-secondary' : 'btn-primary'}`} disabled={toggle.isPending} onClick={() => toggle.mutate(state === 'off')}>
          {state === 'on' ? 'Turn off' : 'Turn on'}
        </button>
      )}
      <Dialog open={showSteps} onClose={() => setShowSteps(false)} title='Add Casino Transmediale to your Home Screen'
        footer={<div className='flex justify-end'><button type='button' className='btn btn-primary' onClick={() => setShowSteps(false)}>Got it</button></div>}>
        <HomeScreenSteps username={username} />
      </Dialog>
    </section>
  );
};

// Shown once, right after onboarding (Onboard navigates with `state.pushTip`).
export const PushTip = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { username } = useAuth();
  const { toggle } = usePush(false);
  const requested = Boolean((location.state as { pushTip?: boolean } | null)?.pushTip);
  const homeScreen = needsHomeScreen();
  const canAsk = !homeScreen && pushSupported() && Notification.permission === 'default';
  if (!requested || (!homeScreen && !canAsk)) return null;

  // Clears the flag so a reload doesn't show the tip again.
  const close = () => navigate(`${location.pathname}${location.search}`, { replace: true, state: null });

  return homeScreen ? (
    <Dialog open onClose={close} title='Get notified on your iPhone'
      description='Add Casino Transmediale to your Home Screen to hear when someone replies to you or a market you bet on resolves.'
      footer={<div className='flex justify-end'><button type='button' className='btn btn-primary' onClick={close}>Got it</button></div>}>
      <HomeScreenSteps username={username} />
    </Dialog>
  ) : (
    <Dialog open onClose={close} title='Don’t miss a thing'
      description='Get a notification when someone replies to you or a market you bet on resolves.'
      footer={
        <div className='flex justify-end gap-2'>
          <button type='button' className='btn btn-ghost' onClick={close}>Not now</button>
          <button type='button' className='btn btn-primary' disabled={toggle.isPending} onClick={() => toggle.mutate(true, { onSettled: close })}>
            Turn on notifications
          </button>
        </div>
      } />
  );
};
