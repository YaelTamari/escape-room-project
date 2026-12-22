import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { BrowserRouter } from 'react-router-dom';
import { applyGlobalCssVariables } from './styles/globalVariables';
import ServerGate from './components/ServerGate/ServerGate';
import PwaStatus from './components/PwaStatus/PwaStatus';
// תופס מוקדם את אירוע ההתקנה של הדפדפן (beforeinstallprompt), עוד לפני שהלובי עולה
import './pwa/installPrompt';

applyGlobalCssVariables();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      {/* השער בודק שהשרת ער (Render נרדם), ורק אז מציג את המשחק */}
      <ServerGate>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ServerGate>
      <PwaStatus />
    </BrowserRouter>
  </React.StrictMode>
);