// Backup file format: "NCB1" | salt(16) | iv(12) | authTag(16) | AES-256-GCM(gzip(json))
// Key = scrypt(password, salt). Wrong passwords or tampered files fail the auth check.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'

const MAGIC = Buffer.from('NCB1')

function deriveKey(password, salt) {
  return scryptSync(password, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
}

export function encryptBackup(plain, password) {
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', deriveKey(password, salt), iv)
  const body = Buffer.concat([cipher.update(gzipSync(plain, { level: 9 })), cipher.final()])
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body])
}

export function decryptBackup(file, password) {
  if (!file.subarray(0, 4).equals(MAGIC)) throw new Error('Not a nurse-case backup file')
  const salt = file.subarray(4, 20)
  const iv = file.subarray(20, 32)
  const tag = file.subarray(32, 48)
  const decipher = createDecipheriv('aes-256-gcm', deriveKey(password, salt), iv)
  decipher.setAuthTag(tag)
  try {
    return gunzipSync(Buffer.concat([decipher.update(file.subarray(48)), decipher.final()]))
  } catch {
    throw new Error('Wrong password or damaged file')
  }
}
