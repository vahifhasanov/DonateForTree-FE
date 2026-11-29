import {
  E2E_DATABASE,
  TEST_DATABASE,
  createPool,
  loadLocalEnv,
  setupDatabase,
  workingDatabase,
} from '../server/database.js'
import { importJson } from '../server/import-json.js'

async function main() {
  loadLocalEnv()
  const [command, argument, ...rest] = process.argv.slice(2)
  if (
    command === 'setup' &&
    !rest.length &&
    (!argument || argument === '--test')
  ) {
    const databases = argument
      ? [TEST_DATABASE, E2E_DATABASE]
      : [workingDatabase()]
    for (const database of databases) {
      await setupDatabase(database)
      console.log(`MySQL schema ready: ${database}`)
    }
    return
  }
  if (command !== 'import' || rest.length)
    throw new Error(
      'Use npm run db:setup [-- --test] or npm run db:migrate [-- path].',
    )
  const pool = createPool(workingDatabase())
  try {
    const result = await importJson(pool, argument || 'mock/db.local.json')
    console.log(
      result
        ? `Imported ${result.users} users and ${result.trees} plantings.`
        : 'This JSON source has already been imported.',
    )
  } finally {
    await pool.end()
  }
}

main().catch((error) => {
  console.error(`MySQL setup/import failed: ${error.code || error.message}`)
  process.exitCode = 1
})
