// The database is closed to client keys, so this script authenticates as a
// service account — an identity with a role, not a string the whole world can
// read. The credential file is named by FIREBASE_ADMIN_CREDENTIALS and lives
// outside the repository; without it the script fails loudly rather than
// quietly measuring nothing.
import 'dotenv/config';

import { firestore, readAll } from './lib/firestore-admin.js';

import fs from 'fs';
import path from 'path';

const db = firestore();

const publicDir = path.join(process.cwd(), 'public');
const imagesDir = path.join(publicDir, 'images');

if (!fs.existsSync(imagesDir)) fs.mkdirSync(imagesDir, { recursive: true });

function processUrl(url) {
  if (!url || typeof url !== 'string') return url;
  if (!url.startsWith('/photos/')) return url; // Leave others alone
  
  const srcPath = path.join(publicDir, url.replace(/^\/+/, ''));
  const filename = path.basename(url);
  const destPath = path.join(imagesDir, filename);
  const newUrl = `/images/${filename}`;
  
  if (fs.existsSync(srcPath)) {
    if (!fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
    return newUrl;
  }
  return url; // Keep original if source not found
}

async function run() {
  const documents = await readAll(db.collection('companions'));
  let updatedCount = 0;
  
  for (const document of documents) {
    const data = document.data;
    let changed = false;
    const updates = {};
    
    if (data.imageUrl && data.imageUrl.startsWith('/photos/')) {
      const newUrl = processUrl(data.imageUrl);
      if (newUrl !== data.imageUrl) {
        updates.imageUrl = newUrl;
        changed = true;
      }
    }
    
    if (Array.isArray(data.allPhotoUrls)) {
      const newAllPhotoUrls = data.allPhotoUrls.map(url => {
        const newUrl = processUrl(url);
        if (newUrl !== url) changed = true;
        return newUrl;
      });
      if (changed) {
        updates.allPhotoUrls = newAllPhotoUrls;
      }
    }
    
    if (changed) {
      await db.doc('companions/' + document.id).update(updates);
      updatedCount++;
    }
  }
  
  console.log(`Synced active photos to /images/. Updated ${updatedCount} Firestore documents.`);
  process.exit(0);
}

run().catch(console.error);
