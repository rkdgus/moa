import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppRoutes } from './App'
import { SessionProvider } from './data/household'
import { registerServiceWorker } from './native/serviceWorker'
import { installBackHandler } from './native/backHandler'
import './index.css'

void registerServiceWorker()
installBackHandler()

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </SessionProvider>
    </QueryClientProvider>
  </React.StrictMode>,
)
