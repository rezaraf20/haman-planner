/* Dependency-free charts for Analytics and Reports. */
(() => {
  const fa = document.documentElement.lang.startsWith('fa');
  const L = (a, b) => fa ? a : b;
  const colors = ['var(--accent)', 'var(--accent-2)', 'var(--teal)', 'var(--chart-2)', 'var(--chart-5)', 'var(--text-3)'];
  const card = (title, body) => `<div class="card"><div class="head"><h2>${esc(title)}</h2></div>${body || `<div class="muted">${L('هنوز داده‌ای نیست', 'No data yet')}</div>`}</div>`;
  const bars = rows => {
    const max = Math.max(0, ...rows.map(r => r[1]));
    return max ? rows.map(([name, v], i) => `<div class="bar"><span>${esc(name)}</span><i><span style="width:${v / max * 100}%;background:${colors[i % colors.length]}"></span></i><b>${esc(num(v))}</b></div>`).join('') : '';
  };
  const donut = (rows, center) => {
    const total = rows.reduce((s, r) => s + r[1], 0);
    if (!total) return '';
    let at = 0;
    const stops = rows.map(([, v], i) => `${colors[i % colors.length]} ${at}% ${at += v / total * 100}%`).join(',');
    return `<div class="donut" style="background:conic-gradient(${stops})"><b>${esc(center)}</b></div>` + bars(rows);
  };
  const entries = o => Object.entries(o || {}).map(([k, v]) => [label(k), Number(v)]);
  const time = (est, act) => bars([[L('تخمینی (دقیقه)', 'Estimated (min)'), Number(est) || 0], [L('واقعی (دقیقه)', 'Actual (min)'), Number(act) || 0]]);
  const completion = m => {
    const rate = Number(m.completion_rate) || 0;
    return m.tasks_created ? donut([[L('انجام‌شده', 'Completed'), m.tasks_completed], [L('باقی‌مانده', 'Remaining'), m.tasks_created - m.tasks_completed]], num(Math.round(rate)) + (fa ? '٪' : '%')) : '';
  };
  function insert(html) {
    const content = document.getElementById('content');
    content.querySelector('.charts')?.remove();
    const anchor = content.querySelector('.cards, .statgrid');
    anchor?.insertAdjacentHTML('afterend', `<div class="charts">${html}</div>`);
  }

  const baseAnalytics = window.analytics, baseReports = window.reports;
  window.analytics = async () => {
    await baseAnalytics();
    const m = (await api('/system/dashboard?days=30')).metrics;
    if (view !== 'analytics') return;
    insert(card(L('نرخ تکمیل', 'Completion'), completion(m))
      + card(L('توزیع اولویت', 'Priorities'), bars(entries(m.priority_distribution)))
      + card(L('زمان تخمینی و واقعی', 'Estimate vs actual'), time(m.estimated_minutes, m.actual_minutes))
      + card(L('سلامت هدف‌ها', 'Goal health'), bars(entries(m.goal_health)))
      + card(L('دلایل انجام نشدن', 'Failure reasons'), bars(entries(m.failure_reasons))));
  };
  window.reports = async (period = 'week') => {
    await baseReports(period);
    const d = await api('/system/report?period=' + period);
    if (view !== 'reports') return;
    const count = key => entries((d.tasks || []).reduce((o, t) => (t[key] && (o[t[key]] = (o[t[key]] || 0) + 1), o), {}));
    insert(card(L('وضعیت کارها', 'Task status'), donut(count('status'), num((d.tasks || []).length)))
      + card(L('توزیع اولویت', 'Priorities'), bars(count('priority')))
      + card(L('زمان تخمینی و واقعی', 'Estimate vs actual'), time(d.metrics.estimated_minutes, d.metrics.actual_minutes)));
  };
  if (view === 'analytics') window.analytics();
  if (view === 'reports') window.reports();
})();
