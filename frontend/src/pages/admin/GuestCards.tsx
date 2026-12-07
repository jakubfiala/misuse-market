import React, { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { generateGuestCards, onboardingUrl } from '../../api/onboardingApi';
import type { GuestCard } from '../../api/onboardingApi';
import { useAuth } from '../../helpers/AuthContent';
import { InlineAlert } from '../../components/trade/TradeFields';

const MAX = 2000;

// Codes and usernames are [a-z0-9] only, so plain comma joining is valid CSV.
const toCsv = (cards: GuestCard[], origin: string) =>
  ['username,code,url', ...cards.map((c) => `${c.username},${c.code},${onboardingUrl(origin, c.code)}`)].join('\n') + '\n';

const download = (filename: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
};

function GuestCards() {
  const { token } = useAuth();
  const [count, setCount] = useState(MAX);
  const [lastBatch, setLastBatch] = useState<{ cards: GuestCard[]; csv: string; filename: string } | null>(null);
  const generate = useMutation({
    mutationFn: () => generateGuestCards(token, count),
    onSuccess: (cards) => {
      const csv = toCsv(cards, window.location.origin);
      const filename = `guest-cards-${cards[0].username}-${cards[cards.length - 1].username}.csv`;
      setLastBatch({ cards, csv, filename });
      download(filename, csv);
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const ok = window.confirm(`Create ${count} new guest cards? Each one can create an account. Existing cards stay valid.`);
    if (ok) generate.mutate();
  };

  return (
    <section className='min-w-0 max-w-prose space-y-4' aria-labelledby='guest-cards-heading'>
      <div>
        <h3 id='guest-cards-heading' className='section-title'>Guest cards</h3>
        <p className='mt-1 text-body-sm text-fg-secondary'>
          Each card carries a QR code that opens <span className='font-mono'>/onboard?id=…</span> on this site, where the guest
          picks a nickname, emoji and password. Usernames run guest0001, guest0002, … and continue after earlier batches.
        </p>
      </div>

      <InlineAlert tone='warning'>
        The CSV is the only copy of the codes; the server stores only their hashes. Keep it safe, since anyone with a code can
        claim that card, and don’t lose it before the cards are printed.
      </InlineAlert>

      <form onSubmit={submit} className='flex flex-wrap items-end gap-3'>
        <div>
          <label htmlFor='guest-card-count' className='field-label'>Number of cards</label>
          <input
            id='guest-card-count'
            type='number'
            className='input w-32'
            min={1}
            max={MAX}
            value={count}
            onChange={(e) => setCount(Math.min(MAX, Math.max(1, Number(e.target.value) || 1)))}
          />
        </div>
        <button type='submit' className='btn btn-primary' disabled={generate.isPending}>
          {generate.isPending ? 'Generating…' : 'Generate and download CSV'}
        </button>
      </form>

      {generate.isError && <InlineAlert>{generate.error.message}</InlineAlert>}
      {lastBatch && (
        <p className='text-body-sm text-fg-secondary'>
          Created {lastBatch.cards.length} cards ({lastBatch.cards[0].username} to {lastBatch.cards[lastBatch.cards.length - 1].username}).{' '}
          <button type='button' className='link' onClick={() => download(lastBatch.filename, lastBatch.csv)}>Download again</button>
          {' '}· make the QR codes with <span className='font-mono'>scripts/guest-card-qr.sh</span>.
        </p>
      )}
    </section>
  );
}

export default GuestCards;
