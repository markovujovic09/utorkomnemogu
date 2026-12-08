import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { initialWorkspace, roles, statuses } from '../src/data.js'

const dataDir = resolve('.data')
const phpDir = resolve('server', 'php')

function phpConfig(setupHash = '') {
  const contents = { seed: initialWorkspace(), roles: Object.keys(roles), statuses: Object.keys(statuses), setupHash }
  const encoded = Buffer.from(JSON.stringify(contents)).toString('base64')
  return `<?php\nreturn json_decode(base64_decode('${encoded}'), true, 512, JSON_THROW_ON_ERROR);\n`
}

function setupHash() {
  mkdirSync(dataDir, { recursive: true })
  const keyFile = join(dataDir, 'hostinger-setup.txt')
  try {
    writeFileSync(keyFile, randomBytes(24).toString('base64url') + '\n', { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  return createHash('sha256').update(readFileSync(keyFile, 'utf8').trim()).digest('hex')
}

function availablePort() {
  return new Promise((accept, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(error => error ? reject(error) : accept(port))
    })
  })
}

function phpCommand() {
  const localAppData = process.env.LOCALAPPDATA
  const portable = localAppData && join(localAppData, 'MaratonHUB', 'runtime', 'php84', 'php.exe')
  if (process.env.MARATONHUB_PHP) return { binary: process.env.MARATONHUB_PHP, options: [] }
  if (portable && existsSync(portable)) {
    return { binary: portable, options: ['-d', `extension_dir=${join(dirname(portable), 'ext')}`, '-d', 'extension=pdo_sqlite', '-d', 'extension=mbstring'] }
  }
  return { binary: 'php', options: [] }
}

async function startPhp(port, logger) {
  mkdirSync(dataDir, { recursive: true })
  const config = join(dataDir, 'local-build-data.php')
  writeFileSync(config, phpConfig(), { mode: 0o600 })
  const { binary, options } = phpCommand()
  const processHandle = spawn(binary, [...options, '-d', 'display_errors=0', '-S', `127.0.0.1:${port}`, '-t', phpDir], {
    env: { ...process.env, MARATONHUB_LOCAL: '1', MARATONHUB_CONFIG: config, MARATONHUB_DB: process.env.MARATONHUB_DB ?? join(dataDir, 'maratonhub.sqlite') },
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  await new Promise((accept, reject) => {
    processHandle.once('error', error => reject(new Error(`Ne mogu da pokrenem PHP. Potreban je PHP 8.3+ sa pdo_sqlite i mbstring. ${error.message}`)))
    processHandle.once('exit', code => reject(new Error(`PHP se zaustavio pre pokretanja (${code}).`)))
    processHandle.stderr.on('data', data => {
      const message = String(data)
      if (message.includes('Development Server') && message.includes('started')) accept()
      if (/PHP (Warning|Fatal)|MaratonHUB API|Failed to listen/.test(message)) logger.error(message.trim())
    })
  })
  return processHandle
}

export function phpBackend() {
  async function attach(server) {
    const port = await availablePort()
    const child = await startPhp(port, server.config.logger)
    server.httpServer?.once('close', () => child.kill())
    server.middlewares.use((incoming, response, next) => {
      const [path, query = ''] = (incoming.url ?? '').split('?', 2)
      if (path !== '/api/index.php') return next()

      const upstream = request({ hostname: '127.0.0.1', port, path: `/index.php?${query}`, method: incoming.method, headers: incoming.headers }, result => {
        response.writeHead(result.statusCode, result.headers)
        result.pipe(response)
      })
      upstream.on('error', () => {
        if (!response.headersSent) response.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
        response.end(JSON.stringify({ error: 'Lokalni PHP server trenutno nije dostupan.' }))
      })
      incoming.pipe(upstream)
    })
  }

  return {
    name: 'maratonhub-php',
    configureServer: attach,
    configurePreviewServer: attach,
    generateBundle() {
      for (const name of readdirSync(phpDir)) {
        if (name.endsWith('.php')) this.emitFile({ type: 'asset', fileName: `api/${name}`, source: readFileSync(join(phpDir, name)) })
      }
      this.emitFile({ type: 'asset', fileName: 'api/build-data.php', source: phpConfig(setupHash()) })
    },
  }
}
