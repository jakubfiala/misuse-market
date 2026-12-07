import React, { useId } from 'react';
import { Link } from 'react-router-dom';
import { getFallbackLabels, getResolvedText } from '../../utils/labelMapping';
import MarketTagChips from '../markets/MarketTagChips';
import {
  groupedMarketBadgeLabel,
  groupedMarketResolutionSummary,
  isGroupedMarketAggregate,
  marketDisplayRoute,
} from '../../helpers/marketGroups';

const compactNumber = (value) => {
  const number = Number(value) || 0;
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(number);
};

const closesLabel = (resolutionDateTime) => {
  const date = new Date(resolutionDateTime);
  if (Number.isNaN(date.getTime())) return '';
  if (date < new Date()) return 'Trading closed';
  return `Ends ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
};

const TILE_GRADIENTS = [
  'from-sky-500 to-indigo-600',
  'from-fuchsia-500 to-violet-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-cyan-500 to-blue-600',
];

// Stand-in for a market image: a colored tile keyed by the market's first topic.
const marketTile = (market = {}) => {
  const tag = (market.tags || [])[0];
  const key = String(tag?.slug || market.id || '');
  const hash = [...key].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return {
    gradient: TILE_GRADIENTS[hash % TILE_GRADIENTS.length],
    label: tag ? String(tag.displayName || tag.slug).charAt(0).toUpperCase() : '?',
  };
};

// Half-circle gauge showing the YES chance, like a speedometer.
export const ChanceGauge = ({ probability }) => {
  const pct = Math.round(Math.max(0, Math.min(1, probability)) * 100);
  const gradientId = useId();
  const [from, to] = pct >= 50 ? ['#10b981', '#22d3ee'] : ['#f43f5e', '#f97316'];
  const arcLength = Math.PI * 22;
  return (
    <div className='relative flex h-12 w-16 shrink-0 flex-col items-center' aria-label={`${pct}% chance`}>
      <svg viewBox='0 0 52 30' className='h-9 w-14 overflow-visible' aria-hidden='true'>
        <defs>
          <linearGradient id={gradientId} x1='0' y1='0' x2='1' y2='0'>
            <stop offset='0%' stopColor={from} />
            <stop offset='100%' stopColor={to} />
          </linearGradient>
        </defs>
        <path d='M4 27 A22 22 0 0 1 48 27' fill='none' stroke='rgba(255,255,255,0.08)' strokeWidth='5' strokeLinecap='round' />
        <path
          d='M4 27 A22 22 0 0 1 48 27'
          fill='none'
          stroke={`url(#${gradientId})`}
          style={{ filter: `drop-shadow(0 0 4px ${from}aa)` }}
          strokeWidth='5'
          strokeLinecap='round'
          strokeDasharray={`${(arcLength * pct) / 100} ${arcLength}`}
        />
      </svg>
      <span className='absolute top-4 text-sm font-bold tabular-nums text-white'>{pct}%</span>
      <span className='text-[10px] leading-none text-gray-400'>chance</span>
    </div>
  );
};

const MarketCard = ({ marketData }) => {
  const market = marketData?.market ?? {};
  const route = marketDisplayRoute(marketData);
  const isGroup = isGroupedMarketAggregate(marketData);
  const probability = Number(marketData?.lastProbability);
  const hasProbability = Number.isFinite(probability);
  const isOpen = !market.isResolved && new Date(market.resolutionDateTime) > new Date();
  const labels = getFallbackLabels(market);
  const groupedResolution = isGroup ? groupedMarketResolutionSummary(marketData) : null;
  const tile = marketTile(market);

  let footerStatus = closesLabel(market.resolutionDateTime);
  if (groupedResolution) {
    footerStatus = groupedResolution.label;
  } else if (market.isResolved) {
    footerStatus = `Resolved ${getResolvedText(market.resolutionResult, market)}`;
  }

  return (
    <article className='glow-card glow-card-hover group flex h-full flex-col p-4'>
      <div className='flex items-start gap-3'>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${tile.gradient} text-lg font-black text-white/90 shadow-[0_6px_20px_-6px_rgba(139,92,246,0.7)]`}
          aria-hidden='true'
        >
          {tile.label}
        </span>
        <Link
          to={route}
          className='line-clamp-3 min-h-[2.5rem] flex-1 text-[15px] font-semibold leading-snug text-white no-underline hover:underline'
          title={market.questionTitle}
        >
          {market.questionTitle || 'Untitled market'}
        </Link>
        {!isGroup && hasProbability && <ChanceGauge probability={probability} />}
      </div>

      <div className='mt-3 flex flex-wrap items-center gap-1.5'>
        {isGroup && (
          <span className='rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-blue-200'>
            {groupedMarketBadgeLabel(marketData)}
          </span>
        )}
        <MarketTagChips tags={market.tags || []} />
      </div>

      <div className='mt-auto pt-4'>
        {isGroup ? (
          <Link
            to={route}
            className='block rounded-lg border border-violet-400/20 bg-violet-500/10 py-2.5 text-center text-sm font-semibold text-violet-200 no-underline transition-colors hover:bg-violet-500/20'
          >
            View all answers
          </Link>
        ) : isOpen ? (
          <div className='grid grid-cols-2 gap-2'>
            <Link
              to={`${route}?side=YES`}
              className='truncate rounded-lg border border-emerald-400/20 bg-yes-soft px-2 py-2.5 text-center text-sm font-semibold text-emerald-300 no-underline transition-all hover:bg-yes hover:text-white'
              title={`Buy ${labels.yes}`}
            >
              {labels.yes}
            </Link>
            <Link
              to={`${route}?side=NO`}
              className='truncate rounded-lg border border-rose-400/20 bg-no-soft px-2 py-2.5 text-center text-sm font-semibold text-rose-300 no-underline transition-all hover:bg-no hover:text-white'
              title={`Buy ${labels.no}`}
            >
              {labels.no}
            </Link>
          </div>
        ) : null}

        <div className='mt-3 flex items-center justify-between gap-2 text-xs text-gray-400'>
          <span className='tabular-nums'>
            🪙 {compactNumber(marketData?.totalVolume)} Vol. · {compactNumber(marketData?.numUsers)} traders
          </span>
          <span className={`truncate ${market.isResolved || groupedResolution ? 'font-semibold text-gray-200' : ''}`}>
            {footerStatus}
          </span>
        </div>
      </div>
    </article>
  );
};

export const MarketCardGrid = ({ markets = [] }) => (
  <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
    {markets.map((marketData, index) => (
      <MarketCard
        key={marketData?.market?.marketGroup?.id ? `group-${marketData.market.marketGroup.id}` : `market-${marketData?.market?.id ?? index}`}
        marketData={marketData}
      />
    ))}
  </div>
);

export default MarketCard;
