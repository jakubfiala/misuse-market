import React, { useEffect, useRef } from 'react';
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

const GLYPHS = '0123456789$%+-.▲▼';
const GLYPH_SIZE = 14;
const FRAME_MS = 50; // ~20fps is plenty for falling digits

// Matrix-style falling digits on a canvas. Pauses off screen; one static frame for reduced motion.
const MatrixRain = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;
    let width = 0;
    let height = 0;
    let columns: number[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      columns = Array.from({ length: Math.ceil(width / GLYPH_SIZE) }, () => -Math.random() * (height / GLYPH_SIZE));
      ctx.fillStyle = '#02060a';
      ctx.fillRect(0, 0, width, height);
    };
    const draw = () => {
      ctx.fillStyle = 'rgba(2, 6, 10, 0.12)'; // fades earlier glyphs into trails
      ctx.fillRect(0, 0, width, height);
      ctx.font = `${GLYPH_SIZE}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      columns.forEach((row, i) => {
        const glyph = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        ctx.fillStyle = glyph === '▼' ? 'rgba(255, 51, 102, 0.9)' : Math.random() < 0.04 ? '#e6fff2' : 'rgba(0, 255, 136, 0.75)';
        ctx.fillText(glyph, i * GLYPH_SIZE, row * GLYPH_SIZE);
        columns[i] = row * GLYPH_SIZE > height && Math.random() > 0.97 ? 0 : row + 1;
      });
    };

    resize();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let i = 0; i < 40; i += 1) draw();
      return undefined;
    }

    let frame = 0;
    let last = 0;
    let visible = true;
    const loop = (time: number) => {
      frame = requestAnimationFrame(loop);
      if (!visible || time - last < FRAME_MS) return;
      last = time;
      draw();
    };
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    const ro = new ResizeObserver(resize);
    io.observe(canvas);
    ro.observe(canvas);
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
    };
  }, []);
  return <canvas ref={ref} className='absolute inset-0 h-full w-full opacity-50' />;
};

// A seeded random walk that trends up: stonks only go up.
const CHART = (() => {
  let seed = 11;
  const rand = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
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
          fill={up ? 'rgb(0 255 136 / 0.35)' : 'rgb(255 51 102 / 0.45)'}
        />
      );
    })}
    <path d={CHART_PATH} pathLength={1} fill='none' stroke='rgb(0 255 136)' strokeWidth={3} vectorEffect='non-scaling-stroke' className='stonks-line' />
  </svg>
);

const Ticker = ({ items }: { items: TickerItem[] }) => {
  const row = items.length ? items : FAKE_TICKERS;
  return (
    <div className='absolute inset-x-0 bottom-0 overflow-hidden border-t border-[rgb(0_255_136/0.3)] bg-black/70 py-2 font-mono text-caption'>
      {/* Two copies side by side, moved by half the width, loop seamlessly. */}
      <div className='stonks-ticker flex w-max whitespace-nowrap'>
        {[0, 1].map((copy) => (
          <span key={copy} className='flex'>
            {row.map((t, i) => (
              <span key={`${copy}-${i}`} className='px-5'>
                <span className='font-bold text-[#e6fff2]'>{t.label}</span>{' '}
                <span className={t.up ? 'text-[rgb(0_255_136)]' : 'text-[rgb(255_51_102)]'}>{t.up ? '▲' : '▼'} {t.value}</span>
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
  <section aria-labelledby='home-welcome' className='stonks-banner relative isolate overflow-hidden rounded-3xl border border-[rgb(0_255_136/0.3)] px-6 pb-20 pt-14 text-center shadow-[0_0_40px_rgb(0_255_136/0.12)] sm:pb-24 sm:pt-20'>
    <div aria-hidden='true' className='pointer-events-none absolute inset-0 -z-10'>
      <MatrixRain />
      <div className='stonks-grid absolute inset-x-[-50%] bottom-0 h-1/2' />
      <StockChart />
      {/* Scrim so the copy stays readable over the busy backdrop. */}
      <div className='absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(2_6_10/0.88)_25%,rgb(2_6_10/0.35)_75%)]' />
      <Ticker items={tickers} />
    </div>
    <h1 id='home-welcome' className='stonks-title mx-auto max-w-3xl font-mono text-[2rem] font-bold uppercase leading-tight tracking-tight text-[#e6fff2] sm:text-[3rem]'>
      Forecast what happens next
    </h1>
    <p className='mt-3 font-mono text-body text-[rgb(0_255_136)]'>
      Win big @ transmediale 2027 <span className='animate-pulse' aria-hidden='true'>▮</span>
    </p>
  </section>
);

export default StonksBanner;
