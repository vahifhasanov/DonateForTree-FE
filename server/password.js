import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import bcrypt from 'bcryptjs'

const deriveKey = promisify(scrypt)

export async function hashLegacyPassword(password) {
  if (!bcrypt.truncates(password))
    return { passwordHash: await bcrypt.hash(password, 10) }
  const salt = randomBytes(16).toString('hex')
  const key = await deriveKey(password, salt, 64)
  return { salt, passwordHash: key.toString('hex') }
}

export function isScryptHash({ salt, passwordHash }) {
  return Boolean(salt && /^[a-f0-9]{128}$/.test(passwordHash))
}

export async function verifyPassword(user, password) {
  if (!user) return false
  if (isScryptHash(user))
    return timingSafeEqual(
      await deriveKey(password, user.salt, 64),
      Buffer.from(user.passwordHash, 'hex'),
    )
  return (
    !bcrypt.truncates(password) && bcrypt.compare(password, user.passwordHash)
  )
}
