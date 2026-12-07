import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';

// "npm run dev:phone" -> HTTPS + ağ erişimi (telefon kamerası HTTPS ister)
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    ...(mode === 'phone' ? [basicSsl()] : []),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Eagle Library',
        short_name: 'Kütüphanem',
        description: 'Fiziksel kütüphanemin dijital kataloğu',
        lang: 'tr',
        theme_color: '#7c4a1e',
        background_color: '#faf7f2',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
        ],
      },
    }),
  ],
}));
