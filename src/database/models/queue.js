import { getDb } from "../db.js"

export const queueModel = {
  // Order queue: add a detailed queue entry for an order
  addOrder(guildId, userId, userTag, handlerId, handlerTag, buyerId, buyerTag, amount, item, mop, price, channelId, ticketChannelId) {
    const db = getDb()
    const useGuild = guildId || 'global'
    const position = this.getNextPosition(useGuild)
    const stmt = db.prepare(`
      INSERT INTO queue (guild_id, user_id, user_tag, handler_id, handler_tag, buyer_id, buyer_tag, amount, item, mop, price, channel_id, ticket_channel_id, position, joined_at, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'noted')
    `)
    const result = stmt.run(useGuild, userId, userTag, handlerId, handlerTag, buyerId, buyerTag, amount, item, mop, price, channelId, ticketChannelId, position, Date.now())
    return result.lastInsertRowid
  },

  // Backwards-compatible alias for scripts that call `add(...)` without guildId
  add(...args) {
    // If first arg looks like a guildId (length > 8) assume it's guildId, else prepend 'global'
    if (typeof args[0] === 'string' && args.length === 13) {
      return this.addOrder(...args)
    }
    // older callers used 12-arg signature (no guildId); call addOrder with global guild
    return this.addOrder('global', ...args)
  },

  // <CHANGE> Updated getById to retrieve queue entry
  getById(id) {
    const db = getDb()
    const stmt = db.prepare("SELECT * FROM queue WHERE id = ?")
    return stmt.get(id)
  },

  // <CHANGE> Updated getByTicketChannelId to find queue by ticket channel
  getByTicketChannelId(ticketChannelId) {
    const db = getDb()
    const stmt = db.prepare("SELECT * FROM queue WHERE ticket_channel_id = ?")
    return stmt.get(ticketChannelId)
  },

  // Service queue methods (per-guild, per-service)
  // Join a service queue (simple user queue)
  joinService(guildId, service, userId, userTag) {
    const db = getDb()
    const position = this.getNextPosition(guildId)
    const stmt = db.prepare(`
      INSERT INTO queue (guild_id, service, user_id, user_tag, position, joined_at, status)
      VALUES (?, ?, ?, ?, ?, ?, 'processing')
    `)
    const result = stmt.run(guildId || 'global', service, userId, userTag, position, Date.now())
    return result.lastInsertRowid
  },

  leaveService(guildId, service, userId) {
    const db = getDb()
    const stmt = db.prepare("DELETE FROM queue WHERE guild_id = ? AND service = ? AND user_id = ?")
    return stmt.run(guildId || 'global', service, userId).changes
  },

  getServicePosition(userId, service, guildId) {
    const db = getDb()
    const stmt = db.prepare("SELECT * FROM queue WHERE guild_id = ? AND service = ? AND user_id = ?")
    return stmt.get(guildId || 'global', service, userId)
  },

  getAllService(service, guildId, status = null) {
    const db = getDb()
    if (status) {
      const stmt = db.prepare("SELECT * FROM queue WHERE guild_id = ? AND service = ? AND status = ? ORDER BY position ASC")
      return stmt.all(guildId || 'global', service, status)
    }
    const stmt = db.prepare("SELECT * FROM queue WHERE guild_id = ? AND service = ? ORDER BY position ASC")
    return stmt.all(guildId || 'global', service)
  },

  // <CHANGE> Removed service parameter, using global queue
  remove(id) {
    const db = getDb()
    const stmt = db.prepare("DELETE FROM queue WHERE id = ?")
    return stmt.run(id).changes
  },

  // <CHANGE> Updated getAll to retrieve all queues with optional status filter
  getAll(status = null) {
    const db = getDb()
    let stmt
    // Support optional guildId as second parameter
    const guildId = arguments.length === 2 ? arguments[1] : 'global'
    if (status) {
      stmt = db.prepare("SELECT * FROM queue WHERE guild_id = ? AND status = ? ORDER BY position ASC")
      return stmt.all(guildId, status)
    } else {
      stmt = db.prepare("SELECT * FROM queue WHERE guild_id = ? ORDER BY position ASC")
      return stmt.all(guildId)
    }
  },

  // <CHANGE> Removed service parameter
  getNextPosition() {
    const db = getDb()
    const guildId = arguments.length === 1 ? arguments[0] : 'global'
    const stmt = db.prepare("SELECT MAX(position) as max FROM queue WHERE guild_id = ?")
    const result = stmt.get(guildId)
    return (result?.max || 0) + 1
  },

  // <CHANGE> Updated updatePositions to work globally
  updatePositions() {
    const db = getDb()
    const guildId = arguments.length === 1 ? arguments[0] : 'global'
    const queue = this.getAll(null, guildId)
    const updateStmt = db.prepare("UPDATE queue SET position = ? WHERE id = ?")

    const transaction = db.transaction(() => {
      queue.forEach((entry, index) => {
        updateStmt.run(index + 1, entry.id)
      })
    })

    transaction()
  },

  // <CHANGE> Updated updateStatus to change status by ID
  updateStatus(id, status) {
    const db = getDb()
    const stmt = db.prepare("UPDATE queue SET status = ? WHERE id = ?")
    return stmt.run(status, id).changes
  },

  // Update positions for a service queue within a guild
  updatePositionsService(guildId, service) {
    const db = getDb()
    const queue = this.getAllService(service, guildId)
    const updateStmt = db.prepare("UPDATE queue SET position = ? WHERE id = ?")
    const transaction = db.transaction(() => {
      queue.forEach((entry, index) => {
        updateStmt.run(index + 1, entry.id)
      })
    })
    transaction()
  },

  // Mark the first user in service queue as completed (remove or set status)
  completeService(guildId, service) {
    const db = getDb()
    const first = db.prepare("SELECT * FROM queue WHERE guild_id = ? AND service = ? ORDER BY position ASC LIMIT 1").get(guildId || 'global', service)
    if (!first) return 0
    const del = db.prepare("DELETE FROM queue WHERE id = ?").run(first.id)
    this.updatePositionsService(guildId, service)
    return del.changes
  },
}
