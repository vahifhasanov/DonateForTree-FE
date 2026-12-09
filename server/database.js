import mysql from 'mysql2/promise'
import { readFile } from 'node:fs/promises'
import { loadEnvFile } from 'node:process'
import bcrypt from 'bcryptjs'

export const TEST_DATABASE = 'donatefortree_test'
export const E2E_DATABASE = 'donatefortree_e2e'
export const BCRYPT_ROUNDS = 10

export function loadLocalEnv() {
  try {
    loadEnvFile(new URL('../.env.local', import.meta.url))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

export function workingDatabase() {
  const name = process.env.MYSQL_DATABASE || 'donatefortree'
  if (!/^[A-Za-z0-9_]{1,64}$/.test(name))
    throw new Error('MYSQL_DATABASE must be a valid MySQL database name.')
  if ([TEST_DATABASE, E2E_DATABASE].includes(name.toLowerCase()))
    throw new Error('MYSQL_DATABASE must identify the working database.')
  return name
}

function credentials() {
  const user = process.env.MYSQL_USER
  if (!user) throw new Error('Set MYSQL_USER and MYSQL_PASSWORD in .env.local.')
  return {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user,
    password: process.env.MYSQL_PASSWORD ?? '',
    connectTimeout: 5000,
  }
}

export function createPool(database) {
  return mysql.createPool({
    ...credentials(),
    database,
    dateStrings: true,
    charset: 'utf8mb4',
    connectionLimit: 10,
  })
}

export async function setupDatabase(database) {
  const schema = await readFile(
    new URL('./schema.sql', import.meta.url),
    'utf8',
  )
  const connection = await mysql.createConnection({
    ...credentials(),
    multipleStatements: true,
  })
  try {
    await connection.query('CREATE DATABASE IF NOT EXISTS ??', [database])
    await connection.query('USE ??', [database])
    await connection.query(schema)
  } finally {
    await connection.end()
  }
}

export async function transaction(pool, run) {
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const result = await run(connection)
    await connection.commit()
    return result
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export function insertUser(db, { id, name, email, passwordHash }) {
  return db.execute(
    'INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)',
    [id, name, email, passwordHash],
  )
}

export async function ensureDemoUser(db) {
  const [users] = await db.execute(
    'SELECT id FROM users WHERE id = ? OR email = ?',
    ['demo', 'demo@example.com'],
  )
  if (users.length) return
  try {
    await insertUser(db, {
      id: 'demo',
      name: 'Demo Gardener',
      email: 'demo@example.com',
      passwordHash: await bcrypt.hash('DemoTree2026!', BCRYPT_ROUNDS),
    })
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error
  }
}

export const treeColumns =
  'id, user_id AS userId, quantity, species, region, location, latitude, longitude, total, planted_at AS plantedAt'

export function treeFromRow({ latitude, longitude, ...tree }) {
  return { ...tree, coordinates: [latitude, longitude] }
}

export function insertTree(db, tree, requestKey) {
  return db.execute(
    `INSERT INTO trees
      (id, user_id, quantity, species, region, location, latitude, longitude, total, planted_at, request_key)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      tree.id,
      tree.userId,
      tree.quantity,
      tree.species,
      tree.region,
      tree.location,
      ...tree.coordinates,
      tree.total,
      tree.plantedAt,
      requestKey,
    ],
  )
}
