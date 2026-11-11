import React from 'react';
import SiteTabs from './SiteTabs';
import BuySharesLayout from '../layouts/trade/BuySharesLayout'
import SellSharesLayout from '../layouts/trade/SellSharesLayout'

const TradeTabs = ({ marketId, market, token, onTransactionSuccess, currentProbability, initialOutcome }) => {
    const tabsData = [
        {
            label: 'Buy',
            content: <BuySharesLayout
                        marketId={marketId}
                        market={market}
                        token={token}
                        onTransactionSuccess={onTransactionSuccess}
                        currentProbability={currentProbability}
                        initialOutcome={initialOutcome}
                    />
        },
        {
            label: 'Sell',
            content: <SellSharesLayout
                        marketId={marketId}
                        market={market}
                        token={token}
                        onTransactionSuccess={onTransactionSuccess}
                    />
        },
    ];

    return <SiteTabs tabs={tabsData} />;
};

export default TradeTabs;
