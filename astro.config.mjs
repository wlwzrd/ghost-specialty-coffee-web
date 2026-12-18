// Configuración de Astro. La web sale como HTML estático en dist/, que es lo que publica Amplify.
import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';

const { SITE_URL } = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');

export default defineConfig({
  site: SITE_URL || 'https://www.ghostcoffee.com.co',
  output: 'static',
  trailingSlash: 'ignore',
  build: {
    // La CSP (customHttp.yml) solo permite estilos y scripts de 'self': nada en línea.
    inlineStylesheets: 'never',
    format: 'file',
  },
  vite: {
    build: { assetsInlineLimit: 0 },
  },
});
