import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SQL = await initSqlJs();
const dbPath = path.join(__dirname, '..', 'backend', 'src', 'data.db');
const db = new SQL.Database(fs.readFileSync(dbPath));

// Schema for each table
const tables = ['projects', 'events', 'contacts', 'users', 'project_boundaries', 'dictionaries', 'dictionary_type_labels', 'operation_logs'];
for (const t of tables) {
  try {
    const info = db.exec(`PRAGMA table_info(${t})`);
    console.log(`\n=== ${t} columns ===`);
    if (info.length > 0) {
      info[0].values.forEach(r => console.log(`  ${r[1]} (${r[2]})`));
    }
  } catch(e) { console.log(`${t}: ${e.message}`); }
}

// Sample project data
console.log('\n=== Sample projects (first 2) ===');
const ps = db.exec('SELECT * FROM projects LIMIT 2');
if (ps.length > 0) {
  const cols = ps[0].columns;
  ps[0].values.forEach(row => {
    console.log('---');
    cols.forEach((c, i) => {
      const val = row[i];
      if (val !== null && val !== '') {
        const display = typeof val === 'string' && val.length > 80 ? val.substring(0, 80) + '...' : val;
        console.log(`  ${c}: ${display}`);
      }
    });
  });
}

// Sample events
console.log('\n=== Sample events (first 3) ===');
try {
  const ev = db.exec('SELECT * FROM events LIMIT 3');
  if (ev.length > 0) {
    ev[0].values.forEach(row => {
      console.log('---');
      ev[0].columns.forEach((c, i) => {
        if (row[i] !== null) console.log(`  ${c}: ${row[i]}`);
      });
    });
  }
} catch(e) { console.log('events:', e.message); }

// Contacts
console.log('\n=== Sample contacts ===');
try {
  const ct = db.exec('SELECT * FROM contacts LIMIT 3');
  if (ct.length > 0) {
    ct[0].values.forEach(row => {
      console.log('---');
      ct[0].columns.forEach((c, i) => {
        if (row[i] !== null) console.log(`  ${c}: ${row[i]}`);
      });
    });
  }
} catch(e) { console.log('contacts:', e.message); }

db.close();
process.exit(0);
