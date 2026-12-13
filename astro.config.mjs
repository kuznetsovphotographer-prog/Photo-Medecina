import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import { loadEnv } from 'vite';

const environment = { ...loadEnv(process.env.NODE_ENV || 'development', process.cwd(), ''), ...process.env };
const indexable = environment.SEO_MODE === 'production';
const site = environment.SITE_URL?.replace(/\/$/, '');
if (indexable && (!site || !site.startsWith('https://'))) {
  throw new Error('Production SEO requires an absolute HTTPS SITE_URL.');
}

export default defineConfig({
  site: site || undefined,
  output: 'static',
  build: { inlineStylesheets: 'always' },
  trailingSlash: 'always',
  integrations: [react()],
  devToolbar: { enabled: false },
  vite: {
    define: {
      __SITE_URL__: JSON.stringify(site || ''),
      __INDEXABLE__: JSON.stringify(indexable),
    },
    server: { strictPort: true },
  },
});
