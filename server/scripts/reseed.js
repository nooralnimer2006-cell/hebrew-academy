// Replaces ALL levels, units and lessons with the bundled curriculum.
// Warning: student progress on deleted lessons is removed too. Usage: npm run reseed -- --yes
import { seedCurriculum } from '../seed.js';

if (!process.argv.includes('--yes')) {
  console.error('سيؤدي هذا إلى استبدال كل الدروس وحذف تقدّم الطلاب المرتبط بها. أعد التشغيل مع: npm run reseed -- --yes');
  process.exit(1);
}
seedCurriculum({ force: true });
console.log('✓ تمت إعادة تهيئة المنهج.');
