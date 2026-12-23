import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import Lagoon from './lagoon/Lagoon';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {location.pathname === '/' || location.pathname.startsWith('/play/') ? <Lagoon /> : <App />}
  </React.StrictMode>
);
