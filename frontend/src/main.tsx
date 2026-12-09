import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Shows Web Push notifications (see public/sw.js).
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

// index.html carries the root element.
const root = ReactDOM.createRoot(document.getElementById('root')!);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
