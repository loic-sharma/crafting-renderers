import mdx from '@astrojs/mdx';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://loic-sharma.github.io',
  // GitHub Pages serves the site from a folder named after the repository.
  // Remove this if the site moves to its own domain.
  base: '/crafting-renderers',
  integrations: [mdx()],
  devToolbar: { enabled: false },
  markdown: { shikiConfig: { themes: { light: 'github-light', dark: 'github-dark' } } },
});
