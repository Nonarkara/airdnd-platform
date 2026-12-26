// Counted on 26 Dec 2026 from market.json (30 days, src/lib/market_stats.js).
// An essay is dated: these figures stay as they were on the day.
const POSTS = 5643; // advert posts with enough words to compare
const DIFFERENT = 569;

function Squares() {
  const columns = 47;
  const total = Math.round(POSTS / 10);
  const dark = Math.round(DIFFERENT / 10);
  return (
    <figure className="essay__fig">
      <svg viewBox={`0 0 ${columns * 10} ${Math.ceil(total / columns) * 10}`} role="img" aria-label="A grid of squares. About one in ten is dark.">
        {Array.from({ length: total }, (_, i) => (
          <rect key={`${i % columns}-${Math.floor(i / columns)}`} x={(i % columns) * 10} y={Math.floor(i / columns) * 10} width="8" height="8" className={i < dark ? 'is-new' : undefined} />
        ))}
      </svg>
      <figcaption>Each square is ten advert posts. Dark: the different adverts. Grey: the same words again.</figcaption>
      <dl>
        <div><dt>5,662</dt><dd>advert posts in 30 days</dd></div>
        <div><dt>569</dt><dd>different adverts among them</dd></div>
        <div><dt>70.4%</dt><dd>of posts with a phone number lead to ten numbers</dd></div>
        <div><dt>7 of 126</dt><dd>businesses wrote a price</dd></div>
      </dl>
    </figure>
  );
}

export default function NineInTen() {
  return (
    <>
      <p>Open one of the large Telegram groups where Thai massage shops advertise, and scroll. A shop says it is open. A few screens down it says so again, in the same words. Then again.</p>
      <p>We counted. In the 30 days to 26 December 2026, the channels this site reads carried 5,662 advert posts, about 180 a day. Of the 5,643 with enough words to compare, 89.9% repeated words already posted that month. Only 569 were different adverts. Each was said, on average, about ten times.</p>

      <Squares />

      <h2>A few voices, very loud</h2>
      <p>The posts that carry a phone number lead to just 49 numbers, and ten of those account for 70.4% of the posts. The busiest number appeared in 892 posts in the month, about 29 a day. The number in the middle of the list appeared 42 times, still more than once a day.</p>
      <p>Two group channels carry 98.2% of all the posts, and they echo each other: 79.4% of the different adverts appeared in more than one channel.</p>

      <h2>Why a sensible person does this</h2>
      <p>It would be easy to call this spam and blame the shops. That gets it backwards. A group chat sorts by time, so whoever posted last is on top. A shop that posts once in the morning is buried by lunch. Posting again is the rational thing to do.</p>
      <p>When everyone does the rational thing, nobody gains. Each repost pushes another shop down, which gives that shop a reason to repost. It is a market stall where the only way to be seen is to shout, so every stall shouts.</p>
      <p>Somebody pays for the shouting. It is either a worker&rsquo;s time or software running all day; these figures cannot say which. The reader pays too. What a customer wants to know is short: is it open, where is it, what does it cost. In this noise the last of those is mostly missing. Of 126 businesses whose adverts we compared, 7 wrote a price.</p>

      <h2>What a new shop learns</h2>
      <p>This is a small economy problem and also an education problem. A person opening a shop learns marketing from the screen in front of them, and the screen says one thing: post more. It does not say that one clear, correct entry, with hours and a map pin, serves a customer better than a hundred copies.</p>

      <h2>Five changes, none of them expensive</h2>
      <ol>
        <li><strong>One advert per phone number per day.</strong> Group admins can set this rule. Edit the post instead of sending it again.</li>
        <li><strong>A pinned weekly list</strong> of who is open and where, so a quiet shop is not buried.</li>
        <li><strong>Hours, price and map pin in every advert.</strong> A shop can do this today at no cost.</li>
        <li><strong>One shop, one entry.</strong> Directories should count a business once however often it posts. This site does.</li>
        <li><strong>A licence list anyone can check.</strong> The Health Establishment Act of 2016 (B.E. 2559) puts spa and massage businesses under licences from the Department of Health Service Support. A search on 27 December did not turn up a public online list. Published as open data, it would let a shop show its licence number and let a reader confirm it.</li>
      </ol>

      <h2>What we cannot see</h2>
      <p>These figures do not show whether a repost brings a customer. They cover only the channels this site reads, and a shop may advertise elsewhere. They count words, not pictures, and ignore numbers, so the same advert with a new price counts as a repeat.</p>
      <p>We will count again in a month. If nine in ten is still nine in ten, the channels are still rewarding whoever shouts most.</p>

      <p className="essay__how">How this was made: a program counted the figures from this site&rsquo;s archive of public Telegram posts. The text was drafted with AI. No shop or person is named.</p>
    </>
  );
}
