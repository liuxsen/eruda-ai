/** TLS handshake records start with content-type 0x16 (Handshake). HTTP starts with ASCII. */
export function isTlsClientHello(first: Buffer): boolean {
  return first.length > 0 && first[0] === 0x16
}
