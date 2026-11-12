import { execFileSync } from 'node:child_process'
import { X509Certificate } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir, networkInterfaces } from 'node:os'
import { join } from 'node:path'
import type { TlsOptions } from 'node:tls'

export function collectLanIpv4(): string[] {
  const ips = new Set<string>(['127.0.0.1'])
  for (const list of Object.values(networkInterfaces())) {
    for (const info of list ?? []) {
      if (info.internal) continue
      const family = String(info.family)
      if (family === 'IPv4' || family === '4') ips.add(info.address)
    }
  }
  return [...ips]
}

export function certCoversIps(certPem: string, ips: string[]): boolean {
  try {
    const san = new X509Certificate(certPem).subjectAltName ?? ''
    return ips.every(ip => san.includes(ip))
  } catch {
    return false
  }
}

function defaultTlsDir(): string {
  return join(homedir(), '.eruda-ai', 'tls')
}

function generateSelfSigned(certPath: string, keyPath: string, ips: string[]): void {
  const san = ['DNS:localhost', ...ips.map(ip => `IP:${ip}`)].join(',')
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-sha256',
      '-days',
      '825',
      '-nodes',
      '-keyout',
      keyPath,
      '-out',
      certPath,
      '-subj',
      '/CN=eruda-ai-relay',
      '-addext',
      `subjectAltName=${san}`,
    ],
    { stdio: 'pipe' },
  )
}

export interface RelayTlsFiles {
  cert?: string
  key?: string
  enabled?: boolean
}

/** Load TLS material for wss. Returns null when disabled or openssl is unavailable. */
export function loadRelayTlsOptions(files: RelayTlsFiles = {}): TlsOptions | null {
  if (files.enabled === false) return null

  if (files.cert && files.key) {
    return {
      cert: readFileSync(files.cert),
      key: readFileSync(files.key),
    }
  }

  const dir = defaultTlsDir()
  mkdirSync(dir, { recursive: true })
  const certPath = join(dir, 'cert.pem')
  const keyPath = join(dir, 'key.pem')
  const ips = collectLanIpv4()

  const haveFiles = existsSync(certPath) && existsSync(keyPath)
  const stale = haveFiles && !certCoversIps(readFileSync(certPath, 'utf8'), ips)

  if (!haveFiles || stale) {
    try {
      generateSelfSigned(certPath, keyPath, ips)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.error('[eruda-ai] could not create self-signed TLS cert (need openssl):', msg)
      return null
    }
  }

  return {
    cert: readFileSync(certPath),
    key: readFileSync(keyPath),
  }
}
