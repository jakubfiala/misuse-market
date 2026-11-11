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
    <div className='space-y-10'>
      <section aria-labelledby='trending-heading'>
        <div className='mb-4 flex items-end justify-between gap-4'>
          <div>
            <h1 id='trending-heading' className='text-2xl font-bold tracking-tight text-white sm:text-3xl'>
              Trending markets
            </h1>
            <p className='mt-1 text-sm text-gray-400'>Trade on what happens next, with play money.</p>
          </div>
          <Link to='/markets' className='shrink-0 text-sm font-semibold text-accent no-underline hover:text-accent-hover'>
            See all →
          </Link>
        </div>
        <MarketsByStatusTable status='active' limit={8} paginate={false} />
      </section>

      <section aria-labelledby='how-heading' className='rounded-xl border border-surface-border bg-surface p-5 sm:p-6'>
        <h2 id='how-heading' className='mb-4 text-lg font-semibold text-white'>How it works</h2>
        <ol className='grid gap-4 sm:grid-cols-3'>
          {steps.map((step, index) => (
            <li key={step.title} className='flex gap-3'>
              <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/15 text-sm font-bold text-accent'>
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
        <section className='rounded-xl border border-surface-border bg-surface p-5 text-gray-300 sm:p-6'>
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
