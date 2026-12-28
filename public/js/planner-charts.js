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

  // Weekly share card: numbers only, never task titles.
  async function shareCard(m) {
    await document.fonts.ready;
    const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 }), x = c.getContext('2d');
    const font = getComputedStyle(document.body).fontFamily;
    const text = (s, y, size, color, weight = 700) => { x.fillStyle = color; x.font = `${weight} ${size}px ${font}`; x.fillText(s, 540, y); };
    x.fillStyle = '#5b4fe0'; x.fillRect(0, 0, 1080, 1920);
    x.textAlign = 'center'; x.direction = fa ? 'rtl' : 'ltr';
    text(L('هفت روز گذشته‌ی من', 'My last 7 days'), 360, 72, '#fff');
    text(num(m.tasks_completed), 800, 320, '#ffc078');
    text(L('کار انجام‌شده', 'tasks completed'), 920, 64, '#fff');
    text(num(Math.round(Number(m.completion_rate) || 0)) + (fa ? '٪' : '%'), 1200, 140, '#fff');
    text(L('نرخ تکمیل', 'completion rate'), 1290, 48, '#e4e1ff', 400);
    text(L('هامان پلنر', 'Haman Planner'), 1700, 64, '#fff');
    text('planner.hamantech.ir', 1790, 44, '#e4e1ff', 400);
    c.toBlob(async blob => {
      const file = new File([blob], 'haman-week.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: file.name });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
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
    if (period === 'week') {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn small accent', textContent: L('ساخت کارت هفتگی', 'Weekly card') });
      b.onclick = () => shareCard(d.metrics);
      document.querySelector('#content .actions')?.append(b);
    }
  };
  if (view === 'analytics') window.analytics();
  if (view === 'reports') window.reports();
})();
