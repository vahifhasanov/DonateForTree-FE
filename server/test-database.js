import { TEST_DATABASE, createPool, loadLocalEnv } from './database.js'

export async function openTestDatabase() {
  loadLocalEnv()
  const pool = createPool(TEST_DATABASE)
  try {
    const lock = await pool.getConnection()
    const [[{ acquired }]] = await lock.execute(
      'SELECT GET_LOCK(?, 30) AS acquired',
      [TEST_DATABASE],
    )
    if (acquired !== 1) throw new Error('Could not lock the Vitest database.')
    return {
      pool,
      async reset() {
        await lock.execute('DELETE FROM trees')
        await lock.execute('DELETE FROM users')
        await lock.execute('DELETE FROM json_imports')
      },
      async close() {
        try {
          await lock.execute('SELECT RELEASE_LOCK(?)', [TEST_DATABASE])
        } finally {
          lock.release()
          await pool.end()
        }
      },
    }
  } catch (error) {
    await pool.end()
    throw error
  }
}
