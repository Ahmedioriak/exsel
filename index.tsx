import React from 'react';
import ReactDOM from 'react-dom/client';

// Prevent problematic polyfills that try to overwrite read-only globals like 'fetch'
if (typeof window !== 'undefined') {
  // Catch attempts to overwrite read-only globals which throw in some environments
  try {
    if (typeof FormData !== 'undefined' && !FormData.prototype.keys) {
      (FormData.prototype as any).keys = function* () { };
    }
  } catch (e) {
    console.warn("Could not polyfill FormData keys", e);
  }

  // Some libraries try to assign to fetch, which can fail if it's read-only
  // We can't easily prevent the assignment, but we can try to make it non-throwing 
  // if it's already defined with a getter by defining a no-op setter if configurable.
  // However, usually it's not configurable. 
  // The most important thing is to ensure our main logic continues.
}

import './index.css';
import App from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);