import test from 'node:test';
import assert from 'node:assert/strict';
import { queueChatDelivery } from '../../shared/chatDelivery.ts';
test('rapid messages retain send order while another conversation remains independent', async () => {
  const seen = []; let release;
  const first = queueChatDelivery('a', () => new Promise(resolve => { release = () => { seen.push('first'); resolve(); }; }));
  const second = queueChatDelivery('a', async () => { seen.push('second'); });
  await queueChatDelivery('b', async () => { seen.push('other'); });
  assert.deepEqual(seen, ['other']); release(); await Promise.all([first, second]);
  assert.deepEqual(seen, ['other','first','second']);
});
test('a rejected message does not prevent the next message or leak queue capacity', async () => {
  const first = queueChatDelivery('retry', async () => { throw new Error('not delivered'); });
  const second = queueChatDelivery('retry', async () => 'allowed');
  await assert.rejects(first); assert.equal(await second, 'allowed');
  assert.equal(await queueChatDelivery('retry', async () => 'later'), 'later');
});
