import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { AppProvider } from './context/AppContext.jsx'
import DeepLinkHandler from './components/DeepLinkHandler.jsx'
import './index.css'
import { initializeAdMob } from './lib/adMob'

// Initialize AdMob
initializeAdMob().catch(err => console.error('AdMob init failed:', err));

const base = import.meta.env.BASE_URL
const basename = base.startsWith('/') && base !== '/' ? base.replace(/\/$/, '') : undefined

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={basename} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppProvider>
        <DeepLinkHandler />
        <App />
      </AppProvider>
    </BrowserRouter>
  </React.StrictMode>
)
