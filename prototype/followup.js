'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const {customers, stages, progress} = window.IRPContribution;
  const core = window.IRPFollowup;
  const node = (tag, text) => Object.assign(document.createElement(tag), {textContent: text});
  const state = id => core.read(localStorage, id);
  const current = id => core.eligibility(progress(id).last, state(id));
  const stamp = time => new Date(time).toLocaleString('ko-KR');
  let customerVersion = null;
  let reviewVersion = null;
  function version(s) { return s.events.map(e => e.id).join('|'); }
  function event(s, data) {
    return {...data, id: crypto.randomUUID(), time: Math.max(Date.now(), (s.events[0]?.time || 0) + 1)};
  }
  function safely(action, statusId, success = '') {
    try { action(); if (success) $(statusId).textContent = success; }
    catch (error) {
      $(statusId).textContent = error.message === 'stale'
        ? '다른 화면에서 기록이 변경됐습니다. 다시 불러오기 버튼으로 최신 상태를 확인한 뒤 저장하세요.'
        : '기록을 읽거나 저장하지 못했습니다. 브라우저 저장 설정과 기존 기록을 확인한 뒤 다시 불러오세요.';
      $('followup-count').textContent = '안내 대상 집계 불가';
      $('followup-list').replaceChildren();
      $('review-history').replaceChildren();
      $('pause-fields').disabled = true;
      $('review-fields').disabled = true;
    }
  }
  function renderBoard() {
    const rows = customers.map(id => ({id, s: state(id), p: progress(id)}));
    $('followup-list').replaceChildren();
    let eligible = 0;
    for (const {id, s, p} of rows) {
      const result = core.eligibility(p.last, s);
      if (result.eligible) eligible++;
      const card = node('article', ''); card.className = 'follow-card'; card.dataset.customer = id;
      card.append(node('h3', '가상 고객 ' + id));
      const label = node('p', result.label + ' / ' + result.why); label.className = 'follow-state';
      card.append(label, node('p', '마지막 단계: ' + (stages[p.last - 1] || '미조회')));
      card.append(node('p', '고객이 남긴 이유: ' + (s.reason ? s.reason.reason + (s.reason.note ? '\n' + s.reason.note : '') : '미등록 (추정하지 않음)')));
      card.append(node('p', '안내 의사: ' + (s.reason ? s.reason.optOut ? '안내 거절' : '거절하지 않음 (실제 수신 동의 아님)' : '미확인')));
      if (s.review) card.append(node('p', '최근 저장 판단: ' + s.review.decision + ' / ' + s.review.rationale));
      const select = node('button', '가상 고객 ' + id + ' 검토'); select.type = 'button';
      select.onclick = () => safely(() => {
        $('review-customer').value = id; loadReview();
        $('review-customer').focus();
      }, 'review-status');
      card.append(select); $('followup-list').append(card);
    }
    $('followup-count').textContent = '현재 안내 예정 ' + eligible + '명 / 전체 가상 고객 ' + customers.length + '명';
    const id = $('review-customer').value;
    if (id) {
      const s = state(id), result = current(id);
      $('review-context').textContent = '가상 고객 ' + id + ': ' + result.label + ' / ' + result.why;
      if (result.locked) $('review-fields').disabled = true;
      $('review-history').replaceChildren(...s.events.map(e => node('li', stamp(e.time) + '\n' +
        (e.type === 'reason' ? '고객 응답: ' + e.reason + (e.note ? '\n' + e.note : '') + '\n' + (e.optOut ? '안내 거절' : '안내 거절 안 함') :
          '운영자 판단: ' + e.decision + '\n' + e.rationale + '\n검토한 중단 이유: ' + s.events.find(r => r.id === e.reasonId).reason))));
      if (!s.events.length) $('review-history').append(node('li', '저장된 응답과 판단이 없습니다.'));
    }
    const customer = $('customer').value;
    if (customer && progress(customer).last === 4) {
      $('pause-fields').disabled = true;
      $('pause-status').textContent = '모의 납입을 완료해 안내 대상에서 자동 제외했습니다. 기존 기록은 유지됩니다.';
    }
  }
  function loadCustomer() {
    const id = $('customer').value;
    $('pause-status').textContent = '';
    $('pause-customer').textContent = id ? '가상 고객 ' + id + '의 응답' : '위에서 가상 고객을 선택해 주세요.';
    const s = id ? state(id) : {reason: null};
    customerVersion = s.reason?.id || null;
    $('pause-reason').value = s.reason?.reason || '';
    $('pause-note').value = s.reason?.note || '';
    $('pause-optout').checked = s.reason?.optOut || false;
    $('pause-fields').disabled = !id || progress(id).last === 4;
    renderBoard();
  }
  function loadReview() {
    const id = $('review-customer').value;
    $('review-status').textContent = '';
    $('review-decision').value = '';
    $('review-rationale').value = '';
    $('review-fields').disabled = !id;
    $('review-history').replaceChildren();
    $('review-context').textContent = '';
    reviewVersion = null;
    if (id) {
      const s = state(id);
      reviewVersion = version(s);
      $('review-fields').disabled = current(id).locked;
    }
    renderBoard();
  }
  $('pause-form').addEventListener('submit', e => {
    e.preventDefault();
    safely(() => {
      const id = $('customer').value, s = state(id);
      if (!customers.includes(id) || progress(id).last === 4 || customerVersion !== (s.reason?.id || null)) throw Error('stale');
      const reason = $('pause-reason').value;
      if (!core.reasons.includes(reason)) throw Error('invalid reason');
      core.append(localStorage, id, event(s, {type: 'reason', reason, note: $('pause-note').value.trim(), optOut: $('pause-optout').checked}));
      loadCustomer();
    }, 'pause-status', '중단 이유와 안내 의사를 저장했습니다. 변경된 응답은 운영자가 다시 검토합니다.');
  });
  $('review-form').addEventListener('submit', e => {
    e.preventDefault();
    const rationale = $('review-rationale').value.trim();
    if (!rationale) { $('review-status').textContent = '판단 이유를 입력해 주세요. 공백만 저장할 수 없습니다.'; $('review-rationale').focus(); return; }
    safely(() => {
      const id = $('review-customer').value, s = state(id);
      if (!customers.includes(id) || version(s) !== reviewVersion || current(id).locked) throw Error('stale');
      const decision = $('review-decision').value;
      if (!core.decisions.includes(decision)) throw Error('invalid decision');
      core.append(localStorage, id, event(s, {type: 'review', reasonId: s.reason.id, decision, rationale}));
      loadReview();
    }, 'review-status', '안내 판단과 이유를 저장했습니다. 실제 안내는 발송하지 않았습니다.');
  });
  $('customer').addEventListener('change', () => safely(loadCustomer, 'pause-status'));
  $('review-customer').addEventListener('change', () => safely(loadReview, 'review-status'));
  $('pause-reload').onclick = () => safely(loadCustomer, 'pause-status');
  $('review-reload').onclick = () => safely(loadReview, 'review-status');
  window.addEventListener('irp-progress', () => safely(renderBoard, 'review-status'));
  window.addEventListener('storage', e => {
    if (!e.key || e.key.startsWith(core.prefix)) safely(() => {
      renderBoard();
      $('review-status').textContent = '다른 창의 변경사항을 반영했습니다. 작성 중인 판단은 최신 상태로 다시 검토한 후 저장하세요.';
    }, 'review-status');
  });
  safely(loadCustomer, 'pause-status');
})();
