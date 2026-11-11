import React, { useCallback, useEffect, useRef, useState } from 'react';
import { API_URL } from '../../config';
import LoadingSpinner from '../loaders/LoadingSpinner';
import { MarketCardGrid } from './MarketCard';
import { groupMarketRows } from '../../helpers/marketGroups';

const DEFAULT_LIMIT = 20;
const DEFAULT_CREATOR_EMOJI = '👤';

const toNumber = (value, fallback = 0) => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeMarketOverview = (raw) => {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  if (raw.market || raw.creator) {
    const market = raw.market ?? {};
    return {
      market,
      creator: raw.creator ?? {
        username: market.creatorUsername ?? 'unknown',
        personalEmoji: DEFAULT_CREATOR_EMOJI,
      },
      lastProbability: toNumber(raw.lastProbability ?? market.lastProbability),
      numUsers: toNumber(raw.numUsers ?? market.numUsers),
      totalVolume: toNumber(raw.totalVolume ?? market.totalVolume),
      marketDust: toNumber(raw.marketDust ?? market.marketDust),
    };
  }

  const market = raw;

  return {
    market,
    creator: {
      username: market.creatorUsername ?? 'unknown',
      personalEmoji: market.personalEmoji ?? DEFAULT_CREATOR_EMOJI,
      displayName: market.displayName,
    },
    lastProbability: toNumber(market.lastProbability),
    numUsers: toNumber(market.numUsers),
    totalVolume: toNumber(market.totalVolume),
    marketDust: toNumber(market.marketDust),
  };
};

function MarketsByStatusTable({ status, limit = DEFAULT_LIMIT, tagSlug = '', discoverySlug = 'markets', paginate = true }) {
  const [marketsData, setMarketsData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(true);
  const sentinelRef = useRef(null);
  const observerRef = useRef(null);
  const inFlightRef = useRef(false);
  const activeRequestRef = useRef(null);
  const nextOffsetRef = useRef(0);
  const pageSize = limit || DEFAULT_LIMIT;

  const fetchMarketsPage = useCallback(async ({ offset, append, signal }) => {
    if (append && inFlightRef.current) {
      return;
    }
    const requestId = Symbol('markets-page-request');
    activeRequestRef.current = requestId;
    inFlightRef.current = true;

    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    setError('');

    try {
      const safeDiscoverySlug = encodeURIComponent(discoverySlug || 'markets');
      const url = new URL(`${API_URL}/v0/read/market-discovery/${safeDiscoverySlug}`);
      const params = new URLSearchParams();

      if (status && status.toLowerCase() !== 'all') {
        params.set('status', status.toLowerCase());
      }

      params.set('limit', String(pageSize + 1));
      params.set('offset', String(offset));
      if (tagSlug) {
        params.set('tagSlug', tagSlug);
      }
      url.search = params.toString();

      const response = await fetch(url.toString(), { signal });

      if (!response.ok) {
        throw new Error(`Failed to fetch ${status} markets`);
      }

      const data = await response.json();
      const payload = data?.result && typeof data.result === 'object' ? data.result : data;
      const rawMarkets = Array.isArray(payload.markets) ? payload.markets : [];
      const rawPage = rawMarkets.slice(0, pageSize);
      const normalized = rawPage
        .map(normalizeMarketOverview)
        .filter((item) => item !== null);
      const visibleMarkets = groupMarketRows(normalized);
      nextOffsetRef.current = offset + rawPage.length;

      setMarketsData((current) => {
        if (!append) {
          return visibleMarkets;
        }
        const seen = new Set(current.map((item) => item.market?.marketGroup?.id
          ? `group:${item.market.marketGroup.id}`
          : `market:${item.market?.id ?? item.market?.marketId}`));
        return [
          ...current,
          ...visibleMarkets.filter((item) => {
            const key = item.market?.marketGroup?.id
              ? `group:${item.market.marketGroup.id}`
              : `market:${item.market?.id ?? item.market?.marketId}`;
            return !seen.has(key);
          }),
        ];
      });
      setHasMore(rawMarkets.length > pageSize);
    } catch (err) {
      if (err.name === 'AbortError') {
        return;
      }
      console.error(`Error fetching ${status} market data:`, err);
      setError(err.message || String(err));
    } finally {
      if (activeRequestRef.current === requestId) {
        inFlightRef.current = false;
      }
      setTimeout(() => {
        if (activeRequestRef.current === requestId) {
          setLoading(false);
          setLoadingMore(false);
        }
      }, 300);
    }
  }, [discoverySlug, pageSize, status, tagSlug]);

  useEffect(() => {
    const controller = new AbortController();
    setMarketsData([]);
    setHasMore(true);
    nextOffsetRef.current = 0;

    fetchMarketsPage({ offset: 0, append: false, signal: controller.signal });

    return () => controller.abort();
  }, [fetchMarketsPage]);

  useEffect(() => {
    if (!paginate || loading || loadingMore || !hasMore || error) {
      return undefined;
    }

    if (observerRef.current) {
      observerRef.current.disconnect();
    }

    observerRef.current = new IntersectionObserver((entries) => {
      if (!entries[0]?.isIntersecting) {
        return;
      }

      const controller = new AbortController();
      fetchMarketsPage({
        offset: nextOffsetRef.current,
        append: true,
        signal: controller.signal,
      });
    }, {
      rootMargin: '300px',
    });

    const sentinel = sentinelRef.current;
    if (sentinel) {
      observerRef.current.observe(sentinel);
    }

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [error, fetchMarketsPage, hasMore, loading, loadingMore, marketsData.length, paginate]);

  if (loading)
    return (
      <div className='flex items-center justify-center gap-2 p-8 text-gray-400'>
        <LoadingSpinner />
        Loading markets...
      </div>
    );

  if (error)
    return <div className='p-4 text-center text-red-500'>Error: {error}</div>;

  return (
    <div className='w-full'>
      {marketsData.length === 0 ? (
        <div className='rounded-xl border border-dashed border-surface-border p-10 text-center text-gray-400'>
          No {status === 'all' ? '' : `${status} `}markets here yet.
        </div>
      ) : (
        <>
          <MarketCardGrid markets={marketsData} />
          {paginate && <div ref={sentinelRef} className="py-4 text-center text-sm text-gray-400">
            {loadingMore && (
              <div className="flex items-center justify-center gap-2">
                <LoadingSpinner />
                <span>Loading more markets...</span>
              </div>
            )}
            {!loadingMore && !hasMore && 'No more markets.'}
          </div>}
        </>
      )}
    </div>
  );
}

export default MarketsByStatusTable;
