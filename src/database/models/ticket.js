import db from "../db.js"
import { guildConfigModel } from "./guildConfig.js"

export const ticketModel = {
  // create a ticket; guildId is optional (defaults to 'global')
  create(guildId = "global", userId, userTag, type, description, channelId) {
    // Try per-guild counter first
    let counter = 0
    const guildCounter = guildConfigModel.get(guildId, "ticket_counter")
    if (guildCounter) {
      counter = Number.parseInt(guildCounter)
    } else {
      const counterStmt = db.prepare("SELECT value FROM config WHERE key = 'ticket_counter'")
      const globalCounter = counterStmt.get()
      counter = globalCounter ? Number.parseInt(globalCounter.value) : 0
    }

    const newCounter = counter + 1

    // Persist counter back to guild-specific config when possible
    guildConfigModel.set(guildId, "ticket_counter", newCounter.toString())

    const stmt = db.prepare(`
      INSERT INTO tickets (guild_id, ticket_number, user_id, user_tag, type, description, channel_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)

    stmt.run(guildId, newCounter, userId, userTag, type, description, channelId, Date.now())
    return newCounter
  },

  // Get the next ticket number for a guild without persisting it
  getNextNumber(guildId = "global") {
    const guildCounter = guildConfigModel.get(guildId, "ticket_counter")
    if (guildCounter) return Number.parseInt(guildCounter) + 1
    const counterStmt = db.prepare("SELECT value FROM config WHERE key = 'ticket_counter'")
    const globalCounter = counterStmt.get()
    const counter = globalCounter ? Number.parseInt(globalCounter.value) : 0
    return counter + 1
  },

  getByChannelId(guildId = "global", channelId) {
    const stmt = db.prepare("SELECT * FROM tickets WHERE guild_id = ? AND channel_id = ? AND status = ?")
    return stmt.get(guildId, channelId, "open")
  },

  close(guildId = "global", channelId) {
    const stmt = db.prepare(`
      UPDATE tickets SET status = 'closed', closed_at = ? 
      WHERE guild_id = ? AND channel_id = ? AND status = 'open'
    `)
    return stmt.run(Date.now(), guildId, channelId).changes
  },

  getByUserId(guildId = "global", userId) {
    const stmt = db.prepare("SELECT * FROM tickets WHERE guild_id = ? AND user_id = ? ORDER BY created_at DESC")
    return stmt.all(guildId, userId)
  },
}
