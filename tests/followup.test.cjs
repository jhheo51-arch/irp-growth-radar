const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../prototype/followup-core.js');
const reason = {id:'r1', time:1, type:'reason', reason:'절차가 어려움', note:'가상 입력', optOut:false};
const review = {id:'v1', time:2, type:'review', reasonId:'r1', decision:'안내 예정', rationale:'절차 설명 필요'};
function storage() {
  const map = new Map();
  return {get length() {return map.size;}, key: i => [...map.keys()][i], getItem: key => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value)};
}
function fixture() {
  const store = storage();
  core.append(store, 'A', reason); core.append(store, 'A', review);
  return store;
}
test('중단 이유와 안내 예정 판단을 복원하고 고객별로 분리한다', () => {
  const store = fixture();
  assert.equal(core.eligibility(2, core.read(store, 'A')).eligible, true);
  assert.equal(core.eligibility(1, core.read(store, 'B')).eligible, false);
  assert.equal(core.read(store, 'A').events.length, 2);
});
test('납입 완료가 저장된 안내 예정 판단보다 우선한다', () => {
  const state = core.read(fixture(), 'A');
  assert.deepEqual(core.eligibility(4, state), {label:'자동 제외', why:'모의 납입 완료', eligible:false, locked:true});
  assert.equal(state.review.decision, '안내 예정');
});
test('안내 거절은 자동 제외하며 이전 판단 이력을 지우지 않는다', () => {
  const store = fixture();
  core.append(store, 'A', {...reason, id:'r2', time:3, optOut:true});
  const state = core.read(store, 'A');
  assert.equal(core.eligibility(3, state).locked, true);
  assert.equal(core.eligibility(3, state).eligible, false);
  assert.equal(state.events.length, 3);
});
test('이유 변경이나 거절 해제 후에는 예전 판단을 재사용하지 않는다', () => {
  const store = fixture();
  core.append(store, 'A', {...reason, id:'r2', time:3, optOut:true});
  core.append(store, 'A', {...reason, id:'r3', time:4, reason:'나중에 진행'});
  assert.equal(core.eligibility(2, core.read(store, 'A')).label, '검토 필요');
  core.append(store, 'A', {...review, id:'v2', time:5, reasonId:'r3'});
  assert.equal(core.eligibility(2, core.read(store, 'A')).eligible, true);
});
test('보류와 안내 제외는 현재 안내 대상에 포함하지 않는다', () => {
  for (const decision of ['보류', '안내 제외']) {
    const store = fixture();
    core.append(store, 'A', {...review, id:'v2', time:3, decision});
    assert.equal(core.eligibility(2, core.read(store, 'A')).eligible, false);
  }
});
test('중단 이유가 없으면 추정하거나 안내 대상으로 넣지 않는다', () => {
  assert.equal(core.eligibility(2, core.read(storage(), 'A')).why, '중단 이유 미등록');
});
test('손상되거나 연결된 이유가 없는 기록을 정상으로 표시하지 않는다', () => {
  const store = fixture();
  store.setItem(core.prefix + 'A:bad', '{');
  assert.throws(() => core.read(store, 'A'));
  const missing = storage(); core.append(missing, 'A', review);
  assert.throws(() => core.read(missing, 'A'), /missing reason/);
});
test('중복 이력을 덮어쓰지 않고 저장 실패를 호출자에게 전달한다', () => {
  const store = fixture();
  assert.throws(() => core.append(store, 'A', {...reason, note:'덮어쓰기'}));
  store.setItem = () => {throw Error('quota');};
  assert.throws(() => core.append(store, 'A', {...reason, id:'r2'}), /quota/);
  assert.equal(core.read(store, 'A').reason.note, '가상 입력');
});
