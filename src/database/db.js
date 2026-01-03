import Database from "better-sqlite3"
import config from "../config.js"

const db = new Database(config.databasePath)
db.pragma("journal_mode = WAL")

export function getDb() {
  return db
}

export default db
