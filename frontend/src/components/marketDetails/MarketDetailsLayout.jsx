import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import ResolutionAlert from '../resolutions/ResolutionAlert';
import MarketChart from '../charts/MarketChart';
import ActivityTabs from '../../components/tabs/ActivityTabs';
import ResolveModalButton from '../modals/resolution/ResolveModal';
import TradeCTA from '../TradeCTA';
import TradeTabs from '../../components/tabs/TradeTabs';
import LoginModalButton from '../modals/login/LoginModalClick';
import formatResolutionDate from '../../helpers/formatResolutionDate';
import StewardTag, { stewardUsernameFor } from '../markets/StewardTag';
import MarketTagChips from '../markets/MarketTagChips';
import MarkdownLite from '../markdown/MarkdownLite';
import GroupedMarketDetailsLayout from './GroupedMarketDetailsLayout';
import { proposeMarketDescriptionAmendment } from '../../api/marketDescriptionAmendmentsApi';

const DEFAULT_CREATOR_EMOJI = '👤';

function MarketDetailsTable({
  market,
  creator,
  numUsers,
  totalVolume,
  marketDust,
  currentProbability,
  probabilityChanges,
  freshness,
  descriptionAmendments = [],
  marketId: marketIdProp,
  username,
  usertype,
  moderatorStatus,
  isLoggedIn,
  token,
  refetchData,
}) {
  const safeMarket = market ?? {};
  const safeCreator = creator ?? {};
  const resolvedMarketId = marketIdProp ?? safeMarket.id;
  const creatorUsername = safeMarket.creatorUsername ?? safeCreator.username ?? 'unknown';
  const stewardUsername = stewardUsernameFor(safeMarket, creatorUsername);
  const creatorEmoji = safeCreator.personalEmoji ?? DEFAULT_CREATOR_EMOJI;
  const marketDescription = safeMarket.description ?? '';
  const freshnessGeneratedAt = freshness?.generatedAt
    ? new Date(freshness.generatedAt)
    : null;
  const freshnessLabel = freshnessGeneratedAt && !Number.isNaN(freshnessGeneratedAt.getTime())
    ? freshnessGeneratedAt.toLocaleTimeString()
    : '';

  const requestedSide = new URLSearchParams(useLocation().search).get('side');
  const initialOutcome = ['YES', 'NO'].includes(requestedSide) ? requestedSide : null;
  const [showFullDescription, setShowFullDescription] = useState(false);
  // A Yes/No click on a market card opens the trade sheet straight away on small screens.
  const [showBetModal, setShowBetModal] = useState(
    () => Boolean(initialOutcome) && window.matchMedia?.('(max-width: 1023px)').matches,
  );
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [amendmentBody, setAmendmentBody] = useState('');
  const [amendmentReason, setAmendmentReason] = useState('');
  const [amendmentMessage, setAmendmentMessage] = useState('');
  const [amendmentError, setAmendmentError] = useState('');
  const [submittingAmendment, setSubmittingAmendment] = useState(false);

  const toggleBetModal = () => setShowBetModal(prev => !prev);

  const handleMarketResolved = () => {
    if (refetchData) {
      refetchData();
    }
    setRefreshTrigger(prev => prev + 1);
  };

  const handleTransactionSuccess = () => {
    setShowBetModal(false);  // Close modal
    if (refetchData) {
      refetchData();  // Trigger data refresh
    }
    setRefreshTrigger(prev => prev + 1); // Trigger positions refresh
  };

  const shouldShowTradeButtons =
    !safeMarket.isResolved &&
    isLoggedIn &&
    safeMarket.resolutionDateTime &&
    new Date(safeMarket.resolutionDateTime) > new Date();
  const canResolveMarket =
    !safeMarket.isResolved &&
    String(username || '').trim() === String(stewardUsername || '').trim();
  const canProposeDescriptionAmendment =
    isLoggedIn &&
    token &&
    !safeMarket.isResolved &&
    ['proposed', 'published', 'active', ''].includes(String(safeMarket.lifecycleStatus || safeMarket.status || '').toLowerCase()) &&
    String(username || '').trim() === String(stewardUsername || '').trim();

  const submitDescriptionAmendment = async (event) => {
    event.preventDefault();
    setAmendmentMessage('');
    setAmendmentError('');
    setSubmittingAmendment(true);
    try {
      await proposeMarketDescriptionAmendment({
        token,
        marketId: resolvedMarketId,
        body: amendmentBody,
        submitReason: amendmentReason,
      });
      setAmendmentBody('');
      setAmendmentReason('');
      setAmendmentMessage('Description amendment submitted for admin review.');
    } catch (err) {
      setAmendmentError(err.message || 'Unable to submit description amendment.');
    } finally {
      setSubmittingAmendment(false);
    }
  };

  if (safeMarket.marketGroup?.id) {
    return (
      <GroupedMarketDetailsLayout
        marketGroup={safeMarket.marketGroup}
        fallbackMarket={safeMarket}
        creator={safeCreator}
        isLoggedIn={isLoggedIn}
        token={token}
        username={username}
        usertype={usertype}
        moderatorStatus={moderatorStatus}
        refetchData={refetchData}
      />
    );
  }

  const isClosed = !safeMarket.isResolved && safeMarket.resolutionDateTime && new Date(safeMarket.resolutionDateTime) <= new Date();
  const chancePct = Math.round(currentProbability * 100);
  const isLongDescription = marketDescription.length > 320;
  const visibleDescription = isLongDescription && !showFullDescription
    ? `${marketDescription.slice(0, 320).trimEnd()}…`
    : marketDescription;
  const endsLabel = safeMarket.resolutionDateTime
    ? new Date(safeMarket.resolutionDateTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : '—';

  const tradeStatus = () => {
    if (safeMarket.isResolved) {
      return <p className='text-sm text-gray-300'>This market is resolved. Trading has ended.</p>;
    }
    if (isClosed) {
      return <p className='text-sm text-gray-300'>Trading closed on {endsLabel}. Waiting for the result.</p>;
    }
    if (!isLoggedIn) {
      return (
        <div className='space-y-3 text-center'>
          <p className='text-sm text-gray-300'>Log in to buy {safeMarket.yesLabel || 'Yes'} or {safeMarket.noLabel || 'No'} on this market.</p>
          <LoginModalButton className='w-full rounded-lg bg-accent py-3 text-sm font-bold text-white transition-colors hover:bg-accent-hover' />
        </div>
      );
    }
    return null;
  };

  const resolveButton = canResolveMarket && (
    <ResolveModalButton
      marketId={resolvedMarketId}
      token={token}
      market={market}
      onResolved={handleMarketResolved}
      disabled={!token}
      className='text-xs px-4 py-2'
    />
  );

  return (
    <div className='grid w-full gap-6 text-gray-300 lg:grid-cols-[minmax(0,1fr)_340px]'>
      <div className='min-w-0'>
        <ResolutionAlert
          isResolved={safeMarket.isResolved}
          resolutionResult={safeMarket.resolutionResult}
          market={safeMarket}
        />

        <header className='mb-4'>
          <MarketTagChips tags={safeMarket.tags || []} className='mb-3' />
          <h1 className='break-words text-2xl font-bold leading-tight text-white sm:text-[28px]'>
            {safeMarket.questionTitle}
          </h1>
          <div className='mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-400'>
            <span className='tabular-nums'>🪙 {Math.round(totalVolume).toLocaleString()} Vol.</span>
            <span className='tabular-nums'>{numUsers} traders</span>
            <span>{safeMarket.isResolved || isClosed ? 'Ended' : 'Ends'} {endsLabel}</span>
            <Link to={`/user/${creatorUsername}`} className='no-underline transition-colors hover:text-white'>
              <span role='img' aria-label='Creator'>{creatorEmoji === 'NONE' ? DEFAULT_CREATOR_EMOJI : creatorEmoji}</span> @{creatorUsername}
            </Link>
            <StewardTag username={stewardUsername} creatorUsername={creatorUsername} />
          </div>
        </header>

        <section className='rounded-xl border border-surface-border bg-surface p-4'>
          <p className='flex items-baseline gap-2'>
            <span className={`text-3xl font-bold tabular-nums ${chancePct >= 50 ? 'text-yes' : 'text-no'}`}>{chancePct}%</span>
            <span className='text-sm font-semibold text-gray-400'>chance of {safeMarket.yesLabel || 'Yes'}</span>
          </p>
          <MarketChart
            data={probabilityChanges}
            currentProbability={currentProbability}
            title='Price history'
            className='w-full'
            closeDateTime={safeMarket.resolutionDateTime}
            yesLabel={safeMarket.yesLabel}
            noLabel={safeMarket.noLabel}
          />
        </section>

        {(tradeStatus() || resolveButton) && (
          <div className='mt-4 space-y-3 rounded-xl border border-surface-border bg-surface p-4 lg:hidden'>
            {tradeStatus()}
            {resolveButton && <div className='flex justify-center'>{resolveButton}</div>}
          </div>
        )}

        <section className='mt-6' aria-labelledby='rules-heading'>
          <h2 id='rules-heading' className='mb-2 text-lg font-semibold text-white'>Rules</h2>
          <div className='break-words text-sm leading-relaxed text-gray-300' style={{ overflowWrap: 'break-word' }}>
            {marketDescription.trim() ? (
              <p className='whitespace-pre-wrap'>{visibleDescription}</p>
            ) : (
              <p className='italic text-gray-500'>No description provided.</p>
            )}
            {isLongDescription && (
              <button
                type='button'
                onClick={() => setShowFullDescription(!showFullDescription)}
                className='mt-1 text-sm font-semibold text-accent hover:text-accent-hover'
              >
                {showFullDescription ? 'Show less' : 'Show more'}
              </button>
            )}
          </div>
          {descriptionAmendments.length > 0 && (
            <div className='mt-4 grid gap-3'>
              <h3 className='text-sm font-semibold text-white'>Amendments</h3>
              {descriptionAmendments.map((amendment, index) => (
                <article key={amendment.id || amendment.version} className='rounded-lg border border-surface-border bg-surface p-3'>
                  <div className='mb-2 flex flex-wrap gap-2 text-xs text-gray-400'>
                    <span>Amendment {index + 1}</span>
                    <span>Submitted by @{amendment.createdBy}</span>
                    {amendment.approvedAt && <span>Approved {new Date(amendment.approvedAt).toLocaleString()}</span>}
                  </div>
                  <MarkdownLite className='text-gray-200'>{amendment.body}</MarkdownLite>
                </article>
              ))}
            </div>
          )}
          <dl className='mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4'>
            <div>
              <dt className='text-xs text-gray-500'>Market opened</dt>
              <dd className='text-gray-200'>{safeMarket.createdAt ? new Date(safeMarket.createdAt).toLocaleDateString() : '—'}</dd>
            </div>
            <div>
              <dt className='text-xs text-gray-500'>Trading ends</dt>
              <dd className='text-gray-200'>{safeMarket.isResolved ? 'Resolved' : formatResolutionDate(safeMarket.resolutionDateTime)}</dd>
            </div>
            <div>
              <dt className='text-xs text-gray-500'>Resolver</dt>
              <dd className='truncate text-gray-200'>@{stewardUsername || creatorUsername}</dd>
            </div>
            {marketDust > 0 && (
              <div>
                <dt className='text-xs text-gray-500'>Dust</dt>
                <dd className='text-gray-200'>✨ {marketDust}</dd>
              </div>
            )}
          </dl>
        </section>

        {canProposeDescriptionAmendment && (
          <details className='mt-6 rounded-xl border border-surface-border bg-surface p-4'>
            <summary className='cursor-pointer text-sm font-semibold text-white'>Propose a description amendment</summary>
            <form onSubmit={submitDescriptionAmendment} className='mt-3 grid gap-3'>
              <p className='text-xs text-gray-400'>
                Titles are immutable. Description changes are append-only, versioned, and require admin approval before becoming public contract text.
              </p>
              {amendmentMessage && (
                <div className='rounded-md bg-yes-soft p-3 text-sm text-green-200'>{amendmentMessage}</div>
              )}
              {amendmentError && (
                <div className='rounded-md bg-no-soft p-3 text-sm text-red-200'>{amendmentError}</div>
              )}
              <textarea
                value={amendmentBody}
                onChange={(event) => setAmendmentBody(event.target.value)}
                rows={5}
                maxLength={2000}
                placeholder='Append clarification using markdown-lite: bold, italic, inline code, links, lists, and blockquotes. Raw HTML is not allowed.'
                className='rounded-lg border border-surface-border bg-gray-950 px-3 py-2 text-sm text-white focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30'
                required
              />
              {amendmentBody && (
                <div className='rounded-md border border-surface-border bg-gray-950 p-3'>
                  <p className='mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-gray-400'>Preview</p>
                  <MarkdownLite>{amendmentBody}</MarkdownLite>
                </div>
              )}
              <input
                type='text'
                value={amendmentReason}
                onChange={(event) => setAmendmentReason(event.target.value)}
                maxLength={500}
                placeholder='Optional submit reason for admin review'
                className='rounded-lg border border-surface-border bg-gray-950 px-3 py-2 text-sm text-white focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30'
              />
              <button
                type='submit'
                disabled={submittingAmendment || !amendmentBody.trim()}
                className='justify-self-start rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50'
              >
                {submittingAmendment ? 'Submitting...' : 'Submit Amendment for Review'}
              </button>
            </form>
          </details>
        )}

        <div className='mt-6 w-full'>
          <ActivityTabs marketId={resolvedMarketId} market={safeMarket} refreshTrigger={refreshTrigger} />
        </div>

        {freshnessLabel && (
          <p className='mt-2 text-xs text-gray-500'>
            Display widgets generated at {freshnessLabel}. Trade confirmations remain authoritative.
          </p>
        )}

        {/* Spacer so content doesn't sit under the mobile CTA */}
        {shouldShowTradeButtons && <div className='h-32 lg:hidden' />}
      </div>

      <aside className='hidden lg:block'>
        <div className='sticky top-20 space-y-3 rounded-xl border border-surface-border bg-surface p-4'>
          {shouldShowTradeButtons ? (
            <TradeTabs
              marketId={resolvedMarketId}
              market={safeMarket}
              token={token}
              onTransactionSuccess={handleTransactionSuccess}
              currentProbability={currentProbability}
              initialOutcome={initialOutcome}
            />
          ) : tradeStatus()}
          {resolveButton && <div className='flex justify-center border-t border-surface-border pt-3'>{resolveButton}</div>}
        </div>
      </aside>

      {/* Mobile floating CTA */}
      {shouldShowTradeButtons && (
        <TradeCTA onClick={toggleBetModal} disabled={!token} hiddenFrom='lg' />
      )}

      {/* Mobile trade sheet */}
      {showBetModal && (
        <div className='fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center lg:hidden' onClick={toggleBetModal}>
          <div
            className='bet-modal relative w-full max-w-md rounded-t-2xl border border-surface-border bg-surface p-5 text-white sm:rounded-2xl'
            onClick={(event) => event.stopPropagation()}
            role='dialog'
            aria-modal='true'
            aria-label='Trade'
          >
            <TradeTabs
              marketId={resolvedMarketId}
              market={safeMarket}
              token={token}
              onTransactionSuccess={handleTransactionSuccess}
              currentProbability={currentProbability}
              initialOutcome={initialOutcome}
            />
            <button type='button' onClick={toggleBetModal} className='absolute right-4 top-4 text-gray-400 hover:text-white' aria-label='Close trade panel'>
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default MarketDetailsTable;
