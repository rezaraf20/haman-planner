/* Task form: 4 steps + choice buttons. Inputs stay in the DOM, so collect()/save are unchanged. */
(() => {
  const fa = document.documentElement.lang.startsWith('fa');
  const L = (a, b) => fa ? a : b;
  const STEPS = [
    [L('کار', 'Task'), ['title', 'description']],
    [L('اولویت و زمان', 'Priority & time'), ['priority', 'estimated_minutes', 'deadline']],
    [L('دسته‌بندی', 'Organise'), ['project_id', 'area_id', 'goal_id', 'milestone_id', 'tags']],
    [L('جزئیات', 'Details'), ['status', 'planned_start', 'planned_end', 'importance', 'progress', 'energy_level', 'focus_level', 'weight', 'failure_reason']],
  ];
  const levels = [[L('کم', 'Low'), 30], [L('متوسط', 'Medium'), 60], [L('زیاد', 'High'), 90]];
  const pct = [0, 25, 50, 75, 100].map(v => [v.toLocaleString(fa ? 'fa' : 'en') + (fa ? '٪' : '%'), v]);
  const day = n => { const d = new Date(), p = v => String(v).padStart(2, '0'); d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T18:00`; };
  const QUICK = {
    estimated_minutes: [[L('۱۵ دقیقه', '15m'), 15], [L('۳۰ دقیقه', '30m'), 30], [L('۱ ساعت', '1h'), 60], [L('۲ ساعت', '2h'), 120], [L('۴ ساعت', '4h'), 240]],
    deadline: () => [[L('امروز', 'Today'), day(0)], [L('فردا', 'Tomorrow'), day(1)], [L('هفته بعد', 'Next week'), day(7)]],
    importance: levels, energy_level: levels, focus_level: levels, progress: pct,
  };
  const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };

  function chips(input) {
    const isSelect = input.tagName === 'SELECT';
    const list = isSelect ? [...input.options].filter(o => o.value).map(o => [o.textContent, o.value])
      : typeof QUICK[input.name] === 'function' ? QUICK[input.name]() : QUICK[input.name];
    if (!list || !list.length || (isSelect && list.length > 8)) return;
    const box = el('div', 'chips');
    const paint = () => [...box.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === input.value)));
    list.forEach(([text, v]) => {
      const b = el('button', 'chip-btn', text); b.dataset.v = String(v);
      b.onclick = () => { input.value = input.value === b.dataset.v ? '' : b.dataset.v; input.dispatchEvent(new Event('change', { bubbles: true })); };
      box.append(b);
    });
    input.addEventListener('change', paint); input.addEventListener('input', paint);
    input.before(box); if (isSelect) input.hidden = true; paint();
  }

  function build(form) {
    form.dataset.wizard = '1';
    const fieldOf = n => (n === 'tags' ? form.querySelector('[data-tagwidget]') : form.querySelector(`[name="${n}"]`))?.closest('.field');
    const nav = el('div', 'steps'), panes = [];
    STEPS.forEach(([title, names], i) => {
      const pane = el('div', 'formgrid step');
      names.forEach(n => { const f = fieldOf(n); if (f) pane.append(f); });
      panes.push(pane);
      const tab = el('button', 'stepbtn', title); tab.onclick = () => go(i); nav.append(tab);
    });
    // Fields added by other scripts stay reachable in the last step.
    form.querySelectorAll('.formgrid:not(.step) > *').forEach(x => panes[3].append(x));
    form.querySelectorAll(':scope > .formgrid:not(.step), :scope > .more-fields').forEach(x => x.remove());
    const actions = form.querySelector('.modalactions');
    panes.forEach(p => actions.before(p)); form.prepend(nav);
    form.querySelectorAll('select, input').forEach(i => { if (i.name && !i.closest('[data-tagwidget]')) chips(i); });
    const prev = el('button', 'btn', L('قبلی', 'Back')), next = el('button', 'btn accent', L('بعدی', 'Next'));
    actions.prepend(prev); actions.append(next);
    let cur = 0;
    function go(i) {
      cur = i;
      panes.forEach((p, k) => p.hidden = k !== i);
      [...nav.children].forEach((t, k) => { t.classList.toggle('done', k <= i); t.setAttribute('aria-current', k === i ? 'step' : 'false'); });
      prev.hidden = i === 0; next.hidden = i === panes.length - 1;
    }
    prev.onclick = () => go(cur - 1);
    next.onclick = () => { if ([...panes[cur].querySelectorAll('input, textarea')].every(x => x.reportValidity())) go(cur + 1); };
    // Jump to the step holding a server-side validation error.
    new MutationObserver(() => { const k = panes.findIndex(p => p.querySelector('.invalid, [aria-invalid="true"]')); if (k >= 0 && k !== cur) go(k); })
      .observe(form, { subtree: true, attributes: true, attributeFilter: ['class', 'aria-invalid'] });
    go(0);
  }

  const body = document.getElementById('mbody');
  if (body) new MutationObserver(() => {
    const f = body.querySelector('#f');
    if (f && f.dataset.kind === 'task' && !f.dataset.wizard) build(f);
  }).observe(body, { childList: true });
})();
