import '@divoc/ui-tokens/fonts.css'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { I18nProvider } from './i18n'
import { QueryClientProvider } from '@tanstack/react-query'
import { divocQueryClient } from '@divoc/realtime-client'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={divocQueryClient}><I18nProvider><App /></I18nProvider></QueryClientProvider>
  </React.StrictMode>,
)
