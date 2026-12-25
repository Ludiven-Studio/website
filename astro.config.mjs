import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import AstroPWA from '@vite-pwa/astro';

// https://astro.build/config
export default defineConfig({
    site: 'https://www.ludiven-studio.fr',
    // Vite's default baseline claims Safari 16, but three.js ships class static blocks, which
    // Safari only parses from 16.4. A parse error takes the whole module graph down, so an
    // iPhone below 16.4 got a black page on every 3D game, in every mode — not a render bug.
    vite: { build: { target: ['es2020', 'safari15'] } },
    // Renamed games — keep the old URLs alive for shared links.
    redirects: {
        '/jeux/tectonique': '/jeux/tapis/',
        '/jeux/bolides': '/jeux/course-de-peinture/',
        '/jeux/caisses-a-peinture': '/jeux/course-de-peinture/',
        // The adventure started life as a hidden prototype.
        '/prototypes/rayou': '/jeux/rayou/',
        // Renamed pages: the Unity offer moved to /prestations so /services could
        // become the free-services hub. Old /services links land on the hub — no
        // redirect is possible, a real page now owns that path.
        '/outils': '/services/',
        // The legal pages moved from the app's code name to its store name. The old URLs are
        // declared in both store listings and baked into installed apps: keep them for good.
        // The test page moved from the code name to the app's name (Cap Étoile).
        '/suivi-familial/test-7o8v154o': '/cap-etoile/test-7o8v154o/',
        '/petanque-ar': '/petanque-scanner/',
        '/petanque-ar/cgu': '/petanque-scanner/cgu/',
        '/petanque-ar/confidentialite': '/petanque-scanner/confidentialite/',
        '/es/petanque-ar/cgu': '/es/petanque-scanner/cgu/',
        '/es/petanque-ar/confidentialite': '/es/petanque-scanner/confidentialite/',
        // Pétanque Game's legal pages lived under the web game before the app had its own page.
        // Builds up to Android 1.0.6 and iOS 1.0.0 open the old URLs: keep them for good.
        '/jeux/petanque/cgu': '/petanque-game/cgu/',
        '/jeux/petanque/confidentialite': '/petanque-game/confidentialite/',
        '/en/jeux/petanque/cgu': '/en/petanque-game/cgu/',
        '/en/jeux/petanque/confidentialite': '/en/petanque-game/confidentialite/',
        '/es/jeux/petanque/cgu': '/es/petanque-game/cgu/',
        '/es/jeux/petanque/confidentialite': '/es/petanque-game/confidentialite/',
        '/de/jeux/petanque/cgu': '/de/petanque-game/cgu/',
        '/de/jeux/petanque/confidentialite': '/de/petanque-game/confidentialite/',
        '/it/jeux/petanque/cgu': '/it/petanque-game/cgu/',
        '/it/jeux/petanque/confidentialite': '/it/petanque-game/confidentialite/',
        // Dragon Gems' beta page is hidden until the next beta: testers who kept its link land on the
        // product page. The next beta page takes this path back: drop this line then.
        '/dragons-gems/beta-wnkmrlugi7': '/dragons-gems/',
    },
    integrations: [
        react(),
        // Keep noindex pages (labo, legal pages) out of the sitemap — submitting
        // them while they carry a noindex meta triggers Search Console warnings.
        sitemap({
            filter: (page) =>
                !page.includes('/labo') &&
                !page.includes('/courses') &&
                !page.includes('/confidentialite') &&
                !page.includes('/mentions-legales') &&
                !page.includes('/rencontres') &&
                !page.includes('/petanque-meet/moderation') &&
                !page.includes('/petanque-meet/test') &&
                !page.includes('/petanque-scanner/test') &&
                !page.includes('/prototypes') &&
                !page.includes('/jeux/mistral') &&
                !page.includes('/jeux/boutique') &&
                !page.includes('/jeux/petanque/coruna') &&
                !page.includes('/nino-rush/telecharger') &&
                !page.includes('/tests/') &&
                !page.includes('/jeux/petanque/test') &&
                !page.includes('/jeux/eclats/test') &&
                !page.includes('/dominoland/test') &&
                !page.includes('/drone-battle/test') &&
                !page.includes('/table-tennis-tactics/test') &&
                !page.includes('/suivi-familial/') &&
                !page.includes('/cap-etoile/test-') &&
                !page.includes('/jeux/eclats/nuit') &&
                !page.includes('/beta-') &&
                !page.includes('/prefab-fusion') &&
                !page.includes('/work/dominoland') &&
                !page.includes('/admin/') &&
                // Pétanque Game and Dragon's Gems are one page each; their download URLs are copies.
                !/\/(petanque-game|dragons-gems)\/(telecharger|download|descargar|herunterladen|scarica)\//.test(page),
        }),
        AstroPWA({
            registerType: 'autoUpdate',
            // Keep the hand-written public/manifest.webmanifest (+ MainHead link) — don't
            // generate or inject a second one.
            manifest: false,
            // We register sw.js ourselves in BaseLayout (auto-injection is skipped anyway
            // when manifest generation is off).
            injectRegister: false,
            workbox: {
                clientsClaim: true,
                skipWaiting: true,
                // Precache the whole app shell: every page + its JS/CSS/fonts → games play
                // offline after the first visit. Big images are cached on demand instead.
                globPatterns: ['**/*.{html,js,css,svg,woff2,webmanifest}'],
                // Precache EVERY js chunk. Skipping three.module*.js used to save 1 MB, but six
                // precached games import it by hash: after a deploy the stale precache served the
                // old game chunk, its `import './three.module.<oldhash>.js'` 404ed, and the island
                // never mounted — a blank fullscreen overlay, white or black depending on theme.
                // With hashed filenames the only safe rule is: if it is reachable, cache it.
                // The one exception is this legacy store-listing page: it has no index.html, so
                // workbox derives the URL "PetanqueARDistances", which 404s — and a single bad
                // entry aborts the WHOLE install, leaving every visitor on a frozen old worker.
                // The apps' unlisted beta and dev pages stay out too: every visitor downloads sw.js, so
                // listing them there would publish their paths (testerLinks.ts).
                globIgnores: [
                    '**/PetanqueARDistances/**',
                    '**/beta-*/**',
                    'admin/**',
                    'petanque-meet/test/**',
                    'petanque-scanner/test/**',
                    'jeux/petanque/test/**',
                    'jeux/eclats/test/**',
                    'dominoland/test/**',
                    'drone-battle/test/**',
                    'table-tennis-tactics/test/**',
                    'rencontres/test/**',
                    'suivi-familial/**',
                    'cap-etoile/test-*/**',
                    // Unlisted work-in-progress games: their own three.js copy stays off every visitor's precache.
                    'prototypes/**',
                    // Le Mistral: shared by link only while it is tested.
                    'jeux/mistral/**',
                ],
                // A page's entry must be the URL the site links to: "jeux/sudoku/", not the
                // integration's "jeux/sudoku", which no navigation matches since links end with a
                // slash (40c53f6). Every game page then failed offline.
                manifestTransforms: [
                    async (entries) => ({
                        manifest: entries.map((e) => (e.url.endsWith('index.html') ? { ...e, url: e.url.slice(0, -'index.html'.length) || '/' } : e)),
                        warnings: [],
                    }),
                ],
                navigateFallback: null,
                cleanupOutdatedCaches: true,
                maximumFileSizeToCacheInBytes: 3_500_000,
                runtimeCaching: [
                    {
                        // OSM map tiles (/petanque-meet). MUST come before the image rule: tiles are
                        // <img>, so they would otherwise land in ludiven-images and one pan (~30
                        // tiles at z15) would evict the game art from a 150-entry cache.
                        // The tile layer sets crossOrigin — without it these are opaque responses,
                        // padded to ~7 MB each, which blows the origin quota and takes the precache
                        // (i.e. every page) down with it.
                        urlPattern: ({ url }) => url.hostname.endsWith('tile.openstreetmap.org'),
                        handler: 'CacheFirst',
                        options: {
                            cacheName: 'ludiven-tiles',
                            expiration: { maxEntries: 250, maxAgeSeconds: 60 * 60 * 24 * 7, purgeOnQuotaError: true },
                            cacheableResponse: { statuses: [0, 200] },
                        },
                    },
                    {
                        // On-demand cache for images (game art, OG, backgrounds).
                        // Same-origin only: a cross-origin <img> has no business evicting ours.
                        urlPattern: ({ request, sameOrigin }) => sameOrigin && request.destination === 'image',
                        handler: 'StaleWhileRevalidate',
                        options: {
                            cacheName: 'ludiven-images',
                            expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 30 },
                        },
                    },
                    {
                        // Big vendored engines (Mölkky's Rapier, 4.3 MB): too big for every visitor's
                        // precache, kept once played so the game opens offline. Their names carry the
                        // version, so a cached copy is never stale.
                        urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/vendor/'),
                        handler: 'CacheFirst',
                        options: {
                            cacheName: 'ludiven-vendor',
                            expiration: { maxEntries: 4, purgeOnQuotaError: true },
                        },
                    },
                    {
                        // Engine loops. WebAudio fetches them itself, so request.destination is ''
                        // and the image rule above never matches — go by extension instead.
                        urlPattern: ({ url }) => url.pathname.endsWith('.wav'),
                        handler: 'CacheFirst',
                        options: {
                            cacheName: 'ludiven-audio',
                            expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 90 },
                        },
                    },
                ],
            },
        }),
    ],
});
