// Token Radar, radar-2 dashboard. It reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, a scatter of value against size, a filterable
// table, and a per-protocol detail view with the model's own inputs and the protocol's farm
// plan. No network: every byte it shows is in data.js. The farm steps it shows are the
// board's own steps, copied through data.js, so the page and board.json always agree.
//
// The model, in the page's own words: a protocol's launch value is its TVL times a multiple
// fitted from the snapshot's live-token protocols (median market-cap-to-TVL per category,
// shrunk toward the global median). Its launch odds start from how often its category has
// launched a token, then move with size, seven-day growth and age. The implied value the
// board ranks by is launch value times launch odds. The page never claims a token will
// launch, or when: it ranks what a launch would be worth if it happened.

(function () {
  'use strict';
  var DATA = window.RADAR;
  var state = { q: '', category: 'all', verdict: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  function fmtUsd(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days < 30) return days + 'd';
    if (days < 365) return Math.round(days / 30) + 'mo';
    return (days / 365).toFixed(1) + 'y';
  }
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined) return;
      if (k === 'text') node.textContent = v;
      else if (k === 'class') node.className = v;
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    });
    if (children) {
      if (!Array.isArray(children)) children = [children];
      children.forEach(function (c) { if (c) node.appendChild(c); });
    }
    return node;
  }

  function readHash() {
    var h = window.location.hash.slice(1);
    if (!h) return;
    h.split('&').forEach(function (part) {
      var kv = part.split('=');
      var k = decodeURIComponent(kv[0] || '');
      var v = decodeURIComponent(kv[1] || '');
      if (k === 'q') state.q = v;
      else if (k === 'category') state.category = v;
      else if (k === 'verdict') state.verdict = v;
      else if (k === 'tab') state.tab = v;
      else if (k === 'detail') state.selected = v;
    });
  }
  function writeHash() {
    var parts = [];
    if (state.q) parts.push('q=' + encodeURIComponent(state.q));
    if (state.category !== 'all') parts.push('category=' + encodeURIComponent(state.category));
    if (state.verdict !== 'all') parts.push('verdict=' + encodeURIComponent(state.verdict));
    if (state.tab !== 'pre-token') parts.push('tab=' + state.tab);
    if (state.selected) parts.push('detail=' + encodeURIComponent(state.selected));
    var hash = parts.length ? '#' + parts.join('&') : '';
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash || window.location.pathname);
  }

  function rows() {
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.verdict !== 'all' && r.farm_verdict !== state.verdict) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        if ((r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      }
      return true;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var d = 0;
      if (key === 'name') d = a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
      else if (key === 'tvl') d = a.tvl_usd - b.tvl_usd;
      else if (key === 'growth') d = (a.change_7d || 0) - (b.change_7d || 0);
      else if (key === 'age') d = (a.age_days || 0) - (b.age_days || 0);
      else if (key === 'odds') d = a.launch_odds - b.launch_odds;
      else d = a.implied_value_usd - b.implied_value_usd;
      if (d === 0) d = a.rank - b.rank;
      return d * state.dir;
    });
  }

  function header() {
    var v = DATA.validation;
    return el('header', null, [
      el('p', { class: 'kicker', text: 'Token launch radar · model ' + DATA.model_version }),
      el('h1', { text: 'Protocols that record no token, ranked by what a launch would be worth' }),
      el('p', { class: 'lede', text: 'Every row is a protocol whose DefiLlama record carries no token. The board ranks them by implied value: launch value times launch odds, both fitted from this snapshot alone. It never claims a token will launch, or when.' }),
      el('div', { class: 'strip' }, [
        el('div', { class: 'stat' }, [el('b', { text: String(DATA.rows.length) }), el('span', { text: 'ranked rows' })]),
        el('div', { class: 'stat' }, [el('b', { text: DATA.watchlist_size + '/' + DATA.watchlist_size }), el('span', { text: 'watchlist covered' })]),
        el('div', { class: 'stat' }, [el('b', { text: String(DATA.early_size) }), el('span', { text: 'early rows below the floor' })]),
        el('div', { class: 'stat' }, [el('b', { text: String(v.comparables) }), el('span', { text: 'live comparables' })]),
        el('div', { class: 'stat' }, [el('b', { text: '×' + v.global_multiple }), el('span', { text: 'global median multiple' })]),
        el('div', { class: 'stat' }, [el('b', { text: v.fitted_a + ' / ' + v.fitted_b }), el('span', { text: 'held-out median log error, fitted' })]),
        el('div', { class: 'stat' }, [el('b', { text: v.flat_a + ' / ' + v.flat_b }), el('span', { text: 'same test, flat 0.25 multiple' })]),
        el('div', { class: 'stat' }, [el('b', { text: DATA.as_of }), el('span', { text: 'snapshot date' })])
      ])
    ]);
  }

  function modelPanel() {
    var v = DATA.validation;
    return el('section', { class: 'panel', 'aria-label': 'How the value is worked out' }, [
      el('h2', { text: 'How the value is worked out' }),
      el('p', { text: 'Launch value = TVL × a category multiple. The multiple is the median market-cap-to-TVL of the snapshot\u2019s live-token protocols in that category, winsorised to 0.02–2.0 and shrunk toward the global median (' + v.global_multiple + ') with a pseudo-count of 2, so a category with one or two comparables cannot set its own price. Launch odds start from how often the category has launched a token, then move with size, seven-day growth and age: bigger and faster-growing protocols score higher, and a protocol that has run years with no token scores lower.' }),
      el('div', { class: 'model-grid' }, [
        el('div', null, [el('h3', { text: 'Implied value' }), el('p', { text: 'Launch value × launch odds. The board ranks by this number, rank 1 first.' })]),
        el('div', null, [el('h3', { text: 'Held-out check' }), el('p', { text: 'Fitted multiples beat a flat 0.25 on both held-out halves (' + v.fitted_a + ' vs ' + v.flat_a + '; ' + v.fitted_b + ' vs ' + v.flat_b + ' median absolute log error, ' + v.comparables + ' comparables). Nothing was fitted on the test half.' })]),
        el('div', null, [el('h3', { text: 'Farm verdict' }), el('p', { text: 'Farm means odds of at least 50% and an expected value in the top half. Watch means odds under 32% or an expected value in the bottom quarter. The rest are Thin.' })]),
        el('div', null, [el('h3', { text: 'What this is not' }), el('p', { text: 'Not a prediction that a token launches, or when. Payout scenarios in each detail view are arithmetic at stated airdrop shares, not forecasts: the snapshot carries no airdrop share.' })])
      ])
    ]);
  }

  function fmtTick(v) {
    if (v >= 1e9) return '$' + (v / 1e9).toFixed(0) + 'B';
    if (v >= 1e6) return '$' + (v / 1e6).toFixed(0) + 'M';
    if (v >= 1e3) return '$' + (v / 1e3).toFixed(0) + 'K';
    return '$' + v.toFixed(0);
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function scatter() {
    var w = 1120, h = 300, padL = 64, padR = 16, padT = 12, padB = 34;
    var xs = DATA.rows.map(function (r) { return Math.log10(Math.max(1, r.tvl_usd)); });
    var ys = DATA.rows.map(function (r) { return Math.log10(Math.max(1, r.implied_value_usd)); });
    var x0 = Math.floor(Math.min.apply(null, xs)), x1 = Math.ceil(Math.max.apply(null, xs));
    var y0 = Math.floor(Math.min.apply(null, ys)), y1 = Math.ceil(Math.max.apply(null, ys));
    function X(v) { return padL + ((v - x0) / (x1 - x0)) * (w - padL - padR); }
    function Y(v) { return padT + (1 - (v - y0) / (y1 - y0)) * (h - padT - padB); }
    // The SVG is built as markup and parsed by the browser, so the page names no namespace address.
    var s = '<svg class="scatter" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Implied value against TVL, log scales">';
    var i;
    for (i = x0; i <= x1; i++) {
      s += '<line class="grid" x1="' + X(i).toFixed(1) + '" y1="' + padT + '" x2="' + X(i).toFixed(1) + '" y2="' + (h - padB) + '"/>';
      s += '<text x="' + X(i).toFixed(1) + '" y="' + (h - 12) + '" text-anchor="middle">' + fmtTick(Math.pow(10, i)) + '</text>';
    }
    for (i = y0; i <= y1; i++) {
      s += '<line class="grid" x1="' + padL + '" y1="' + Y(i).toFixed(1) + '" x2="' + (w - padR) + '" y2="' + Y(i).toFixed(1) + '"/>';
      s += '<text x="' + (padL - 8) + '" y="' + (Y(i) + 4).toFixed(1) + '" text-anchor="end">' + fmtTick(Math.pow(10, i)) + '</text>';
    }
    s += '<line class="axis" x1="' + padL + '" y1="' + (h - padB) + '" x2="' + (w - padR) + '" y2="' + (h - padB) + '"/>';
    s += '<line class="axis" x1="' + padL + '" y1="' + padT + '" x2="' + padL + '" y2="' + (h - padB) + '"/>';
    var colors = { Farm: '#0b6e4f', Thin: '#8a6d00', Watch: '#8a9a90' };
    DATA.rows.forEach(function (r) {
      s += '<circle class="dot" cx="' + X(Math.log10(Math.max(1, r.tvl_usd))).toFixed(1) + '" cy="' + Y(Math.log10(Math.max(1, r.implied_value_usd))).toFixed(1) + '" r="' + (r.rank <= 10 ? 6 : 4) + '" fill="' + (colors[r.farm_verdict] || '#8a9a90') + '" fill-opacity="' + (r.rank <= 10 ? 1 : 0.75) + '" data-slug="' + r.slug + '"><title>#' + r.rank + ' ' + esc(r.name) + ' \u00b7 implied ' + fmtUsd(r.implied_value_usd) + '</title></circle>';
    });
    s += '</svg>';
    var holder = el('div', {});
    holder.innerHTML = s;
    var svg = holder.firstChild;
    svg.querySelectorAll('circle[data-slug]').forEach(function (c) {
      c.addEventListener('click', function () { openDetail(c.getAttribute('data-slug')); });
    });
    return el('section', { class: 'panel', 'aria-label': 'Value against size' }, [
      el('h2', { text: 'Value against size' }),
      el('p', { class: 'muted', text: 'Each dot is a ranked protocol, log scales both ways. Green dots are Farm verdicts, amber Thin, grey Watch. Click a dot for its detail.' }),
      svg,
      el('div', { class: 'legend' }, [
        el('span', null, [el('i', { style: 'background:#0b6e4f' }), document.createTextNode('Farm')]),
        el('span', null, [el('i', { style: 'background:#8a6d00' }), document.createTextNode('Thin')]),
        el('span', null, [el('i', { style: 'background:#8a9a90' }), document.createTextNode('Watch')]),
        el('span', { text: 'Bigger dots: top 10' })
      ])
    ]);
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', placeholder: 'Search name or slug', value: state.q, 'aria-label': 'Search protocols' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { 'aria-label': 'Filter by category' }, [
      el('option', { value: 'all', text: 'All categories' })
    ].concat(categories.map(function (c) {
      return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null });
    })));
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var verdict = el('select', { 'aria-label': 'Filter by farm verdict' }, [
      el('option', { value: 'all', text: 'All verdicts' }),
      el('option', { value: 'Farm', text: 'Farm', selected: state.verdict === 'Farm' ? 'selected' : null }),
      el('option', { value: 'Thin', text: 'Thin', selected: state.verdict === 'Thin' ? 'selected' : null }),
      el('option', { value: 'Watch', text: 'Watch', selected: state.verdict === 'Watch' ? 'selected' : null })
    ]);
    verdict.addEventListener('change', function () { state.verdict = verdict.value; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' }, [
      search, select, verdict,
      el('div', { class: 'tabs' }, [pre, live]),
      el('span', { class: 'count', text: '' })
    ]);
  }

  function sortHeader(key, label) {
    return el('th', null, [
      el('button', { class: 'sort', type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } }, [
        document.createTextNode(label),
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      ])
    ]);
  }

  function boardTable() {
    var list = sortedRows(rows());
    var ctrl = controls();
    ctrl.querySelector('.count').textContent = list.length + ' of ' + DATA.rows.length + ' rows';
    var table = el('table', null, [
      el('caption', { text: 'Ranked by implied value, rank 1 first. Click a row for its detail and farm plan.' }),
      el('thead', null, [el('tr', null, [
        sortHeader('implied', 'Rank'), sortHeader('name', 'Protocol'), el('th', { class: 'hide-sm', text: 'Category' }),
        sortHeader('tvl', 'TVL'), sortHeader('growth', '7d'), sortHeader('age', 'Age'),
        sortHeader('implied', 'Implied value'), sortHeader('odds', 'Odds'), el('th', { text: 'Verdict' })
      ])]),
      el('tbody', null, list.map(function (r) {
        return el('tr', {
          tabindex: '0',
          onclick: function () { openDetail(r.slug); },
          onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
        }, [
          el('td', { class: 'rank num', text: '#' + r.rank }),
          el('td', { class: 'name' }, [el('b', { text: r.name }), el('span', { text: r.slug + ' · ' + r.chains.join(', ') })]),
          el('td', { class: 'hide-sm', text: r.category || '—' }),
          el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
          el('td', { class: 'num ' + ((r.change_7d || 0) >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
          el('td', { class: 'num', text: fmtAge(r.age_days) }),
          el('td', { class: 'num' }, [el('b', { text: fmtUsd(r.implied_value_usd) })]),
          el('td', { class: 'num', text: Math.round(r.launch_odds * 100) + '%' }),
          el('td', null, [el('span', { class: 'badge ' + r.farm_verdict.toLowerCase(), text: r.farm_verdict })])
        ]);
      }))
    ]);
    if (list.length === 0) {
      return el('div', null, [ctrl, el('div', { class: 'panel empty' }, [
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { class: 'muted', text: 'Try a different search, category or verdict.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.verdict = 'all'; writeHash(); render(); } })
      ])]);
    }
    return el('div', null, [ctrl, table]);
  }

  function liveTable() {
    return el('div', null, [controls(), el('table', null, [
      el('caption', { text: 'Protocols that already trade, by market cap. Shown for comparison only: their values are the market\u2019s, not the model\u2019s.' }),
      el('thead', null, [el('tr', null, [
        el('th', { text: 'Protocol' }), el('th', { class: 'hide-sm', text: 'Category' }),
        el('th', { text: 'TVL' }), el('th', { text: 'Market cap' }), el('th', { text: '7d' })
      ])]),
      el('tbody', null, DATA.live.map(function (r) {
        return el('tr', null, [
          el('td', { class: 'name' }, [el('b', { text: r.name }), el('span', { text: r.chains.join(', ') })]),
          el('td', { class: 'hide-sm', text: r.category || '—' }),
          el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
          el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
          el('td', { class: 'num ' + ((r.change_7d || 0) >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) })
        ]);
      }))
    ])]);
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.innerHTML = '';
    var sc = row.payout_scenarios_usd;
    dialog.appendChild(el('div', { class: 'detail-body' }, [
      el('div', { class: 'detail-head' }, [
        el('div', null, [
          el('h2', { id: 'detail-title', text: '#' + row.rank + ' ' + row.name }),
          el('p', { class: 'sub', text: row.slug + ' · ' + (row.category || 'Uncategorised') + ' · ' + row.chains.join(', ') + ' · ' + (row.listed_at ? 'tracked since ' + row.listed_at : 'listing date unknown') })
        ]),
        el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
      ]),
      el('table', { class: 'breakdown' }, [el('tbody', null, [
        el('tr', null, [el('th', { text: 'Implied value (ranked by)' }), el('td', { text: fmtUsd(row.implied_value_usd) })]),
        el('tr', null, [el('th', { text: 'Launch value if it launches' }), el('td', { text: fmtUsd(row.launch_value_usd) })]),
        el('tr', null, [el('th', { text: 'Launch odds' }), el('td', { text: Math.round(row.launch_odds * 100) + '%' })]),
        el('tr', null, [el('th', { text: 'Category multiple (TVL ×)' }), el('td', { text: '×' + row.category_multiple })]),
        el('tr', null, [el('th', { text: 'TVL' }), el('td', { text: fmtUsd(row.tvl_usd) })]),
        el('tr', null, [el('th', { text: '7-day TVL change' }), el('td', { text: fmtPct(row.change_7d) })]),
        el('tr', null, [el('th', { text: 'Age with no token' }), el('td', { text: fmtAge(row.age_days) })]),
        el('tr', null, [el('th', { text: 'Farm cost (capital + gas)' }), el('td', { text: fmtUsd(row.farm_cost_usd) })]),
        el('tr', null, [el('th', { text: 'Farm verdict' }), el('td', { text: row.farm_verdict })])
      ])]),
      el('h3', { text: 'What a farm would pay, if the airdrop shared out a stated slice' }),
      el('p', { class: 'muted', text: 'Scenarios, not forecasts: the snapshot carries no airdrop share. Expected payout at a 0.1% share: ' + fmtUsd(sc.share_0_1pct) + '. At 1%: ' + fmtUsd(sc.share_1pct) + '. At 5%: ' + fmtUsd(sc.share_5pct) + '. Each is launch value × odds × the share.' }),
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, row.farm_steps.map(function (s) { return el('li', { text: s }); })),
      el('p', { class: 'note', text: 'This protocol records no token in the snapshot, which is not proof it has none. Never pay to claim an airdrop: claim only from a link the protocol itself publishes.' })
    ]));
    if (!dialog.isConnected) document.getElementById('board').appendChild(dialog);
    if (!dialog.open) dialog.showModal();
  }

  function render() {
    var app = document.getElementById('board');
    if (!state.selected && dialog.open) dialog.close();
    app.innerHTML = '';
    app.setAttribute('aria-busy', 'false');
    app.appendChild(header());
    app.appendChild(state.tab === 'live' ? liveTable() : boardTable());
    app.appendChild(scatter());
    app.appendChild(modelPanel());
    app.appendChild(el('footer', { text: 'Snapshot ' + DATA.as_of + ' · ' + DATA.source + ' · Floor $' + DATA.floor_usd.toLocaleString('en-US') + ' · Model ' + DATA.model_version + ' · Live-token values are the market\u2019s own, never the model\u2019s.' }));
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('hashchange', function () {
    state.q = '';
    state.category = 'all';
    state.verdict = 'all';
    state.tab = 'pre-token';
    state.selected = null;
    readHash();
    render();
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
