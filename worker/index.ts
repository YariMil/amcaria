/**
 * Worker entry. With `run_worker_first: ["/api/*"]` in wrangler.jsonc, only API
 * requests reach this code; every other path is served from the built app.
 */
export default {
  fetch(request, env) {
    const url = new URL(request.url)

    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, version: env.GAME_VERSION })
    }

    return Response.json({ error: 'Not found' }, { status: 404 })
  },
} satisfies ExportedHandler<Env>
