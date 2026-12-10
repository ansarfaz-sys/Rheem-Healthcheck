/* Rheem Health Check – AC & Water Heater inspection report
   Static app: all data stays in the browser; PDF generated client-side with jsPDF. */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   *  Schema
   * ------------------------------------------------------------------ */
  const COND = [
    { v: 'ok', t: 'Good', k: 'ok' },
    { v: 'att', t: 'Attention', k: 'att' },
    { v: 'bad', t: 'Faulty', k: 'bad' },
    { v: 'na', t: 'N/A', k: 'na' }
  ];
  const STATUS = {
    sat: { t: 'Satisfactory', d: 'Unit operating within normal parameters', c: '#1E8E3E' },
    maint: { t: 'Maintenance', d: 'Routine service / minor repairs advised', c: '#E8A317' },
    crit: { t: 'Critical Maintenance', d: 'Urgent repair needed to avoid failure', c: '#D9182B' },
    repl: { t: 'Needs Replacement', d: 'Repair not economical / end of life', c: '#7A0E1A' }
  };
  const ISSUES = ['Not cooling enough', 'Weak airflow', 'Water leakage', 'Noise / vibration', 'Bad odour', 'High electricity bill',
    'Breaker tripping', 'Ice on pipes / coil', 'Thermostat not working', 'No hot water', 'Water heater leaking', 'Low hot-water pressure', 'No issues – routine check'];
  const RECS = ['General service & cleaning', 'Coil chemical wash', 'Filter cleaning / replacement', 'Duct cleaning & sanitising',
    'Leak repair & refrigerant recharge', 'Electrical repair / tighten terminals', 'Replace capacitor', 'Replace contactor / relay',
    'Drain line flush & treatment', 'Pipe insulation repair', 'Upgrade to Wi-Fi smart thermostat', 'Water heater descaling / anode replacement',
    'Replace T&P valve', 'Unit replacement'];
  const EMIRATES = ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Fujairah', 'Umm Al Quwain'];

  // Check item: [id, label, type, opts]  type: 'cond' | 'yn'
  // yn opts: bad = answer that is a problem, sev = 'att' | 'bad' | 'info'
  const SECTIONS = [
    {
      id: 'elec', title: 'Electrical', scope: 'ac',
      checks: [
        ['wiring', 'Condition of wiring & cable insulation', 'cond'],
        ['terminals', 'Electrical terminals – tightness / signs of overheating', 'cond', { crit: true }],
        ['panel', 'Control panel – dust & cleanliness', 'cond'],
        ['contactors', 'Contactors', 'cond'],
        ['relays', 'Relays', 'cond'],
        ['pcb', 'PCB / control board', 'cond'],
        ['capacitor', 'Run / start capacitor (visual)', 'cond'],
        ['earthing', 'Earthing, isolator & breaker', 'cond', { crit: true }]
      ],
      measures: [
        // id, label, unit, rule, defaultRated, help
        ['volt', 'Supply voltage', 'V', 'volt', '230', 'OK within ±10% of rated'],
        ['comp', 'Compressor running current', 'A', 'curr_low', '', 'Rated = RLA on data plate'],
        ['ofm', 'Outdoor fan motor current', 'A', 'curr', '', 'Rated = FLA on data plate'],
        ['ifm', 'Indoor fan / blower current', 'A', 'curr', '', 'Rated = FLA on data plate'],
        ['total', 'Total unit running current', 'A', 'curr', '', 'Rated = data plate rated current'],
        ['cap', 'Capacitor value', 'µF', 'cap', '', 'OK within ±6% of rated'],
        ['ir', 'Compressor insulation resistance', 'MΩ', 'min', '1', 'Rated = minimum acceptable']
      ]
    },
    {
      id: 'refr', title: 'Refrigeration', scope: 'ac',
      checks: [
        ['ref_level', 'Refrigerant level (charge) OK', 'cond', { crit: true }],
        ['ref_press', 'Refrigerant pressures OK', 'cond', { crit: true }],
        ['leak', 'Refrigerant leak or oil trace found', 'yn', { bad: 'yes', sev: 'bad', photo: true, crit: true }],
        ['insul', 'Damage to pipe insulation', 'yn', { bad: 'yes', sev: 'att', photo: true }]
      ],
      readings: [
        // id, label, unit, help
        ['p_suc', 'Suction pressure', 'psig', 'refSuc'],
        ['p_dis', 'Discharge pressure', 'psig', 'refDis'],
        ['sh', 'Superheat', 'K', 'Typical 5–8 K (TXV) / 8–12 K (fixed orifice)'],
        ['sc', 'Subcooling', 'K', 'Typical 4–8 K']
      ]
    },
    {
      id: 'indoor', title: 'Indoor Unit', scope: 'ac',
      checks: [
        ['coil', 'Evaporator coil condition', 'cond'],
        ['filter', 'Filter condition', 'cond'],
        ['airflow', 'Airflow is OK', 'yn', { bad: 'no', sev: 'att' }],
        ['blower', 'Blower wheel / fan', 'cond'],
        ['drain', 'Drain pan & drain line', 'cond'],
        ['mould', 'Mould / microbial growth observed', 'yn', { bad: 'yes', sev: 'att', photo: true }],
        ['duct', 'Duct cleaning recommended', 'yn', { bad: 'yes', sev: 'att' }]
      ],
      temps: true
    },
    {
      id: 'outdoor', title: 'Outdoor Unit', scope: 'ac',
      checks: [
        ['rust', 'Rusting / corrosion', 'yn', { bad: 'yes', sev: 'att', photo: true }],
        ['panels', 'Panels & casing are OK', 'yn', { bad: 'no', sev: 'att' }],
        ['vib', 'Abnormal vibration / noise', 'yn', { bad: 'yes', sev: 'att' }],
        ['damage', 'Any components damaged', 'yn', { bad: 'yes', sev: 'bad', photo: true }],
        ['ccoil', 'Condenser coil condition', 'cond'],
        ['fan', 'Fan blade & motor', 'cond'],
        ['mount', 'Mounting, clearance & air discharge', 'cond']
      ],
      readings: [['amb', 'Outdoor ambient temperature', '°C', '']]
    },
    {
      id: 'tstat', title: 'Thermostat', scope: 'ac',
      fields: [['t_type', 'Thermostat type', 'select', ['', 'Non-programmable', 'Programmable', 'Smart Wi-Fi']]],
      checks: [
        ['t_prog', 'Is it a programmable type', 'yn', { bad: null }],
        ['t_oper', 'Operation & calibration', 'cond'],
        ['t_loc', 'Location (away from sun / heat sources)', 'cond'],
        ['t_wifi', 'Recommend upgrade to Wi-Fi thermostat', 'yn', { bad: 'yes', sev: 'info' }]
      ]
    },
    {
      id: 'wh', title: 'Water Heater', scope: 'wh',
      fields: [
        ['wh_type', 'Heater type', 'select', ['', 'Electric storage', 'Instantaneous', 'Heat pump', 'Solar', 'Gas']],
        ['wh_brand', 'Brand', 'text', 'Rheem'],
        ['wh_model', 'Model', 'text'],
        ['wh_serial', 'Serial no.', 'text'],
        ['wh_cap', 'Capacity (litres)', 'num'],
        ['wh_year', 'Installation year', 'num'],
        ['wh_loc', 'Location', 'text', '', 'e.g. Kitchen loft, roof']
      ],
      checks: [
        ['wh_tank', 'Tank leak or rust found', 'yn', { bad: 'yes', sev: 'bad', photo: true, crit: true }],
        ['wh_tp', 'T&P relief valve test', 'cond', { crit: true }],
        ['wh_elem', 'Heating element', 'cond'],
        ['wh_ts', 'Thermostat & safety cut-out', 'cond'],
        ['wh_anode', 'Anode rod', 'cond'],
        ['wh_scale', 'Heavy scale build-up', 'yn', { bad: 'yes', sev: 'att' }],
        ['wh_elec', 'Wiring, isolator, earthing & RCD', 'cond', { crit: true }],
        ['wh_pipe', 'Pipework, valves & insulation', 'cond']
      ],
      measures: [
        ['wh_volt', 'Supply voltage', 'V', 'volt', '230', 'OK within ±10% of rated'],
        ['wh_curr', 'Element current', 'A', 'curr', '', 'Rated = data plate']
      ],
      whTemps: true
    }
  ];

  const REF_HINT = {
    R410A: { suc: '≈ 110–145 psig', dis: '≈ 300–450 psig (high ambient)' },
    R32: { suc: '≈ 115–150 psig', dis: '≈ 310–470 psig (high ambient)' },
    R22: { suc: '≈ 58–75 psig', dis: '≈ 200–300 psig (high ambient)' },
    R407C: { suc: '≈ 55–75 psig', dis: '≈ 220–320 psig (high ambient)' },
    R134a: { suc: '≈ 25–40 psig', dis: '≈ 150–220 psig' }
  };

  /* ------------------------------------------------------------------ *
   *  State
   * ------------------------------------------------------------------ */
  const LS_KEY = 'rheem-hc-draft-v1';
  let S = {};            // flat key/value store
  let photos = {};       // key -> [{src, cap}]
  let sigs = { tech: '', cust: '' };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(kid));
    return e;
  };
  const num = v => { if (v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
  const pad = n => String(n).padStart(2, '0');

  function todayISO() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function nowHM() { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  function newReportNo() {
    const d = new Date();
    return `RHC-${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${Math.floor(1000 + Math.random() * 9000)}`;
  }
  function defaults() {
    const o = { report_no: newReportNo(), date: todayISO(), time: nowHM(), emirate: 'Dubai', insp: 'ac', ac_brand: 'Rheem', wh_brand: 'Rheem', issues: [], recs: [] };
    SECTIONS.forEach(s => (s.measures || []).forEach(m => { if (m[4]) o['r.' + m[0]] = m[4]; }));
    return o;
  }

  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(LS_KEY, JSON.stringify({ S, photos, sigs })); }
      catch (e) {
        try { localStorage.setItem(LS_KEY, JSON.stringify({ S, photos: {}, sigs })); toast('Draft saved without photos (storage full)'); } catch (_) { /* ignore */ }
      }
    }, 300);
  }
  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) { const d = JSON.parse(raw); S = Object.assign(defaults(), d.S || {}); photos = d.photos || {}; sigs = d.sigs || { tech: '', cust: '' }; return; }
    } catch (_) { /* ignore */ }
    S = defaults();
  }

  function set(k, v) { S[k] = v; save(); refresh(); }

  /* ------------------------------------------------------------------ *
   *  Evaluation
   * ------------------------------------------------------------------ */
  function evalMeasure(rule, mRaw, rRaw) {
    const m = num(mRaw), r = num(rRaw);
    if (m == null) return null;
    if (r == null || r === 0) return { k: 'info', t: 'Recorded', dev: null };
    const dev = (m - r) / r * 100;
    let k = 'ok', t = 'OK';
    if (rule === 'volt') { const a = Math.abs(dev); k = a <= 10 ? 'ok' : a <= 15 ? 'att' : 'bad'; t = a <= 10 ? 'OK' : (dev < 0 ? 'Low' : 'High'); }
    else if (rule === 'curr' || rule === 'curr_low') {
      if (m <= r) { k = 'ok'; t = 'OK'; if (rule === 'curr_low' && m > 0 && m < r * 0.5) { k = 'att'; t = 'Low'; } }
      else if (m <= r * 1.1) { k = 'att'; t = 'High'; }
      else { k = 'bad'; t = 'Over rated'; }
    }
    else if (rule === 'cap') { const a = Math.abs(dev); k = a <= 6 ? 'ok' : a <= 10 ? 'att' : 'bad'; t = a <= 6 ? 'OK' : (dev < 0 ? 'Weak' : 'High'); }
    else if (rule === 'min') { if (m >= r) { k = 'ok'; t = 'OK'; } else if (m >= r * 0.5) { k = 'att'; t = 'Low'; } else { k = 'bad'; t = 'Fail'; } return { k, t, dev: null }; }
    return { k, t, dev };
  }
  function evalDeltaT() {
    const ret = num(S.t_ret), sup = num(S.t_sup);
    if (ret == null || sup == null) return null;
    const d = ret - sup;
    let k = 'ok', t = 'OK';
    if (d < 5) { k = 'bad'; t = 'Poor cooling'; }
    else if (d < 8) { k = 'att'; t = 'Low split'; }
    else if (d > 18) { k = 'bad'; t = 'Airflow fault'; }
    else if (d > 14) { k = 'att'; t = 'Low airflow?'; }
    return { d, k, t };
  }
  function evalWaterTemp() {
    const t = num(S.wh_out);
    if (t == null) return null;
    if (t > 70) return { k: 'bad', t: 'Scald risk' };
    if (t > 65) return { k: 'att', t: 'High' };
    if (t >= 50) return { k: 'ok', t: 'OK' };
    return { k: 'att', t: 'Low' };
  }
  function checkStatus(item) {
    const [id, , type, o = {}] = item;
    const v = S['c.' + id];
    if (!v) return null;
    if (type === 'cond') return v === 'na' ? 'na' : v;
    if (o.bad == null) return 'info';
    return v === o.bad ? o.sev : 'ok';
  }
  function scopeOn(scope) { return S.insp === 'both' || S.insp === scope; }
  function visibleSections() { return SECTIONS.filter(s => scopeOn(s.scope)); }

  function ageOf(yearKey) { const y = num(S[yearKey]); if (!y || y < 1970) return null; return new Date().getFullYear() - y; }

  function suggest() {
    let ok = 0, att = 0, bad = 0, crit = 0;
    const tally = (k, isCrit) => { if (k === 'ok') ok++; else if (k === 'att') att++; else if (k === 'bad') { bad++; if (isCrit) crit++; } };
    visibleSections().forEach(s => {
      s.checks.forEach(c => tally(checkStatus(c), (c[3] || {}).crit));
      (s.measures || []).forEach(m => { const r = evalMeasure(m[3], S['m.' + m[0]], S['r.' + m[0]]); if (r) tally(r.k, ['volt', 'comp', 'ir', 'wh_volt'].includes(m[0])); });
      if (s.temps) { const r = evalDeltaT(); if (r) tally(r.k); }
      if (s.whTemps) { const r = evalWaterTemp(); if (r) tally(r.k, r.k === 'bad'); }
    });
    const ages = [scopeOn('ac') ? ageOf('ac_year') : null, scopeOn('wh') ? ageOf('wh_year') : null].filter(a => a != null);
    const age = ages.length ? Math.max(...ages) : null;
    let v = null;
    if (ok + att + bad > 0) {
      if ((age != null && age >= 15 && bad > 0) || (age != null && age >= 10 && crit >= 2)) v = 'repl';
      else if (crit > 0 || bad >= 3) v = 'crit';
      else if (bad > 0 || att > 0) v = 'maint';
      else v = 'sat';
    }
    return { v, ok, att, bad, crit };
  }

  /* ------------------------------------------------------------------ *
   *  Rendering – form
   * ------------------------------------------------------------------ */
  const app = $('#app');
  let cardNo = 0;

  function card(id, title, body, opts = {}) {
    cardNo++;
    const c = el('section', { class: 'card', id: 'sec-' + id, 'data-scope': opts.scope || null },
      el('div', { class: 'card-head', onclick: () => c.classList.toggle('collapsed') },
        el('span', { class: 'num' }, String(cardNo)),
        el('h2', {}, title),
        el('span', { class: 'sum', id: 'sum-' + id }),
        el('svg', { class: 'chev', viewBox: '0 0 24 24', width: 20, height: 20, html: '<path fill="currentColor" d="M7 10l5 5 5-5z"/>' })),
      el('div', { class: 'card-body' }, body));
    return c;
  }

  function field(key, label, type = 'text', o = {}) {
    const id = 'f-' + key;
    let input;
    if (type === 'select') {
      input = el('select', { id, onchange: e => set(key, e.target.value) }, (o.options || []).map(x => el('option', { value: x }, x || 'Select…')));
    } else if (type === 'textarea') {
      input = el('textarea', { id, placeholder: o.ph || '', oninput: e => set(key, e.target.value) });
    } else {
      input = el('input', {
        id, type: type === 'num' ? 'text' : type, inputmode: type === 'num' ? 'decimal' : (type === 'tel' ? 'tel' : null),
        placeholder: o.ph || '', autocomplete: o.ac || 'off', oninput: e => set(key, e.target.value)
      });
    }
    input.dataset.k = key;
    return el('div', { class: 'field ' + (o.cls || ''), 'data-field': key },
      el('label', { for: id, class: o.req ? 'req' : null }, label), input);
  }

  function seg(key, label, options, o = {}) {
    const wrap = el('div', { class: 'seg', role: 'group', 'aria-label': label });
    options.forEach(([v, t]) => wrap.append(el('button', { type: 'button', 'data-v': v, onclick: () => set(key, S[key] === v && !o.req ? '' : v) }, t)));
    wrap.dataset.seg = key;
    return el('div', { class: 'field ' + (o.cls || ''), 'data-field': key }, el('span', { class: 'flabel' + (o.req ? ' req' : '') }, label), wrap);
  }

  function photoWidget(key, label = 'Add photo') {
    const list = el('div', { class: 'photos', 'data-photos': key });
    const inp = el('input', { type: 'file', accept: 'image/*', multiple: true, onchange: e => { addPhotos(key, e.target.files); e.target.value = ''; } });
    const btn = el('label', { class: 'addphoto' }, el('span', { html: '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M9 3l-1.8 2H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3H9zm3 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>' }), label, inp);
    return el('div', { class: 'extras' }, list, btn);
  }

  function checkRow(item) {
    const [id, label, type, o = {}] = item;
    const key = 'c.' + id;
    let opts;
    if (type === 'cond') opts = COND.map(c => [c.v, c.t, c.k]);
    else {
      const yesK = o.bad === 'yes' ? (o.sev === 'info' ? 'info' : o.sev) : o.bad === 'no' ? 'ok' : 'info';
      const noK = o.bad === 'no' ? o.sev : o.bad === 'yes' ? 'ok' : 'info';
      opts = [['yes', 'Yes', yesK], ['no', 'No', noK]];
    }
    const btns = el('div', { class: 'opts', 'data-check': key });
    opts.forEach(([v, t, k]) => btns.append(el('button', { type: 'button', 'data-v': v, class: 'k-' + k, onclick: () => set(key, S[key] === v ? '' : v) }, t)));
    const noteKey = 'n.' + id;
    const note = el('input', { class: 'note-in hidden', placeholder: 'Note / observation', 'data-k': noteKey, oninput: e => set(noteKey, e.target.value) });
    const noteBtn = el('button', { type: 'button', class: 'linkbtn', onclick: () => { note.classList.remove('hidden'); noteBtn.classList.add('hidden'); note.focus(); } }, '+ Add note');
    note.dataset.noteFor = id; noteBtn.dataset.noteBtn = id;
    const extras = el('div', { class: 'extras' }, noteBtn, note);
    const row = el('div', { class: 'check' }, el('div', { class: 'clabel' }, label), btns, extras);
    if (o.photo) row.append(photoWidget('p.' + id));
    return row;
  }

  function measureTable(measures) {
    const tb = el('tbody');
    measures.forEach(([id, label, unit, rule, , help]) => {
      tb.append(el('tr', {},
        el('td', {}, label, el('small', {}, help || '')),
        el('td', { 'data-l': `Measured (${unit})` }, el('input', { inputmode: 'decimal', 'data-k': 'm.' + id, placeholder: unit, oninput: e => set('m.' + id, e.target.value) })),
        el('td', { 'data-l': `Rated (${unit})` }, el('input', { inputmode: 'decimal', 'data-k': 'r.' + id, placeholder: unit, oninput: e => set('r.' + id, e.target.value) })),
        el('td', { 'data-l': 'Deviation' }, el('span', { 'data-dev': id }, '—')),
        el('td', { 'data-l': 'Status' }, el('span', { class: 'pill', 'data-mstat': id }, '—'))));
    });
    return el('table', { class: 'meas' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Parameter'), el('th', {}, 'Measured'), el('th', {}, 'Rated (data plate)'), el('th', {}, 'Dev.'), el('th', {}, 'Status'))), tb);
  }

  function build() {
    cardNo = 0;
    app.innerHTML = '';

    // 1. Job & customer
    app.append(card('job', 'Customer & Property', [
      el('p', { class: 'hint' }, 'Fields marked * are required to generate the report.'),
      el('div', { class: 'sub' }, 'Report'),
      el('div', { class: 'grid' },
        field('report_no', 'Report no.'),
        field('date', 'Inspection date', 'date', { req: true }),
        field('time', 'Time', 'time'),
        field('visit', 'Visit type', 'select', { options: ['', 'Routine health check', 'Customer complaint', 'Annual maintenance (AMC)', 'Move-in / move-out', 'Warranty inspection'] })),
      el('div', { class: 'sub' }, 'Customer'),
      el('div', { class: 'grid' },
        field('cust_name', 'Customer name', 'text', { req: true, ac: 'name' }),
        field('cust_mobile', 'Mobile', 'tel', { ph: '+971 5x xxx xxxx', ac: 'tel' }),
        field('cust_email', 'Email', 'email', { ac: 'email' }),
        seg('cust_role', 'Customer is', [['Tenant', 'Tenant'], ['Landlord', 'Landlord'], ['Owner', 'Owner-occupier'], ['Property manager', 'Property mgr']], { req: true, cls: 'span2' })),
      el('div', { class: 'sub' }, 'Property'),
      el('div', { class: 'grid' },
        seg('prop_type', 'Property type', [['Apartment', 'Apartment'], ['Villa', 'Villa'], ['Townhouse', 'Townhouse']], { req: true }),
        field('unit_no', 'Apartment / Villa no.', 'text', { req: true }),
        field('building', 'Building / Cluster'),
        field('community', 'Community / Area', 'text', { ph: 'e.g. Dubai Marina' }),
        field('emirate', 'Emirate', 'select', { options: EMIRATES })),
      el('div', { class: 'sub' }, 'Inspection scope'),
      el('div', { class: 'grid' },
        seg('insp', 'Equipment inspected', [['ac', 'Air conditioner'], ['wh', 'Water heater'], ['both', 'AC + Water heater']], { req: true, cls: 'full' })),
      el('div', { class: 'sub' }, 'Issues currently facing'),
      el('div', { class: 'tagset', 'data-tags': 'issues' }, ISSUES.map(t => el('button', { type: 'button', 'data-v': t, onclick: () => toggleArr('issues', t) }, t))),
      el('div', { class: 'grid', style: 'margin-top:12px' }, field('issues_text', 'Issue details (customer description)', 'textarea', { cls: 'full', ph: 'Describe what the customer reports…' }))
    ]));

    // 2. AC equipment
    app.append(card('equip', 'AC Equipment Details', [
      el('p', { class: 'hint' }, 'One report per unit. Use “Next unit” at the top to keep customer details and inspect another unit.'),
      el('div', { class: 'grid' },
        field('ac_type', 'Unit type', 'select', { options: ['', 'Wall split', 'Ducted split', 'Concealed split', 'Cassette', 'Package unit', 'Chilled-water FCU', 'Window unit', 'VRF indoor'] }),
        field('ac_loc', 'Unit location / area served', 'text', { ph: 'e.g. Master bedroom' }),
        field('ac_brand', 'Brand'),
        field('ac_model', 'Model no.'),
        field('ac_serial', 'Serial no.'),
        field('ac_cap', 'Capacity (TR)', 'num', { ph: 'e.g. 2.0' }),
        field('ac_ref', 'Refrigerant', 'select', { options: ['', 'R410A', 'R32', 'R22', 'R407C', 'R134a', 'Chilled water (N/A)'] }),
        field('ac_year', 'Installation year', 'num', { ph: 'e.g. 2018' }),
        field('ac_phase', 'Power supply', 'select', { options: ['', 'Single phase 230V', 'Three phase 400V'] }))
    ], { scope: 'ac' }));

    // Inspection sections
    SECTIONS.forEach(s => {
      const body = [];
      if (s.fields) {
        body.push(el('div', { class: 'grid', style: 'margin-bottom:10px' }, s.fields.map(([k, l, t, o, ph]) =>
          t === 'select' ? field(k, l, 'select', { options: o }) : field(k, l, t, { ph: ph || '' }))));
      }
      body.push(el('div', { class: 'sub' }, 'Checklist'));
      s.checks.forEach(c => body.push(checkRow(c)));
      if (s.measures) {
        body.push(el('div', { class: 'sub' }, s.id === 'elec' ? 'Critical current & electrical values vs data plate' : 'Electrical values vs data plate'));
        body.push(measureTable(s.measures));
      }
      if (s.readings) {
        body.push(el('div', { class: 'sub' }, s.id === 'refr' ? 'Pressure & temperature readings' : 'Readings'));
        body.push(el('div', { class: 'grid' }, s.readings.map(([id, l, u, h]) => {
          const f = field('v.' + id, `${l} (${u})`, 'num');
          f.append(el('small', { class: 'hint', style: 'margin:0', 'data-hint': h }, h && !h.startsWith('ref') ? h : ''));
          return f;
        })));
      }
      if (s.temps) {
        body.push(el('div', { class: 'sub' }, 'Temperatures'));
        body.push(el('div', { class: 'grid' },
          field('t_room', 'Room temperature (°C)', 'num'),
          field('t_set', 'Thermostat set point (°C)', 'num'),
          field('t_ret', 'Return air temperature (°C)', 'num'),
          field('t_sup', 'Off-coil / supply air temperature (°C)', 'num'),
          el('div', { class: 'field' }, el('span', { class: 'flabel' }, 'Temperature split (return − off-coil)'),
            el('div', {}, el('span', { class: 'pill', id: 'dtPill' }, '—')), el('small', { class: 'hint', style: 'margin:0' }, 'Typical 8–14 °C'))));
      }
      if (s.whTemps) {
        body.push(el('div', { class: 'sub' }, 'Water temperature'));
        body.push(el('div', { class: 'grid' },
          field('wh_set', 'Thermostat setting (°C)', 'num', { ph: 'Recommended 60' }),
          field('wh_out', 'Measured outlet water temp (°C)', 'num'),
          el('div', { class: 'field' }, el('span', { class: 'flabel' }, 'Outlet temperature status'),
            el('div', {}, el('span', { class: 'pill', id: 'whPill' }, '—')), el('small', { class: 'hint', style: 'margin:0' }, 'Target 50–65 °C (hygiene vs. scald risk)'))));
      }
      body.push(el('div', { class: 'sub' }, 'Photos'));
      body.push(photoWidget('p.' + s.id + '_gen', 'Add section photo'));
      app.append(card(s.id, s.title, body, { scope: s.scope }));
    });

    // Other points
    app.append(card('other', 'Other Points', [
      el('div', { class: 'grid' }, field('other_points', 'Any other observations', 'textarea', { cls: 'full', ph: 'e.g. Access issues, power fluctuations, customer advised on usage…' })),
      el('div', { class: 'sub' }, 'Additional photos'),
      photoWidget('p.other', 'Add photo')
    ]));

    // Result
    const sg = el('div', { class: 'status-grid', 'data-seg': 'overall' });
    Object.entries(STATUS).forEach(([v, s]) => sg.append(el('button', { type: 'button', class: 'scard', 'data-v': v, onclick: () => set('overall', S.overall === v ? '' : v) },
      el('span', { class: 'dot' }), el('b', {}, s.t), el('span', {}, s.d))));
    app.append(card('result', 'Overall Condition & Recommendations', [
      el('div', { class: 'field', 'data-field': 'overall' }, el('span', { class: 'flabel req' }, 'Unit condition'), sg),
      el('p', { class: 'suggest-line', id: 'suggestLine' }),
      el('div', { class: 'sub' }, 'Recommended actions'),
      el('div', { class: 'tagset', 'data-tags': 'recs' }, RECS.map(t => el('button', { type: 'button', 'data-v': t, onclick: () => toggleArr('recs', t) }, t))),
      el('div', { class: 'grid', style: 'margin-top:12px' },
        field('comments', 'Other comments', 'textarea', { cls: 'full', ph: 'Summary for the customer, quotation reference, next visit…' }),
        field('next_visit', 'Recommended next service', 'select', { options: ['', 'Immediately', 'Within 1 week', 'Within 1 month', 'In 3 months', 'In 6 months', 'In 12 months'] }))
    ]));

    // Technician
    app.append(card('tech', 'Technician & Sign-off', [
      el('div', { class: 'grid' },
        field('tech_name', 'Technician name', 'text', { req: true }),
        field('tech_id', 'Technician ID'),
        field('tech_company', 'Company', 'text', { ph: 'Service partner name' }),
        field('tech_mobile', 'Technician mobile', 'tel')),
      el('div', { class: 'grid', style: 'margin-top:14px' },
        sigPad('tech', 'Technician signature'),
        el('div', { class: 'field' }, field('cust_sign_name', 'Customer name (sign-off)'), sigPad('cust', 'Customer signature')))
    ]));

    // section nav
    const nav = $('#sectionNav'); nav.innerHTML = '';
    $$('.card', app).forEach(c => nav.append(el('a', { href: '#' + c.id, 'data-scope': c.dataset.scope || null, onclick: e => { e.preventDefault(); c.classList.remove('collapsed'); c.scrollIntoView({ behavior: 'smooth' }); } }, $('h2', c).textContent)));

    hydrate();
  }

  function toggleArr(key, v) {
    const a = Array.isArray(S[key]) ? S[key].slice() : [];
    const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v);
    set(key, a);
  }

  /* Signature pads */
  function sigPad(who, label) {
    const canvas = el('canvas');
    const box = el('div', { class: 'sigbox' }, canvas,
      el('span', { class: 'ph' }, 'Sign here'),
      el('button', { type: 'button', class: 'linkbtn clr', onclick: () => { sigs[who] = ''; drawSig(); save(); } }, 'Clear'));
    let ctx, drawing = false, last = null, dirty = false;
    function size() {
      const r = canvas.getBoundingClientRect(); if (!r.width) return;
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      canvas.width = r.width * dpr; canvas.height = r.height * dpr;
      ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
      ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0B1F44';
      drawSig();
    }
    function drawSig() {
      if (!ctx) return;
      const r = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, r.width, r.height);
      box.querySelector('.ph').style.display = sigs[who] ? 'none' : '';
      if (sigs[who]) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, r.width, r.height); img.src = sigs[who]; }
    }
    const pos = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    canvas.addEventListener('pointerdown', e => { if (!ctx) size(); drawing = true; last = pos(e); canvas.setPointerCapture(e.pointerId); box.querySelector('.ph').style.display = 'none'; e.preventDefault(); });
    canvas.addEventListener('pointermove', e => { if (!drawing) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; dirty = true; e.preventDefault(); });
    const end = () => { if (!drawing) return; drawing = false; if (dirty) { sigs[who] = canvas.toDataURL('image/png'); dirty = false; save(); } };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('pointerleave', end);
    sigPadInits.push(size);
    return el('div', { class: 'field' }, el('span', { class: 'flabel' }, label), box);
  }
  let sigPadInits = [];

  /* Photos */
  function addPhotos(key, files) {
    const arr = photos[key] || (photos[key] = []);
    Array.from(files).forEach(f => {
      if (!f.type.startsWith('image/')) return;
      compress(f).then(src => { arr.push({ src, cap: '' }); save(); renderPhotos(); }).catch(() => toast('Could not read that image'));
    });
  }
  function compress(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onerror = rej;
      fr.onload = () => {
        const img = new Image();
        img.onerror = rej;
        img.onload = () => {
          const max = 1100; let { width: w, height: h } = img;
          const s = Math.min(1, max / Math.max(w, h)); w = Math.round(w * s); h = Math.round(h * s);
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
          res(c.toDataURL('image/jpeg', 0.78));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function renderPhotos() {
    $$('[data-photos]').forEach(list => {
      const key = list.dataset.photos; const arr = photos[key] || [];
      list.innerHTML = '';
      arr.forEach((p, i) => list.append(el('div', { class: 'thumb' },
        el('img', { src: p.src, alt: 'Photo' }),
        el('button', { type: 'button', class: 'x', 'aria-label': 'Remove photo', onclick: () => { arr.splice(i, 1); save(); renderPhotos(); } }, '×'),
        el('input', { placeholder: 'Caption', value: p.cap || '', oninput: e => { p.cap = e.target.value; save(); } }))));
    });
  }

  /* Push state into the DOM once (after build / load) */
  function hydrate() {
    $$('[data-k]').forEach(inp => { const v = S[inp.dataset.k]; if (v != null && typeof v !== 'object') inp.value = v; });
    $$('[data-note-for]').forEach(n => { if (S['n.' + n.dataset.noteFor]) { n.classList.remove('hidden'); $(`[data-note-btn="${n.dataset.noteFor}"]`).classList.add('hidden'); } });
    renderPhotos();
    refresh();
    requestAnimationFrame(() => sigPadInits.forEach(f => f()));
  }

  /* Reflect state in derived UI */
  function refresh() {
    $$('[data-seg]').forEach(w => $$('button', w).forEach(b => b.classList.toggle('on', S[w.dataset.seg] === b.dataset.v)));
    $$('[data-check]').forEach(w => $$('button', w).forEach(b => b.classList.toggle('on', S[w.dataset.check] === b.dataset.v)));
    $$('[data-tags]').forEach(w => $$('button', w).forEach(b => b.classList.toggle('on', (S[w.dataset.tags] || []).includes(b.dataset.v))));

    // scope visibility
    $$('[data-scope]').forEach(c => c.classList.toggle('hidden', !scopeOn(c.dataset.scope)));

    // measurements
    SECTIONS.forEach(s => (s.measures || []).forEach(([id, , unit, rule]) => {
      const r = evalMeasure(rule, S['m.' + id], S['r.' + id]);
      const pill = $(`[data-mstat="${id}"]`), dev = $(`[data-dev="${id}"]`);
      if (!pill) return;
      pill.className = 'pill' + (r ? ' k-' + r.k : '');
      pill.textContent = r ? r.t : '—';
      dev.textContent = r && r.dev != null ? (r.dev > 0 ? '+' : '') + r.dev.toFixed(1) + '%' : '—';
    }));
    const dt = evalDeltaT(), dtp = $('#dtPill');
    if (dtp) { dtp.className = 'pill' + (dt ? ' k-' + dt.k : ''); dtp.textContent = dt ? `${dt.d.toFixed(1)} °C · ${dt.t}` : '—'; }
    const wt = evalWaterTemp(), whp = $('#whPill');
    if (whp) { whp.className = 'pill' + (wt ? ' k-' + wt.k : ''); whp.textContent = wt ? `${num(S.wh_out)} °C · ${wt.t}` : '—'; }

    // refrigerant pressure hints
    const h = REF_HINT[S.ac_ref];
    $$('[data-hint]').forEach(x => { const k = x.dataset.hint; if (k === 'refSuc') x.textContent = h ? `Typical ${S.ac_ref}: ${h.suc}` : 'Select refrigerant for typical range'; if (k === 'refDis') x.textContent = h ? `Typical ${S.ac_ref}: ${h.dis}` : ''; });

    // phase → default rated voltage (only if user hasn't typed a custom value)
    if (S.ac_phase && (S['r.volt'] === '230' || S['r.volt'] === '400' || !S['r.volt'])) {
      const want = S.ac_phase.startsWith('Three') ? '400' : '230';
      if (S['r.volt'] !== want) { S['r.volt'] = want; const i = $('[data-k="r.volt"]'); if (i) i.value = want; save(); return refresh(); }
    }

    // section summaries
    SECTIONS.forEach(s => {
      const sum = $('#sum-' + s.id); if (!sum) return;
      let n = 0, a = 0, b = 0;
      s.checks.forEach(c => { const k = checkStatus(c); if (k) n++; if (k === 'att') a++; if (k === 'bad') b++; });
      sum.textContent = n ? `${n}/${s.checks.length} checked${b ? ` · ${b} faulty` : ''}${a ? ` · ${a} attention` : ''}` : '';
    });

    // suggestion
    const sg = suggest();
    const chip = $('#suggestChip');
    chip.className = 'status-chip ' + (sg.v || '');
    chip.textContent = sg.v ? STATUS[sg.v].t : 'Fill in checks';
    $('#counts').textContent = sg.ok + sg.att + sg.bad ? `${sg.ok} good · ${sg.att} attention · ${sg.bad} faulty` : '';
    const line = $('#suggestLine');
    if (line) {
      line.innerHTML = '';
      if (sg.v) {
        line.append('Suggested from findings: ', el('b', {}, STATUS[sg.v].t), ' ');
        if (S.overall !== sg.v) line.append(el('button', { type: 'button', class: 'linkbtn', onclick: () => set('overall', sg.v) }, 'Use suggestion'));
      } else line.textContent = 'Complete the checklist to get a suggested condition. The final decision is the technician’s.';
    }
  }

  /* ------------------------------------------------------------------ *
   *  Validation
   * ------------------------------------------------------------------ */
  const REQUIRED = [['date', 'Inspection date'], ['cust_name', 'Customer name'], ['cust_role', 'Customer is (tenant / landlord)'], ['prop_type', 'Property type'],
    ['unit_no', 'Apartment / Villa no.'], ['insp', 'Equipment inspected'], ['overall', 'Unit condition'], ['tech_name', 'Technician name']];
  function validate() {
    $$('.field.invalid').forEach(f => f.classList.remove('invalid'));
    const missing = REQUIRED.filter(([k]) => !String(S[k] || '').trim());
    missing.forEach(([k]) => { const f = $(`[data-field="${k}"]`); if (f) f.classList.add('invalid'); });
    if (missing.length) {
      const f = $(`[data-field="${missing[0][0]}"]`);
      if (f) { const c = f.closest('.card'); c.classList.remove('collapsed'); f.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      toast('Please complete: ' + missing.map(m => m[1]).join(', '));
      return false;
    }
    return true;
  }

  /* ------------------------------------------------------------------ *
   *  PDF
   * ------------------------------------------------------------------ */
  const C = {
    navy: [9, 50, 102], red: [217, 24, 43], gray: [153, 155, 158], ink: [27, 30, 36], muted: [94, 101, 112], line: [221, 225, 231], zebra: [246, 247, 249],
    ok: [30, 142, 62], att: [232, 163, 23], bad: [217, 24, 43], na: [153, 155, 158], info: [9, 50, 102], white: [255, 255, 255]
  };
  const PILL = {
    ok: { bg: [227, 244, 232], fg: [30, 120, 55] }, att: { bg: [253, 243, 220], fg: [138, 94, 0] }, bad: { bg: [253, 228, 231], fg: [176, 18, 34] },
    na: { bg: [238, 240, 243], fg: [110, 115, 122] }, info: { bg: [229, 236, 246], fg: [9, 50, 102] }, none: { bg: [255, 255, 255], fg: [170, 174, 180] }
  };
  const SAFE = { 'µ': 'u', '\u2013': '-', '\u2014': '-', '\u2212': '-', '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"', '\u2026': '...', '\u2248': '~', '±': '+/-', '\u03A9': 'Ohm', '\u00B7': '-', '\u2265': '>=', '\u2264': '<=', '\u00D7': 'x', '\u00A0': ' ' };
  const safe = s => Array.from(String(s == null ? '' : s)).map(ch => SAFE[ch] != null ? SAFE[ch] : ch).join('').replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '?');
  const fmtDate = iso => { if (!iso) return ''; const [y, m, d] = iso.split('-'); const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return `${+d} ${M[+m - 1]} ${y}`; };

  let logoData = null;
  function loadLogo() {
    return new Promise(res => {
      if (logoData) return res(logoData);
      const img = new Image();
      img.onload = () => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); logoData = c.toDataURL('image/png'); res(logoData); };
      img.onerror = () => res(null);
      img.src = 'assets/rheem-mark.png';
    });
  }
  function imgSize(src) { return new Promise(res => { const i = new Image(); i.onload = () => res({ w: i.width, h: i.height }); i.onerror = () => res({ w: 4, h: 3 }); i.src = src; }); }

  function condLabel(item) {
    const [id, , type, o = {}] = item; const v = S['c.' + id];
    if (!v) return { t: 'Not checked', k: 'none' };
    if (type === 'cond') { const c = COND.find(x => x.v === v); return { t: c.t, k: c.k }; }
    return { t: v === 'yes' ? 'Yes' : 'No', k: checkStatus(item) };
  }

  function collectBlocks() {
    const blocks = [];
    visibleSections().forEach(s => {
      const rows = [];
      if (s.id === 'tstat' && S.t_type) rows.push({ l: 'Thermostat type', t: S.t_type, k: 'info' });
      if (s.id === 'wh') {
        const bits = [S.wh_type, S.wh_brand, S.wh_model && 'Model ' + S.wh_model, S.wh_cap && S.wh_cap + ' L', S.wh_year && 'Installed ' + S.wh_year].filter(Boolean).join(' | ');
        if (bits) rows.push({ l: bits, t: '', k: 'text' });
      }
      s.checks.forEach(c => { const cl = condLabel(c); rows.push({ l: c[1], t: cl.t, k: cl.k, note: S['n.' + c[0]] }); });
      if (s.readings) s.readings.forEach(([id, l, u]) => { if (S['v.' + id]) rows.push({ l, t: `${S['v.' + id]} ${u}`, k: 'info' }); });
      if (s.temps) {
        if (S.t_room) rows.push({ l: 'Room temperature' + (S.t_set ? ` (set point ${S.t_set} °C)` : ''), t: `${S.t_room} °C`, k: 'info' });
        if (S.t_ret) rows.push({ l: 'Return air temperature', t: `${S.t_ret} °C`, k: 'info' });
        if (S.t_sup) rows.push({ l: 'Off-coil / supply air temperature', t: `${S.t_sup} °C`, k: 'info' });
        const dt = evalDeltaT(); if (dt) rows.push({ l: 'Temperature split across coil', t: `${dt.d.toFixed(1)} °C ${dt.t}`, k: dt.k });
      }
      if (s.whTemps) {
        if (S.wh_set) rows.push({ l: 'Thermostat setting', t: `${S.wh_set} °C`, k: 'info' });
        const wt = evalWaterTemp(); if (wt) rows.push({ l: 'Outlet water temperature', t: `${S.wh_out} °C ${wt.t}`, k: wt.k });
      }
      blocks.push({ type: 'list', title: s.title, rows });
      if (s.measures) {
        const mrows = s.measures.map(([id, l, u, rule]) => {
          const r = evalMeasure(rule, S['m.' + id], S['r.' + id]);
          return { l, m: S['m.' + id] ? `${S['m.' + id]} ${u}` : '-', r: S['r.' + id] ? `${S['r.' + id]} ${u}` : '-', d: r && r.dev != null ? (r.dev > 0 ? '+' : '') + r.dev.toFixed(1) + '%' : '-', t: r ? r.t : 'Not measured', k: r ? r.k : 'none' };
        });
        blocks.push({ type: 'meas', title: s.id === 'elec' ? 'Electrical values vs data plate' : 'Water heater electrical values', rows: mrows });
      }
    });
    return blocks;
  }

  async function buildPdf() {
    const { jsPDF } = window.jspdf;
    const logo = await loadLogo();
    const allPhotos = [];
    const pushP = (key, fallback) => (photos[key] || []).forEach(p => allPhotos.push({ src: p.src, cap: p.cap || fallback }));
    visibleSections().forEach(s => { s.checks.forEach(c => (c[3] || {}).photo && pushP('p.' + c[0], c[1])); pushP('p.' + s.id + '_gen', s.title); });
    pushP('p.other', 'Other');
    const shown = allPhotos.slice(0, 6);
    for (const p of shown) { const z = await imgSize(p.src); p.ar = z.w / z.h; }
    const tsig = sigs.tech ? { src: sigs.tech, ...(await imgSize(sigs.tech)) } : null;
    const csig = sigs.cust ? { src: sigs.cust, ...(await imgSize(sigs.cust)) } : null;

    let doc = null;
    for (let k = 1.1; k >= 0.55; k -= 0.03) {
      doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
      const endY = draw(doc, k, logo, shown, allPhotos.length, tsig, csig);
      if (endY <= 297 - 11) break;
    }
    doc.setProperties({ title: `Health Check Report ${S.report_no}`, subject: 'AC / Water Heater health check', author: S.tech_name || 'Rheem service partner', creator: 'Rheem Health Check' });
    return doc;
  }

  function draw(doc, k, logo, shown, totalPhotos, tsig, csig) {
    const W = 210, H = 297, M = 9, CW = W - 2 * M;
    const fs = 7.4 * k;               // body font pt
    const pt = v => v * 0.3528;       // pt → mm
    const sg = suggest();
    let y = 0;

    const txt = (s, x, yy, o = {}) => {
      doc.setFont('helvetica', o.b ? 'bold' : o.i ? 'italic' : 'normal');
      doc.setFontSize(o.fs || fs);
      doc.setTextColor(...(o.c || C.ink));
      doc.text(safe(s), x, yy, { align: o.al || 'left', baseline: 'alphabetic', maxWidth: o.mw });
    };
    const wrap = (s, w, size, bold) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); return doc.splitTextToSize(safe(s), w); };
    const tw = (s, size, bold) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); return doc.getTextWidth(safe(s)); };
    const fill = (c) => doc.setFillColor(...c);

    /* Header band */
    const hh = 21 * k;
    fill(C.navy); doc.rect(0, 0, W, hh, 'F');
    fill(C.red); doc.rect(0, hh, W, 1.3 * k, 'F');
    const ls = 15 * k;
    if (logo) doc.addImage(logo, 'PNG', M, (hh - ls) / 2, ls, ls);
    const title = S.insp === 'both' ? 'AC & WATER HEATER HEALTH CHECK REPORT' : S.insp === 'wh' ? 'WATER HEATER HEALTH CHECK REPORT' : 'AIR CONDITIONING HEALTH CHECK REPORT';
    const tx = M + ls + 4 * k;
    txt(title, tx, hh / 2 - 0.3 * k, { b: true, fs: 13 * k, c: C.white });
    txt(`Residential inspection - ${S.prop_type || 'Property'} - ${S.emirate || 'UAE'}, UAE${S.visit ? ' - ' + S.visit : ''}`, tx, hh / 2 + 4.6 * k, { fs: 7.6 * k, c: [201, 212, 230] });
    txt('REPORT NO.', W - M, hh / 2 - 4.6 * k, { fs: 6 * k, c: [201, 212, 230], al: 'right' });
    txt(S.report_no || '-', W - M, hh / 2 - 0.4 * k, { b: true, fs: 9 * k, c: C.white, al: 'right' });
    txt(`${fmtDate(S.date)}${S.time ? '  ' + S.time : ''}`, W - M, hh / 2 + 4.6 * k, { fs: 7.6 * k, c: C.white, al: 'right' });
    y = hh + 1.3 * k + 3.2 * k;

    /* Overall status banner */
    const st = STATUS[S.overall] || { t: '-', c: '#999B9E', d: '' };
    const sc = [parseInt(st.c.slice(1, 3), 16), parseInt(st.c.slice(3, 5), 16), parseInt(st.c.slice(5, 7), 16)];
    const bh = 11 * k;
    fill(sc); doc.roundedRect(M, y, CW, bh, 1.6 * k, 1.6 * k, 'F');
    txt('OVERALL UNIT CONDITION', M + 4 * k, y + bh / 2 - 1.3 * k, { fs: 6.2 * k, b: true, c: [255, 255, 255] });
    txt(st.t.toUpperCase(), M + 4 * k, y + bh / 2 + 3.4 * k, { fs: 12.5 * k, b: true, c: C.white });
    // all four options as small indicators on the right
    let ox = W - M - 3 * k;
    ['repl', 'crit', 'maint', 'sat'].forEach(v => {
      const lab = STATUS[v].t; const on = S.overall === v;
      const w = tw(lab, 6.4 * k, on) + 6.5 * k;
      ox -= w;
      doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.25);
      if (on) { fill(C.white); doc.roundedRect(ox, y + bh / 2 - 2.6 * k, w, 5.2 * k, 2.6 * k, 2.6 * k, 'F'); }
      else doc.roundedRect(ox, y + bh / 2 - 2.6 * k, w, 5.2 * k, 2.6 * k, 2.6 * k, 'S');
      // tick box
      if (on) { fill(sc); doc.circle(ox + 2.8 * k, y + bh / 2, 1.1 * k, 'F'); }
      else { doc.setDrawColor(255, 255, 255); doc.circle(ox + 2.8 * k, y + bh / 2, 1.1 * k, 'S'); }
      txt(lab, ox + 4.7 * k, y + bh / 2 + pt(6.4 * k) * 0.35, { fs: 6.4 * k, b: on, c: on ? sc : C.white });
      ox -= 1.6 * k;
    });
    y += bh + 3.2 * k;

    /* Section title */
    const secTitle = (t, x, yy, w) => {
      const th = 5.2 * k;
      fill(C.navy); doc.rect(x, yy, w, th, 'F');
      fill(C.red); doc.rect(x, yy, 1.2 * k, th, 'F');
      txt(t.toUpperCase(), x + 3 * k, yy + th / 2 + pt(6.8 * k) * 0.35, { b: true, fs: 6.8 * k, c: C.white });
      return th;
    };

    /* Key/value grid */
    const kvGrid = (items, cols) => {
      const cw = CW / cols, rh = 7.4 * k;
      const rowsN = Math.ceil(items.length / cols);
      doc.setDrawColor(...C.line); doc.setLineWidth(0.2);
      items.forEach(([l, v], i) => {
        const cx = M + (i % cols) * cw, cy = y + Math.floor(i / cols) * rh;
        if (Math.floor(i / cols) % 2 === 0) { fill(C.zebra); doc.rect(cx, cy, cw, rh, 'F'); }
        txt(l.toUpperCase(), cx + 2 * k, cy + 2.8 * k, { fs: 5.4 * k, c: C.muted, b: true });
        const lines = wrap(v || '-', cw - 3.5 * k, 7.6 * k, true);
        txt(lines[0] + (lines.length > 1 ? '...' : ''), cx + 2 * k, cy + 6.1 * k, { fs: 7.6 * k, b: true, c: v ? C.ink : C.gray });
      });
      y += rowsN * rh;
    };

    y += secTitle('Customer & Property', M, y, CW) + 0.4 * k;
    const loc = [S.building, S.community].filter(Boolean).join(', ');
    kvGrid([
      ['Customer name', S.cust_name], ['Customer type', S.cust_role], ['Mobile', S.cust_mobile], ['Email', S.cust_email],
      ['Property type', S.prop_type], [(S.prop_type === 'Villa' || S.prop_type === 'Townhouse' ? 'Villa' : 'Apartment') + ' no.', S.unit_no], ['Building / Community', loc], ['Emirate', S.emirate]
    ], 4);
    if (scopeOn('ac')) {
      y += 2.2 * k;
      y += secTitle('AC Equipment', M, y, CW) + 0.4 * k;
      const age = ageOf('ac_year');
      kvGrid([
        ['Unit type', S.ac_type], ['Location / area', S.ac_loc], ['Brand', S.ac_brand], ['Model no.', S.ac_model],
        ['Serial no.', S.ac_serial], ['Capacity', S.ac_cap ? S.ac_cap + ' TR' : ''], ['Refrigerant', S.ac_ref], ['Installed / age', S.ac_year ? `${S.ac_year}${age != null ? ` (${age} yrs)` : ''}` : '']
      ], 4);
    }
    // Reported issues
    const issues = [...(S.issues || [])].join(', ');
    const itext = [issues, S.issues_text].filter(Boolean).join(issues && S.issues_text ? ' - ' : '');
    y += 1.8 * k;
    {
      const lab = 'ISSUES REPORTED: ';
      const lw = tw(lab, 6.4 * k, true);
      const lines = wrap(itext || 'None reported', CW - lw - 4 * k, fs, false).slice(0, 3);
      const h = Math.max(5.2 * k, lines.length * pt(fs) * 1.25 + 2.6 * k);
      fill([253, 236, 238]); doc.rect(M, y, CW, h, 'F'); fill(C.red); doc.rect(M, y, 0.9 * k, h, 'F');
      txt(lab, M + 2.6 * k, y + 3.6 * k, { fs: 6.4 * k, b: true, c: C.red });
      lines.forEach((ln, i) => txt(ln, M + 2.6 * k + lw + 1, y + 3.6 * k + i * pt(fs) * 1.25, { fs, c: C.ink }));
      y += h + 2.8 * k;
    }

    /* Two-column checklist blocks */
    const gap = 4 * k, colW = (CW - gap) / 2;
    const blocks = collectBlocks();
    const rowH = 4.25 * k;
    const noteFs = 6 * k;

    const blockHeight = (b) => {
      let h = 5.2 * k + 0.6 * k;
      if (b.type === 'meas') h += rowH; // header row
      b.rows.forEach(r => { h += rowHeightOf(r, b.type); });
      return h + 2.6 * k;
    };
    const pillW = (t) => Math.max(11 * k, tw(t, 6 * k, true) + 3.4 * k);
    function rowHeightOf(r, type) {
      if (type === 'meas') return rowH;
      if (r.k === 'text') { return wrap(r.l, colW - 4 * k, fs * 0.95, false).length * pt(fs) * 1.2 + 1.6 * k; }
      const lw = colW - pillW(r.t) - 5 * k;
      const ll = wrap(r.l, lw, fs, false).length;
      let h = Math.max(rowH, ll * pt(fs) * 1.18 + 1.9 * k);
      if (r.note) h += wrap('Note: ' + r.note, colW - 6 * k, noteFs, false).slice(0, 3).length * pt(noteFs) * 1.2 + 0.4 * k;
      return h;
    }
    function drawBlock(b, x, yy) {
      yy += secTitle(b.title, x, yy, colW) + 0.6 * k;
      if (b.type === 'meas') {
        const cols = [colW * 0.37, colW * 0.17, colW * 0.17, colW * 0.12, colW * 0.17];
        const heads = ['Parameter', 'Measured', 'Rated', 'Dev.', 'Status'];
        let cx = x;
        heads.forEach((h, i) => { if (i === 4) txt(h.toUpperCase(), x + colW - 2.5 * k, yy + rowH * 0.68, { fs: 5.4 * k, b: true, c: C.muted, al: 'right' }); else txt(h.toUpperCase(), cx + (i ? 0.8 * k : 1.5 * k), yy + rowH * 0.68, { fs: 5.4 * k, b: true, c: C.muted }); cx += cols[i]; });
        doc.setDrawColor(...C.line); doc.setLineWidth(0.2); doc.line(x, yy + rowH, x + colW, yy + rowH);
        yy += rowH;
        b.rows.forEach((r, ri) => {
          if (ri % 2 === 0) { fill(C.zebra); doc.rect(x, yy, colW, rowH, 'F'); }
          let cx2 = x; const by = yy + rowH * 0.66;
          const l1 = wrap(r.l, cols[0] - 2 * k, fs * 0.92, false);
          txt(l1[0] + (l1.length > 1 ? '...' : ''), cx2 + 1.5 * k, by, { fs: fs * 0.92 }); cx2 += cols[0];
          txt(r.m, cx2 + 0.8 * k, by, { fs: fs * 0.92, b: r.m !== '-' }); cx2 += cols[1];
          txt(r.r, cx2 + 0.8 * k, by, { fs: fs * 0.92, c: C.muted }); cx2 += cols[2];
          txt(r.d, cx2 + 0.8 * k, by, { fs: fs * 0.92, c: C.muted }); cx2 += cols[3];
          pill(r.t, r.k, x + colW - 1 * k, yy + rowH / 2, cols[4] - 1.5 * k);
          yy += rowH;
        });
      } else {
        b.rows.forEach((r, ri) => {
          const h = rowHeightOf(r, b.type);
          if (ri % 2 === 0) { fill(C.zebra); doc.rect(x, yy, colW, h, 'F'); }
          if (r.k === 'text') {
            wrap(r.l, colW - 4 * k, fs * 0.95, false).forEach((ln, i) => txt(ln, x + 1.5 * k, yy + 1.1 * k + pt(fs) * (0.85 + i * 1.2), { fs: fs * 0.95, b: true, c: C.navy }));
          } else {
            const pw = pillW(r.t);
            const lines = wrap(r.l, colW - pw - 5 * k, fs, false);
            lines.forEach((ln, i) => txt(ln, x + 1.5 * k, yy + 1.0 * k + pt(fs) * (0.85 + i * 1.18), { fs }));
            const lh = Math.max(rowH, lines.length * pt(fs) * 1.18 + 1.9 * k);
            pill(r.t, r.k, x + colW - 1 * k, yy + lh / 2, pw);
            if (r.note) {
              const nl = wrap('Note: ' + r.note, colW - 6 * k, noteFs, false).slice(0, 3);
              nl.forEach((ln, i) => txt(ln, x + 3 * k, yy + lh - 0.6 * k + pt(noteFs) * (0.9 + i * 1.2), { fs: noteFs, i: true, c: C.muted }));
            }
          }
          yy += h;
        });
      }
      return yy;
    }
    function pill(t, kind, rightX, midY, w) {
      const p = PILL[kind] || PILL.none;
      const ph = 3.2 * k;
      const pw = Math.min(w, Math.max(11 * k, tw(t, 6 * k, true) + 3.4 * k));
      fill(p.bg); doc.roundedRect(rightX - pw, midY - ph / 2, pw, ph, ph / 2, ph / 2, 'F');
      if (kind === 'none') { doc.setDrawColor(...C.line); doc.setLineWidth(0.2); doc.roundedRect(rightX - pw, midY - ph / 2, pw, ph, ph / 2, ph / 2, 'S'); }
      txt(t, rightX - pw / 2, midY + pt(6 * k) * 0.35, { fs: 6 * k, b: true, c: p.fg, al: 'center' });
    }

    // greedy column balancing, preserving order
    const colY = [y, y];
    blocks.forEach(b => {
      const h = blockHeight(b);
      const ci = colY[0] <= colY[1] + 0.01 ? 0 : 1;
      drawBlock(b, M + ci * (colW + gap), colY[ci]);
      colY[ci] += h;
    });
    y = Math.max(colY[0], colY[1]) + 0.4 * k;

    /* Photos */
    if (shown.length) {
      y += secTitle(`Photos${totalPhotos > shown.length ? ` (${shown.length} of ${totalPhotos} shown)` : ''}`, M, y, CW) + 1.6 * k;
      const n = Math.max(shown.length, 4), pg = 2.4 * k;
      const pw = (CW - pg * (n - 1)) / n, ph = Math.min(pw * 0.72, 30 * k);
      shown.forEach((p, i) => {
        const x = M + i * (pw + pg);
        fill([240, 242, 245]); doc.rect(x, y, pw, ph, 'F');
        let iw = pw, ih = pw / p.ar; if (ih > ph) { ih = ph; iw = ph * p.ar; }
        try { doc.addImage(p.src, 'JPEG', x + (pw - iw) / 2, y + (ph - ih) / 2, iw, ih, undefined, 'FAST'); } catch (_) { /* skip bad image */ }
        const cl = wrap(p.cap, pw, 5.6 * k, false);
        txt(cl[0] + (cl.length > 1 ? '...' : ''), x, y + ph + 2.7 * k, { fs: 5.6 * k, c: C.muted });
      });
      y += ph + 5.8 * k;
    }

    /* Recommendations & comments */
    const recs = S.recs || [];
    const comments = [S.comments, S.other_points && ('Other points: ' + S.other_points)].filter(Boolean).join('\n');
    const nextV = S.next_visit ? `Recommended next service: ${S.next_visit}` : '';
    {
      const recLines = recs.length ? recs : ['No specific actions recorded'];
      const leftW = colW;
      const rl = recLines.flatMap(r => wrap(r, leftW - 6 * k, fs, false).map((ln, i) => ({ ln, first: i === 0 })));
      const cl = wrap(comments || 'No additional comments.', colW - 3 * k, fs, false).slice(0, 14);
      const nh = nextV ? pt(fs) * 1.35 : 0;
      const bodyH = Math.max(rl.length * pt(fs) * 1.3, cl.length * pt(fs) * 1.25 + nh) + 2 * k;
      secTitle('Recommended actions', M, y, colW);
      secTitle('Technician comments', M + colW + gap, y, colW);
      y += 5.2 * k + 2.8 * k;
      rl.forEach((r, i) => {
        if (r.first) { fill(C.red); doc.rect(M + 1.6 * k, y + i * pt(fs) * 1.3 - pt(fs) * 0.55, 1.2 * k, 1.2 * k, 'F'); }
        txt(r.ln, M + 4.2 * k, y + i * pt(fs) * 1.3, { fs, c: recs.length ? C.ink : C.muted });
      });
      let cy = y;
      if (nextV) { txt(nextV, M + colW + gap + 1.5 * k, cy, { fs, b: true, c: C.navy }); cy += nh; }
      cl.forEach((ln, i) => txt(ln, M + colW + gap + 1.5 * k, cy + i * pt(fs) * 1.25, { fs, c: comments ? C.ink : C.muted }));
      y += bodyH;
    }

    /* Sign-off */
    y += 1.5 * k;
    doc.setDrawColor(...C.line); doc.setLineWidth(0.3); doc.line(M, y, W - M, y);
    y += 1.5 * k;
    const sh = 15 * k;
    const third = CW / 3;
    const sigImg = (s, x, yy, w, h) => { if (!s) return; let iw = w, ih = w * s.h / s.w; if (ih > h) { ih = h; iw = h * s.w / s.h; } try { doc.addImage(s.src, 'PNG', x, yy + (h - ih), iw, ih); } catch (_) { } };
    // technician details
    txt('INSPECTED BY', M, y + 2.6 * k, { fs: 5.6 * k, b: true, c: C.muted });
    txt(S.tech_name || '-', M, y + 6.6 * k, { fs: 8.6 * k, b: true, c: C.navy });
    const td = [S.tech_id && 'ID ' + S.tech_id, S.tech_company].filter(Boolean).join(' - ');
    if (td) txt(td, M, y + 10 * k, { fs: 6.6 * k, c: C.ink });
    if (S.tech_mobile) txt(S.tech_mobile, M, y + 13.2 * k, { fs: 6.6 * k, c: C.muted });
    // technician signature
    txt('TECHNICIAN SIGNATURE', M + third, y + 2.6 * k, { fs: 5.6 * k, b: true, c: C.muted });
    sigImg(tsig, M + third, y + 3.2 * k, third - 6 * k, sh - 4.4 * k);
    doc.setDrawColor(...C.gray); doc.setLineWidth(0.2); doc.line(M + third, y + sh - 0.6 * k, M + 2 * third - 6 * k, y + sh - 0.6 * k);
    // customer
    txt('CUSTOMER ACKNOWLEDGEMENT' + (S.cust_sign_name ? ' - ' + S.cust_sign_name : ''), M + 2 * third, y + 2.6 * k, { fs: 5.6 * k, b: true, c: C.muted });
    sigImg(csig, M + 2 * third, y + 3.2 * k, third - 2 * k, sh - 4.4 * k);
    doc.line(M + 2 * third, y + sh - 0.6 * k, W - M, y + sh - 0.6 * k);
    y += sh + 1 * k;

    /* Footer (fixed at bottom) */
    const fy = H - 7.5;
    fill(C.red); doc.rect(0, H - 2.2, W, 2.2, 'F');
    doc.setDrawColor(...C.line); doc.setLineWidth(0.2); doc.line(M, fy - 3.2, W - M, fy - 3.2);
    txt('This report reflects the condition of the equipment observed at the time of inspection and is not a warranty of future performance.', M, fy - 0.4, { fs: 5.6, c: C.muted });
    txt(`Indicators: ${sg.ok} good - ${sg.att} attention - ${sg.bad} faulty   |   Generated ${fmtDate(todayISO())} ${nowHM()}`, M, fy + 2.4, { fs: 5.6, c: C.muted });
    txt('Rheem Health Check', W - M, fy + 0.9, { fs: 7, b: true, c: C.red, al: 'right' });

    return y;
  }

  function fileName() {
    const clean = s => String(s || '').replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '_');
    return ['Rheem_HealthCheck', clean(S.unit_no), clean(S.cust_name), S.date].filter(Boolean).join('_') + '.pdf';
  }

  let lastUrl = null, lastBlob = null;
  async function generate() {
    if (!validate()) return;
    const btn = $('#btnGenerate'); btn.disabled = true;
    try {
      const doc = await buildPdf();
      lastBlob = doc.output('blob');
      if (lastUrl) URL.revokeObjectURL(lastUrl);
      lastUrl = URL.createObjectURL(lastBlob);
      const name = fileName();
      $('#pdfFrame').src = lastUrl;
      const a = $('#btnDownload'); a.href = lastUrl; a.download = name;
      $('#pdfName').textContent = name;
      const file = new File([lastBlob], name, { type: 'application/pdf' });
      $('#btnShare').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
      $('#btnShare').onclick = () => navigator.share({ files: [file], title: 'Health Check Report ' + S.report_no }).catch(() => { });
      $('#pdfModal').hidden = false;
    } catch (e) {
      console.error(e); toast('Could not generate PDF: ' + (e.message || e));
    } finally { btn.disabled = false; }
  }

  /* ------------------------------------------------------------------ *
   *  Misc UI
   * ------------------------------------------------------------------ */
  let toastT = null;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3800); }

  $('#btnGenerate').addEventListener('click', generate);
  $('#btnCloseModal').addEventListener('click', () => { $('#pdfModal').hidden = true; });
  $('#pdfModal').addEventListener('click', e => { if (e.target.id === 'pdfModal') $('#pdfModal').hidden = true; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#pdfModal').hidden = true; });

  $('#btnNew').addEventListener('click', () => {
    if (!window.confirm('Start a new report? All entered data will be cleared.')) return;
    S = defaults(); photos = {}; sigs = { tech: '', cust: '' }; save(); sigPadInits = []; build(); window.scrollTo(0, 0); toast('New report started');
  });
  $('#btnNextUnit').addEventListener('click', () => {
    if (!window.confirm('Start a report for another unit? Customer, property and technician details are kept; inspection results are cleared.')) return;
    const keep = ['date', 'time', 'visit', 'cust_name', 'cust_mobile', 'cust_email', 'cust_role', 'prop_type', 'unit_no', 'building', 'community', 'emirate', 'insp', 'issues', 'issues_text', 'tech_name', 'tech_id', 'tech_company', 'tech_mobile', 'ac_brand', 'wh_brand', 'ac_phase', 'cust_sign_name'];
    const n = defaults(); keep.forEach(k => { if (S[k] != null) n[k] = S[k]; });
    S = n; photos = {}; sigs = { tech: sigs.tech, cust: '' }; save(); sigPadInits = []; build(); window.scrollTo(0, 0); toast('Ready for next unit – ' + S.report_no);
  });
  let rz = null; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => sigPadInits.forEach(f => f()), 200); });

  // expose for automated testing
  window.__hc = { get S() { return S; }, buildPdf, set, photos: () => photos };

  load();
  build();
})();
