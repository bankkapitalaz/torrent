import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAppeal, generateAppealCode, normalizeAppealCode, sanitizeFilename,
  toCsv, computeStats, searchKnowledge, getCategory, filterAppeals, sortAppeals
} from '../../public/js/utils.js';
import { KNOWLEDGE_BASE } from '../../public/js/knowledge.js';
import { CATEGORIES, STATUSES } from '../../public/js/constants.js';

const base = {
  category: 'tedris', subject: 'Dərs cədvəli barədə sual',
  description: 'Bu, iyirmi simvoldan uzun olan test təsviridir.', consent: true,
  full_name: 'Ayan Məmmədova', email: 'ayan@example.com'
};

test('validateAppeal: düzgün məlumat keçir', () => {
  assert.equal(validateAppeal(base).valid, true);
});

test('validateAppeal: anonim üçün ad tələb olunmur', () => {
  const r = validateAppeal({ ...base, anonymous: true, full_name: '', email: '', phone: '' });
  assert.equal(r.valid, true);
});

test('validateAppeal: qısa təsvir rədd olunur', () => {
  const r = validateAppeal({ ...base, description: 'qısa' });
  assert.equal(r.valid, false);
  assert.ok(r.errors.description);
});

test('validateAppeal: razılıq yoxdursa xəta', () => {
  const r = validateAppeal({ ...base, consent: false });
  assert.equal(r.valid, false);
  assert.ok(r.errors.consent);
});

test('kod generasiyası formatı', () => {
  const code = generateAppealCode(2026);
  assert.match(code, /^BDU-2026-[A-Z2-9]{6}$/);
  assert.equal(normalizeAppealCode(' bdu-2026-abc123 '), 'BDU-2026-ABC123');
});

test('sanitizeFilename təhlükəsizdir', () => {
  assert.equal(sanitizeFilename('../../etc/passwd..txt'), 'passwd.txt');
  assert.ok(!sanitizeFilename('a b/c.pdf').includes('/'));
});

test('toCsv: başlıq və sətir sayı', () => {
  const csv = toCsv([{ code: 'BDU-2026-ABC123', subject: '=1+1', status: 'new', category: 'tedris', created_at: '2026-01-01T00:00:00Z', description: 'x' }]);
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 2);
  assert.ok(csv.includes('Kod;'));
});

test('computeStats: saylar və statuslar', () => {
  const now = Date.now();
  const list = [
    { code: 'A', status: 'new', created_at: new Date(now).toISOString(), anonymous: true, category: 'tedris' },
    { code: 'B', status: 'resolved', created_at: new Date(now - 1000).toISOString(), updated_at: new Date(now).toISOString(), category: 'it', priority: 'high' }
  ];
  const s = computeStats(list, now);
  assert.equal(s.total, 2);
  assert.equal(s.byStatus.new, 1);
  assert.equal(s.byStatus.resolved, 1);
  assert.equal(s.anonymous, 1);
  assert.equal(s.named, 1);
});

test('bilik bazası axtarışı mənbə tapır', () => {
  const hits = searchKnowledge('kitabxana fondu neçə kitab', KNOWLEDGE_BASE, 4);
  assert.ok(hits.length > 0);
  assert.ok(hits[0].item.id.startsWith('library'));
});

test('kateqoriyalar və statuslar sabitləri', () => {
  assert.ok(CATEGORIES.some((c) => c.id === 'tedris'));
  assert.ok(STATUSES.resolved);
  assert.ok(getCategory('nonexistent').unit);
  const f = filterAppeals([{ code: 'X', status: 'new', subject: 'test' }], { status: 'new' });
  assert.equal(f.length, 1);
  assert.equal(sortAppeals([{ created_at: '2026-01-01T00:00:00Z' }, { created_at: '2026-02-01T00:00:00Z' }], 'newest')[0].created_at.slice(0, 7), '2026-02');
});
