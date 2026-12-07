import { apiRequest, authenticatedApiRequest } from './httpClient';
import type { LoginResponse } from './types';

// Codes go in POST bodies, never URLs, so they stay out of API request logs.
const post = <T>(path: string, body: unknown, fallbackMessage: string, reasonMessages: Record<string, string> = {}) =>
  apiRequest<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), fallbackMessage, reasonMessages });

export const onboardingStatus = (code: string) =>
  post<{ username: string; claimed: boolean }>('/v0/onboarding/status', { code }, 'Unable to check your card.');

export const claimOnboardingCode = (input: { code: string; displayName: string; personalEmoji: string; password: string }) =>
  post<LoginResponse>('/v0/onboarding/claim', input, 'Unable to create your account.', {
    INVALID_STATE: 'This card has already been used. Log in instead.',
    NOT_FOUND: 'We don’t recognise this card.',
  });

// Whether a nickname is free (ignoring case) and valid; `message` says why not.
export const checkNickname = (displayName: string, signal?: AbortSignal) =>
  apiRequest<{ available: boolean; message?: string }>('/v0/onboarding/nickname', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName }),
    signal,
    fallbackMessage: 'Unable to check the nickname.',
  });

export interface GuestCard {
  username: string;
  code: string;
}

export const generateGuestCards = (token: string | null | undefined, count: number) =>
  authenticatedApiRequest<GuestCard[]>('/v0/admin/onboarding-codes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count }),
    authToken: token,
    fallbackMessage: 'Unable to generate cards.',
  });

export const onboardingUrl = (origin: string, code: string) => `${origin}/onboard?id=${code}`;
