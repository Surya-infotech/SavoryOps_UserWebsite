import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { LanguageProvider } from './Context/LanguageContext.jsx'
import { initSecureTokenStorage } from './utils/secureTokenStorage.js'

initSecureTokenStorage({
  customerTokenKey: import.meta.env.VITE_CUSTOMERTOKEN_NAME || 'savoryopscustomer_token',
  customerIdKey: import.meta.env.VITE_CUSTOMERID_NAME || 'CUSTOMER_ID',
  backendUrl: import.meta.env.VITE_BACKEND_URL || '',
})

createRoot(document.getElementById('root')).render(
  <LanguageProvider>
    <StrictMode>
      <App />
    </StrictMode>
  </LanguageProvider>,
)