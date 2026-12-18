// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

// https://astro.build/config
export default defineConfig({
  site: 'https://isamuthung.com',
  integrations: [mdx()],
  redirects: {
    '/spatial': '/portfolio',
    '/geospatial': '/portfolio',
    '/projects': '/portfolio',
  },
  devToolbar: {
    enabled: false,
  },
});
