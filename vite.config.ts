import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// La PWA sirve para instalar el ícono y abrir rápido: el service worker guarda los
// archivos de la app, nunca datos. Sin conexión la app abre y avisa, pero no registra nada.
// Una versión nueva no se instala sola: la app avisa y la persona actualiza (AvisoVersionNueva).
//
// App de escritorio (Tauri): la CLI de Tauri define TAURI_ENV_PLATFORM al compilar.
// Ahí no hay service worker: los archivos ya vienen dentro del programa instalado.
const escritorio = !!process.env.TAURI_ENV_PLATFORM;

export default defineConfig({
  clearScreen: false,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      disable: escritorio,
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        scope: '/',
        name: 'Inventario por proyecto',
        short_name: 'Inventario',
        description: 'Control de materiales, herramientas y costos por proyecto.',
        lang: 'es-SV',
        start_url: '/',
        display: 'standalone',
        background_color: '#1c2631',
        theme_color: '#1c2631',
        icons: [
          { src: '/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        // Nada de la API de Supabase se guarda en caché.
        runtimeCaching: [],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // Librerías que casi no cambian en un archivo aparte: el navegador las guarda entre versiones.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router'],
          datos: ['@supabase/supabase-js', '@tanstack/react-query'],
        },
      },
    },
  },
  server: { port: 5173, strictPort: true },
});
