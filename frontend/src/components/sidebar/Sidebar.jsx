import React, { useState, useEffect } from 'react';
import { Link, NavLink, useHistory, useLocation } from 'react-router-dom';
import { useAuth } from '../../helpers/AuthContent';
import useUserCredit from '../utils/userFinanceTools/FetchUserCredit';
import LoginModalButton from '../modals/login/LoginModalClick';
import {
  CreateSVG,
  HomeSVG,
  MarketsSVG,
  MenuGrowSVG,
  MenuShrinkSVG,
  ProfileSVG,
} from '../../assets/components/SvgIcons';
import useFrontendConfig from '../../hooks/useFrontendConfig';
import {
  getPendingAdminReviewCounts,
  totalPendingReviewCount,
} from '../../api/adminReviewCountsApi';

const CountBadge = ({ value }) => {
  if (!value) return null;
  return (
    <span className='ml-1.5 rounded-full bg-no px-1.5 py-0.5 text-[10px] font-bold leading-none text-white'>
      {value > 99 ? '99+' : value}
    </span>
  );
};

const navLinkClass =
  'flex items-center whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-gray-400 transition-colors hover:bg-surface-raised hover:text-white';

const TopLink = ({ to, children, badge = 0, onClick, exact = false }) => (
  <NavLink
    to={to}
    exact={exact}
    onClick={onClick}
    className={navLinkClass}
    activeClassName='!text-white'
  >
    {children}
    <CountBadge value={badge} />
  </NavLink>
);

const HeaderSearch = ({ className = '', onSubmitted }) => {
  const history = useHistory();
  const [query, setQuery] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    const q = query.trim();
    history.push(q ? `/markets?q=${encodeURIComponent(q)}` : '/markets');
    onSubmitted?.();
  };

  return (
    <form role='search' onSubmit={handleSubmit} className={className}>
      <label htmlFor='header-search' className='sr-only'>Search markets</label>
      <div className='relative'>
        <svg className='pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' aria-hidden='true'>
          <circle cx='11' cy='11' r='7' />
          <path d='m20 20-3.5-3.5' />
        </svg>
        <input
          id='header-search'
          type='search'
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder='Search markets'
          className='w-full rounded-full border border-white/[0.08] bg-white/[0.04] py-2 pl-9 pr-4 text-sm text-white placeholder-gray-500 transition focus:border-violet-400/60 focus:bg-white/[0.07] focus:outline-none focus:ring-4 focus:ring-violet-500/20'
        />
      </div>
    </form>
  );
};

const Sidebar = () => {
  const { isLoggedIn, token, usertype, moderatorStatus, logout, changePasswordNeeded, username } = useAuth();
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const { userCredit } = useUserCredit(username);
  const { frontendConfig } = useFrontendConfig();
  const isModeratorMode = frontendConfig?.game?.mode === 'moderator';
  const isActiveModerator = usertype === 'MODERATOR' && moderatorStatus === 'active';
  const isSuspendedModerator = usertype === 'MODERATOR' && moderatorStatus === 'suspended';
  const isAdmin = usertype === 'ADMIN';
  const canCreateMarket = isLoggedIn && !isAdmin && !changePasswordNeeded && !isSuspendedModerator && (!isModeratorMode || isActiveModerator);
  const reviewPageOwnsCounts = isAdmin && (
    location.pathname === '/admin' || location.pathname.startsWith('/admin/markets')
  );

  // Close the mobile menu whenever the route changes.
  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handleReviewCounts = (event) => {
      setPendingReviewCount(totalPendingReviewCount(event.detail));
    };
    window.addEventListener('socialpredict:admin-review-counts', handleReviewCounts);
    return () => {
      window.removeEventListener('socialpredict:admin-review-counts', handleReviewCounts);
    };
  }, []);

  useEffect(() => {
    if (reviewPageOwnsCounts) {
      return undefined;
    }
    if (!isLoggedIn || !isAdmin || !token || changePasswordNeeded) {
      setPendingReviewCount(0);
      return undefined;
    }

    let ignore = false;
    const loadPendingWork = async () => {
      try {
        const counts = await getPendingAdminReviewCounts({ token });
        if (ignore) return;
        setPendingReviewCount(totalPendingReviewCount(counts));
      } catch {
        if (!ignore) {
          setPendingReviewCount(0);
        }
      }
    };

    loadPendingWork();
    const intervalId = window.setInterval(loadPendingWork, 60000);
    return () => {
      ignore = true;
      window.clearInterval(intervalId);
    };
  }, [isLoggedIn, isAdmin, token, changePasswordNeeded, reviewPageOwnsCounts]);

  const handleLogoutClick = () => {
    logout();
    setIsMenuOpen(false);
  };

  const primaryLinks = () => {
    if (isLoggedIn && changePasswordNeeded) {
      return <TopLink to='/changepassword'>Change password</TopLink>;
    }
    return (
      <>
        <TopLink to='/markets'>Markets</TopLink>
        {isAdmin && (
          <>
            <TopLink to='/admin/markets/review' badge={pendingReviewCount}>Review</TopLink>
            <TopLink to='/admin/users'>Users</TopLink>
            <TopLink to='/admin/cms'>CMS</TopLink>
          </>
        )}
        {isActiveModerator && <TopLink to='/profile?tab=Markets'>My reviews</TopLink>}
        <TopLink to='/reports'>Reports</TopLink>
        <TopLink to='/stats'>{isAdmin ? 'System stats' : 'Leaderboard'}</TopLink>
        <TopLink to='/about'>How it works</TopLink>
      </>
    );
  };

  const accountControls = () => {
    if (!isLoggedIn) {
      return (
        <LoginModalButton className='rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover' />
      );
    }
    return (
      <div className='flex items-center gap-2'>
        {canCreateMarket && (
          <Link
            to='/create'
            className='hidden rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover sm:inline-flex'
          >
            + Create
          </Link>
        )}
        {!isAdmin && !changePasswordNeeded && (
          <Link
            to='/profile'
            className='flex flex-col items-end rounded-lg px-2 py-1 leading-tight transition-colors hover:bg-surface-raised'
            title='Your balance'
          >
            <span className='text-[11px] text-gray-400'>Cash</span>
            <span className='text-sm font-semibold tabular-nums text-yes'>
              🪙 {userCredit ?? '—'}
            </span>
          </Link>
        )}
        {!isAdmin && !changePasswordNeeded && (
          <Link
            to='/profile'
            className='hidden h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 via-violet-500 to-fuchsia-500 text-sm font-bold uppercase text-white shadow-[0_0_18px_-4px_rgba(168,85,247,0.8)] sm:flex'
            aria-label='Profile'
            title={`@${username}`}
          >
            {String(username || '?').charAt(0)}
          </Link>
        )}
        <button
          type='button'
          onClick={handleLogoutClick}
          className='hidden rounded-lg px-3 py-2 text-sm font-medium text-gray-400 transition-colors hover:bg-surface-raised hover:text-white lg:block'
        >
          Log out
        </button>
      </div>
    );
  };

  return (
    <>
      <header id='sidebar' className='sticky top-0 z-40 border-b border-white/[0.06] bg-[#06060f]/55 backdrop-blur-xl backdrop-saturate-150'>
        <div className='mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6'>
          <Link to='/' className='flex shrink-0 items-center gap-2 text-white no-underline'>
            <span className='flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-sm font-black'>SP</span>
            <span className='text-gradient hidden text-lg font-bold tracking-tight sm:inline'>SocialPredict</span>
          </Link>

          <HeaderSearch className='mx-2 hidden max-w-md flex-1 md:block' />

          <nav className='hidden items-center lg:flex' aria-label='Primary navigation'>
            {primaryLinks()}
          </nav>

          <div className='ml-auto flex items-center gap-2'>
            {accountControls()}
            <button
              type='button'
              onClick={() => setIsMenuOpen((open) => !open)}
              className='rounded-lg p-2 text-gray-400 hover:bg-surface-raised hover:text-white lg:hidden'
              aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMenuOpen}
            >
              {isMenuOpen ? <MenuShrinkSVG className='h-5 w-5' /> : <MenuGrowSVG className='h-5 w-5' />}
            </button>
          </div>
        </div>

        {isMenuOpen && (
          <div className='border-t border-surface-border px-4 pb-4 pt-3 lg:hidden'>
            <HeaderSearch className='mb-3 md:hidden' />
            <nav className='flex flex-col' aria-label='Mobile navigation'>
              <TopLink to='/' exact>Home</TopLink>
              {primaryLinks()}
              {canCreateMarket && <TopLink to='/create'>Create market</TopLink>}
              {isLoggedIn && !isAdmin && !changePasswordNeeded && <TopLink to='/profile'>Profile</TopLink>}
              {isLoggedIn && (
                <button type='button' onClick={handleLogoutClick} className={`${navLinkClass} text-left`}>
                  Log out
                </button>
              )}
            </nav>
          </div>
        )}
      </header>

      <nav
        className='fixed bottom-0 left-0 right-0 z-50 flex items-center justify-around border-t border-white/[0.06] bg-[#06060f]/60 p-2 backdrop-blur-xl md:hidden'
        aria-label='Quick navigation'
      >
        <Link to='/' className='p-2 text-gray-400 hover:text-white' aria-label='Home'>
          <HomeSVG className='h-5 w-5' />
        </Link>
        <Link to='/markets' className='p-2 text-gray-400 hover:text-white' aria-label='Markets'>
          <MarketsSVG className='h-5 w-5' />
        </Link>
        {canCreateMarket ? (
          <Link to='/create' className='p-2 text-gray-400 hover:text-white' aria-label='Create market'>
            <CreateSVG className='h-5 w-5' />
          </Link>
        ) : !isLoggedIn ? (
          <LoginModalButton iconOnly={true} />
        ) : null}
        {isLoggedIn && !isAdmin && (
          <Link to='/profile' className='p-2 text-gray-400 hover:text-white' aria-label='Profile'>
            <ProfileSVG className='h-5 w-5' />
          </Link>
        )}
      </nav>
    </>
  );
};

export default Sidebar;
