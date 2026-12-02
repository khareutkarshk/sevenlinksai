// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	// the production address; canonical links, the sitemap and social previews are built from it
	site: 'https://sevenlinks.ai',
	trailingSlash: 'never',
});
