import { queueModel } from '../src/database/models/queue.js'

async function test() {
  try {
    // Join two test users
    queueModel.joinService('test-guild', 'graphic_design', 'user1', 'User#0001')
    queueModel.joinService('test-guild', 'graphic_design', 'user2', 'User#0002')

    const rows = queueModel.getAllService('graphic_design', 'test-guild')
    console.log('service queue rows:', rows)
  } catch (err) {
    console.error('test failed', err)
  }
}

test()
