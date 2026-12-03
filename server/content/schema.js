/**
 * Lesson content schema. Every section is optional so lessons can grow over time;
 * the viewer only shows sections that have content.
 *
 * {
 *   objectives: [string],
 *   vocabulary: [{ he, tr, ar, say?, audio? }],
 *   grammar:    [{ title, body: [string], table?: { head: [string], rows: [[string]] }, examples?: [{ he, tr, ar }] }],
 *   sentences:  { items: [{ he, tr, ar, audio? }], build: [{ ar, he }] },
 *   dialogue:   { title, context, lines: [{ s, he, tr, ar, audio? }] },
 *   reading:    { title, he: [string], ar: [string], questions: [MCQ] },
 *   listening:  { intro?, items: [{ he, tr, ar, audio?, q, options, answer }] },
 *   writing:    [{ prompt, answers: [string], hint? }],
 *   quiz:       [MCQ]
 * }
 * MCQ = { q, options: [string], answer: number, explain? }
 */

export const TRACKS = {
  core: 'المسار الأساسي',
  daily: 'العبرية اليومية',
  academic: 'العبرية الأكاديمية',
  media: 'الإعلام والأخبار',
  reading: 'قراءة النصوص العبرية',
  culture: 'التعبيرات الثقافية',
  communication: 'التواصل الرسمي وغير الرسمي',
};

const isStr = (v) => typeof v === 'string';
const isArr = Array.isArray;

function checkMcq(m, where, errors) {
  if (!m || !isStr(m.q) || !isArr(m.options) || m.options.length < 2 || !m.options.every(isStr)) {
    errors.push(`${where}: يجب أن يحتوي السؤال على نص (q) وخيارين على الأقل (options).`);
    return;
  }
  if (!Number.isInteger(m.answer) || m.answer < 0 || m.answer >= m.options.length) {
    errors.push(`${where}: رقم الإجابة الصحيحة (answer) يجب أن يشير إلى أحد الخيارات (يبدأ العدّ من 0).`);
  }
}

const checkPhrase = (p, where, errors) => {
  if (!p || !isStr(p.he) || !p.he.trim()) errors.push(`${where}: النص العبري (he) مطلوب.`);
};

export function validateContent(c) {
  const errors = [];
  if (!c || typeof c !== 'object' || isArr(c)) return ['المحتوى يجب أن يكون كائناً (object).'];

  if (c.objectives !== undefined && (!isArr(c.objectives) || !c.objectives.every(isStr)))
    errors.push('objectives: يجب أن تكون قائمة نصوص.');

  if (c.vocabulary !== undefined) {
    if (!isArr(c.vocabulary)) errors.push('vocabulary: يجب أن تكون قائمة.');
    else c.vocabulary.forEach((v, i) => {
      checkPhrase(v, `المفردة ${i + 1}`, errors);
      if (!isStr(v?.ar)) errors.push(`المفردة ${i + 1}: الترجمة العربية (ar) مطلوبة.`);
    });
  }

  if (c.grammar !== undefined) {
    if (!isArr(c.grammar)) errors.push('grammar: يجب أن تكون قائمة.');
    else c.grammar.forEach((g, i) => {
      if (!isStr(g?.title) || !isArr(g?.body)) errors.push(`القاعدة ${i + 1}: العنوان (title) والشرح (body) مطلوبان.`);
      if (g?.table && (!isArr(g.table.head) || !isArr(g.table.rows))) errors.push(`القاعدة ${i + 1}: الجدول يحتاج head و rows.`);
      (g?.examples || []).forEach((e, j) => checkPhrase(e, `القاعدة ${i + 1} مثال ${j + 1}`, errors));
    });
  }

  if (c.sentences !== undefined) {
    (c.sentences.items || []).forEach((s, i) => checkPhrase(s, `الجملة ${i + 1}`, errors));
    (c.sentences.build || []).forEach((b, i) => {
      if (!isStr(b?.ar) || !isStr(b?.he) || b.he.trim().split(/\s+/).length < 2)
        errors.push(`تكوين الجملة ${i + 1}: يلزم معنى عربي (ar) وجملة عبرية من كلمتين على الأقل (he).`);
    });
  }

  if (c.dialogue !== undefined) {
    if (!isArr(c.dialogue?.lines)) errors.push('dialogue: يجب أن تحتوي على lines.');
    else c.dialogue.lines.forEach((l, i) => checkPhrase(l, `سطر المحادثة ${i + 1}`, errors));
  }

  if (c.reading !== undefined) {
    if (!isArr(c.reading?.he) || !c.reading.he.length) errors.push('reading: النص العبري (he) مطلوب كقائمة فقرات.');
    (c.reading?.questions || []).forEach((q, i) => checkMcq(q, `سؤال القراءة ${i + 1}`, errors));
  }

  if (c.listening !== undefined) {
    if (!isArr(c.listening?.items)) errors.push('listening: يجب أن تحتوي على items.');
    else c.listening.items.forEach((it, i) => {
      checkPhrase(it, `الاستماع ${i + 1}`, errors);
      checkMcq(it, `الاستماع ${i + 1}`, errors);
    });
  }

  if (c.writing !== undefined) {
    if (!isArr(c.writing)) errors.push('writing: يجب أن تكون قائمة.');
    else c.writing.forEach((w, i) => {
      if (!isStr(w?.prompt) || !isArr(w?.answers) || !w.answers.length || !w.answers.every(isStr))
        errors.push(`تمرين الكتابة ${i + 1}: يلزم prompt وقائمة answers.`);
    });
  }

  if (c.quiz !== undefined) {
    if (!isArr(c.quiz)) errors.push('quiz: يجب أن تكون قائمة.');
    else c.quiz.forEach((q, i) => checkMcq(q, `سؤال الاختبار ${i + 1}`, errors));
  }

  return errors;
}
