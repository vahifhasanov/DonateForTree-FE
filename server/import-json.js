import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { isLegacySeed } from '../mock/migrations/remove-legacy-seed.js'
import { insertTree, insertUser, transaction } from './database.js'
import { hashLegacyPassword, isScryptHash } from './password.js'

export async function importJson(pool, path) {
  const source = await readFile(path)
  const digest = createHash('sha256').update(source).digest()
  let data
  try {
    data = JSON.parse(source.toString('utf8').replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('The migration source is not valid JSON.')
  }
  if (!Array.isArray(data?.users) || !Array.isArray(data.trees))
    throw new Error('Expected a JSON object with users and trees arrays.')
  const { users, trees } = data

  return transaction(pool, async (db) => {
    try {
      await db.execute('INSERT INTO json_imports (source_sha256) VALUES (?)', [
        digest,
      ])
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') return null
      throw error
    }
    for (const [index, user] of users.entries()) {
      const password =
        typeof user.password === 'string'
          ? await hashLegacyPassword(user.password)
          : { passwordHash: user.passwordHash, salt: user.salt }
      if (
        !isScryptHash(password) &&
        !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(password.passwordHash)
      )
        throw new Error(
          `Unsupported password format in user record ${index + 1}.`,
        )
      await insertUser(db, {
        ...user,
        email: user.email.trim().toLowerCase(),
        ...password,
      })
    }
    const retained = trees.filter((tree) => !isLegacySeed(tree))
    for (const tree of retained)
      await insertTree(db, tree, tree.requestKey ?? null)
    return { users: users.length, trees: retained.length }
  })
}
