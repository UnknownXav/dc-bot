export const createTables = (db) => {
  // Queue table
  db.exec(`
    CREATE TABLE IF NOT EXISTS queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL DEFAULT 'global',
      service TEXT,
      user_id TEXT NOT NULL,
      user_tag TEXT NOT NULL,
      handler_id TEXT,
      handler_tag TEXT,
      buyer_id TEXT,
      buyer_tag TEXT,
      amount TEXT,
      item TEXT,
      mop TEXT,
      price TEXT,
      channel_id TEXT,
      ticket_channel_id TEXT,
      position INTEGER NOT NULL,
      joined_at INTEGER NOT NULL,
      status TEXT DEFAULT 'processing'
    )
  `)

  // Tickets table
  db.exec(`
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL DEFAULT 'global',
      ticket_number INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      user_tag TEXT NOT NULL,
      type TEXT NOT NULL,
      description TEXT,
      channel_id TEXT UNIQUE,
      status TEXT DEFAULT 'open',
      created_at INTEGER NOT NULL,
      closed_at INTEGER
    )
  `)

  // Verified users table
  db.exec(`
    CREATE TABLE IF NOT EXISTS verified_users (
      user_id TEXT PRIMARY KEY,
      user_tag TEXT NOT NULL,
      verified_at INTEGER NOT NULL,
      verification_method TEXT DEFAULT 'captcha'
    )
  `)

  // Vouches table
  db.exec(`
    CREATE TABLE IF NOT EXISTS vouches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voucher_id TEXT NOT NULL,
      voucher_tag TEXT NOT NULL,
      target_id TEXT NOT NULL,
      target_tag TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )
  `)

  // Warnings table
  db.exec(`
    CREATE TABLE IF NOT EXISTS warnings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      user_tag TEXT NOT NULL,
      moderator_id TEXT NOT NULL,
      moderator_tag TEXT NOT NULL,
      reason TEXT,
      created_at INTEGER NOT NULL
    )
  `)

  // Config table for sticky messages and welcome config
  db.exec(`
    CREATE TABLE IF NOT EXISTS config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `)

  // Order states table for tracking conversational ticket flow
  db.exec(`
    CREATE TABLE IF NOT EXISTS order_states (
      guild_id TEXT NOT NULL DEFAULT 'global',
      ticket_channel_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      state TEXT NOT NULL,
      data TEXT DEFAULT '{}',
      updated_at INTEGER NOT NULL
    )
  `)

  // Ticket counter
  db.exec(`
    INSERT OR IGNORE INTO config (key, value) VALUES ('ticket_counter', '0')
  `)

  // Per-guild configuration table (ticket categories, log channels, counters, etc.)
  db.exec(`
    CREATE TABLE IF NOT EXISTS guild_configs (
      guild_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (guild_id, key)
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS payment_methods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      method_name TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      account_number TEXT,
      account_name TEXT,
      qr_code_url TEXT,
      instructions TEXT,
      enabled INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)

  console.log("Database tables created successfully")
}
