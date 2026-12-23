import { randomBytes, timingSafeEqual } from 'node:crypto'
import { argon2idAsync } from '@noble/hashes/argon2.js'

const PARAMS = { t: 2, m: 19456, p: 1, dkLen: 32 }

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const derived = await argon2idAsync(password, salt, PARAMS)
  const saltB64 = salt.toString('base64url')
  const hashB64 = Buffer.from(derived).toString('base64url')
  return `argon2id$v=19$m=${PARAMS.m},t=${PARAMS.t},p=${PARAMS.p}$${saltB64}$${hashB64}`
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    const [algo, version, paramsRaw, saltB64, hashB64] = passwordHash.split('$')
    if (algo !== 'argon2id' || version !== 'v=19' || !paramsRaw || !saltB64 || !hashB64) return false
    const params = Object.fromEntries(
      paramsRaw.split(',').map((pair) => {
        const [key, value] = pair.split('=')
        return [key, Number(value)]
      }),
    )
    if (!params.m || !params.t || !params.p) return false

    const expected = Buffer.from(hashB64, 'base64url')
    const actual = await argon2idAsync(password, Buffer.from(saltB64, 'base64url'), {
      t: params.t,
      m: params.m,
      p: params.p,
      dkLen: expected.length,
    })
    return expected.length === actual.length && timingSafeEqual(expected, Buffer.from(actual))
  } catch {
    return false
  }
}
