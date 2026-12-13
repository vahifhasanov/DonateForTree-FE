import { createServer } from 'vite'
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
