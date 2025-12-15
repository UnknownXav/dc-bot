import db from "../db.js"

export const queueModel = {
  add(userId, userTag, service) {
    const position = this.getNextPosition(service)
    const stmt = db.prepare(`
      INSERT INTO queue (user_id, user_tag, service, position, joined_at)
      VALUES (?, ?, ?, ?, ?)
    `)
    const result = stmt.run(userId, userTag, service, position, Date.now())
    return result.lastInsertRowid
  },

  remove(userId, service) {
    const stmt = db.prepare("DELETE FROM queue WHERE user_id = ? AND service = ? AND status = ?")
    return stmt.run(userId, service, "waiting").changes
  },

  getPosition(userId, service) {
    const stmt = db.prepare(`
      SELECT position FROM queue 
      WHERE user_id = ? AND service = ? AND status = 'waiting'
    `)
    return stmt.get(userId, service)
  },

  getAll(service, status = "waiting") {
    const stmt = db.prepare(`
      SELECT * FROM queue 
      WHERE service = ? AND status = ?
      ORDER BY position ASC
    `)
    return stmt.all(service, status)
  },

  getNextPosition(service) {
    const stmt = db.prepare(`
      SELECT MAX(position) as max FROM queue 
      WHERE service = ? AND status = 'waiting'
    `)
    const result = stmt.get(service)
    return (result?.max || 0) + 1
  },

  updatePositions(service) {
    const queue = this.getAll(service)
    const updateStmt = db.prepare("UPDATE queue SET position = ? WHERE id = ?")

    const transaction = db.transaction(() => {
      queue.forEach((entry, index) => {
        updateStmt.run(index + 1, entry.id)
      })
    })

    transaction()
  },

  complete(userId, service) {
    const stmt = db.prepare(`
      UPDATE queue SET status = 'completed' 
      WHERE user_id = ? AND service = ? AND status = 'waiting'
    `)
    return stmt.run(userId, service).changes
  },
}
