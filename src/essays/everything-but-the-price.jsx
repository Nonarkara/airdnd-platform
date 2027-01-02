// Counted on 2 Jan 2027 from market.json (30 days, src/lib/market_stats.js).
// An essay is dated: these figures stay as they were on the day.
const BUSINESSES = 126;
const PRICED = 7;

function Squares() {
  const columns = 14;
  return (
    <figure className="essay__fig">
      <svg viewBox={`0 0 ${columns * 10} ${(BUSINESSES / columns) * 10}`} role="img" aria-label="126 squares. Seven are dark.">
        {Array.from({ length: BUSINESSES }, (_, i) => (
          <rect key={`${i % columns}-${Math.floor(i / columns)}`} x={(i % columns) * 10} y={Math.floor(i / columns) * 10} width="8" height="8" className={i < PRICED ? 'is-new' : undefined} />
        ))}
      </svg>
      <figcaption>Each square is one directory shop or one other advertising number. Dark: a price was found in words. Counted 2 January 2027.</figcaption>
      <dl>
        <div><dt>7</dt><dd>of 126 businesses had a price in words</dd></div>
        <div><dt>113</dt><dd>of the 114 shops in our directory give a phone number</dd></div>
        <div><dt>94</dt><dd>of those 114 give a map link</dd></div>
        <div><dt>86</dt><dd>of those 114 state opening hours</dd></div>
      </dl>
    </figure>
  );
}

export default function EverythingButThePrice() {
  return (
    <>
      <p>A massage advert in the Telegram groups this site reads can tell you a lot: a name, a phone number, often a map link and the hours. Read to the end and one thing is usually missing. It does not say, in words, what a massage costs.</p>
      <p>A program counted. It read each shop&rsquo;s entry in our directory, which may be older than a month, and the adverts from the 30 days to 2 January 2027 that carry a phone number. It looked for a figure marked as money. It found one for 7 of 126 businesses: the 114 shops in the directory and 12 other advertising numbers. A discount, such as half off or a voucher, did not count as a price.</p>

      <Squares />

      <h2>Sometimes it is inside a picture</h2>
      <p>Some shops do publish a price list, as part of an image. A program picked 20 shops at random from the 106 in the directory that have photos on this site, and an AI looked through up to eight photos of each. Two had a price list in one of them. A search box cannot find that. Nobody can sort shops by it. A screen reader may not be able to read it unless someone types it out.</p>

      <h2>Who pays for the silence</h2>
      <p>This part is our opinion. A missing price moves work onto the customer, who has to message, wait and ask before knowing whether the visit is affordable. Some people will not ask: someone who is shy, someone counting their money, a visitor who cannot write Thai. It moves work onto the shop too, which answers the same question again and again. And a shop with a fair rate gets no credit for it, because nobody can see it beside the others.</p>

      <h2>Why a shop might leave it out</h2>
      <p>The figures do not say why. Our guesses: promotions change and an old picture keeps travelling; a written price invites bargaining; a neighbour can undercut it; a chat gives the shop a chance to offer a longer session.</p>
      <p>Each reason makes sense for one shop. Together they would make a market where the buyer cannot compare. We suspect this is a gap in education too. A person can learn percentages at school and never be shown how to write a price list that a stranger understands.</p>

      <h2>Five things that would help</h2>
      <ol>
        <li><strong>One line in every advert:</strong> the service, the minutes, the baht. For example, <span lang="th">นวดไทย 60 นาที … บาท</span>.</li>
        <li><strong>If the price is in a picture, type it in the caption too.</strong></li>
        <li><strong>Group admins can pin that line</strong> as the format and ask every new advert to follow it.</li>
        <li><strong>Customers can ask for three things at once:</strong> the price, the minutes and what is included. Then give the visit to the shop that says.</li>
        <li><strong>A plain guide from the trade regulator.</strong> News reports from 2020 say a notice under the Price of Goods and Services Act (Central Committee notice 70) requires those who sell goods or services online to show the price, not ask people to message for it. We have not checked whether it is still in force or whether a massage advert in a chat group counts. A one page answer would help small shops.</li>
      </ol>
      <p>This site does not guess prices. Where we have no price for a shop, its page says so and suggests checking the photos or asking.</p>

      <h2>What we cannot see</h2>
      <p>These figures cover only the channels this site reads. Adverts with no phone number were not searched. The program counts a number only when it is marked as money, for instance with a baht sign or the word <span lang="th">บาท</span>, so a bare number beside a service name is missed. A shop may send its price list by LINE or hang it on the wall, and we would not know. Twenty shops is a small sample: take it to mean that some shops put prices in pictures, not that one in ten does.</p>
      <p>We will count again.</p>

      <p className="essay__how">How this was made: a program counted the figures from this site&rsquo;s archive of public Telegram posts. The photo check and the text were done with AI. No shop or person is named.</p>
    </>
  );
}
