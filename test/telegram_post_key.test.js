import assert from 'node:assert/strict';
import test from 'node:test';
import { telegramPostKey } from '../scripts/lib/telegram_post_key.js';

test('a feed message and its photos share only their own channel and album', () => {
  const post = { channel_id: 'channel-a', telegram_message_id: 17 };
  assert.equal(telegramPostKey(post), telegramPostKey({ ...post, telegram_message_id: '17' }));
  assert.notEqual(telegramPostKey(post), telegramPostKey({ ...post, channel_id: 'channel-b' }));
  assert.equal(telegramPostKey({ ...post, channel_id: null }), null);

  const album = { ...post, grouped_id: '17' };
  assert.equal(telegramPostKey(album), telegramPostKey({ ...album, telegram_message_id: 18 }));
  assert.notEqual(telegramPostKey(album), telegramPostKey(post));
  assert.notEqual(telegramPostKey(album), telegramPostKey({ ...album, channel_id: 'channel-b' }));
});

test('a message filed under a name joins photos filed under the channel number', () => {
  const message = { channel_id: '@shop', channel_name: '@shop', telegram_message_id: 17 };
  const photo = { channel_id: '1849020711', channel_name: '@shop', telegram_message_id: '17' };
  assert.equal(telegramPostKey(message), telegramPostKey(photo));
  assert.notEqual(telegramPostKey(message), telegramPostKey({ ...photo, channel_name: '@other' }));
});
