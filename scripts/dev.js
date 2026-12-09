import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { loadLocalEnv, workingDatabase } from '../server/database.js'
import { startApi } from '../server/index.js'

export async function startDev({ database, apiPort, frontendPort, apiUrl }) {
  const stopApi = await startApi({ database, port: apiPort })
  let frontend
  try {
    frontend = await createServer({
      server: { host: '127.0.0.1', port: frontendPort, strictPort: true },
      define: apiUrl
        ? { 'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl) }
        : {},
    })
    await frontend.listen()
    frontend.printUrls()
    return async () => {
      try {
        await frontend.close()
      } finally {
        await stopApi()
      }
    }
  } catch (error) {
    try {
      await frontend?.close()
    } finally {
      await stopApi()
    }
    throw error
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    loadLocalEnv()
    const stop = await startDev({
      database: workingDatabase(),
      apiPort: Number(process.env.API_PORT || 3001),
      frontendPort: 5174,
    })
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
  } catch (error) {
    console.error(`Development startup failed: ${error.code || error.message}`)
    process.exitCode = 1
  }
}
