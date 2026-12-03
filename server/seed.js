import { db, tx } from './db.js';
import { validateContent } from './content/schema.js';
import level1 from './content/level1.js';
import level2 from './content/level2.js';
import level3 from './content/level3.js';
import level4 from './content/level4.js';
import level5 from './content/level5.js';
import level6 from './content/level6.js';

export const CURRICULUM = [level1, level2, level3, level4, level5, level6];

export function seedCurriculum({ force = false } = {}) {
  const has = db.prepare('SELECT COUNT(*) AS n FROM levels').get().n > 0;
  if (has && !force) return false;

  // Fail loudly if the bundled curriculum is malformed.
  for (const level of CURRICULUM) for (const unit of level.units) for (const lesson of unit.lessons) {
    const errors = validateContent(lesson.content);
    if (errors.length) throw new Error(`Invalid lesson "${lesson.title}": ${errors.join('; ')}`);
  }

  tx(() => {
    if (force) db.exec('DELETE FROM levels');
    const insLevel = db.prepare('INSERT INTO levels (number, name, description, goals) VALUES (?, ?, ?, ?)');
    const insUnit = db.prepare('INSERT INTO units (level_id, title, description, position) VALUES (?, ?, ?, ?)');
    const insLesson = db.prepare('INSERT INTO lessons (unit_id, title, summary, track, position, content) VALUES (?, ?, ?, ?, ?, ?)');
    for (const level of CURRICULUM) {
      const levelId = insLevel.run(level.number, level.name, level.description, JSON.stringify(level.goals)).lastInsertRowid;
      level.units.forEach((unit, ui) => {
        const unitId = insUnit.run(levelId, unit.title, unit.description || '', ui + 1).lastInsertRowid;
        unit.lessons.forEach((lesson, li) => {
          insLesson.run(unitId, lesson.title, lesson.summary, lesson.track, li + 1, JSON.stringify(lesson.content));
        });
      });
    }
  });
  return true;
}
