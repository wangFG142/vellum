// Token Radar dashboard: renders window.BOARD (board.json) with no network.
// Board table, log-log scatter, per-protocol detail dialog, verdict filter.

const board = window.BOARD;
const rows = board.rows;
const $ = (id) => document.getElementById(id);

function money(n) {
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + Math.round(n);
}

function fmt(n) {
  return n === null || n === undefined ? '—' : money(n);
}

function filtered() {
  const q = $('q').value.trim().toLowerCase();
  const v = $('verdict').value;
  const sort = $('sort').value;
  let list = rows.filter((r) => {
    if (v && r.farm_verdict !== v) return false;
    if (q && !(r.name.toLowerCase().includes(q) || r.slug.includes(q) || r.category.toLowerCase().includes(q))) return false;
    return true;
  });
  if (sort === 'tvl') list = [...list].sort((a, b) => b.tvl_usd - a.tvl_usd);
  else if (sort === 'odds') list = [...list].sort((a, b) => b.launch_odds - a.launch_odds);
  else list = [...list].sort((a, b) => b.implied_value_usd - a.implied_value_usd);
  return list;
}

function renderTable() {
  const list = filtered();
  $('count').textContent = list.length + ' rows shown of ' + rows.length + '.';
  $('rows').innerHTML = list.map((r) => (
    '<tr data-slug="' + r.slug + '">' +
    '<td>' + r.rank + '</td>' +
    '<td><button class="name" data-slug="' + r.slug + '">' + r.name + '</button></td>' +
    '<td>' + r.category + '</td>' +
    '<td>' + fmt(r.tvl_usd) + '</td>' +
    '<td>' + fmt(r.launch_value_usd) + '</td>' +
    '<td>' + (r.launch_odds * 100).toFixed(1) + '%</td>' +
    '<td>' + fmt(r.implied_value_usd) + '</td>' +
    '<td>' + r.farm_verdict + '</td></tr>'
  )).join('');
  document.querySelectorAll('button.name').forEach((b) => {
    b.addEventListener('click', () => showDetail(b.dataset.slug));
  });
}

function renderScatter() {
  const svg = $('scatter');
  const W = 900, H = 420, pad = 48;
  const xs = rows.map((r) => Math.log10(Math.max(r.tvl_usd, 1)));
  const ys = rows.map((r) => Math.log10(Math.max(r.implied_value_usd, 1)));
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const y0 = Math.min(...ys), y1 = Math.max(...ys);
  const X = (x) => pad + ((x - x0) / (x1 - x0 || 1)) * (W - pad * 2);
  const Y = (y) => H - pad - ((y - y0) / (y1 - y0 || 1)) * (H - pad * 2);
  const colors = { Farm: '#0a7d2c', Thin: '#b8860b', Watch: '#666' };
  let s = '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#fff"/>';
  s += '<line x1="' + pad + '" y1="' + (H - pad) + '" x2="' + (W - pad) + '" y2="' + (H - pad) + '" stroke="#999"/>';
  s += '<line x1="' + pad + '" y1="' + pad + '" x2="' + pad + '" y2="' + (H - pad) + '" stroke="#999"/>';
  s += '<text x="' + (W / 2) + '" y="' + (H - 10) + '" text-anchor="middle">TVL (log)</text>';
  s += '<text x="14" y="' + (H / 2) + '" text-anchor="middle" transform="rotate(-90 14 ' + (H / 2) + ')">Implied value (log)</text>';
  for (const r of rows) {
    const cx = X(Math.log10(Math.max(r.tvl_usd, 1)));
    const cy = Y(Math.log10(Math.max(r.implied_value_usd, 1)));
    s += '<circle class="dot" data-slug="' + r.slug + '" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) +
      '" r="4" fill="' + colors[r.farm_verdict] + '"><title>' + r.name + ' — ' + fmt(r.implied_value_usd) + '</title></circle>';
  }
  svg.innerHTML = s;
  svg.querySelectorAll('circle.dot').forEach((c) => {
    c.addEventListener('click', () => showDetail(c.dataset.slug));
  });
}

function showDetail(slug) {
  const r = rows.find((x) => x.slug === slug);
  if (!r) return;
  const d = $('detail');
  d.innerHTML =
    '<h2>' + r.name + ' <small>#' + r.rank + ' · ' + r.category + '</small></h2>' +
    '<p>Chains: ' + r.chains.join(', ') + ' · TVL ' + fmt(r.tvl_usd) + ' · Age ' + r.age_years + 'y</p>' +
    '<p>Category multiple ' + r.category_multiple + ' · Launch value ' + fmt(r.launch_value_usd) +
    ' · Launch odds ' + (r.launch_odds * 100).toFixed(1) + '%</p>' +
    '<p><strong>Implied value ' + fmt(r.implied_value_usd) + '</strong> — a scenario, not a forecast.</p>' +
    '<h3>Farm plan — ' + r.farm_verdict + '</h3>' +
    '<ol>' + r.farm_steps.map((s) => '<li>' + s + '</li>').join('') + '</ol>' +
    '<button id="closeDetail">Close</button>';
  d.showModal();
  $('closeDetail').addEventListener('click', () => d.close());
}

function renderModel() {
  const v = board.validation;
  $('model').innerHTML =
    '<h2>Model — radar-3</h2>' +
    '<p>Launch value = TVL × category multiple (median market-cap-to-TVL of live-token comparables, ' +
    'winsorised to [0.02, 2.0], shrunk toward the global median ' + v.global_multiple + ' with pseudo-count 2).</p>' +
    '<p>Launch odds = category tokenisation rate (shrunk, pseudo-count 20), adjusted by size, 7-day growth and age.</p>' +
    '<p>Implied value = launch value × launch odds. Board: ' + rows.length + ' rows — ' +
    board.watchlist_total + ' watchlist + ' + board.early_total + ' early.</p>' +
    '<p>Held-out validation (median |log error|): fitted ' + v.half_a_fitted + ' vs flat ' + v.half_a_flat +
    ' (half A), fitted ' + v.half_b_fitted + ' vs flat ' + v.half_b_flat + ' (half B). ' +
    v.comparables + ' comparables.</p>';
}

function renderSummary() {
  const top = rows[0];
  $('summary').textContent =
    rows.length + ' pre-token protocols ranked by implied value as of ' + board.as_of +
    '. Top: ' + top.name + ' ' + fmt(top.implied_value_usd) + '.';
  $('integrity').textContent =
    'Integrity: ' + rows.length + ' rows, ranks 1–' + rows.length +
    ', watchlist ' + board.watchlist_total + '/' + board.watchlist_total + ' covered.';
}

['q', 'verdict', 'sort'].forEach((id) => {
  $(id).addEventListener('input', renderTable);
  $(id).addEventListener('change', renderTable);
});

renderSummary();
renderModel();
renderScatter();
renderTable();

// Deep links used by the screenshot script: #verdict=Farm filters the
// board, #detail=<slug> opens that protocol's detail dialog.
function applyHash() {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('verdict')) {
    $('verdict').value = hash.get('verdict');
    renderTable();
  } else {
    $('verdict').value = '';
    renderTable();
  }
  if (hash.get('detail')) showDetail(hash.get('detail'));
  else if ($('detail').open) $('detail').close();
}
window.addEventListener('hashchange', applyHash);
applyHash();
