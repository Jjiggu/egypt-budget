import assert from 'node:assert/strict';
import test from 'node:test';
import { GONE_AFTER, fileJobs, fileProblem, fileTitle, formatSize, plansWithFiles, sniffType, storageKind } from '../js/logic/files.js';
import { normalizePlan } from '../js/model.js';
import { TABLES, describeSync, emptyDoc } from '../js/logic/sync.js';

const bytes = (text) => Uint8Array.from(text, (char) => char.charCodeAt(0));
const file = (id, more = {}) => ({ id, name: `${id}.pdf`, type: 'application/pdf', size: 1000, ...more });

test('파일 종류는 이름이 아니라 내용으로 본다', () => {
  assert.equal(sniffType(bytes('%PDF-1.7\n')), 'application/pdf');
  assert.equal(sniffType(bytes('\r\n\r\n%PDF-1.4')), 'application/pdf');
  assert.equal(sniffType(bytes('\xff\xd8\xff\xe0')), 'image/jpeg');
  assert.equal(sniffType(bytes('\x89PNG\r\n')), 'image/png');
  assert.equal(sniffType(bytes('RIFF1234WEBPVP8 ')), 'image/webp');
  assert.equal(sniffType(bytes('<html>')), null);
});

test('붙일 수 없는 파일은 이유를 알린다', () => {
  assert.equal(fileProblem({ type: 'application/pdf', size: 10485760, count: 9 }), '');
  assert.match(fileProblem({ type: 'application/pdf', size: 10485761, count: 0 }), /10MB/);
  assert.match(fileProblem({ type: 'application/pdf', size: 5, count: 10 }), /10개/);
  assert.match(fileProblem({ type: null, size: 5, count: 0 }), /PDF/);
  assert.match(fileProblem({ type: null, size: 0, count: 0 }), /비어/);
});

test('올릴 것, 받을 것, 지울 것을 나눈다', () => {
  const plans = [{ files: [file('here'), file('mine'), file('other')] }, {}];
  const held = { here: false, mine: true, dropped: false };
  const first = fileJobs({ plans, held, gone: {}, now: 1000 });
  assert.deepEqual(first, { upload: ['mine'], download: ['other'], remove: [], gone: { dropped: 1000 } });
  assert.deepEqual(fileJobs({ plans, held, gone: first.gone, now: 1000 + GONE_AFTER - 1 }).remove, []);
  assert.deepEqual(fileJobs({ plans, held, gone: first.gone, now: 1000 + GONE_AFTER }).remove, ['dropped']);
});

test('지웠다가 되돌린 파일은 지울 목록에서 빠진다', () => {
  assert.deepEqual(fileJobs({ plans: [{ files: [file('back')] }], held: { back: false }, gone: { back: 1 }, now: GONE_AFTER * 9 }), { upload: [], download: [], remove: [], gone: {} });
});

test('저장소 응답을 나눈다', () => {
  assert.equal(storageKind(null), 'ok');
  assert.equal(storageKind({ status: 400, statusCode: '409' }), 'ok');
  assert.equal(storageKind({ status: 400, statusCode: '404' }), 'missing');
  assert.equal(storageKind({ status: 400, statusCode: '403' }), 'rejected');
  assert.equal(storageKind({ status: 401 }), 'auth');
  assert.equal(storageKind({ message: 'Failed to fetch' }), 'retry');
});

test('일정은 바른 파일 이름표만 지니고 서버 행으로 오간다', () => {
  const { item, errors } = normalizePlan({ id: 'p1', date: '2030-01-05', category: '항공', title: '예시', files: [file('abcdefgh', { extra: 1 }), file('../../x'), file('ijklmnop', { type: 'text/html' }), null] });
  assert.deepEqual(errors, {});
  assert.deepEqual(item.files, [{ id: 'abcdefgh', name: 'abcdefgh.pdf', type: 'application/pdf', size: 1000 }]);
  const row = TABLES.plans.toRow(item);
  assert.deepEqual(normalizePlan(TABLES.plans.fromRow({ ...row, created_at: '2030-01-01T00:00:00Z' })).item.files, item.files);
  assert.deepEqual(normalizePlan({ id: 'p1', date: '2030-01-05', category: '항공', title: '예시' }).item.files, []);
});

test('아직 안 올린 파일은 동기화 상태와 남은 수에 나온다', () => {
  const { state, pending, message } = describeSync(emptyDoc(), { uploads: 2 });
  assert.deepEqual([state, pending], ['pending', 2]);
  assert.match(message, /2개/);
  assert.equal(describeSync(emptyDoc(), { refused: 1 }).state, 'error');
});

test('크기, 이름, 서류 순서', () => {
  assert.deepEqual([formatSize(100), formatSize(204800), formatSize(1572864)], ['1KB', '200KB', '1.5MB']);
  assert.deepEqual([fileTitle('항공권.PDF'), fileTitle('.pdf')], ['항공권', '.pdf']);
  const plans = [{ id: 'b', date: '2030-01-05', time: null, files: [1] }, { id: 'a', date: '2030-01-05', time: '09:00', files: [1] }, { id: 'x', date: '2030-01-01', files: [] }];
  assert.deepEqual(plansWithFiles(plans, '2030-01-01').upcoming.map(({ id }) => id), ['a', 'b']);
});

test('서류는 끝나지 않은 일정이 먼저, 지난 일정은 최근 것부터', () => {
  const plans = [
    { id: 'flight', date: '2030-01-03', time: '08:00', files: [1] },
    { id: 'hotel', date: '2030-01-03', endDate: '2030-01-06', time: '15:00', files: [1] },
    { id: 'museum', date: '2030-01-04', files: [1] },
    { id: 'today', date: '2030-01-05', time: '09:00', files: [1] },
    { id: 'tour', date: '2030-01-07', files: [1] },
  ];
  const { upcoming, past } = plansWithFiles(plans, '2030-01-05');
  assert.deepEqual(upcoming.map(({ id }) => id), ['hotel', 'today', 'tour']);
  assert.deepEqual(past.map(({ id }) => id), ['museum', 'flight']);
  assert.deepEqual(plansWithFiles(plans, '2030-01-08').upcoming, []);
});
