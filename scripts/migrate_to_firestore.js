import 'dotenv/config';

import { firestore } from './lib/firestore-admin.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const db = firestore();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function migrate() {
  const dataPath = path.join(__dirname, '../public/data.json');
  const data = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
  
  console.log(`Starting migration of ${data.length} records...`);
  
  let successCount = 0;
  for (const item of data) {
    try {
      const docId = String(item.id);
      await db.doc('companions/' + docId).set(item);
      successCount++;
      if (successCount % 10 === 0) console.log(`Migrated ${successCount}/${data.length}`);
    } catch (error) {
      console.error(`Failed to migrate record ${item.id}:`, error);
    }
  }
  
  console.log(`Migration complete. Successfully uploaded ${successCount}/${data.length} records.`);
  process.exit(0);
}

migrate();
