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
        <div><dt>49</dt><dd>phone numbers behind the posts that give one</dd></div>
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

      <h2>Why a sensible person would do this</h2>
      <p>It would be easy to call this spam and blame the advertisers. Our reading is different. A group chat sorts by time, so whoever posted last is on top. A shop that posts once in the morning is buried by lunch. Posting again is the rational thing to do.</p>
      <p>If everyone does it, no shop ends up any higher. Each repost pushes another shop down, which gives that shop a reason to repost. It is like a market where the only way to be seen is to shout, so every stall shouts.</p>
      <p>Somebody pays for the shouting. It is either a worker&rsquo;s time or software running all day; these figures cannot say which. We think the reader pays too. A customer wants to know whether a shop is open, where it is and what it costs. The tenth copy of an advert answers none of these better than the first.</p>

      <h2>What a new shop may learn</h2>
      <p>This is a question of economy and also of education. We suspect that a person opening a shop learns marketing from the screen in front of them, and that screen is full of reposts. It does not show that one clear, correct entry, with hours and a map pin, can serve a customer better than a hundred copies.</p>

      <h2>Five changes, none of them expensive</h2>
      <ol>
        <li><strong>One advert per phone number per day.</strong> Group admins can set this rule. Edit the post instead of sending it again.</li>
        <li><strong>A pinned weekly list</strong> of who is open and where, so a quiet shop is not buried.</li>
        <li><strong>Hours, price and map pin in every advert.</strong> A shop can do this today at no cost.</li>
        <li><strong>One shop, one entry.</strong> Directories should count a business once however often it posts. This site does.</li>
        <li><strong>A licence number in every advert.</strong> The Health Establishment Act of 2016 (B.E. 2559) puts spa and massage businesses under licences from the Department of Health Service Support. The department has announced a lookup on LINE, called <span lang="th">เช็ค ชัวร์ ใช้</span>, that shows a business&rsquo;s licence number. A shop could print that number, and the list could also be published as open data.</li>
      </ol>

      <h2>What we cannot see</h2>
      <p>These figures do not show whether a repost brings a customer. They cover only the channels this site reads, and a shop may advertise elsewhere. They compare only the first 240 letters of the words, leaving out numbers, punctuation and emoji, so an advert that differs only in price or phone number counts as a repeat. A phone number is not always one shop; it may be an agent&rsquo;s. And the daily averages are rough: collection had gaps, including 9 to 11 December, and the daily count rose through the month.</p>
      <p>We will count again in a month. If nine in ten is still nine in ten, the channels are still rewarding whoever shouts most.</p>

      <p className="essay__how">How this was made: a program counted the figures from this site&rsquo;s archive of public Telegram posts. The text was drafted with AI. No shop or person is named.</p>
    </>
  );
}
