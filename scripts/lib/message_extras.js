/**
 * What Telegram says about a message beyond its words, for channel_messages.raw_json.
 * Counts are as they stood when the message arrived. No person is identified:
 * a forward keeps the channel it came from, never a user.
 */
const n = (value) => Number(value);
const iso = (seconds) => new Date(seconds * 1000).toISOString();

export function messageExtras(msg) {
  const out = {};
  if (msg.views) out.views = n(msg.views);
  if (msg.forwards) out.forwards = n(msg.forwards);
  if (msg.replies?.replies) out.replies = n(msg.replies.replies);
  if (msg.editDate) out.edited = iso(msg.editDate);
  const reactions = (msg.reactions?.results || []).map((r) => [r.reaction?.emoticon || 'custom', n(r.count)]);
  if (reactions.length) out.reactions = Object.fromEntries(reactions);
  if (msg.fwdFrom) {
    const channel = msg.fwdFrom.fromId?.channelId;
    out.forwarded = {
      ...(channel && { channel: String(channel) }),
      ...(msg.fwdFrom.channelPost && { post: n(msg.fwdFrom.channelPost) }),
      ...(msg.fwdFrom.date && { date: iso(msg.fwdFrom.date) }),
    };
  }

  const text = msg.message || msg.text || '';
  const links = [];
  const hashtags = [];
  for (const entity of msg.entities || []) {
    const words = text.slice(entity.offset, entity.offset + entity.length);
    if (entity.url) links.push(entity.url);
    else if (entity.className === 'MessageEntityUrl') links.push(words);
    else if (entity.className === 'MessageEntityHashtag') hashtags.push(words);
  }
  if (msg.media?.webpage?.url) links.push(msg.media.webpage.url);
  if (links.length) out.links = [...new Set(links)].slice(0, 20);
  if (hashtags.length) out.hashtags = [...new Set(hashtags)].slice(0, 30);

  const file = msg.media?.document;
  if (file) {
    const shape = (file.attributes || []).find((a) => a.w && a.h);
    out.file = {
      ...(file.mimeType && { mime: file.mimeType }),
      ...(file.size && { bytes: n(file.size) }),
      ...(shape && { width: shape.w, height: shape.h }),
      ...(shape?.duration && { seconds: n(shape.duration) }),
    };
  }
  const sizes = (msg.media?.photo?.sizes || []).filter((s) => s.w && s.h);
  if (sizes.length) {
    const largest = sizes.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
    out.photo = { width: largest.w, height: largest.h };
  }
  return Object.keys(out).length ? out : null;
}
