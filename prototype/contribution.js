'use strict';
(() => {
  const customers = ['A', 'B', 'C', 'D'];
  const stages = ['리포트 조회', '추가 납입 시작', '금액 입력 확정', '모의 납입 완료'];
  const get = id => document.getElementById(id);
  const picker = get('customer');
  const key = (customer, step) => 'irp:contribution:v1:' + customer + ':' + step;
  const validAmount = amount => Number.isSafeInteger(Number(amount)) && Number(amount) > 0;
  for (const customer of customers) picker.add(new Option('가상 고객 ' + customer, customer));

  // 단계별 키를 따로 두어 재방문이나 다른 탭의 이전 단계 기록이 완료 상태를 되돌리지 않는다.
  function progress(customer) {
    let last = 0;
    let amount = null;
    for (let step = 1; step <= stages.length; step++) {
      const value = localStorage.getItem(key(customer, step));
      if (value === null) continue;
      if (step !== last + 1 || (step <= 2 ? value !== '1' : !validAmount(value))) {
        throw new Error('invalid progress');
      }
      last = step;
      if (step >= 3) amount = Number(value);
    }
    return {last, amount};
  }

  function tableRow(...values) {
    const row = document.createElement('tr');
    for (const value of values) row.insertCell().textContent = value;
    return row;
  }

  window.IRPContribution = Object.freeze({customers, stages, progress});

  function render(keepForm) {
    const records = customers.map(progress);
    const counts = stages.map((_, i) => records.filter(record => record.last > i).length);
    get('funnel').replaceChildren(...stages.map((stage, i) => {
      const rate = counts[i-1] ? (counts[i] / counts[i-1] * 100).toFixed(1) + '%' : '—';
      return tableRow(stage, counts[i] + '명', rate);
    }));
    get('positions').replaceChildren(...customers.map((id, i) =>
      tableRow('가상 고객 ' + id, stages[records[i].last - 1] || '미조회')));
    window.dispatchEvent(new Event('irp-progress'));
    if (keepForm) return;
    get('amount').setCustomValidity('');
    const record = records[customers.indexOf(picker.value)];
    const step = record?.last || 0;
    get('addNow').disabled = !record || step === 4;
    get('addNow').textContent = step === 4 ? '모의 납입 완료됨' : step >= 2 ? '모의 납입 이어가기' : '지금 추가 납입';
    get('payment').hidden = step < 2;
    get('amount-form').hidden = step >= 4;
    get('amount').value = record?.amount ?? '';
    get('complete').hidden = step !== 3;
    get('payment-summary').textContent = step >= 3
      ? record.amount.toLocaleString('ko-KR') + '원 ' + (step === 4 ? '모의 납입 완료' : '입력 확정') : '';
  }

  function refresh(step, value = '1', keepForm = false) {
    try {
      if (step) {
        const id = picker.value;
        if (!customers.includes(id)) return;
        const current = progress(id);
        if (current.last >= step - 1 && (current.last < step || (step === 3 && current.last === 3))) {
          if (step === 4 && current.amount !== Number(get('amount').value)) {
            render();
            get('simulation-status').textContent = '다른 창에서 금액이 변경됐습니다. 확인 후 완료해 주세요.';
            return;
          }
          localStorage.setItem(key(id, step), step === 4 ? String(current.amount) : value);
        }
      }
      render(keepForm);
      get('simulation-status').textContent = '';
    } catch {
      get('simulation-status').textContent = '기록을 읽거나 저장할 수 없습니다. 브라우저 저장 설정과 기존 기록을 확인하세요.';
      get('funnel').replaceChildren(tableRow('집계 불가'));
      get('positions').replaceChildren(tableRow('조회 불가'));
      get('payment').hidden = true;
      get('addNow').disabled = true;
      window.dispatchEvent(new Event('irp-progress'));
    }
  }

  picker.addEventListener('change', () => refresh(picker.value ? 1 : 0));
  get('addNow').addEventListener('click', () => {
    refresh(2);
    if (!get('payment').hidden) get('amount').focus();
  });
  get('amount').addEventListener('input', () => {
    get('amount').setCustomValidity('');
    get('complete').hidden = true;
    get('payment-summary').textContent = '';
  });
  get('amount-form').addEventListener('submit', event => {
    event.preventDefault();
    const field = get('amount');
    if (!validAmount(field.value)) {
      field.setCustomValidity('표시 가능한 양의 정수 금액을 입력하세요.');
      field.reportValidity();
      return;
    }
    refresh(3, String(Number(field.value)));
  });
  get('complete').addEventListener('click', () => refresh(4));
  window.addEventListener('storage', event => {
    if (!event.key || event.key.startsWith('irp:contribution:v1:')) {
      refresh(0, '', Boolean(event.key && !event.key.startsWith(key(picker.value, ''))));
    }
  });
  refresh();
})();
