import {
  E2E_DATABASE,
  TEST_DATABASE,
  loadLocalEnv,
  setupDatabase,
  workingDatabase,
} from './database.js'

async function main() {
  loadLocalEnv()
  const [argument, ...rest] = process.argv.slice(2)
  if (rest.length || (argument && argument !== '--test'))
    throw new Error('Use npm --prefix server run db:setup [-- --test].')

  const databases = argument
    ? [TEST_DATABASE, E2E_DATABASE]
    : [workingDatabase()]
  for (const database of databases) {
    await setupDatabase(database)
    console.log(`MySQL schema ready: ${database}`)
  }
}

main().catch((error) => {
  console.error(`MySQL setup failed: ${error.code || error.message}`)
  process.exitCode = 1
})
