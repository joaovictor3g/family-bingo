// Runs the whole game on this computer, for everyone on the same Wi-Fi.
// With --dev it is a separate copy for trying things out: its own port, saved game and build.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { spawn } from 'node:child_process'
import { createApp } from './server/app.js'
import { fileStore } from './server/file-store.js'

const DEV = process.argv.includes('--dev')
const PORT = Number(process.env.PORT ?? (DEV ? 2413 : 2412))
const DIST = join(import.meta.dirname, DEV ? 'dist-dev' : 'dist')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' }

// Looked up every time: the laptop may change Wi-Fi while the game is open.
function lanAddress() {
  if (process.env.BINGO_HOST) return process.env.BINGO_HOST
  const found = Object.entries(networkInterfaces())
    .flatMap(([name, list]) => list.map((a) => ({ name, ...a })))
    .filter((a) => a.family === 'IPv4' && !a.internal && /^(192\.168|10|172)\./.test(a.address))
    .sort((a, b) => rank(a.name) - rank(b.name))
  return found[0]?.address ?? 'localhost'
}
const rank = (name) => (/^(en|eth|wl)/.test(name) ? 0 : 1)
const joinUrl = () => `http://${lanAddress()}:${PORT}`

const store = fileStore(process.env.BINGO_SAVE ?? join(import.meta.dirname, DEV ? '.game.dev.json' : '.game.json'))
const dev = DEV ? (await import('./server/dev.js')).createDev() : null
const handle = createApp({ store, joinUrl, dev })

const server = createServer(async (req, res) => {
  if (!URL.canParse(req.url, 'http://x')) return res.writeHead(400).end() // such as '//'
  const url = new URL(req.url, 'http://x')
  if ((await handle(req, res, url.pathname, url.searchParams)) !== false) return
  const path = url.pathname === '/' ? '/index.html' : url.pathname === '/host' ? '/host.html' : DEV && url.pathname === '/dev' ? '/dev.html' : normalize(url.pathname)
  try {
    const file = await readFile(join(DIST, path))
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': path.startsWith('/assets/') ? 'max-age=86400' : 'no-store' }).end(file)
  } catch {
    res.writeHead(404).end()
  }
})

server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE' ? `Port ${PORT} is busy. The game may already be running in another window.` : err)
  process.exit(1)
})

server.listen(PORT, '0.0.0.0', async () => {
  const { hostKey } = await store.read()
  const local = `http://localhost:${PORT}/${DEV ? 'dev' : 'host'}#${hostKey}`
  console.log(DEV ? `
  BINGO dev mode, apart from the real game.

  Open   ${local}
` : `
  BINGO is running. Keep this window open.

  Players join at   ${joinUrl()}
  Caller's screen   ${local}
  Caller by phone   ${joinUrl()}/host#${hostKey}

  Ctrl+C stops it. The game is saved, so starting again picks up where you left off.
`)
  if (process.platform === 'darwin' && !process.env.NO_OPEN) {
    spawn('open', [local], { stdio: 'ignore' })
    // Stops the Mac from sleeping mid-game; ends with this process.
    spawn('caffeinate', ['-dis', '-w', String(process.pid)], { stdio: 'ignore' })
  }
})
