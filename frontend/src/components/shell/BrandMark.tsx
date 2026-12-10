import React from 'react';
import { Link } from 'react-router';

// The existing "SP" monogram, set in mono on the brand accent; wordmark beside it when there is room.
interface BrandMarkProps {
  showWordmark?: boolean;
  className?: string;
}

const BrandMark = ({ showWordmark = true, className = '' }: BrandMarkProps) => (
  <Link to='/' className={`inline-flex shrink-0 items-center gap-2.5 rounded-md ${className}`} aria-label='Casino Transmediale home'>
    {showWordmark && <span className='hidden text-[1.1875rem] font-bold tracking-[-0.02em] text-fg min-[380px]:inline'>Casino Transmediale</span>}
  </Link>
);

export default BrandMark;
