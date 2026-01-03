import db from "../db.js"

export const guildConfigModel = {
  get(guildId, key) {
    const stmt = db.prepare("SELECT value FROM guild_configs WHERE guild_id = ? AND key = ?")
    const result = stmt.get(guildId, key)
    return result?.value
  },

  set(guildId, key, value) {
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO guild_configs (guild_id, key, value) VALUES (?, ?, ?)
    `)
    return stmt.run(guildId, key, value)
  },

  delete(guildId, key) {
    const stmt = db.prepare("DELETE FROM guild_configs WHERE guild_id = ? AND key = ?")
    return stmt.run(guildId, key).changes
  },
}
