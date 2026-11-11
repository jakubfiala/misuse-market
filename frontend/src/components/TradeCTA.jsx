import React from 'react';

const HIDDEN_FROM = { md: 'md:hidden', lg: 'lg:hidden' };

export default function TradeCTA({ onClick, disabled, hiddenFrom = 'md' }) {
  return (
    <div
      className={`${HIDDEN_FROM[hiddenFrom]} fixed inset-x-0 bottom-0 z-40 border-t border-surface-border bg-primary-background/95 backdrop-blur p-3`}
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 72px)' }}
      data-testid="mobile-trade-cta"
    >
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="w-full rounded-lg bg-accent py-3 text-base font-bold text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
      >
        Trade
      </button>
    </div>
  );
}
