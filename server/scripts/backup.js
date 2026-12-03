// Writes a consistent copy of the database to <DATA_DIR>/backups and keeps the last 14.
import fs from 'node:fs';
import path from 'node:path';
import { db, DATA_DIR } from '../db.js';

const dir = path.join(DATA_DIR, 'backups');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `academy-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.db`);
db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
const old = fs.readdirSync(dir).filter((f) => f.endsWith('.db')).sort().slice(0, -14);
for (const f of old) fs.unlinkSync(path.join(dir, f));
console.log(`✓ Backup: ${file}`);
