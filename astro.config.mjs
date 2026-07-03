// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import keystatic from '@keystatic/astro';
import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';

// Keystatic's SPA calls /api/keystatic/... without the /blog base prefix.
// Astro's SSR pipeline (handleRequest line 117) always prepends /blog to the
// pathname, so the Keystatic handler sees /blog/api/keystatic/... and its
// getParams() regex never matches → 404. Intercepting at the Vite middleware
// level (before Astro's pipeline) lets us normalise the URL and proxy to the
// Keystatic handler directly, bypassing the broken SSR path entirely.
/** @returns {import('vite').Plugin} */
function keystatiBaseFixPlugin() {
  return {
    name: 'keystatic-base-fix',
    enforce: 'pre',
    configureServer(server) {
      let handler = null;

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        if (!/^(?:\/blog)?\/api\/keystatic(\/|$)/.test(rawUrl)) return next();

        try {
          if (!handler) {
            const mod = await server.ssrLoadModule('@keystatic/core/api/generic');
            const cfgMod = await server.ssrLoadModule('/keystatic.config.ts');
            handler = mod.makeGenericAPIRouteHandler({ config: cfgMod.default });
          }

          // Strip /blog prefix so Keystatic's getParams() sees /api/keystatic/...
          const normalUrl = rawUrl.replace(/^\/blog(\/api\/keystatic)/, '$1');
          const host = req.headers.host ?? 'localhost:4321';
          const fullUrl = `http://${host}${normalUrl}`;

          const isBodyMethod = !['GET', 'HEAD'].includes(req.method ?? 'GET');
          let body = null;
          if (isBodyMethod) {
            body = await new Promise((resolve, reject) => {
              const chunks = [];
              req.on('data', c => chunks.push(c));
              req.on('end', () => resolve(Buffer.concat(chunks)));
              req.on('error', reject);
            });
          }

          const headers = {};
          for (const [k, v] of Object.entries(req.headers)) {
            if (v !== undefined) headers[k] = Array.isArray(v) ? v.join(', ') : v;
          }

          // makeGenericAPIRouteHandler returns { body, headers, status } — not a
          // Web Response object — so we handle it as a plain object here.
          const { body: resBody, headers: resHeaders, status } = await handler(
            new Request(fullUrl, {
              method: req.method,
              headers,
              ...(body !== null ? { body } : {}),
            }),
          );

          res.statusCode = status;
          if (resHeaders && typeof resHeaders === 'object') {
            for (const [k, v] of Object.entries(resHeaders)) {
              if (v != null) res.setHeader(k, v);
            }
          }
          // Normalise body (may be string, ReadableStream, ArrayBuffer, null…)
          if (!resBody) {
            res.end();
          } else {
            res.end(Buffer.from(await new Response(resBody).arrayBuffer()));
          }
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export default defineConfig({
  site: 'https://pyrisconsulting.com',
  base: '/blog',
  // Phase 5 cutover DONE — site: flipped to apex; base:'/blog' stays (post-build script depends on it).
  // 'static' is the Astro 6 default: all pages prerendered; Keystatic's
  // auto-injected admin routes opt out with `prerender = false` internally.
  adapter: vercel(),
  integrations: [react(), keystatic(), sitemap()],
  vite: {
    plugins: [keystatiBaseFixPlugin()],
  },
});
