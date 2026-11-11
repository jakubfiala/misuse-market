import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../api/httpClient';
import MarketsByStatusTable from '../../components/tables/MarketsByStatusTable';

const steps = [
  { title: 'Pick a question', body: 'Every market is a yes/no question about the future.' },
  { title: 'Buy Yes or No', body: 'The percentage is the crowd’s current probability. Every trade moves it.' },
  { title: 'Get paid if you’re right', body: 'Correct positions pay out when the market resolves.' },
];

function Home() {
  const [content, setContent] = useState(null);

  useEffect(() => {
    apiRequest('/v0/content/home', {
      fallbackMessage: 'Failed to load homepage content.',
    })
      .then(homeContent => setContent({ html: homeContent.html }))
      .catch(error => console.error('Failed to load homepage content:', error));
  }, []);

  return (
    <div className='space-y-12'>
      <section className='relative isolate overflow-hidden pb-2 pt-8 text-center sm:pt-14'>
        <div className='pointer-events-none absolute left-1/2 top-16 -z-10 h-64 w-[40rem] max-w-full -translate-x-1/2 rounded-full bg-gradient-to-r from-indigo-600/40 via-fuchsia-500/30 to-cyan-400/30 blur-3xl' aria-hidden='true' />
        <span className='inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-violet-200 backdrop-blur'>
          <span className='h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_2px_rgba(52,211,153,0.8)]' />
          Live markets · play money
        </span>
        <h1 className='text-gradient mx-auto mt-5 max-w-3xl text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl'>
          Trade on what happens next.
        </h1>
        <p className='mx-auto mt-4 max-w-xl text-base text-gray-400 sm:text-lg'>
          Collective forecasting for art, tech and everything in between. Buy Yes or No, and the crowd&apos;s odds update in real time.
        </p>
        <div className='mt-7 flex flex-wrap justify-center gap-3'>
          <Link to='/markets' className='rounded-full bg-accent px-6 py-3 text-sm font-bold text-white no-underline transition hover:bg-accent-hover'>
            Explore markets
          </Link>
          <a href='#how-heading' className='rounded-full border border-white/10 bg-white/5 px-6 py-3 text-sm font-semibold text-gray-200 no-underline backdrop-blur transition hover:border-violet-400/40 hover:text-white'>
            How it works
          </a>
        </div>
      </section>

      <section aria-labelledby='trending-heading'>
        <div className='mb-4 flex items-end justify-between gap-4'>
          <div>
            <h2 id='trending-heading' className='text-2xl font-bold tracking-tight text-white sm:text-3xl'>
              Trending markets
            </h2>
            <p className='mt-1 text-sm text-gray-400'>The questions people are trading right now.</p>
          </div>
          <Link to='/markets' className='shrink-0 text-sm font-semibold text-violet-300 no-underline hover:text-white'>
            See all →
          </Link>
        </div>
        <MarketsByStatusTable status='active' limit={8} paginate={false} />
      </section>

      <section aria-labelledby='how-heading' className='glow-card p-5 sm:p-6'>
        <h2 id='how-heading' className='mb-4 text-lg font-semibold text-white'>How it works</h2>
        <ol className='grid gap-4 sm:grid-cols-3'>
          {steps.map((step, index) => (
            <li key={step.title} className='flex gap-3'>
              <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-white'>
                {index + 1}
              </span>
              <div>
                <p className='font-semibold text-white'>{step.title}</p>
                <p className='text-sm text-gray-400'>{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {content?.html && (
        <section className='glow-card p-5 text-gray-300 sm:p-6'>
          <div
            className='homepage-content'
            dangerouslySetInnerHTML={{ __html: content.html }}
          />
        </section>
      )}
    </div>
  );
}

export default Home;
