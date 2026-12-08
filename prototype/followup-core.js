'use strict';
// 브라우저 실습용 규칙. 안내 판단과 고객 응답은 덮어쓰지 않고 별도 이력으로 남긴다.
(function (root) {
  const reasons = ['절차가 어려움', '나중에 진행', '추가 납입 의향 없음', '기타'];
  const decisions = ['안내 예정', '보류', '안내 제외'];
  const prefix = 'irp:followup:v1:';
  function read(storage, customer) {
    const events = [];
    const start = prefix + customer + ':';
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key.startsWith(start)) continue;
      const event = JSON.parse(storage.getItem(key));
      if (!event || typeof event.id !== 'string' || key !== start + event.id ||
          !Number.isSafeInteger(event.time) || event.time < 0 || !['reason', 'review'].includes(event.type)) throw Error('invalid event');
      if (event.type === 'reason' && (!reasons.includes(event.reason) || typeof event.note !== 'string' ||
          event.note.length > 500 || typeof event.optOut !== 'boolean')) throw Error('invalid reason');
      if (event.type === 'review' && (!decisions.includes(event.decision) || typeof event.rationale !== 'string' ||
          !event.rationale.trim() || event.rationale.length > 500 || typeof event.reasonId !== 'string')) throw Error('invalid review');
      events.push(event);
    }
    events.sort((a, b) => b.time - a.time || b.id.localeCompare(a.id));
    const reason = events.find(e => e.type === 'reason') || null;
    const review = events.find(e => e.type === 'review') || null;
    if (events.some(e => e.type === 'review' && !events.some(r => r.type === 'reason' && r.id === e.reasonId))) throw Error('missing reason');
    return {events, reason, review};
  }
  function eligibility(last, state) {
    if (last === 4) return {label: '자동 제외', why: '모의 납입 완료', eligible: false, locked: true};
    if (state.reason?.optOut) return {label: '자동 제외', why: '고객이 후속 안내를 원하지 않음', eligible: false, locked: true};
    if (!last || !state.reason) return {label: '검토 전', why: '중단 이유 미등록', eligible: false, locked: true};
    if (!state.review || state.review.reasonId !== state.reason.id) return {
      label: '검토 필요', why: state.review ? '고객 응답 변경으로 재검토 필요' : '운영자 판단 미저장', eligible: false, locked: false
    };
    return {label: state.review.decision, why: state.review.rationale, eligible: state.review.decision === '안내 예정', locked: false};
  }
  function append(storage, customer, event) {
    if (!['A', 'B', 'C', 'D'].includes(customer)) throw Error('invalid customer');
    const key = prefix + customer + ':' + event.id;
    if (storage.getItem(key) !== null) throw Error('duplicate event');
    storage.setItem(key, JSON.stringify(event));
  }
  const api = {reasons, decisions, prefix, read, eligibility, append};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IRPFollowup = api;
})(globalThis);
