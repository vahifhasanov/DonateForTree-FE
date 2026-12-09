import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { cypressApi, cypressFrontendPort } from '../cypress/servers.js'
import { E2E_DATABASE, loadLocalEnv } from '../server/database.js'
import { startDev } from './dev.js'

async function main() {
  loadLocalEnv()
  const stop = await startDev({
    database: E2E_DATABASE,
    apiPort: Number(cypressApi.port),
    frontendPort: cypressFrontendPort,
    apiUrl: cypressApi.origin,
  })
  try {
    const cli = fileURLToPath(
      new URL('../node_modules/cypress/bin/cypress', import.meta.url),
    )
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !/^MYSQL_/i.test(name)),
    )
    const child = spawn(
      process.execPath,
      [cli, 'run', ...process.argv.slice(2)],
      {
        env,
        stdio: 'inherit',
      },
    )
    const cancel = () => child.kill()
    process.once('SIGINT', cancel)
    process.once('SIGTERM', cancel)
    try {
      const [code] = await once(child, 'exit')
      process.exitCode = code ?? 1
    } finally {
      process.off('SIGINT', cancel)
      process.off('SIGTERM', cancel)
    }
  } finally {
    await stop()
  }
}

main().catch((error) => {
  console.error(`Cypress startup failed: ${error.code || error.message}`)
  process.exitCode = 1
})
