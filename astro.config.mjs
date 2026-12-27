import mdx from '@astrojs/mdx';
import { defineConfig } from 'astro/config';

// GitHub Pages serves the site from a folder named after the repository.
// Make this '' if the site moves to its own domain.
const base = '/crafting-renderers';

export default defineConfig({
  site: 'https://loic-sharma.github.io',
  base,
  // The first address this lesson was published at.
  redirects: { '/lessons/11-stencil-then-cover': `${base}/lessons/stencil-then-cover/` },
  integrations: [mdx()],
  devToolbar: { enabled: false },
  markdown: { shikiConfig: { themes: { light: 'github-light', dark: 'github-dark' } } },
});
