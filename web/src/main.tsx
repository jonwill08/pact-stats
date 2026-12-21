import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installScrollMemory } from './lib/scrollMemory';
import './index.css';

// Before React, so it hears each navigation ahead of the router.
installScrollMemory();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
