import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../api/httpClient';

// Chart colors, validated with the dataviz palette checker against the card surface (#0e0e20).
const SERIES = { violet: '#9085e9', aqua: '#199e70', orange: '#d95926' };
const INK = { muted: '#8b8db5', grid: 'rgba(255,255,255,0.06)' };
const PAGE_SIZE = 50; // the discovery endpoint caps pages at 50

const compact = (value) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value) || 0);
const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

const fetchAllMarkets = async () => {
  const markets = [];
  let offset = 0;
  let total = Infinity;
  while (offset < total) {
    const page = await apiRequest(`/v0/read/market-discovery/markets?limit=${PAGE_SIZE}&offset=${offset}`, {
      fallbackMessage: 'Failed to load markets.',
    });
    const rows = Array.isArray(page?.markets) ? page.markets : [];
    markets.push(...rows);
    total = Number(page?.total) || markets.length;
    if (rows.length === 0) break;
    offset += rows.length;
  }
  return markets;
};

const lifecycleOf = ({ market = {} }) => {
  if (market.isResolved || market.status === 'resolved') return 'resolved';
  if (new Date(market.resolutionDateTime) <= new Date()) return 'closed';
  return 'open';
};

export const buildReport = (rows) => {
  const lifecycle = { open: 0, closed: 0, resolved: 0 };
  const volumeByTopic = new Map();
  const confidence = Array.from({ length: 10 }, (_, i) => ({ bin: `${i * 10}–${i * 10 + 10}%`, markets: 0 }));
  const closingByMonth = new Map();
  let totalVolume = 0;
  let totalTraders = 0;

  rows.forEach((row) => {
    const market = row.market || {};
    const state = lifecycleOf(row);
    const volume = Number(row.totalVolume) || 0;
    lifecycle[state] += 1;
    totalVolume += volume;
    totalTraders += Number(row.numUsers) || 0;

    const tags = market.tags?.length ? market.tags : [{ slug: '_untagged', displayName: 'Untagged' }];
    tags.forEach((tag) => {
      const entry = volumeByTopic.get(tag.slug) || { label: tag.displayName || tag.slug, slug: tag.slug, volume: 0, markets: 0 };
      entry.volume += volume;
      entry.markets += 1;
      volumeByTopic.set(tag.slug, entry);
    });

    if (state === 'open') {
      const probability = Math.max(0, Math.min(0.9999, Number(row.lastProbability) || 0));
      confidence[Math.floor(probability * 10)].markets += 1;
      const key = monthKey(new Date(market.resolutionDateTime));
      closingByMonth.set(key, (closingByMonth.get(key) || 0) + 1);
    }
  });

  // Next 12 months individually, everything after folded into "Later".
  const closing = [];
  const cursor = new Date();
  cursor.setDate(1);
  for (let i = 0; i < 12; i += 1) {
    const key = monthKey(cursor);
    closing.push({
      month: cursor.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
      markets: closingByMonth.get(key) || 0,
    });
    closingByMonth.delete(key);
    cursor.setMonth(cursor.getMonth() + 1);
  }
  const later = [...closingByMonth.entries()]
    .filter(([key]) => key >= monthKey(cursor))
    .reduce((sum, [, count]) => sum + count, 0);
  closing.push({ month: 'Later', markets: later });

  const topMarkets = [...rows]
    .sort((a, b) => (Number(b.totalVolume) || 0) - (Number(a.totalVolume) || 0))
    .slice(0, 8)
    .map((row) => ({
      id: row.market?.id,
      label: row.market?.questionTitle || 'Untitled market',
      volume: Number(row.totalVolume) || 0,
      chance: Math.round((Number(row.lastProbability) || 0) * 100),
      traders: Number(row.numUsers) || 0,
    }));

  return {
    total: rows.length,
    lifecycle,
    totalVolume,
    avgTraders: rows.length ? totalTraders / rows.length : 0,
    topics: [...volumeByTopic.values()].sort((a, b) => b.volume - a.volume),
    confidence,
    closing,
    topMarkets,
  };
};

// ---------- building blocks ----------

const ChartCard = ({ title, subtitle, table, children, className = '' }) => {
  const [showTable, setShowTable] = useState(false);
  return (
    <section className={`glow-card min-w-0 p-5 ${className}`}>
      <div className='mb-4 flex items-start justify-between gap-3'>
        <div>
          <h2 className='text-base font-semibold text-white'>{title}</h2>
          {subtitle && <p className='mt-0.5 text-sm text-gray-400'>{subtitle}</p>}
        </div>
        {table && (
          <button
            type='button'
            onClick={() => setShowTable((value) => !value)}
            aria-pressed={showTable}
            className='shrink-0 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-gray-300 transition hover:border-violet-400/40 hover:text-white'
          >
            {showTable ? 'Chart' : 'Table'}
          </button>
        )}
      </div>
      {showTable && table ? (
        <div className='overflow-x-auto'>
          <table className='w-full text-left text-sm'>
            <thead>
              <tr className='border-b border-white/10 text-xs text-gray-400'>
                {table.columns.map((column) => <th key={column} className='py-2 pr-4 font-medium'>{column}</th>)}
              </tr>
            </thead>
            <tbody className='tabular-nums text-gray-200'>
              {table.rows.map((row, index) => (
                <tr key={index} className='border-b border-white/5'>
                  {row.map((cell, cellIndex) => <td key={cellIndex} className='py-2 pr-4'>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : children}
    </section>
  );
};

const StatTile = ({ label, value, hint }) => (
  <div className='glow-card p-4'>
    <p className='text-sm text-gray-400'>{label}</p>
    <p className='mt-1 text-2xl font-semibold text-white'>{value}</p>
    {hint && <p className='mt-0.5 text-xs text-gray-500'>{hint}</p>}
  </div>
);

const GlassTooltip = ({ active, payload, label, unit }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className='rounded-lg border border-violet-400/30 bg-[#14142b]/90 px-3 py-2 text-xs shadow-[0_10px_30px_-10px_rgba(139,92,246,0.7)] backdrop-blur'>
      <p className='font-semibold text-white'>{label}</p>
      <p className='mt-0.5 flex items-center gap-1.5 text-gray-300'>
        <span className='h-2 w-2 rounded-full' style={{ backgroundColor: payload[0].color || SERIES.violet }} />
        {payload[0].value} {unit}
      </p>
    </div>
  );
};

const ColumnChart = ({ data, xKey, yKey, unit, gradientId }) => (
  <div className='h-64'>
    <ResponsiveContainer width='100%' height='100%'>
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -16 }}>
        <defs>
          <linearGradient id={gradientId} x1='0' y1='0' x2='0' y2='1'>
            <stop offset='0%' stopColor={SERIES.violet} stopOpacity={1} />
            <stop offset='100%' stopColor={SERIES.violet} stopOpacity={0.35} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={INK.grid} />
        <XAxis dataKey={xKey} tick={{ fill: INK.muted, fontSize: 11 }} axisLine={{ stroke: INK.grid }} tickLine={false} interval='preserveStartEnd' />
        <YAxis allowDecimals={false} tick={{ fill: INK.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: 'rgba(144,133,233,0.08)' }} content={<GlassTooltip unit={unit} />} />
        <Bar
          dataKey={yKey}
          fill={`url(#${gradientId})`}
          radius={[4, 4, 0, 0]}
          maxBarSize={24}
          style={{ filter: 'drop-shadow(0 0 6px rgba(144,133,233,0.45))' }}
        />
      </BarChart>
    </ResponsiveContainer>
  </div>
);

// Ranked horizontal bars in plain HTML: long market titles wrap better than SVG axis labels.
const RankedBars = ({ items, valueOf, labelOf, hrefOf, formatValue, footnoteOf }) => {
  const max = Math.max(1, ...items.map(valueOf));
  return (
    <ol className='space-y-3'>
      {items.map((item, index) => {
        const label = labelOf(item);
        const href = hrefOf?.(item);
        return (
          <li key={index}>
            <div className='mb-1 flex items-baseline justify-between gap-3 text-sm'>
              {href ? (
                <Link to={href} className='truncate text-gray-200 no-underline hover:text-white' title={label}>{label}</Link>
              ) : (
                <span className='truncate text-gray-200' title={label}>{label}</span>
              )}
              <span className='shrink-0 tabular-nums text-gray-300'>
                {formatValue(valueOf(item))}
                {footnoteOf && <span className='ml-2 text-xs text-gray-500'>{footnoteOf(item)}</span>}
              </span>
            </div>
            <div className='h-2 rounded-full bg-white/[0.05]'>
              <div
                className='h-2 rounded-full'
                style={{
                  width: valueOf(item) > 0 ? `${Math.max(2, (valueOf(item) / max) * 100)}%` : 0,
                  backgroundImage: `linear-gradient(90deg, ${SERIES.violet}88, ${SERIES.violet})`,
                  boxShadow: `0 0 12px -2px ${SERIES.violet}aa`,
                }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
};

const LIFECYCLE_PARTS = [
  { key: 'open', label: 'Open for trading', color: SERIES.violet },
  { key: 'closed', label: 'Awaiting result', color: SERIES.aqua },
  { key: 'resolved', label: 'Resolved', color: SERIES.orange },
];

// Tall segmented bar: one whole (all markets) split into lifecycle stages.
const LifecycleBar = ({ lifecycle, total }) => (
  <div>
    <div
      className='flex h-7 w-full gap-[2px]'
      role='img'
      aria-label={LIFECYCLE_PARTS.map((part) => `${part.label}: ${lifecycle[part.key]} (${percent(lifecycle[part.key], total)}%)`).join(', ')}
    >
      {LIFECYCLE_PARTS.filter((part) => lifecycle[part.key] > 0).map((part) => {
        const share = percent(lifecycle[part.key], total);
        return (
          <div
            key={part.key}
            className='flex items-center rounded px-2 text-xs font-semibold text-white'
            style={{ width: `${(lifecycle[part.key] / total) * 100}%`, backgroundColor: part.color, boxShadow: `0 0 18px -4px ${part.color}` }}
            title={`${part.label}: ${lifecycle[part.key]} markets (${share}%)`}
          >
            {share >= 10 && `${share}%`}
          </div>
        );
      })}
    </div>
    <ul className='mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-300'>
      {LIFECYCLE_PARTS.map((part) => (
        <li key={part.key} className='flex items-center gap-2'>
          <span className='h-2.5 w-2.5 rounded-sm' style={{ backgroundColor: part.color }} />
          {part.label}
        </li>
      ))}
    </ul>
  </div>
);

// ---------- page ----------

function Reports() {
  const [report, setReport] = useState(null);
  const [registeredUsers, setRegisteredUsers] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setReport(buildReport(await fetchAllMarkets()));
    } catch (err) {
      setError(err.message || 'Failed to load report data.');
    } finally {
      setLoading(false);
    }
    // System metrics may be private (CMS reporting visibility); the page works without them.
    apiRequest('/v0/system/metrics', { fallbackMessage: 'Metrics unavailable.' })
      .then((metrics) => setRegisteredUsers(metrics?.moneyCreated?.numUsers?.value ?? null))
      .catch(() => setRegisteredUsers(null));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const topicTable = useMemo(() => report && ({
    columns: ['Topic', 'Markets', 'Volume'],
    rows: report.topics.map((topic) => [topic.label, topic.markets, topic.volume.toLocaleString()]),
  }), [report]);

  return (
    <div className='space-y-6'>
      <header className='relative isolate pt-4'>
        <div className='pointer-events-none absolute -left-10 top-4 -z-10 h-40 w-96 max-w-full rounded-full bg-gradient-to-r from-indigo-600/40 via-fuchsia-500/25 to-transparent blur-3xl' aria-hidden='true' />
        <p className='text-xs font-semibold uppercase tracking-[0.2em] text-violet-300'>Reports</p>
        <h1 className='text-gradient mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl'>The market at a glance</h1>
        <p className='mt-2 max-w-2xl text-gray-400'>Live numbers across every market: where the volume goes, how sure the crowd is, and what resolves next.</p>
      </header>

      {loading && !report && (
        <div className='glow-card p-10 text-center text-gray-400'>Crunching the numbers…</div>
      )}

      {error && (
        <div className='glow-card flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-red-200'>
          <span>{error}</span>
          <button type='button' onClick={load} className='rounded-full bg-accent px-4 py-1.5 font-semibold text-white'>Try again</button>
        </div>
      )}

      {report && (
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <section className='grid gap-4 lg:grid-cols-[1.3fr_2fr]'>
            <div className='glow-card relative overflow-hidden p-6'>
              <div className='pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-fuchsia-500/30 blur-3xl' aria-hidden='true' />
              <p className='text-sm text-gray-400'>Total trading volume</p>
              <p className='mt-2 text-5xl font-extrabold sm:text-6xl'><span aria-hidden='true'>🪙</span> <span className='text-gradient'>{compact(report.totalVolume)}</span></p>
              <p className='mt-2 text-sm text-gray-400'>across {report.total} markets</p>
            </div>
            <div className='grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-2'>
              <StatTile label='Open for trading' value={report.lifecycle.open.toLocaleString()} />
              <StatTile label='Awaiting result' value={report.lifecycle.closed.toLocaleString()} />
              <StatTile label='Avg traders per market' value={report.avgTraders.toFixed(1)} />
              <StatTile label='Registered traders' value={registeredUsers === null ? '—' : registeredUsers.toLocaleString()} hint={registeredUsers === null ? 'Not public' : undefined} />
            </div>
          </section>

          <ChartCard
            title='Market lifecycle'
            subtitle={`Where all ${report.total} markets are right now`}
            table={{
              columns: ['Stage', 'Markets', 'Share'],
              rows: LIFECYCLE_PARTS.map((part) => [part.label, report.lifecycle[part.key], `${percent(report.lifecycle[part.key], report.total)}%`]),
            }}
          >
            <LifecycleBar lifecycle={report.lifecycle} total={report.total} />
          </ChartCard>

          <div className='grid gap-6 lg:grid-cols-2'>
            <ChartCard
              title='Most traded markets'
              subtitle='Top 8 by volume, with the current chance of Yes'
              table={{
                columns: ['Market', 'Volume', 'Chance', 'Traders'],
                rows: report.topMarkets.map((market) => [market.label, market.volume.toLocaleString(), `${market.chance}%`, market.traders]),
              }}
            >
              <RankedBars
                items={report.topMarkets}
                valueOf={(market) => market.volume}
                labelOf={(market) => market.label}
                hrefOf={(market) => (market.id ? `/markets/${market.id}` : null)}
                formatValue={(value) => `🪙 ${compact(value)}`}
                footnoteOf={(market) => `${market.chance}%`}
              />
            </ChartCard>

            <ChartCard title='Volume by topic' subtitle='Markets with several topics count toward each' table={topicTable}>
              <RankedBars
                items={report.topics.slice(0, 8)}
                valueOf={(topic) => topic.volume}
                labelOf={(topic) => topic.label}
                hrefOf={(topic) => (topic.slug !== '_untagged' ? `/markets/topic/${topic.slug}` : null)}
                formatValue={(value) => `🪙 ${compact(value)}`}
                footnoteOf={(topic) => `${topic.markets} ${topic.markets === 1 ? 'market' : 'markets'}`}
              />
            </ChartCard>

            <ChartCard
              title='How sure is the crowd?'
              subtitle='Open markets by current chance of Yes (untraded markets sit at 50%)'
              table={{ columns: ['Chance of Yes', 'Markets'], rows: report.confidence.map((bin) => [bin.bin, bin.markets]) }}
            >
              <ColumnChart data={report.confidence} xKey='bin' yKey='markets' unit='markets' gradientId='confidence-fill' />
            </ChartCard>

            <ChartCard
              title='Upcoming deadlines'
              subtitle='Open markets by the month trading ends, next 12 months'
              table={{ columns: ['Month', 'Markets closing'], rows: report.closing.map((month) => [month.month, month.markets]) }}
            >
              {report.lifecycle.open > 0 ? (
                <ColumnChart data={report.closing} xKey='month' yKey='markets' unit='markets closing' gradientId='closing-fill' />
              ) : (
                <p className='py-16 text-center text-sm text-gray-400'>No open markets right now.</p>
              )}
            </ChartCard>
          </div>
        </div>
      )}
    </div>
  );
}

export default Reports;
