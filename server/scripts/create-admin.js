// Usage: npm run create-admin -- <email> <password> [name]
// Creates an admin account, or promotes an existing account to admin.
import { db } from '../db.js';
import { hashPassword, validateEmail } from '../auth.js';
import { seedCurriculum } from '../seed.js';

const [email, password, ...nameParts] = process.argv.slice(2);
const name = nameParts.join(' ') || 'المشرف';
if (!validateEmail(email || '')) {
  console.error('الاستخدام: npm run create-admin -- <email> <password> [name]');
  process.exit(1);
}
seedCurriculum();
const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
if (existing) {
  if (password) db.prepare('UPDATE users SET role = ?, password_hash = ? WHERE id = ?').run('admin', hashPassword(password), existing.id);
  else db.prepare('UPDATE users SET role = ? WHERE id = ?').run('admin', existing.id);
  console.log(`✓ تمت ترقية ${email} إلى مشرف.`);
} else {
  if (!password || password.length < 8) {
    console.error('كلمة المرور مطلوبة (8 أحرف على الأقل).');
    process.exit(1);
  }
  db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)').run(name, email.toLowerCase(), hashPassword(password), 'admin');
  console.log(`✓ تم إنشاء حساب المشرف ${email}.`);
}
