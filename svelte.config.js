import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// App version = short commit sha (GitHub Actions sets GITHUB_SHA); "dev" locally.
const version = process.env.GITHUB_SHA?.slice(0, 7) || process.env.MAI_VERSION || 'dev';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	// Consult https://kit.svelte.dev/docs/integrations#preprocessors
	// for more information about preprocessors
	preprocess: vitePreprocess(),

	kit: {
		// adapter-auto only supports some environments, see https://kit.svelte.dev/docs/adapter-auto for a list.
		// If your environment is not supported, or you settled on a specific environment, switch out the adapter.
		// See https://kit.svelte.dev/docs/adapters for more information about adapters.
		adapter: adapter({
			pages: 'build',
			assets: 'build',
			fallback: undefined,
			precompress: false,
			strict: true,
		}),
		prerender: {
			handleMissingId: () => {},
		},
		// Update checks and the service worker are handled by the app (src/lib/update), with URLs relative
		// to document.baseURI: the site lives under /mai-chat/ through a <base> tag, not paths.base.
		version: { name: version, pollInterval: 0 },
		serviceWorker: { register: false },
	}
};

export default config;
