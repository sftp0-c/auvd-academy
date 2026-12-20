export const SERVICE_PENALTIES = new Set([
  '', 'См. полный текст', 'Полный документ', 'См. части статьи', 'Расхождение источников',
]);

export const WORD_NUMS = {
  одного: 1, двух: 2, трех: 3, трёх: 3, четырех: 4, четырёх: 4,
  пяти: 5, шести: 6, семи: 7, восьми: 8, девяти: 9, десяти: 10,
  одиннадцати: 11, двенадцати: 12, тринадцати: 13, четырнадцати: 14,
  пятнадцати: 15, шестнадцати: 16, семнадцати: 17, восемнадцати: 18,
  девятнадцати: 19, двадцати: 20, тридцати: 30,
};

export function hasPenalty(penalty) {
  return Boolean(penalty) && !SERVICE_PENALTIES.has(penalty);
}

export function mergeRange(cur, next) {
  return cur ? [cur[0] + next[0], cur[1] + next[1]] : next;
}

export function countStars(penalty) {
  if (!penalty || typeof penalty !== 'string') return 0;
  const m = penalty.match(/★/g);
  return m ? m.length : 0;
}

export function parsePenalty(penalty) {
  const res = { years: null, fines: null, days: null, vu: false, stars: countStars(penalty) };
  if (!hasPenalty(penalty)) return res;
  const clean = penalty.replace(/·.*$/u, ' ');
  const parts = clean.split(/\s+ИЛИ\s+/i);
  for (const raw of parts) {
    const part = raw.trim();
    if (!part) continue;
    if (part.includes('₽')) {
      const nums = [...part.matchAll(/\d[\d\s\u00a0\u202f]*/g)]
        .map(m => parseInt(m[0].replace(/\D/g, ''), 10))
        .filter(Number.isFinite);
      if (nums.length) res.fines = mergeRange(res.fines, [Math.min(...nums), Math.max(...nums)]);
    } else if (/г\./.test(part)) {
      const before = part.split('г.')[0]
        .replace(/от\s+/i, '').replace(/\s+до\s+/i, ' ')
        .replace(/[^\d\sа-яё]/gi, ' ');
      const nums = [...before.matchAll(/\d+/g)].map(m => parseInt(m[0], 10));
      if (!nums.length) {
        for (const w of before.toLowerCase().split(/\s+/)) if (WORD_NUMS[w]) nums.push(WORD_NUMS[w]);
      }
      if (nums.length) res.years = mergeRange(res.years, [Math.min(...nums), Math.max(...nums)]);
    } else if (/сут\./.test(part)) {
      const nums = [...part.matchAll(/\d+/g)].map(m => parseInt(m[0], 10));
      if (nums.length) res.days = mergeRange(res.days, [Math.min(...nums), Math.max(...nums)]);
    } else if (/лишение\s+ву/i.test(part)) {
      res.vu = true;
    }
  }
  return res;
}

export function fmtNum(n) {
  return new Intl.NumberFormat('ru-RU').format(n);
}

export function fmtRange(r, unit) {
  if (!r) return null;
  return r[0] === r[1] ? `${fmtNum(r[0])} ${unit}` : `${fmtNum(r[0])}–${fmtNum(r[1])} ${unit}`;
}

export function sumPenalties(entries) {
  const acc = { years: null, fines: null, days: null, vu: 0, maxStars: 0, sumStars: 0 };
  for (const e of entries || []) {
    const r = parsePenalty(e.penalty);
    if (r.years) acc.years = mergeRange(acc.years, r.years);
    if (r.fines) acc.fines = mergeRange(acc.fines, r.fines);
    if (r.days) acc.days = mergeRange(acc.days, r.days);
    if (r.vu) acc.vu += 1;
    if (r.stars > acc.maxStars) acc.maxStars = r.stars;
    acc.sumStars += r.stars;
  }
  return acc;
}
