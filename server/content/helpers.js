// Small helpers that keep the curriculum files readable.
export const p = (he, tr, ar, extra = {}) => ({ he, tr, ar, ...extra });
export const mcq = (q, options, answer, explain) => (explain ? { q, options, answer, explain } : { q, options, answer });
export const line = (s, he, tr, ar) => ({ s, he, tr, ar });
export const listen = (he, tr, ar, q, options, answer) => ({ he, tr, ar, q, options, answer });
export const write = (prompt, answers, hint) => (hint ? { prompt, answers, hint } : { prompt, answers });
