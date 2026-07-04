// @ts-check
import { defineConfig } from 'astro/config';
import path from 'node:path';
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
//
// github-mode (S51) — three additions, all dev-only (prod uses the real
// @keystatic/astro route + serves the admin at the deploy root already):
// 1. Credential injection: the generic handler falls back to process.env for
//    clientId/clientSecret/secret, but Vite exposes .env values via
//    import.meta.env only — so .env is loaded into process.env with Node's
//    built-in process.loadEnvFile() (vite's loadEnv isn't importable here —
//    vite is nested under node_modules/astro, not a direct dependency) and
//    the three server-side vars are passed explicitly (values stay in
//    memory, never logged), mirroring @keystatic/astro's own handler.
//    Without this the handler thinks credentials are missing and redirects
//    every github route to /keystatic/setup.
// 2. Header normalization: the github/oauth routes return headers as an
//    array of tuples (redirect() → [['Location', ...], ['Set-Cookie', ...]]),
//    not a plain object. Headers are normalised across all three shapes the
//    handler can produce — tuple array, Headers instance, plain object — so
//    Location and repeated Set-Cookie headers survive.
// 3. Root-serve of the admin page: the injected admin route matches at the
//    base-less root /keystatic only (like prod), but Astro's dev base guard
//    404s HTML navigations outside /blog before routing — and Keystatic's
//    client router hardcodes /keystatic, so the based URL can't work either.
//    A middleware unshifted at listen time (in front of the guard) prefixes
//    /keystatic* with /blog; the guard strips it back off and the request
//    lands on the admin route with the browser URL still at root.
/** @returns {import('vite').Plugin} */
function keystatiBaseFixPlugin() {
  return {
    name: 'keystatic-base-fix',
    enforce: 'pre',
    configureServer(server) {
      let handler = null;

      // Root-serve of the admin page (github-mode #3). Astro's dev base
      // guard 404s HTML navigations outside /blog, and it is unshifted onto
      // the FRONT of the middleware stack after all plugin configureServer
      // hooks run (vite-plugin-astro-server post-hook) — so a normally
      // registered middleware can never run before it. Unshifting at listen
      // time lands in front of the guard. Prefixing /keystatic* with /blog
      // satisfies the guard, which strips the base straight back off — the
      // injected admin route matches at the base-less root (like prod) and
      // the browser URL stays /keystatic, which Keystatic's client router
      // requires (it hardcodes stripping ^/keystatic from pathname).
      // Covers /api/keystatic* too: the login button and the GitHub OAuth
      // callback are full-page navigations (Accept: text/html), so the base
      // guard would 404 them before the API middleware below ever runs —
      // fetch()-driven API calls pass the guard because they don't send
      // text/html.
      const rootServeKeystatic = (req, res, next) => {
        // S52 Nit-5: the admin now lives at root /keystatic (Option A). A stale
        // /blog/keystatic bookmark / muscle-memory path still serves the shell
        // (it's inside base → guard passes → strips /blog → matches the root
        // admin route) but Keystatic's client router hardcodes stripping
        // ^/keystatic and white-screens under /blog. 302 it to the /keystatic
        // equivalent, preserving any subpath + query, before the rewrite below
        // would see it. Disjoint from that rewrite (which matches /keystatic*,
        // not /blog/keystatic*) and from /blog/api/keystatic* (starts /blog/api).
        // dev-only: inside configureServer; prod uses @keystatic/astro's route.
        // Tradeoff: this reserves /blog/keystatic* as an admin path IN DEV ONLY,
        // so a blog post slugged 'keystatic' can't be previewed locally (it'd
        // 302 to the admin). Latent — no such content exists — and prod is
        // unaffected (there the admin is root /keystatic, the post /blog/keystatic).
        if (/^\/blog\/keystatic(?:[/?]|$)/.test(req.url ?? '')) {
          res.statusCode = 302;
          res.setHeader('Location', req.url.slice('/blog'.length));
          res.end();
          return;
        }
        if (/^\/(?:api\/)?keystatic(?:[/?]|$)/.test(req.url ?? '')) {
          req.url = '/blog' + req.url;
        }
        next();
      };
      const mountRootServe = () => {
        server.middlewares.stack.unshift({ route: '', handle: rootServeKeystatic });
      };
      if (server.httpServer) {
        server.httpServer.once('listening', mountRootServe);
      } else {
        mountRootServe();
      }

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        if (!/^(?:\/blog)?\/api\/keystatic(\/|$)/.test(rawUrl)) return next();

        try {
          if (!handler) {
            const mod = await server.ssrLoadModule('@keystatic/core/api/generic');
            const cfgMod = await server.ssrLoadModule('/keystatic.config.ts');
            try {
              process.loadEnvFile(path.join(server.config.root, '.env'));
            } catch {
              // .env missing — handler falls back to its dev setup screen
            }
            handler = mod.makeGenericAPIRouteHandler(
              {
                config: cfgMod.default,
                clientId: process.env.KEYSTATIC_GITHUB_CLIENT_ID,
                clientSecret: process.env.KEYSTATIC_GITHUB_CLIENT_SECRET,
                secret: process.env.KEYSTATIC_SECRET,
              },
              { slugEnvName: 'PUBLIC_KEYSTATIC_GITHUB_APP_SLUG' },
            );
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
          // Normalise headers (tuple array | Headers instance | plain object)
          // into name → [values] — see comment block above (github-mode #2).
          const headerMap = new Map();
          if (resHeaders && typeof resHeaders === 'object') {
            if (Array.isArray(resHeaders)) {
              for (const [k, v] of resHeaders) {
                const key = k.toLowerCase();
                if (!headerMap.has(key)) headerMap.set(key, []);
                headerMap.get(key).push(v);
              }
            } else if (typeof resHeaders.entries === 'function') {
              for (const [k, v] of resHeaders.entries()) {
                headerMap.set(k.toLowerCase(), [v]);
              }
              if (typeof resHeaders.getSetCookie === 'function') {
                const setCookies = resHeaders.getSetCookie();
                if (setCookies?.length) headerMap.set('set-cookie', [...setCookies]);
              }
            } else {
              for (const [k, v] of Object.entries(resHeaders)) {
                if (v != null) headerMap.set(k.toLowerCase(), [v]);
              }
            }
          }
          for (const [k, vals] of headerMap) {
            res.setHeader(k, vals.length === 1 ? vals[0] : vals);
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
