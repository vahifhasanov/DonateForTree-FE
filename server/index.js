// Local Express API for lab 7. No payment integration.
import express from 'express'
import bcrypt from 'bcryptjs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, randomUUID } from 'node:crypto'
import {
  createPool,
  ensureDemoUser,
  insertTree,
  insertUser,
  loadLocalEnv,
  transaction,
  treeColumns,
  treeFromRow,
  workingDatabase,
} from './database.js'
import { isScryptHash, verifyPassword } from './password.js'
import {
  PRICE_PER_TREE,
  REGIONS,
  plantingCoordinates,
  validateCredentials,
  validatePlanting,
} from '../src/utils/trees.js'

const publicUser = ({ id, name, email }) => ({ id, name, email })
const apiError = (status, message) =>
  Object.assign(new Error(message), { status })

export function createApi(db) {
  const sessions = new Map()

  async function currentUser(req) {
    const token = (/^Bearer ([a-f0-9]{64})$/.exec(
      req.headers.authorization || '',
    ) || [])[1]
    const session = sessions.get(token)
    if (!session || session.expires < Date.now()) {
      sessions.delete(token)
      throw apiError(401, 'Your session has expired. Please log in again.')
    }
    const [[user]] = await db.execute(
      'SELECT id, name, email FROM users WHERE id = ?',
      [session.userId],
    )
    if (!user) throw apiError(401, 'Please log in again.')
    return user
  }
  function startSession(user) {
    for (const [key, session] of sessions)
      if (session.expires < Date.now()) sessions.delete(key)
    const token = randomBytes(32).toString('hex')
    sessions.set(token, { userId: user.id, expires: Date.now() + 86400000 })
    return { user: publicUser(user), token }
  }
  const app = express()
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    const origin = req.headers.origin
    if (origin && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) {
      res.writeHead(403)
      res.end()
      return
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
    }
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, Idempotency-Key',
    )
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }
    next()
  })
  app.use(express.json({ limit: '16kb' }))
  const send = (res, data, status = 200) => res.status(status).json(data)
  async function requireAuth(req, res, next) {
    req.user = await currentUser(req)
    next()
  }
  function jsonObject(req, res, next) {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body))
      return next(apiError(400, 'Expected a JSON object.'))
    next()
  }
  app.get('/trees', async (req, res) => {
    const [trees] = await db.execute(
      `SELECT ${treeColumns} FROM trees ORDER BY sequence_id`,
    )
    return send(res, trees.map(treeFromRow))
  })
  app.get('/trees/:id', async (req, res) => {
    const [[tree]] = await db.execute(
      `SELECT ${treeColumns} FROM trees WHERE id = ?`,
      [req.params.id],
    )
    if (!tree) throw apiError(404, 'Tree not found.')
    return send(res, treeFromRow(tree))
  })
  app.get('/auth/me', requireAuth, (req, res) =>
    send(res, publicUser(req.user)),
  )
  app.get('/my-trees', requireAuth, async (req, res) => {
    const [trees] = await db.execute(
      `SELECT ${treeColumns} FROM trees WHERE user_id = ? ORDER BY sequence_id`,
      [req.user.id],
    )
    return send(res, trees.map(treeFromRow))
  })
  app.post(['/auth/register', '/auth/login'], jsonObject, async (req, res) => {
    const body = req.body
    const signup = req.path === '/auth/register'
    const error = validateCredentials(body ?? {}, signup)
    if (error) throw apiError(400, error)
    if (signup && bcrypt.truncates(body.password))
      throw apiError(400, 'Password must not exceed 72 UTF-8 bytes.')
    const email = body.email.trim().toLowerCase()
    let user
    if (signup) {
      user = {
        id: randomUUID(),
        name: body.name.trim(),
        email,
        passwordHash: await bcrypt.hash(body.password, 10),
      }
      try {
        await insertUser(db, user)
      } catch (error) {
        if (error.code === 'ER_DUP_ENTRY')
          throw apiError(409, 'This email is already registered.')
        throw error
      }
    } else {
      const [[account]] = await db.execute(
        'SELECT id, name, email, password_hash AS passwordHash, salt FROM users WHERE email = ?',
        [email],
      )
      user = account
      if (!(await verifyPassword(user, body.password)))
        throw apiError(401, 'Incorrect email or password.')
      if (isScryptHash(user) && !bcrypt.truncates(body.password)) {
        await db.execute(
          'UPDATE users SET password_hash = ?, salt = NULL WHERE id = ? AND password_hash = ? AND salt = ?',
          [
            await bcrypt.hash(body.password, 10),
            user.id,
            user.passwordHash,
            user.salt,
          ],
        )
      }
    }
    return send(res, startSession(user), signup ? 201 : 200)
  })
  app.post('/auth/logout', requireAuth, (req, res) => {
    sessions.delete(req.headers.authorization.slice(7))
    return send(res, { success: true })
  })
  app.post('/trees', requireAuth, jsonObject, async (req, res) => {
    const body = req.body
    const user = req.user
    const error = validatePlanting(body ?? {})
    if (error) throw apiError(400, error)
    const requestKey = req.headers['idempotency-key']
    if (
      typeof requestKey !== 'string' ||
      requestKey.length < 8 ||
      requestKey.length > 100
    )
      throw apiError(400, 'A valid planting request key is required.')
    const { quantity, species, region } = body
    const { tree, status } = await transaction(db, async (connection) => {
      // Use a consistent lock order and acquire both locks before the first snapshot read.
      const [[owner]] = await connection.execute(
        'SELECT id FROM users WHERE id = ? FOR UPDATE',
        [user.id],
      )
      if (!owner) throw apiError(401, 'Please log in again.')
      await connection.execute(
        'SELECT id FROM regions WHERE id = ? FOR UPDATE',
        [region],
      )
      const [[existing]] = await connection.execute(
        `SELECT ${treeColumns} FROM trees WHERE user_id = ? AND request_key = ?`,
        [user.id, requestKey],
      )
      if (existing) {
        if (
          existing.quantity !== quantity ||
          existing.species !== species ||
          existing.region !== region
        )
          throw apiError(
            409,
            'This request key was already used for different planting parameters.',
          )
        return { tree: treeFromRow(existing), status: 200 }
      }
      const [[{ count }]] = await connection.execute(
        'SELECT COUNT(*) AS count FROM trees WHERE region = ?',
        [region],
      )
      const place = REGIONS.find((item) => item.id === region)
      const tree = {
        id: randomUUID(),
        userId: user.id,
        quantity,
        species,
        region,
        location: place.location,
        coordinates: plantingCoordinates(region, count),
        total: quantity * PRICE_PER_TREE,
        plantedAt: new Date().toISOString().slice(0, 10),
      }
      await insertTree(connection, tree, requestKey)
      return { tree, status: 201 }
    })
    return send(res, tree, status)
  })
  app.use((req, res, next) => next(apiError(404, 'API endpoint not found.')))
  app.use((error, req, res, next) => {
    void next
    const status =
      error.status >= 400 && error.status < 600 ? error.status : 500
    res.status(status).json({
      message:
        status === 500
          ? 'The API could not save or read data.'
          : error.type === 'entity.parse.failed'
            ? 'Invalid JSON request.'
            : error.message,
    })
  })
  return createServer(app)
}

export async function startApi({ database, port }) {
  const pool = createPool(database)
  try {
    await ensureDemoUser(pool)
    const server = createApi(pool)
    await once(server.listen(port, '127.0.0.1'), 'listening')
    console.log(`Express API: http://127.0.0.1:${server.address().port}`)
    return async () => {
      try {
        await new Promise((done) => server.close(done))
      } finally {
        await pool.end()
      }
    }
  } catch (error) {
    await pool.end()
    throw error
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    loadLocalEnv()
    await startApi({
      database: workingDatabase(),
      port: Number(process.env.API_PORT || 3001),
    })
  } catch (error) {
    console.error(`Express startup failed: ${error.code || error.message}`)
    process.exitCode = 1
  }
}
