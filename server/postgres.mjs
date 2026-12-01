import { seedCatalog } from "./catalog.mjs"
import pg from "pg"
import { AsyncLocalStorage } from "node:async_hooks"
import { readFileSync } from "node:fs"

// Existing queries use SQLite-style placeholders. Ignore question marks inside
// SQL string literals and identifiers when converting to PostgreSQL parameters.
export function postgresSql(sql) {
  let index = 0
  return sql.replace(/'(?:''|[^'])*'|"(?:""|[^"])*"|\?/g, (token) =>
    token === "?" ? `$${++index}` : token,
  )
}

export async function openPostgres(connectionString, options = {}) {
  if (!/^postgres(?:ql)?:\/\//.test(connectionString))
    throw Error("DATABASE_URL must be a PostgreSQL connection URL")
  const {bootstrap = process.env.APP_ENV !== "production", ...poolOptions} = options
  if(process.env.APP_ENV === "production" && bootstrap)throw Error("Production runtime bootstrap is forbidden")
  const types = new pg.TypeOverrides()
  types.setTypeParser(20, (value) => {
    const number = Number(value)
    if (!Number.isSafeInteger(number))
      throw Error("Database integer exceeds safe range")
    return number
  })
  const pool = new pg.Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    types,
    ...poolOptions,
  })
  pool.on("error", () => console.error("PostgreSQL connection interrupted"))
  const context = new AsyncLocalStorage()
  const query = (sql, args) =>
    (context.getStore() || pool).query(postgresSql(sql), args)
  const db = {
    dialect: "postgres",
    prepare(sql) {
      return {
        get: async (...args) => (await query(sql, args)).rows[0],
        all: async (...args) => (await query(sql, args)).rows,
        run: async (...args) => ({
          changes: (await query(sql, args)).rowCount,
        }),
      }
    },
    exec: (sql) => query(sql),
    close: () => pool.end(),
    async transaction(work) {
      if (context.getStore()) return work()
      const client = await pool.connect()
      try {
        await client.query("BEGIN")
        // Serialize workflow writes across processes to preserve quota checks,
        // invoice deduplication, and idempotent QR renewal under concurrency.
        await client.query("SELECT pg_advisory_xact_lock(74639201)")
        const result = await context.run(client, work)
        await client.query("COMMIT")
        return result
      } catch (error) {
        await client.query("ROLLBACK")
        throw error
      } finally {
        client.release()
      }
    },
  }
  // Non-secret, immutable connection metadata for operator target guards.
  const parameters=new pg.Client(pool.options).connectionParameters
  Object.defineProperty(db,"connectionIdentity",{value:Object.freeze({host:parameters.host,database:parameters.database,role:parameters.user}),enumerable:false,writable:false})
  if(!bootstrap)return db
  try {
    await db.transaction(async () => {
      await db.exec(
        readFileSync(new URL("./postgres-schema.sql", import.meta.url), "utf8"),
      )
      await db.exec(
        readFileSync(new URL("./business-schema.sql", import.meta.url), "utf8"),
      )
      await db.exec("ALTER TABLE leads ADD COLUMN IF NOT EXISTS subject TEXT NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS message TEXT NOT NULL DEFAULT ''")
      await db.exec("ALTER TABLE login_otps ADD COLUMN IF NOT EXISTS account_type TEXT NOT NULL DEFAULT 'user' CHECK(account_type IN ('user','merchant')); ALTER TABLE login_otps ADD COLUMN IF NOT EXISTS binding_user_id TEXT REFERENCES users(id); ALTER TABLE login_otps ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'login' CHECK(purpose IN ('login','register','link_identity'))")
      await db
        .prepare("UPDATE users SET created=? WHERE created=''")
        .run(new Date().toISOString())
    })
    await db.exec(
      "INSERT INTO leads(id,user_id,type,name,email,source,created,updated) SELECT id,id,UPPER(role),name,email,'REGISTRATION',created,created FROM users WHERE role IN ('user','merchant') ON CONFLICT(user_id) DO NOTHING",
    )
    await seedCatalog(db)
    return db
  } catch (error) {
    await pool.end()
    throw error
  }
}
