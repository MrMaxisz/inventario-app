import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './pwa/instalar'; // escucha desde el inicio si se puede instalar
import { AvisoVersionNueva } from './pwa/AvisoVersionNueva';
import { SesionProvider } from './auth/sesion';
import { App } from './App';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      // Sin conexión no se reintenta: la app avisa y espera a que vuelva la señal.
      networkMode: 'online',
    },
    mutations: { networkMode: 'online', retry: false },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SesionProvider>
        <App />
        <AvisoVersionNueva />
      </SesionProvider>
    </QueryClientProvider>
  </StrictMode>,
);
