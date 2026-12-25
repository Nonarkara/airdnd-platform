// Telegram message IDs are scoped to a chat. Use the source ID for both
// album grouping and photo joins so a post cannot borrow another chat's media.
// The name comes first: the intake files a message under the channel's token and
// its photos under the channel's number, so channel_id never matches between them.
export function telegramPostKey(row) {
  const channel = String(row.channel_name || row.channel_id || '').trim();
  if (!channel) return null;
  if (row.grouped_id) return JSON.stringify([channel, 'album', String(row.grouped_id)]);
  if (row.telegram_message_id) return JSON.stringify([channel, 'message', String(row.telegram_message_id)]);
  return null;
}
