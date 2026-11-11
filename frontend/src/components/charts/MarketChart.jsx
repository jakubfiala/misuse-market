import React, { useState } from 'react';
import CanvasJSReact from '@canvasjs/react-charts';

const CanvasJSChart = CanvasJSReact.CanvasJSChart;

const MarketChart = ({
  data,
  currentProbability,
  title,
  className,
  closeDateTime,
  yesLabel,
  noLabel,
  showHeader = true,
  compact = false,
  height,
}) => {
  const [showInverseProbability, setShowInverseProbability] = useState(false);

  const generateDataPoints = (data, isInverse = false) => {
    let dataPoints = [];
    const now = new Date();
    const closeDate = closeDateTime ? new Date(closeDateTime) : null;
    const isMarketClosed = closeDate && closeDate <= now;

    if (data && Array.isArray(data)) {
      // Filter out any probability changes that occurred after the close date for closed markets
      const filteredData = isMarketClosed 
        ? data.filter(item => new Date(item.timestamp) <= closeDate)
        : data;
      
      dataPoints = filteredData.map((item) => ({
        x: new Date(item.timestamp),
        y: isInverse ? 1 - item.probability : item.probability,
      }));
    }

    if (currentProbability !== undefined && currentProbability !== null && isMarketClosed && closeDate) {
      const lastPoint = dataPoints[dataPoints.length - 1];
      const lastY = lastPoint?.y ?? (isInverse ? 1 - currentProbability : currentProbability);
      if (!lastPoint || lastPoint.x.getTime() < closeDate.getTime()) {
        dataPoints.push({
          x: closeDate,
          y: lastY,
        });
      }
    }

    // For active markets: append current probability with current timestamp.
    // Closed markets end at the close date above and never extend to now.
    if (currentProbability !== undefined && currentProbability !== null && !isMarketClosed) {
      dataPoints.push({
        x: now,
        y: isInverse ? 1 - currentProbability : currentProbability,
      });
    }
    
    return dataPoints;
  };

  const generateChartData = () => {
    const chartData = [
      {
        type: 'stepArea',
        name: yesLabel,
        showInLegend: false, // Never show legend to prevent chart jumping
        color: showInverseProbability ? '#10b981' : '#a78bfa', // Green when showing both, violet when single
        fillOpacity: 0.18,
        lineThickness: 2.5,
        markerSize: 0,
        dataPoints: generateDataPoints(data, false),
      },
    ];

    if (showInverseProbability) {
      chartData.push({
        type: 'stepArea',
        name: noLabel,
        showInLegend: false, // Never show legend to prevent chart jumping
        color: '#f43f5e',
        fillOpacity: 0.18,
        lineThickness: 2.5,
        markerSize: 0,
        dataPoints: generateDataPoints(data, true),
      });
    }

    return chartData;
  };

  const options = {
    animationEnabled: !compact,
    backgroundColor: 'transparent',
    zoomEnabled: !compact,
    axisX: {
      valueFormatString: 'DD MMM HH:mm',
      labelFontColor: compact ? 'transparent' : '#8597aa',
      labelFontSize: 11,
      lineColor: 'rgba(255,255,255,0.08)',
      tickColor: 'rgba(255,255,255,0.08)',
    },
    axisY: {
      includeZero: true,
      minimum: 0,
      maximum: 1,
      labelFontColor: compact ? 'transparent' : '#8597aa',
      labelFontSize: 11,
      gridColor: 'rgba(255,255,255,0.06)',
      gridDashType: 'dot',
      lineThickness: 0,
      tickLength: 0,
      interval: 0.25,
      valueFormatString: '#0%',
    },
    toolTip: {
      backgroundColor: '#14142b',
      fontColor: '#ebebfa',
      borderColor: '#8b5cf6',
      cornerRadius: 6,
    },
    data: generateChartData(),
  };
  if (height) {
    options.height = height;
  }
  if (compact) {
    options.axisX.tickLength = 0;
    options.axisX.lineThickness = 0;
    options.axisY.tickLength = 0;
    options.axisY.lineThickness = 0;
    options.axisY.gridThickness = 0;
  }

  return (
    <div className={`${compact ? 'p-0' : 'py-2'} ${className} overflow-hidden`}>
      {showHeader && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className='text-sm font-semibold text-gray-400'>{title}</h3>
          <button
            type="button"
            onClick={() => setShowInverseProbability(!showInverseProbability)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-200 ${showInverseProbability
              ? 'bg-no-soft text-no hover:bg-no hover:text-white'
              : 'bg-surface-raised text-gray-300 hover:bg-gray-700'}`}
          >
            {showInverseProbability ? `Hide ${noLabel}` : `Compare ${noLabel}`}
          </button>
        </div>
      )}
      <CanvasJSChart options={options} />
    </div>
  );
};

export default MarketChart;
