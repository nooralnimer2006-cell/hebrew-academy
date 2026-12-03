// Generates Hebrew audio for every lesson in the database (only the missing files).
// Usage: set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION, then: npm run generate-audio
import { db } from '../db.js';
import { seedCurriculum } from '../seed.js';
import { audioItems, generateAudio, ttsConfigured } from '../tts.js';

if (!ttsConfigured) {
  console.error('عيّن المتغيّرين AZURE_SPEECH_KEY و AZURE_SPEECH_REGION أولاً.');
  process.exit(1);
}
seedCurriculum();
const contents = db.prepare('SELECT content FROM lessons').all().map((r) => JSON.parse(r.content));
const chars = contents.flatMap(audioItems).reduce((n, it) => n + it.text.length, 0);
console.log(`عدد الأحرف الكلي: ${chars} (الحدّ المجاني الشهري في Azure: 500,000)`);
const { generated } = await generateAudio(contents, { log: (m) => console.log(m) });
console.log(`✓ تمّ توليد ${generated} ملفاً صوتياً جديداً.`);
