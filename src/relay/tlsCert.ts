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

/** Leaf signed by the mkcert development CA (not an openssl self-signed cert). */
export function certIssuedByMkcert(certPem: string): boolean {
  try {
    return new X509Certificate(certPem).issuer.includes('mkcert development CA')
  } catch {
    return false
  }
}

function defaultTlsDir(): string {
  return join(homedir(), '.eruda-ai', 'tls')
}

function hasMkcert(): boolean {
  try {
    execFileSync('mkcert', ['-CAROOT'], { stdio: 'pipe' })
    return true
  } catch {
    return false
  }
}

function generateWithMkcert(certPath: string, keyPath: string, ips: string[]): void {
  const names = [...new Set(['localhost', '::1', ...ips])]
  // Skip the Java trust store. A broken `keytool` (JAVA_HOME set) aborts mkcert
  // before it writes the leaf. System trust is `mkcert -install`, not this step.
  execFileSync(
    'mkcert',
    ['-cert-file', certPath, '-key-file', keyPath, ...names],
    {
      stdio: 'pipe',
      env: { ...process.env, TRUST_STORES: process.env.TRUST_STORES || 'system' },
    },
  )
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

/**
 * Load TLS material for wss.
 * Prefers a mkcert leaf in ~/.eruda-ai/tls (locally trusted after `mkcert -install`).
 * Falls back to an openssl self-signed cert when mkcert is not on PATH.
 * Returns null when disabled or no cert could be created.
 */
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
  const useMkcert = hasMkcert()

  const haveFiles = existsSync(certPath) && existsSync(keyPath)
  const pem = haveFiles ? readFileSync(certPath, 'utf8') : ''
  const staleIps = haveFiles && !certCoversIps(pem, ips)
  const replaceSelfSigned = haveFiles && useMkcert && !certIssuedByMkcert(pem)

  if (!haveFiles || staleIps || replaceSelfSigned) {
    try {
      if (useMkcert) generateWithMkcert(certPath, keyPath, ips)
      else generateSelfSigned(certPath, keyPath, ips)
    } catch (e) {
      if (!useMkcert) {
        const msg = e instanceof Error ? e.message : String(e)
        console.error('[eruda-ai] could not create self-signed TLS cert (need openssl):', msg)
        return null
      }
      const msg = e instanceof Error ? e.message : String(e)
      console.error('[eruda-ai] mkcert failed, falling back to openssl self-signed:', msg)
      try {
        generateSelfSigned(certPath, keyPath, ips)
      } catch (e2) {
        const msg2 = e2 instanceof Error ? e2.message : String(e2)
        console.error('[eruda-ai] could not create TLS cert:', msg2)
        return null
      }
    }
  }

  const finalPem = readFileSync(certPath, 'utf8')
  if (certIssuedByMkcert(finalPem)) {
    console.log(
      `[eruda-ai] wss cert: mkcert (${certPath}). One-time trust on this machine: mkcert -install`,
    )
  } else {
    console.log(
      `[eruda-ai] wss cert: self-signed (${certPath}). Install mkcert and re-run relay for a locally trusted CA.`,
    )
  }

  return {
    cert: finalPem,
    key: readFileSync(keyPath),
  }
}
