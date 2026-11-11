import React, { useState, useEffect } from 'react';
import MarketProjectionLayout from '../marketprojection/MarketProjectionLayout';
import { submitBet } from './TradeUtils';
import { useMarketLabels } from '../../../hooks/useMarketLabels';
import { fetchTradingFees } from '../../../api/tradeApi';
import { USER_CREDIT_REFRESH_EVENT } from '../../utils/userFinanceTools/FetchUserCredit';

const QUICK_AMOUNTS = [1, 10, 50, 100];

const formatChance = (probability) => (
    Number.isFinite(probability) ? `${Math.round(probability * 100)}%` : ''
);

const BuySharesLayout = ({ marketId, market, token, onTransactionSuccess, currentProbability, initialOutcome = null }) => {
    const [betAmount, setBetAmount] = useState(10);
    const [selectedOutcome, setSelectedOutcome] = useState(initialOutcome);
    const [feeData, setFeeData] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [showTerms, setShowTerms] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [message, setMessage] = useState(null);

    // Get custom labels for this market
    const { yesLabel, noLabel } = useMarketLabels(market);
    const showFeeSection = !isLoading && feeData;
    const hasVisibleFee = showFeeSection && (feeData.initialBetFee > 0 || feeData.buySharesFee > 0);
    const yesChance = Number(currentProbability);
    const amount = Number(betAmount) || 0;
    const canSubmit = Boolean(selectedOutcome) && amount > 0 && !isSubmitting;

    useEffect(() => {
        const fetchFeeData = async () => {
            if (!token) {
                setIsLoading(false);
                return;
            }
            try {
                setFeeData(await fetchTradingFees({ token }));
            } catch {
                setFeeData(null);
            } finally {
                setIsLoading(false);
            }
        };

        fetchFeeData();
    }, [token]);

    const handleBetAmountChange = (event) => {
        const newAmount = parseInt(event.target.value, 10);
        setMessage(null);
        setBetAmount(newAmount >= 0 ? newAmount : '');
    };

    const addAmount = (value) => {
        setMessage(null);
        setBetAmount((current) => (Number(current) || 0) + value);
    };

    const handleOutcomeSelection = (outcome) => {
        setSelectedOutcome(outcome);
        setMessage(null);
    };

    const handleBetSubmission = () => {
        if (!token) {
            setMessage({ type: 'error', text: 'Log in to place a trade.' });
            return;
        }
        if (!canSubmit) {
            return;
        }

        setIsSubmitting(true);
        setMessage(null);
        submitBet({ marketId, amount, outcome: selectedOutcome }, token, (data) => {
            setIsSubmitting(false);
            const label = data.outcome === 'NO' ? noLabel : yesLabel;
            setMessage({ type: 'success', text: `Bought ${label} for 🪙 ${data.amount}.` });
            window.dispatchEvent(new Event(USER_CREDIT_REFRESH_EVENT));
            onTransactionSuccess();
        }, (error) => {
            setIsSubmitting(false);
            setMessage({ type: 'error', text: error.message || 'Trade failed. Please try again.' });
        });
    };

    const outcomeButton = (outcome, label, chance) => {
        const isYes = outcome === 'YES';
        const selected = selectedOutcome === outcome;
        const selectedStyle = isYes ? 'bg-yes text-white' : 'bg-no text-white';
        const idleStyle = 'bg-surface-raised text-gray-300 hover:bg-gray-700';
        return (
            <button
                type="button"
                onClick={() => handleOutcomeSelection(outcome)}
                aria-pressed={selected}
                className={`flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-3 py-3 text-sm font-semibold transition-colors ${selected ? selectedStyle : idleStyle}`}
            >
                <span className="truncate">{label}</span>
                {chance && <span className="shrink-0 opacity-80">{chance}</span>}
            </button>
        );
    };

    const submitStyle = selectedOutcome === 'NO'
        ? 'bg-no hover:bg-no-hover'
        : 'bg-yes hover:bg-yes-hover';

    return (
        <div className="text-white">
            <div className="grid grid-cols-2 gap-2">
                {outcomeButton('YES', yesLabel, formatChance(yesChance))}
                {outcomeButton('NO', noLabel, formatChance(1 - yesChance))}
            </div>

            <label htmlFor={`buy-amount-${marketId}`} className="mb-1.5 mt-5 block text-sm font-semibold text-gray-400">
                Amount
            </label>
            <div className="flex items-center rounded-lg border border-surface-border bg-gray-950 px-3 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/30">
                <span aria-hidden="true">🪙</span>
                <input
                    id={`buy-amount-${marketId}`}
                    type="number"
                    min="1"
                    inputMode="numeric"
                    value={betAmount}
                    onChange={handleBetAmountChange}
                    className="w-full bg-transparent px-2 py-3 text-right text-2xl font-bold tabular-nums text-white focus:outline-none"
                />
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
                {QUICK_AMOUNTS.map((value) => (
                    <button
                        key={value}
                        type="button"
                        onClick={() => addAmount(value)}
                        className="rounded-md bg-surface-raised py-1.5 text-xs font-semibold text-gray-300 transition-colors hover:bg-gray-700 hover:text-white"
                    >
                        +{value}
                    </button>
                ))}
            </div>

            <button
                type="button"
                onClick={handleBetSubmission}
                disabled={!canSubmit}
                className={`mt-5 w-full rounded-lg py-3 text-base font-bold text-white transition-colors disabled:cursor-not-allowed disabled:bg-none disabled:bg-white/[0.06] disabled:text-gray-400 disabled:shadow-none ${submitStyle}`}
            >
                {isSubmitting
                    ? 'Placing trade…'
                    : selectedOutcome
                        ? `Buy ${selectedOutcome === 'NO' ? noLabel : yesLabel}`
                        : 'Pick Yes or No'}
            </button>

            {message && (
                <p
                    role={message.type === 'error' ? 'alert' : 'status'}
                    className={`mt-3 rounded-lg px-3 py-2 text-sm ${message.type === 'error' ? 'bg-no-soft text-red-200' : 'bg-yes-soft text-green-200'}`}
                >
                    {message.text}
                </p>
            )}

            <button
                type="button"
                onClick={() => setShowTerms((current) => !current)}
                aria-expanded={showTerms}
                className="mt-3 w-full text-center text-xs font-semibold text-gray-400 hover:text-white"
            >
                {showTerms ? 'Hide payout estimate & fees' : 'Show payout estimate & fees'}
            </button>
            {showTerms && (
                <div className="mt-3 border-t border-surface-border pt-3">
                    {hasVisibleFee && (
                        <div className="mb-4">
                            {feeData.initialBetFee > 0 && (
                                <p className="text-sm text-gray-300">
                                    Initial Trade Fee: {feeData.initialBetFee}
                                    <span className="block">Does not apply if already traded on this market.</span>
                                </p>
                            )}
                            {feeData.buySharesFee > 0 && (
                                <p className="text-sm text-gray-300">
                                    Trading Fee (Buying Share): {feeData.buySharesFee}
                                </p>
                            )}
                        </div>
                    )}
                    {selectedOutcome ? (
                        <MarketProjectionLayout
                            marketId={marketId}
                            amount={betAmount}
                            direction={selectedOutcome}
                        />
                    ) : (
                        <p className="text-sm text-gray-400">Pick Yes or No to see where the price would move.</p>
                    )}
                </div>
            )}
        </div>
    );
};

export default BuySharesLayout;
