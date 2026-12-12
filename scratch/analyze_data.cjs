// The Supabase SECRET key bypasses the row-level security of the public API:
// it is the service-role credential for the whole project. It is read from
// the environment — it used to be written into this file, which meant it was
// in every clone of a repository that is now public — and the script refuses
// to run without it rather than quietly reading nothing.
require('dotenv').config();


const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://fehdtfncbutesgadjsxp.supabase.co';
const supabaseKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseKey) {
  console.error(
    'No Supabase secret key. Set SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY)\n'
      + 'in the environment or in .env — the script will not run without it.'
  );
  process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

async function analyzeData() {
  const { data, error } = await supabase
    .from('companions')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Supabase error:', error);
    return;
  }

  console.log(`Total listings: ${data.length}`);
  if (data.length > 0) {
    console.log(`Latest listing created at: ${data[0].created_at}`);
  }

  // 1. Cheapest time of day
  // Analysis logic: parse 'hours' field or 'created_at' if it's our only proxy.
  // Actually, many massage place messages have hours. Let's look at mentions of "Promotion" or price variations.
  
  // 2. Concentration areas
  const cityCounts = {};
  data.forEach(item => {
    const city = item.city || 'Bangkok';
    cityCounts[city] = (cityCounts[city] || 0) + 1;
  });
  console.log('City concentrations:', cityCounts);

  // 3. Unique nicknames
  const nicknames = data.map(item => item.name).filter(Boolean);
  const uniqueNicknames = [...new Set(nicknames)].slice(0, 20);
  console.log('Sample Nicknames:', uniqueNicknames);

  // 4. Cheapest Avg Price
  const prices = data.map(item => {
    const price = parseFloat(item.priceLabel?.replace(/[^\d.]/g, ''));
    return isFinite(price) ? price : null;
  }).filter(p => p !== null);
  
  if (prices.length > 0) {
    const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
    console.log(`Average listed price: ${avgPrice.toFixed(2)} THB`);
  }
}

analyzeData();
