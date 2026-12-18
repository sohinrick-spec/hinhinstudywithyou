import { readFile } from 'node:fs/promises';

async function fetchJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(`MCQ source returned HTTP ${response.status}.`);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error('MCQ source must return an array.');
  return rows;
}

function imageUrl(value, appUrl) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value.trim(), appUrl);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function normalize(row, appUrl) {
  if (!row || typeof row !== 'object') return null;
  const text = String(row.question ?? '').trim();
  const image = imageUrl(row.question_img, appUrl);
  const source = Array.isArray(row.options) && row.options.length
    ? row.options : Array.from({ length: 8 }, (_, index) => row[`opt_${index}`]);
  const choices = Array.from({ length: Math.max(source.length, 8) }, (_, index) => ({
    index, text: String(source[index] ?? '').trim(), image: imageUrl(row[`opt_${index}_img`], appUrl)
  })).filter(option => option.text || option.image !== '');
  const raw = String(row.correctIndex ?? '').trim();
  const legacy = String(row.answer ?? '').trim();
  const parseIndex = value => /^\d+$/.test(value) ? Number(value)
    : /^[A-H]$/i.test(value) ? value.toUpperCase().charCodeAt(0) - 65 : -1;
  let correct = choices.findIndex(option => option.index === parseIndex(raw));
  if (correct < 0 && legacy) {
    correct = choices.findIndex(option => option.text === legacy);
    if (correct < 0) correct = choices.findIndex(option => option.index === parseIndex(legacy));
  }
  if (image === null || choices.some(option => option.image === null) || (!text && !image) ||
      choices.length < 2 || correct < 0) return null;
  const category = String(row.category ?? '').trim();
  const topic = category.match(/^Ch\.\s*(\d+)/i)?.[1];
  const elective = category.match(/^E\d+\b/i)?.[0].toUpperCase();
  const topicId = topic ? `Ch.${Number(topic)}` : elective || category;
  return { id:row.id, originalIndices:choices.map(option=>option.index), text, image, topicId, category, options: choices.map(option => option.text),
    optionImages: choices.map(option => option.image), correct };
}

function questionFingerprint(q) {
  const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const opts = [...(q.options || [])].map(norm).filter(Boolean).sort().join('|');
  const optImgs = [...(q.optionImages || [])].map(norm).filter(Boolean).sort().join('|');
  return [norm(q.text), norm(q.image), opts, optImgs].join('||');
}

export async function loadQuestionPool({ appUrl, feedUrl, fixturePath }) {
  let rows;
  if (fixturePath) {
    rows = JSON.parse(await readFile(fixturePath, 'utf8'));
  } else {
    if (!feedUrl) throw new Error('Set PET_ARENA_MCQ_FEED to the revision app question API URL.');
    const [live, past, corrections] = await Promise.all([
      fetchJson(feedUrl),
      fetchJson(new URL('assets/past-paper-mcq/questions.json', appUrl)).catch(() => []),
      fetchJson(new URL('assets/past-paper-mcq/image-corrections.json', appUrl)).catch(() => [])
    ]);
    const liveIds = new Set(live.map(row => String(row.id)));
    const correctionsById = new Map(corrections.map(correction => [correction.id, correction]));
    rows = live.map(row => {
      const correction = correctionsById.get(row.id);
      if (!correction) return row;
      const changes = Object.entries(correction.after).filter(([field]) => row[field] === correction.before[field] || (field === 'options' && JSON.stringify(row.options) === JSON.stringify(correction.before.options)));
      return { ...row, ...Object.fromEntries(changes) };
    }).concat(past.filter(row => !liveIds.has(String(row.id))));
  }
  const seenByTopic = new Set();
  const normalized = [];
  for (const row of rows) {
    const q = normalize(row, appUrl);
    if (!q) continue;
    const fp = questionFingerprint(q);
    const topicKey = `${q.topicId}::${fp}`;
    if (seenByTopic.has(topicKey)) continue;
    seenByTopic.add(topicKey);
    normalized.push({ ...q, fingerprint: fp });
  }
  return normalized;
}
