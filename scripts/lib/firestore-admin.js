// The Firestore credential for scripts.
//
// The database is closed to clients: the rules deny reading and writing to a
// client key, because that key is in a public repository's history, and a key
// the whole world can read is not a credential that may read a directory of
// twelve thousand phone numbers. A script therefore authenticates as a
// service account — an identity with a role, not a string — and a service
// account obeys no rules.
//
// The credential is a file on this machine, named by the environment:
//
//   FIREBASE_ADMIN_CREDENTIALS=/path/to/firebase-admin.json
//
// It is never committed. Without it this fails loudly: a script that quietly
// read nothing is a script that measures nothing.
import fs from 'fs';

import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'sub-i-platform-v3';

export function firestore() {
  const credentialPath = process.env.FIREBASE_ADMIN_CREDENTIALS;
  if (!credentialPath) {
    throw new Error(
      'No Firestore credential.\n'
        + '  Set FIREBASE_ADMIN_CREDENTIALS to the path of a service account JSON file.\n'
        + '  The database is closed to client keys, so a script without one cannot read it —\n'
        + '  and a script that cannot read must say so rather than report nothing.',
    );
  }

  let credential;
  try {
    credential = cert(JSON.parse(fs.readFileSync(credentialPath, 'utf8')));
  } catch (error) {
    throw new Error(`Cannot read the Firestore credential at ${credentialPath}: ${error.message}`, { cause: error });
  }

  const app = getApps()[0] || initializeApp({ credential, projectId: PROJECT_ID });
  return getFirestore(app);
}

// Read a whole collection, one page at a time, at a rate the quota allows.
//
// The collection holds 14,473 documents and a full pass costs 14,473 reads.
// That is a large share of what this project may read in a day, and the API
// answers RESOURCE_EXHAUSTED — an error that reads like a broken credential
// and is not one — once the budget is spent. Measured: a full pass succeeded
// twice, and after a few more passes even a single-document read came back
// refused. The budget resets; it does not grow.
//
// So: page at 500 documents, space the pages so they cannot spend one
// window's worth of reads at once, and wait for the quota if it still says
// no. Above all, read the directory once and serve the snapshot — do not
// re-read it because a script was run twice.
const PAGE_SIZE = 500;
const READS_PER_SECOND = 150;
const RETRIES = 5;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getPage(query) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await query.get();
    } catch (error) {
      const exhausted = error.code === 8 || /RESOURCE_EXHAUSTED/i.test(error.message || '');
      if (!exhausted || attempt > RETRIES) throw error;
      await sleep(30000);
    }
  }
}

export async function readAll(query, pageSize = PAGE_SIZE) {
  const rows = [];
  let page = query.limit(pageSize);

  for (;;) {
    const snapshot = await getPage(page);
    for (const doc of snapshot.docs) rows.push({ id: doc.id, data: doc.data() });
    if (snapshot.size < pageSize) break;
    page = query.startAfter(snapshot.docs[snapshot.docs.length - 1]).limit(pageSize);
    await sleep((pageSize / READS_PER_SECOND) * 1000);
  }

  return rows;
}
