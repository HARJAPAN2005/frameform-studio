import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createFalClient } from '@fal-ai/client'
import { guided } from './guided.js'
import { run } from './agent.js'
const { FAL_KEY, STUDIO_PASS, PORT = 3000 } = process.env
const live = !!(FAL_KEY && STUDIO_PASS?.length >= 16)
const client = live && createFalClient({ credentials: FAL_KEY })
const files = {
  '/product.webp': 'image/webp',
  '/': 'text/html',
  '/style.css': 'text/css',
  '/studio.js': 'text/javascript',
  '/examples.webp': 'image/webp',
}
let active = false
createServer(async (req, res) => {
  const reply = (code, message) => {
    res.statusCode = code
    res.end(message)
  }
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: https: blob:; media-src https: blob: data:; connect-src 'self' https:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  )
  if (req.method === 'GET') {
    if (req.url === '/mode') return reply(200, JSON.stringify({ live }))
    if (!Object.hasOwn(files, req.url)) return reply(404, 'Missing')
    res.setHeader('Content-Type', files[req.url] + '; charset=utf-8')
    return readFile(
      'public' + (req.url === '/' ? '/index.html' : req.url),
    ).then(
      (x) => reply(200, x),
      () => reply(404, 'Missing'),
    )
  }
  const demo = req.url === '/guided'
  if (req.method !== 'POST' || (!demo && req.url !== '/run'))
    return reply(404, 'Missing')
  if (!demo && (!live || req.headers.authorization !== 'Bearer ' + STUDIO_PASS))
    return reply(403, 'Live access unavailable. Check the studio pass.')
  if (!demo && active)
    return reply(429, 'Another run is active. Try again shortly.')
  if (!demo) active = true
  const controller = new AbortController()
  res.on('close', () => controller.abort())
  try {
    let raw = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > (demo ? 16000 : 17000000))
        return reply(413, 'Use a smaller image.')
    }
    const body = JSON.parse(raw)
    if (!/^[a-f0-9-]{36}$/.test(body.key))
      return reply(400, 'Invalid request ID.')
    res.writeHead(200, {
      'Content-Type': 'application/x-ndjson',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    })
    res.flushHeaders()
    for await (const event of demo
      ? guided(body)
      : run(client, body, controller.signal))
      res.write(JSON.stringify(event) + '\n')
    res.end()
  } catch {
    const msg = 'Connection interrupted. Check fal activity before retrying.'
    if (res.headersSent) res.end(JSON.stringify({ error: msg }) + '\n')
    else reply(400, msg)
  } finally {
    if (!demo) active = false
  }
}).listen(PORT, () => console.log('Frameform listening on', PORT))
