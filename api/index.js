// The same game on Vercel. vercel.json sends /events, /qr.svg and /api/* here with the original path in `route`.
import { createApp } from '../server/app.js'
import { dbStore } from '../server/db-store.js'

const handle = createApp({
  store: dbStore(process.env.DATABASE_URL),
  joinUrl: () => `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`,
  pollMs: 350,
  streamMs: 280_000, // Vercel stops a request at 300 seconds
})

export default async function handler(req, res) {
  const { searchParams } = new URL(req.url, 'http://x')
  const done = await handle(req, res, searchParams.get('route') ?? '', searchParams)
  if (done === false) res.writeHead(404).end()
}
