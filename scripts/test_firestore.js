import 'dotenv/config';

import { firestore, readAll } from './lib/firestore-admin.js';

const db = firestore();

async function test() {
  const rows = await readAll(db.collection('companions'));
  console.log('Total documents in companions collection:', rows.length);
  if (rows.length > 0) {
    const sample = rows[0].data;
    console.log('Sample document keys:', Object.keys(sample));
    console.log('Sample document name:', sample.name);
    console.log('Sample document imageUrl:', sample.imageUrl || sample.image_url);
    console.log('Sample document allPhotoUrls:', sample.allPhotoUrls);
    console.log('Sample document photo_urls:', sample.photo_urls);
  }
  process.exit(0);
}

test().catch(console.error);
