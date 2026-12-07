import React from 'react';
import { Link } from 'react-router';

export interface TickerItem {
  label: string;
  value: string;
  up: boolean;
}

const FAKE_TICKERS: TickerItem[] = [
  { label: '$STONK', value: '420%', up: true },
  { label: '$HODL', value: '69%', up: true },
  { label: '$YOLO', value: '13%', up: false },
  { label: '$MOON', value: '100%', up: true },
  { label: '$DOGE', value: '9001%', up: true },
  { label: '$BEAR', value: '2%', up: false },
];

// Seeded, so the layout is the same on every render and every visit.
const seeded = (seed: number) => () => (seed = (seed * 9301 + 49297) % 233280) / 233280;

const CELL = 40; // matches .stonks-flat-grid's background-size, so lit cells sit on the lines
const LIT_CELLS = (() => {
  const rand = seeded(5);
  return Array.from({ length: 22 }, () => ({
    col: Math.floor(rand() * 36),
    row: Math.floor(rand() * 10),
    delay: rand() * 5,
    duration: 4 + rand() * 3,
  }));
})();

// A flat dashboard grid that breathes, with cells lighting up here and there.
const PulseGrid = () => (
  <div className='absolute inset-0' style={{ maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 80%)' }}>
    <div className='stonks-flat-grid absolute inset-0' />
    {LIT_CELLS.map((c, i) => (
      <span
        key={i}
        className='stonks-cell absolute'
        style={{ left: c.col * CELL + 1, top: c.row * CELL + 1, width: CELL - 1, height: CELL - 1, animationDelay: `${c.delay}s`, animationDuration: `${c.duration}s` }}
      />
    ))}
  </div>
);

// A seeded random walk that trends up: stonks only go up.
const CHART = (() => {
  const rand = seeded(11);
  let y = 260;
  return Array.from({ length: 41 }, (_, i) => {
    const prev = y;
    y = Math.max(30, Math.min(285, y + (rand() - 0.66) * 42));
    return { x: i * 25, y, prev };
  });
})();
const CHART_PATH = CHART.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y.toFixed(1)}`).join(' ');

const StockChart = () => (
  <svg viewBox='0 0 1000 300' preserveAspectRatio='none' className='absolute inset-x-0 bottom-8 h-3/4 w-full opacity-70'>
    {CHART.slice(1).map((p) => {
      const up = p.y <= p.prev;
      const top = Math.min(p.y, p.prev);
      return (
        <rect
          key={p.x}
          x={p.x - 5}
          y={top}
          width={10}
          height={Math.max(3, Math.abs(p.y - p.prev))}
          style={{ fill: up ? 'rgb(var(--stonks-accent) / 0.35)' : 'rgb(var(--stonks-down) / 0.45)' }}
        />
      );
    })}
    <path d={CHART_PATH} pathLength={1} fill='none' style={{ stroke: 'rgb(var(--stonks-accent))' }} strokeWidth={3} vectorEffect='non-scaling-stroke' className='stonks-line' />
  </svg>
);

const Ticker = ({ items }: { items: TickerItem[] }) => {
  const row = items.length ? items : FAKE_TICKERS;
  return (
    <div className='absolute inset-x-0 bottom-0 overflow-hidden border-t border-[rgb(var(--stonks-accent)/0.3)] bg-black/70 py-2 font-mono text-caption'>
      {/* Two copies side by side, moved by half the width, loop seamlessly. */}
      <div className='stonks-ticker flex w-max whitespace-nowrap'>
        {[0, 1].map((copy) => (
          <span key={copy} className='flex'>
            {row.map((t, i) => (
              <span key={`${copy}-${i}`} className='px-5'>
                <span className='font-bold text-[#e6f4ff]'>{t.label}</span>{' '}
                <span className={t.up ? 'text-[rgb(var(--stonks-accent))]' : 'text-[rgb(var(--stonks-down))]'}>{t.up ? '▲' : '▼'} {t.value}</span>
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
};

// The home page welcome: tacky cyber-trading backdrop, readable copy on top.
const StonksBanner = ({ tickers }: { tickers: TickerItem[] }) => (
  <section aria-labelledby='home-welcome' className='stonks-banner relative isolate overflow-hidden rounded-3xl border border-[rgb(var(--stonks-accent)/0.3)] px-6 pb-20 pt-14 text-center shadow-[0_0_40px_rgb(var(--stonks-accent)/0.15)] sm:pb-24 sm:pt-20'>
    <div aria-hidden='true' className='pointer-events-none absolute inset-0 -z-10'>
      <PulseGrid />
      <div className='stonks-grid absolute inset-x-[-50%] bottom-0 h-1/2' />
      <StockChart />
      {/* Scrim so the copy stays readable over the busy backdrop. */}
      <div className='absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(2_5_12/0.88)_25%,rgb(2_5_12/0.35)_75%)]' />
      <Ticker items={tickers} />
    </div>
    <h1 id='home-welcome' className='stonks-title mx-auto max-w-3xl font-mono text-[2rem] font-bold uppercase leading-tight tracking-tight text-[#e6f4ff] sm:text-[3rem]'>
      Forecast what happens next
    </h1>
    <p className='mt-3 font-mono text-body text-[rgb(var(--stonks-accent))]'>
      Win big @ transmediale 2027 <span className='animate-pulse' aria-hidden='true'>▮</span>
    </p>
  </section>
);

export default StonksBanner;
