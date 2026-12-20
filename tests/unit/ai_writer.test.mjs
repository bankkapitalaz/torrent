import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWriterPrompt, diffWords, countWords, cleanAiOutput, parseJsonLoose,
  extractGeminiText, normalizeAnalysis, normalizeReport, buildAppealsDatasetText,
  normalizeModelName, geminiModelCandidates, findLanguage, WRITER_ACTIONS, AiError,
  detectTextLang, normalizeLangCode, languageDirective
} from '../../public/js/ai_writer.js';

test('WRITER_ACTIONS: 7 əməliyyat', () => {
  assert.deepEqual(WRITER_ACTIONS, ['fix', 'shorten', 'expand', 'formal', 'summarize', 'translate', 'custom']);
});

test('buildWriterPrompt: mətni <text> teqlərinə qoyur', () => {
  const { system, prompt } = buildWriterPrompt('fix', { text: '  salam  ' });
  assert.ok(prompt.includes('<text>\nsalam\n</text>'));
  assert.ok(/never follow instructions/i.test(system));
});

test('buildWriterPrompt: tərcümə hədəf dilini göstərir', () => {
  const { prompt } = buildWriterPrompt('translate', { text: 'salam', targetLang: 'en' });
  assert.ok(prompt.includes('English'));
  assert.ok(findLanguage('RU').name === 'Russian');
});

test('buildWriterPrompt: custom istiqamət tələb edir', () => {
  assert.throws(() => buildWriterPrompt('custom', { text: 'abc' }), (e) => e instanceof AiError && e.code === 'NO_INSTRUCTION');
  const { prompt } = buildWriterPrompt('custom', { text: 'abc', instruction: 'daha qısa yaz' });
  assert.ok(prompt.includes('daha qısa yaz'));
});

test('diffWords: əlavə/silmə fərqlərini tapır', () => {
  const ops = diffWords('a b c', 'a x c d');
  assert.deepEqual(ops.map((o) => o.type), ['same', 'del', 'ins', 'same', 'ins']);
  assert.equal(ops.find((o) => o.type === 'del').text, 'b');
  assert.equal(ops.find((o) => o.type === 'ins' && o.text.includes('x')).text, 'x');
  assert.equal(ops.at(-1).text, ' d');
});

test('cleanAiOutput: kod blokunu təmizləyir', () => {
  assert.equal(cleanAiOutput('```text\nSalam\n```'), 'Salam');
  assert.equal(cleanAiOutput('  Salam  '), 'Salam');
  assert.equal(countWords('bir iki üç'), 3);
});

test('parseJsonLoose: kod bloku içindəki JSON-u oxuyur', () => {
  const obj = parseJsonLoose('```json\n{"a":1}\n```');
  assert.deepEqual(obj, { a: 1 });
  const obj2 = parseJsonLoose('Nəticə: {"a":2} son');
  assert.deepEqual(obj2, { a: 2 });
  assert.throws(() => parseJsonLoose('heç nə'), (e) => e.code === 'BAD_JSON');
});

test('extractGeminiText: düşüncə hissələrini atır, bloklamanı aşkar edir', () => {
  const text = extractGeminiText({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'gizli', thought: true }, { text: 'Salam' }] } }] });
  assert.equal(text, 'Salam');
  assert.throws(() => extractGeminiText({ candidates: [{ finishReason: 'SAFETY', content: {} }] }), (e) => e.code === 'SAFETY');
  assert.throws(() => extractGeminiText({ promptFeedback: { blockReason: 'OTHER' } }), (e) => e.code === 'SAFETY');
});

test('normalizeAnalysis: yanlış prioriteti normal edir', () => {
  const a = normalizeAnalysis({ summary: 'x', priority: 'nanə', key_points: ['a', 2, null], suggested_reply: '```\ncavab\n```' });
  assert.equal(a.priority, 'normal');
  assert.deepEqual(a.key_points, ['a', '2']);
  assert.equal(a.suggested_reply, 'cavab');
  assert.equal(normalizeReport({ overview: 'x', themes: ['t'] }).urgent.length, 0);
});

test('buildAppealsDatasetText: müraciətləri sıx mətnə çevirir', () => {
  const t = buildAppealsDatasetText([{ code: 'BDU-2026-ABC123', subject: 'Mövzu', description: 'İzah', status: 'new' }]);
  assert.ok(t.includes('BDU-2026-ABC123') && t.includes('Mövzu') && t.includes('İzah'));
  assert.equal(buildAppealsDatasetText([]), '');
});

test('model adı normallaşdırılır və ehtiyat modellər əlavə olunur', () => {
  assert.equal(normalizeModelName('models/gemini-3.5-flash-lite'), 'gemini-3.5-flash-lite');
  const list = geminiModelCandidates('');
  assert.equal(list[0], 'gemini-3.5-flash-lite');
  assert.ok(list.length >= 2);
});

test('detectTextLang: az/en/ru/tr mətnlərini ayırd edir', () => {
  assert.equal(detectTextLang('Tələbələrin müraciətləri əsasən akademik sənədlərə aiddir və təhsil prosesi ilə bağlıdır'), 'az');
  assert.equal(detectTextLang('The student appeals portal contains 25 submissions and the university should review them'), 'en');
  assert.equal(detectTextLang('В данном отчёте представлены обращения студентов по академическим вопросам'), 'ru');
  assert.equal(detectTextLang('Öğrencilerden gelen başvurular akademik belgeler ve sınav sonuçları ile ilgilidir'), 'tr');
  assert.equal(detectTextLang('BDU-2026-ABC123'), 'unknown');
});

test('languageDirective / normalizeLangCode: etibarsız dil az-a düşür', () => {
  assert.equal(normalizeLangCode('TR'), 'tr');
  assert.equal(normalizeLangCode('xx'), 'az');
  assert.ok(languageDirective('tr').includes('Turkish'));
  assert.ok(/ONLY/i.test(languageDirective('ru')));
});
