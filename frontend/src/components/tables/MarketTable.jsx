import React from 'react';
import { MarketCardGrid } from './MarketCard';
import { groupMarketRows } from '../../helpers/marketGroups';

// Pure component that renders markets from props as a card grid.
const MarketTable = ({ markets }) => {
  if (!markets || markets.length === 0) {
    return (
      <div className='p-4 text-center text-gray-400'>No markets found.</div>
    );
  }
  return <MarketCardGrid markets={groupMarketRows(markets)} />;
};

export default MarketTable;
