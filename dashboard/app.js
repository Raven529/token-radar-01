(() => {
  const data = window.RADAR;
  if (!data) { document.querySelector('main').textContent = 'Radar data could not be loaded.'; return; }
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? 'Not recorded').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = n => n == null ? 'Not recorded' : '$' + (Math.abs(n) >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.abs(n) >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : n.toFixed(0));
  const factor = n => n.toFixed(3) + '×';
  const options = (id, values) => values.sort((a,b) => a.localeCompare(b)).forEach(v => { const o = document.createElement('option'); o.value = v; o.textContent = v; $(id).append(o); });
  options('category', [...new Set(data.rows.map(r => r.category).filter(Boolean))]);
  options('chain', [...new Set(data.rows.flatMap(r => r.chains))]);
  $('asof').textContent = 'Snapshot · ' + data.as_of;
  $('total').textContent = data.rows.length;
  $('peer-summary').textContent = `${data.model.global_count} tokenized peers · OLS fit · leave-one-out validated`;
  let sort = 'rank', direction = 1;
  function renderBoard() {
    const query = $('search').value.trim().toLowerCase(), cat = $('category').value, chain = $('chain').value;
    const rows = data.rows.filter(r => (!cat || r.category === cat) && (!chain || r.chains.includes(chain)) && (!$('watchlist').checked || r.watchlist) && (!query || `${r.name} ${r.slug}`.toLowerCase().includes(query)));
    const value = r => sort === 'ratio' ? r.implied_value_usd / r.tvl_usd : sort === 'chains' ? r.chains.join(', ') : r[sort];
    rows.sort((a,b) => { const x=value(a), y=value(b); if (x == null) return y == null ? a.rank-b.rank : 1; if (y == null) return -1; return (typeof x === 'number' ? x-y : String(x).localeCompare(String(y))) * direction || a.rank-b.rank; });
    $('count').textContent = `${rows.length} of ${data.rows.length} protocols`;
    $('empty').hidden = rows.length > 0;
    $('rows').innerHTML = rows.map(r => `<tr data-slug="${esc(r.slug)}"><td>${r.rank}</td><td><button class="protocol-link" data-detail="${esc(r.slug)}">${esc(r.name)}${r.watchlist ? '<span class="watch" title="Watchlist">★</span>' : ''}<span class="slug">${esc(r.slug)}</span></button></td><td title="${esc(r.category)}">${esc(r.category)}</td><td title="${esc(r.chains.join(', ') || 'Not recorded')}">${esc(r.chains.join(', ') || 'Not recorded')}</td><td>${money(r.tvl_usd)}</td><td class="${r.change_7d == null ? '' : r.change_7d >= 0 ? 'positive' : 'negative'}">${r.change_7d == null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(2) + '%'}</td><td class="value">${money(r.implied_value_usd)}</td><td>${factor(r.implied_value_usd / r.tvl_usd)}</td></tr>`).join('');
    document.querySelectorAll('[data-sort]').forEach(b => { b.classList.toggle('active', b.dataset.sort === sort); b.textContent = b.textContent.replace(/ [↑↓]$/, '') + (b.dataset.sort === sort ? direction === 1 ? ' ↑' : ' ↓' : ''); b.parentElement.setAttribute('aria-sort', b.dataset.sort === sort ? direction === 1 ? 'ascending' : 'descending' : 'none'); });
  }
  const fact = (label, val) => `<div class="fact"><span>${label}</span><strong>${esc(val)}</strong></div>`;
  function renderDetail(row) {
    const m = row.model, peer = row.category && data.model.categories[row.category];
    $('detail').innerHTML = `<div class="detail-head"><div><p class="kicker">RANK ${row.rank} ${row.watchlist ? ' / WATCHLIST' : ''}</p><h1>${esc(row.name)}</h1><p>${esc(row.slug)} · ${esc(row.category)} · ${esc(row.chains.join(', ') || 'No chains recorded')}</p></div><div class="detail-value">Implied value<strong>${money(row.implied_value_usd)}</strong></div></div><div class="detail-grid"><section class="panel"><h2>Snapshot</h2><div class="facts">${fact('Name',row.name)}${fact('Slug',row.slug)}${fact('Category',row.category)}${fact('Chains',row.chains.join(', ') || null)}${fact('TVL',money(row.tvl_usd))}${fact('7-day change',row.change_7d == null ? null : row.change_7d + '%')}${fact('Market cap',row.mcap_usd == null ? null : money(row.mcap_usd))}${fact('Listed at',row.listed_at)}${fact('Gecko ID',row.gecko_id)}${fact('Symbol',row.symbol)}</div></section><section class="panel"><h2>Model factors</h2><div class="facts">${fact('Predicted value / TVL',factor(m.multiple))}${fact('Peer basis',peer ? `${peer.count} category peers · shrunk offset` : 'Global intercept')}${fact('Growth factor',factor(m.growth_factor))}${fact('Maturity factor',factor(m.maturity_factor))}${fact('Years since listing',m.years.toFixed(2))}${fact('Breadth factor',factor(m.breadth_factor))}${fact('Held-out error (fitted)',data.model.validation.fitted_median_abs_log_error.toFixed(4))}${fact('Held-out error (v1 hand-set)',data.model.validation.v1_median_abs_log_error.toFixed(4))}${fact('Raw estimate',money(m.implied_raw))}${fact('Value / TVL',factor(row.implied_value_usd / row.tvl_usd))}</div></section><section class="panel wide"><h2>Farm plan</h2><p>Suggested actions to research and assess against your own risk tolerance.</p><ol class="steps">${row.farm_steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></section></div>`;
  }
  function route() {
    const hash = location.hash.slice(1), split = hash.indexOf('='), key = split < 0 ? '' : hash.slice(0,split); let val = '';
    try { val = split < 0 ? '' : decodeURIComponent(hash.slice(split+1)); } catch { val = ''; }
    const row = key === 'detail' && data.rows.find(r => r.slug === val);
    $('board-view').hidden = !!row; $('detail-view').hidden = !row;
    if (row) { renderDetail(row); window.scrollTo(0,0); }
    else { if (key === 'cat') $('category').value = val; renderBoard(); }
  }
  document.querySelectorAll('[data-sort]').forEach(b => b.addEventListener('click', () => { const next = b.dataset.sort; direction = sort === next ? -direction : ['tvl_usd','change_7d','implied_value_usd','ratio'].includes(next) ? -1 : 1; sort = next; renderBoard(); }));
  ['search','category','chain','watchlist'].forEach(id => $(id).addEventListener(id === 'search' ? 'input' : 'change', () => { if (id === 'category') history.replaceState(null, '', $('category').value ? '#cat=' + encodeURIComponent($('category').value) : location.pathname + location.search); renderBoard(); }));
  $('rows').addEventListener('click', e => { const tr = e.target.closest('tr'); if (tr) location.hash = 'detail=' + encodeURIComponent(tr.dataset.slug); });
  $('back').addEventListener('click', () => { location.hash = $('category').value ? 'cat=' + encodeURIComponent($('category').value) : ''; if (!location.hash) route(); });
  window.addEventListener('hashchange', route); route();
})();
