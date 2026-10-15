import '@divoc/ui-tokens/fonts.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { QueryClientProvider } from '@tanstack/react-query'
import { divocQueryClient } from '@divoc/realtime-client'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={divocQueryClient}><App /></QueryClientProvider>
  </StrictMode>,
)
