const STORAGE_KEY = 'gaben_forge_v1';

let state = {
  week: '21.12.2026',
  changesSinceExport: 0,
  ownGuild: {
    name: 'Ð3VŁ Chilligans',
    server: '158',
    members: []
  },
  enemies: [],
  rounds: {
    r1: { enemyId: '', top: [], mid: [], bot: [], locked: { top: [], mid: [], bot: [] } },
    r2: { enemyId: '', top: [], mid: [], bot: [], locked: { top: [], mid: [], bot: [] } },
    r3: { enemyId: '', top: [], mid: [], bot: [], locked: { top: [], mid: [], bot: [] } },
    r4: { enemyId: '', top: [], mid: [], bot: [], locked: { top: [], mid: [], bot: [] } },
    r5: { enemyId: '', top: [], mid: [], bot: [], locked: { top: [], mid: [], bot: [] } }
  },
  resultsText: '',
  history: [],
  archives: []
};

let activeTab = 'r1';
let benchOpen = false;
let selectedBenchMemberId = null;

function ensureRoundStructure(rObj) {
  if (!rObj.locked) {
    rObj.locked = { top: [], mid: [], bot: [] };
  }
  ['top', 'mid', 'bot'].forEach(l => {
    if (!Array.isArray(rObj[l])) rObj[l] = [];
    if (!Array.isArray(rObj.locked[l])) rObj.locked[l] = [];
    rObj.locked[l] = rObj.locked[l].filter(id => rObj[l].includes(id));
  });
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state = { ...state, ...parsed };
      ['r1', 'r2', 'r3', 'r4', 'r5'].forEach(rk => {
        if (!state.rounds[rk]) {
          state.rounds[rk] = { enemyId: '', top: [], mid: [], bot: [], locked: { top: [], mid: [], bot: [] } };
        } else {
          ensureRoundStructure(state.rounds[rk]);
        }
      });
    }
  } catch (e) {
    console.error('Load error', e);
  }
}

function saveState(countChange = true) {
  if (countChange) {
    state.changesSinceExport = (state.changesSinceExport || 0) + 1;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  updateExportIndicator();
}

function updateExportIndicator() {
  const warn = state.changesSinceExport >= 25;
  document.getElementById('exportBanner').style.display = warn ? 'flex' : 'none';
  document.getElementById('optionBadge').style.display = warn ? 'block' : 'none';
}

function fmtNum(n) {
  return Math.round(n || 0).toLocaleString('en-US');
}

function fmtM(n) {
  const val = n || 0;
  if (Math.abs(val) >= 1000000) return (val / 1000000).toFixed(2) + 'M';
  return Math.round(val / 1000) + 'K';
}

function fmtK(n) {
  return Math.round((n || 0) / 1000) + 'K';
}

function esc(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function updateWeek(val) {
  state.week = val.trim();
  saveState();
  render();
}

function openOptionModal() {
  document.getElementById('optOwnName').value = state.ownGuild.name;
  document.getElementById('optOwnServer').value = state.ownGuild.server;
  const sel = document.getElementById('archiveSelect');
  sel.innerHTML = state.archives.length
    ? state.archives.map((a, idx) => `<option value="${idx}">Week: ${esc(a.week)} (${esc(a.savedAt)})</option>`).join('')
    : '<option value="">No archived weeks yet</option>';
  document.getElementById('optionModal').classList.add('open');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

function saveOwnGuildInfo() {
  state.ownGuild.name = document.getElementById('optOwnName').value.trim() || 'My Guild';
  state.ownGuild.server = document.getElementById('optOwnServer').value.trim();
  saveState();
  closeModal('optionModal');
  render();
}

function exportData() {
  state.changesSinceExport = 0;
  saveState(false);
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `GabenForge_${state.week.replace(/[^a-zA-Z0-9.-]/g, '_')}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importData(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const imported = JSON.parse(e.target.result);
      state = { ...state, ...imported, changesSinceExport: 0 };
      ['r1', 'r2', 'r3', 'r4', 'r5'].forEach(rk => {
        if (state.rounds[rk]) ensureRoundStructure(state.rounds[rk]);
      });
      saveState(false);
      closeModal('optionModal');
      render();
      alert('Import successful!');
    } catch (err) {
      alert('Invalid JSON file!');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function archiveAndNewWeek() {
  if (!confirm('Close this week? Current data will be saved to Archive, while enemies and round lineups will reset (your guild members and History are kept).')) return;
  const snapshot = JSON.parse(JSON.stringify({
    week: state.week,
    savedAt: new Date().toLocaleDateString('en-GB'),
    ownGuild: state.ownGuild,
    enemies: state.enemies,
    rounds: state.rounds,
    resultsText: state.resultsText
  }));
  state.archives.unshift(snapshot);
  if (state.archives.length > 10) state.archives.pop();

  state.enemies = [];
  ['r1', 'r2', 'r3', 'r4', 'r5'].forEach(r => {
    state.rounds[r] = { enemyId: '', top: [], mid: [], bot: [], locked: { top: [], mid: [], bot: [] } };
  });
  state.resultsText = '';
  saveState();
  closeModal('optionModal');
  render();
}

function loadFromArchive() {
  const idx = document.getElementById('archiveSelect').value;
  if (idx === '' || !state.archives[idx]) return;
  if (!confirm('Load selected archived week? Current unsaved changes will be overwritten.')) return;
  const arch = JSON.parse(JSON.stringify(state.archives[idx]));
  state.week = arch.week;
  state.ownGuild = arch.ownGuild;
  state.enemies = arch.enemies;
  state.rounds = arch.rounds;
  ['r1', 'r2', 'r3', 'r4', 'r5'].forEach(rk => {
    if (state.rounds[rk]) ensureRoundStructure(state.rounds[rk]);
  });
  state.resultsText = arch.resultsText;
  saveState(false);
  closeModal('optionModal');
  render();
}

function addToHistory(name, server) {
  if (!name) return;
  const cleanName = name.trim();
  const cleanSrv = (server || '').trim();
  const existing = state.history.find(h => h.name.toLowerCase() === cleanName.toLowerCase());
  if (existing) {
    existing.lastSeenWeek = state.week;
    if (cleanSrv && !existing.server) existing.server = cleanSrv;
  } else {
    state.history.unshift({ name: cleanName, server: cleanSrv, lastSeenWeek: state.week });
  }
}

function parseOwnMembersText(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const parsed = [];
  lines.forEach((line, idx) => {
    let burst = 0;
    let cleanLine = line;
    if (cleanLine.endsWith('!!')) {
      burst = 2;
      cleanLine = cleanLine.slice(0, -2).trim();
    } else if (cleanLine.endsWith('!')) {
      burst = 1;
      cleanLine = cleanLine.slice(0, -1).trim();
    }

    const m = cleanLine.match(/^(.+?)\s*\(\s*([\d.,]+)\s*k?\s*\/\s*([\d.,]+)\s*k?\s*\)/i);
    if (m) {
      const name = m[1].replace(/=\s*[\d.,]+k?/i, '').trim();
      const atk = Math.round(parseFloat(m[2].replace(',', '.')) * 1000);
      const def = Math.round(parseFloat(m[3].replace(',', '.')) * 1000);
      const prev = state.ownGuild.members.find(om => om.name.toLowerCase() === name.toLowerCase());
      parsed.push({
        id: prev ? prev.id : ('m_' + Date.now() + '_' + idx),
        name,
        atk,
        def,
        total: atk + def,
        burst: burst || (prev ? (prev.burst || 0) : 0)
      });
    }
  });
  parsed.sort((a, b) => a.total - b.total);
  return parsed;
}

function parseEnemyLaneText(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const list = [];
  lines.forEach(line => {
    let burst = 0;
    let cleanLine = line;
    if (cleanLine.endsWith('!!')) {
      burst = 2;
      cleanLine = cleanLine.slice(0, -2).trim();
    } else if (cleanLine.endsWith('!')) {
      burst = 1;
      cleanLine = cleanLine.slice(0, -1).trim();
    }

    const mSplit = cleanLine.match(/^(.+?)\s*(?:\(|[=:-])\s*([\d.,]+)\s*(k)?\s*\/\s*([\d.,]+)\s*(k)?\s*\)?$/i);
    if (mSplit) {
      const name = mSplit[1].trim();
      let atk = parseFloat(mSplit[2].replace(/\s+/g, '').replace(',', '.'));
      let def = parseFloat(mSplit[4].replace(/\s+/g, '').replace(',', '.'));
      if (mSplit[3] || atk < 3000) atk *= 1000;
      if (mSplit[5] || def < 3000) def *= 1000;
      atk = Math.round(atk);
      def = Math.round(def);
      list.push({ name, atk, def, total: atk + def, hasExact: true, burst });
      return;
    }

    const mTotal = cleanLine.match(/^(.+?)\s*[=:-]\s*([\d\s.,]+)(k)?$/i);
    if (mTotal) {
      const name = mTotal[1].trim();
      let numStr = mTotal[2].replace(/\s+/g, '').replace(',', '.');
      let val = parseFloat(numStr);
      if (mTotal[3]) val = val * 1000;
      list.push({ name, atk: 0, def: 0, total: Math.round(val), hasExact: false, burst });
    }
  });
  return list;
}

function switchTab(tab) {
  activeTab = tab;
  selectedBenchMemberId = null;
  document.querySelectorAll('.tab-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  render();
}

function toggleBenchDrawer() {
  benchOpen = !benchOpen;
  const drawer = document.getElementById('benchDrawer');
  if (drawer) drawer.classList.toggle('open', benchOpen);
}

function selectBenchMember(memberId) {
  selectedBenchMemberId = (selectedBenchMemberId === memberId) ? null : memberId;
  render();
}

function assignPlayer(roundKey, memberId, lane) {
  const r = state.rounds[roundKey];
  ensureRoundStructure(r);
  ['top', 'mid', 'bot'].forEach(l => {
    r[l] = r[l].filter(id => id !== memberId);
    r.locked[l] = r.locked[l].filter(id => id !== memberId);
  });
  if (lane && r[lane]) {
    if (r[lane].length >= 10) {
      alert('This lane already has the maximum of 10 players!');
      return;
    }
    r[lane].push(memberId);
  }
    selectedBenchMemberId = null;
    saveState();
    render();
  }

function toggleLockPlayer(roundKey, lane, memberId) {
  const r = state.rounds[roundKey];
  ensureRoundStructure(r);
  if (!r[lane].includes(memberId)) return;
  if (r.locked[lane].includes(memberId)) {
    r.locked[lane] = r.locked[lane].filter(id => id !== memberId);
  } else {
    r.locked[lane].push(memberId);
  }
  saveState();
  render();
}

function cyclePlayerBurst(memberId) {
  const m = state.ownGuild.members.find(x => x.id === memberId);
  if (!m) return;
  m.burst = ((m.burst || 0) + 1) % 3;
  saveState();
  render();
}

function setRoundEnemy(roundKey, enemyId) {
  state.rounds[roundKey].enemyId = enemyId;
  saveState();
  render();
}

function copyFromPrevRound(roundKey) {
  const map = { r2: 'r1', r3: 'r2', r4: 'r3', r5: 'r4' };
  const prev = map[roundKey];
  if (!prev) return;
  if (!confirm(`Copy your lane lineup & locks from ${prev.toUpperCase()}?`)) return;
  ensureRoundStructure(state.rounds[prev]);
  state.rounds[roundKey].top = [...state.rounds[prev].top];
  state.rounds[roundKey].mid = [...state.rounds[prev].mid];
  state.rounds[roundKey].bot = [...state.rounds[prev].bot];
  state.rounds[roundKey].locked = {
    top: [...state.rounds[prev].locked.top],
    mid: [...state.rounds[prev].locked.mid],
    bot: [...state.rounds[prev].locked.bot]
  };
  saveState();
  render();
}

function renderBurstBadge(burst) {
  if (burst === 2) return `<span class="tag-amber" title="11s Fast Destroyer (+30% Atk)">⚡⚡</span>`;
  if (burst === 1) return `<span class="tag-blue" title="Fast Attacker (+15% Atk)">⚡</span>`;
  return '';
}

function renderRound(roundKey) {
  const r = state.rounds[roundKey];
  ensureRoundStructure(r);
  const enemy = state.enemies.find(e => e.id === r.enemyId) || null;
  const memberMap = {};
  state.ownGuild.members.forEach(m => memberMap[m.id] = m);

  const assignedIds = new Set([...r.top, ...r.mid, ...r.bot]);
  const bench = state.ownGuild.members
    .filter(m => !assignedIds.has(m.id))
    .sort((a, b) => a.total - b.total);

  const lanes = [
    { key: 'top', label: 'Top Lane' },
    { key: 'mid', label: 'Middle Lane' },
    { key: 'bot', label: 'Bottom Lane' }
  ];

  let html = `
    <div class="card">
      <div class="card-header">
        <span class="card-title">${roundKey.toUpperCase()} Planner</span>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-sm btn-accent" onclick="openSimModal('${roundKey}')">🧪 AI Sim</button>
          ${roundKey !== 'r1' ? `<button class="btn btn-sm" onclick="copyFromPrevRound('${roundKey}')">📋 Copy Prev</button>` : ''}
        </div>
      </div>

      <select onchange="setRoundEnemy('${roundKey}', this.value)">
        <option value="">-- Select Opponent --</option>
        ${state.enemies.map(e => `<option value="${e.id}" ${e.id === r.enemyId ? 'selected' : ''}>${esc(e.name)} ${e.server ? '(' + esc(e.server) + ')' : ''}</option>`).join('')}
      </select>
    </div>
  `;

  lanes.forEach(ln => {
    const ownList = r[ln.key].map(id => memberMap[id]).filter(Boolean).sort((a, b) => a.total - b.total);
    const ownTotal = ownList.reduce((s, m) => s + m.total, 0);
    const ownAtk = ownList.reduce((s, m) => s + m.atk, 0);
    const ownDef = ownList.reduce((s, m) => s + m.def, 0);

    const enemyList = enemy ? [...(enemy[ln.key] || [])].sort((a, b) => a.total - b.total) : [];
    const enemyTotal = enemyList.reduce((s, p) => s + p.total, 0);
    const diff = ownTotal - enemyTotal;

    html += `
      <div class="lane-box">
        <div class="lane-header">
          <span>${ln.label} (${ownList.length}/10)</span>
          ${enemy ? `<span class="diff-badge ${diff >= 0 ? 'diff-win' : 'diff-lose'}">${diff >= 0 ? '+' : ''}${fmtM(diff)}</span>` : ''}
        </div>
        <div class="lane-stats">
          <span>Own: <b style="color:var(--text)">${fmtM(ownTotal)}</b> <span class="tag-blue">⚔️${fmtK(ownAtk)} / 🛡️${fmtK(ownDef)}</span></span>
          ${enemy ? `<span>Enemy: <b style="color:var(--text)">${fmtM(enemyTotal)}</b> (${enemyList.length})</span>` : ''}
        </div>
        <div class="lane-vs-grid">
          <div>
            <div style="font-size:11px; color:var(--accent); margin-bottom:4px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(state.ownGuild.name)}</div>
            ${ownList.length ? ownList.map((m, i) => {
              const isLocked = r.locked[ln.key].includes(m.id);
              return `
              <div class="player-row ${isLocked ? 'is-locked' : ''}">
                <div class="player-top-line">
                  <span class="player-name-trunc">${i + 1}. ${esc(m.name)} ${renderBurstBadge(m.burst)}</span>
                  <div class="player-actions">
                    <button class="btn btn-xs ${isLocked ? 'btn-amber' : ''}" onclick="toggleLockPlayer('${roundKey}','${ln.key}','${m.id}')">${isLocked ? '🔒' : '🔓'}</button>
                    <button class="btn btn-xs ${m.burst ? 'btn-blue' : ''}" onclick="cyclePlayerBurst('${m.id}')">⚡</button>
                    <button class="btn btn-xs btn-danger" onclick="assignPlayer('${roundKey}','${m.id}','')">✕</button>
                  </div>
                </div>
                <div class="player-sub">
                  <b style="color:var(--text)">${fmtM(m.total)}</b>
                  <span>⚔️${fmtK(m.atk)} 🛡${fmtK(m.def)}</span>
                </div>
              </div>
            `;
            }).join('') : '<div style="font-size:11px; color:var(--muted); padding:6px;">Empty</div>'}
          </div>
          <div>
            <div style="font-size:11px; color:var(--amber); margin-bottom:4px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${enemy ? esc(enemy.name) : 'Opponent'}</div>
            ${enemy ? (enemyList.length ? enemyList.map((p, i) => `
              <div class="player-row">
                <div class="player-top-line">
                  <span class="player-name-trunc">${i + 1}. ${esc(p.name)} ${renderBurstBadge(p.burst)}</span>
                </div>
                <div class="player-sub">
                  <b style="color:var(--text)">${fmtM(p.total)}</b>
                  <span>${p.hasExact ? `⚔️${fmtK(p.atk)} 🛡${fmtK(p.def)}` : '~Est'}</span>
                </div>
              </div>
            `).join('') : '<div style="font-size:11px; color:var(--muted); padding:6px;">No data</div>') : '<div style="font-size:11px; color:var(--muted); padding:6px;">Select above</div>'}
          </div>
        </div>
      </div>
    `;
  });

  html += `
    <div id="benchDrawer" class="bench-drawer ${benchOpen ? 'open' : ''}">
      <div class="bench-bar" onclick="toggleBenchDrawer()">
        <span>👥 Bench / Available (${bench.length})</span>
        <span style="color:var(--accent); font-size:12px;">${benchOpen ? '▼ Hide' : '▲ Tap to Assign'}</span>
      </div>
      <div class="bench-content">
        ${bench.length ? bench.map(m => {
          const isSelected = selectedBenchMemberId === m.id;
          return `
          <div class="bench-item" style="flex-direction:column; align-items:stretch;">
            <div style="display:flex; justify-content:space-between; align-items:center; cursor:pointer;" onclick="selectBenchMember('${m.id}')">
              <div>
                <b>${esc(m.name)}</b> ${renderBurstBadge(m.burst)}
                <div style="font-size:11px; color:var(--muted);">${fmtM(m.total)} (⚔️${fmtK(m.atk)} / 🛡${fmtK(m.def)})</div>
              </div>
              <button class="btn btn-xs ${m.burst ? 'btn-blue' : ''}" onclick="event.stopPropagation(); cyclePlayerBurst('${m.id}')">⚡</button>
            </div>
            ${isSelected ? `
              <div class="bench-assign-btns">
                <button class="btn btn-accent" onclick="assignPlayer('${roundKey}','${m.id}','top')">+ Top</button>
                <button class="btn btn-accent" onclick="assignPlayer('${roundKey}','${m.id}','mid')">+ Mid</button>
                <button class="btn btn-accent" onclick="assignPlayer('${roundKey}','${m.id}','bot')">+ Bot</button>
              </div>
            ` : ''}
          </div>
        `;
        }).join('') : '<div style="font-size:12px; color:var(--muted); padding-top:8px;">All players assigned!</div>'}
      </div>
    </div>
  `;

  return html;
}
function renderGuilds() {
  const ownTotal = state.ownGuild.members.reduce((s, m) => s + m.total, 0);
  let html = `
    <div class="card">
      <div class="card-header">
        <span class="card-title">🛡️ ${esc(state.ownGuild.name)} ${state.ownGuild.server ? '(' + esc(state.ownGuild.server) + ')' : ''}</span>
        <button class="btn btn-sm btn-accent" onclick="openOwnMembersModal()">Members (${state.ownGuild.members.length})</button>
      </div>
      <div style="font-size:12px; color:var(--muted);">
        Total Power: <b style="color:var(--text)">${fmtNum(ownTotal)}</b> | Format: <code>Name (756K / 741K)</code> + optional <code>!</code> / <code>!!</code>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <span class="card-title">⚔️ Opponent Guilds (Weekly Group)</span>
        <button class="btn btn-sm btn-accent" onclick="openNewEnemyModal()">+ New Guild</button>
      </div>
      ${state.enemies.length ? state.enemies.map(e => {
        const tSum = (e.top || []).reduce((s, p) => s + p.total, 0);
        const mSum = (e.mid || []).reduce((s, p) => s + p.total, 0);
        const bSum = (e.bot || []).reduce((s, p) => s + p.total, 0);
        return `
          <div class="lane-box" style="margin-bottom:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div>
                <b>${esc(e.name)}</b> ${e.server ? `<span style="color:var(--slate-blue)">(${esc(e.server)})</span>` : ''}
                <div style="font-size:11px; color:var(--muted); margin-top:2px;">
                  T: ${fmtNum(tSum)} | M: ${fmtNum(mSum)} | B: ${fmtNum(bSum)}
                </div>
              </div>
              <div style="display:flex; gap:5px;">
                <button class="btn btn-sm btn-accent" onclick="openEnemyMembersModal('${e.id}')">Members</button>
                <button class="btn btn-sm btn-danger" onclick="deleteEnemy('${e.id}')">🗑️</button>
              </div>
            </div>
          </div>
        `;
      }).join('') : '<div style="font-size:12px; color:var(--muted);">No opponents added this week yet. Tap <b>+ New Guild</b> to add one!</div>'}
    </div>
  `;
  return html;
}

function openOwnMembersModal() {
  document.getElementById('membersModalTitle').innerText = `${state.ownGuild.name} — Members`;
  const existingLines = state.ownGuild.members.map(m => {
    const suffix = m.burst === 2 ? ' !!' : (m.burst === 1 ? ' !' : '');
    return `${m.name} (${Math.round(m.atk / 1000)}K / ${Math.round(m.def / 1000)}K)${suffix}`;
  }).join('\n');
  document.getElementById('membersModalBody').innerHTML = `
    <label>Paste guild members (add <code>!</code> for fast or <code>!!</code> for 11s destroyer):</label>
    <textarea id="ownMembersTextarea" style="min-height:220px;" placeholder="Bella (777K / 828K)
Gaben (756K / 741K) !!">${esc(existingLines)}</textarea>
    <button class="btn btn-accent" style="margin-top:10px; width:100%;" onclick="saveOwnMembers()">Save & Sort</button>
  `;
  document.getElementById('membersModal').classList.add('open');
}

function saveOwnMembers() {
  const txt = document.getElementById('ownMembersTextarea').value;
  state.ownGuild.members = parseOwnMembersText(txt);
  const validIds = new Set(state.ownGuild.members.map(m => m.id));
  ['r1', 'r2', 'r3', 'r4', 'r5'].forEach(r => {
    ensureRoundStructure(state.rounds[r]);
    ['top', 'mid', 'bot'].forEach(l => {
      state.rounds[r][l] = state.rounds[r][l].filter(id => validIds.has(id));
      state.rounds[r].locked[l] = state.rounds[r].locked[l].filter(id => validIds.has(id));
    });
  });
  saveState();
  closeModal('membersModal');
  render();
}

function openNewEnemyModal() {
  document.getElementById('membersModalTitle').innerText = '+ New Guild (Opponent)';
  document.getElementById('membersModalBody').innerHTML = `
    <label>Guild Name</label>
    <input type="text" id="newEnemyName" placeholder="e.g. Fairy Tail">
    <label>Server (optional)</label>
    <input type="text" id="newEnemyServer" placeholder="e.g. 83">
    <button class="btn btn-accent" style="margin-top:12px; width:100%;" onclick="createEnemy()">Create</button>
  `;
  document.getElementById('membersModal').classList.add('open');
}

function createEnemy() {
  const name = document.getElementById('newEnemyName').value.trim();
  const server = document.getElementById('newEnemyServer').value.trim();
  if (!name) return alert('Please enter the guild name!');
  const id = 'en_' + Date.now();
  state.enemies.push({ id, name, server, top: [], mid: [], bot: [] });
  addToHistory(name, server);
  saveState();
  closeModal('membersModal');
  render();
  openEnemyMembersModal(id);
}

function openEnemyMembersModal(enemyId) {
  const enemy = state.enemies.find(e => e.id === enemyId);
  if (!enemy) return;
  document.getElementById('membersModalTitle').innerText = `${enemy.name} — Lanes`;
  const toTxt = (arr) => (arr || []).map(p => {
    const suffix = p.burst === 2 ? ' !!' : (p.burst === 1 ? ' !' : '');
    if (p.hasExact && p.atk > 0 && p.def > 0) {
      return `${p.name} (${Math.round(p.atk / 1000)}K / ${Math.round(p.def / 1000)}K)${suffix}`;
    }
    return `${p.name} = ${p.total}${suffix}`;
  }).join('\n');

  document.getElementById('membersModalBody').innerHTML = `
    <div style="font-size:11px; color:var(--muted); margin-bottom:6px;">
      Supports both exact <code>Name (260K / 242K)</code> and total <code>Name = 502076</code> (optional <code>!</code> / <code>!!</code>).
    </div>
    <label>Top Lane</label>
    <textarea id="enTopTxt" placeholder="dtronn (260K / 242K)
player2 = 480000">${esc(toTxt(enemy.top))}</textarea>
    <label>Middle Lane</label>
    <textarea id="enMidTxt" placeholder="kriogen (410K / 357K)">${esc(toTxt(enemy.mid))}</textarea>
    <label>Bottom Lane</label>
    <textarea id="enBotTxt" placeholder="Armari = 931095">${esc(toTxt(enemy.bot))}</textarea>
    <button class="btn btn-accent" style="margin-top:10px; width:100%;" onclick="saveEnemyMembers('${enemy.id}')">Save</button>
  `;
  document.getElementById('membersModal').classList.add('open');
}

function saveEnemyMembers(enemyId) {
  const enemy = state.enemies.find(e => e.id === enemyId);
  if (!enemy) return;
  enemy.top = parseEnemyLaneText(document.getElementById('enTopTxt').value);
  enemy.mid = parseEnemyLaneText(document.getElementById('enMidTxt').value);
  enemy.bot = parseEnemyLaneText(document.getElementById('enBotTxt').value);
  saveState();
  closeModal('membersModal');
  render();
}

function deleteEnemy(enemyId) {
  if (!confirm('Delete this opponent from the current week?')) return;
  state.enemies = state.enemies.filter(e => e.id !== enemyId);
  ['r1', 'r2', 'r3', 'r4', 'r5'].forEach(r => {
    if (state.rounds[r].enemyId === enemyId) state.rounds[r].enemyId = '';
  });
  saveState();
  render();
}

let resultsFilter = '';

function updateResultsText(val) {
  state.resultsText = val;
  saveState();
  render();
}

function renderResults() {
  const lines = (state.resultsText || '').split('\n').map(l => l.trim()).filter(Boolean);
  const q = resultsFilter.toLowerCase();
  const filteredHtml = lines.map(line => {
    if (/^round\s*\d+/i.test(line)) {
      return `<div class="match-round">${esc(line)}</div>`;
    }
    if (q && !line.toLowerCase().includes(q)) return '';
    return `<div class="match-line">${esc(line)}</div>`;
  }).join('');

  return `
    <div class="card">
      <div class="card-header">
        <span class="card-title">🏆 Weekly Results</span>
      </div>
      <label>Paste match results (e.g. Round 1, Guild A vs Guild B):</label>
      <textarea placeholder="Round 1
Ð3VŁ Chilligans vs Fairy Tail - Win (2-1)" onchange="updateResultsText(this.value)">${esc(state.resultsText)}</textarea>
      <input type="text" style="margin-top:10px;" placeholder="Filter results..." value="${esc(resultsFilter)}" oninput="resultsFilter=this.value; render()">
      <div style="margin-top:10px;">
        ${filteredHtml || '<div style="font-size:12px; color:var(--muted);">No results entered yet.</div>'}
      </div>
    </div>
  `;
}

let historyFilter = '';

function renderHistory() {
  const q = historyFilter.toLowerCase();
  const list = state.history.filter(h =>
    h.name.toLowerCase().includes(q) || (h.server && h.server.includes(q))
  );

  return `
    <div class="card">
      <div class="card-header">
        <span class="card-title">📚 Guild History (${state.history.length} guilds)</span>
      </div>
      <input type="text" placeholder="Search by guild name or server number..." value="${esc(historyFilter)}" oninput="historyFilter=this.value; renderHistoryListOnly()">
      <div id="historyListContainer" style="margin-top:10px;">
        ${list.length ? list.map((h, idx) => `
          <div class="player-row" style="flex-direction:row; justify-content:space-between; align-items:center;">
            <div class="player-info">
              <span><b>${esc(h.name)}</b> ${h.server ? `<span style="color:var(--slate-blue)">(${esc(h.server)})</span>` : ''}</span>
              <span class="player-sub">Last seen: ${esc(h.lastSeenWeek || '-')}</span>
            </div>
            <button class="btn btn-sm btn-danger" onclick="deleteHistoryItem(${idx})">✕</button>
          </div>
        `).join('') : '<div style="font-size:12px; color:var(--muted);">No guilds recorded in database yet.</div>'}
      </div>
    </div>
  `;
}

function renderHistoryListOnly() {
  const q = historyFilter.toLowerCase();
  const container = document.getElementById('historyListContainer');
  if (!container) return;
  const list = state.history.filter(h =>
    h.name.toLowerCase().includes(q) || (h.server && h.server.includes(q))
  );
  container.innerHTML = list.length ? list.map((h, idx) => `
    <div class="player-row" style="flex-direction:row; justify-content:space-between; align-items:center;">
      <div class="player-info">
        <span><b>${esc(h.name)}</b> ${h.server ? `<span style="color:var(--slate-blue)">(${esc(h.server)})</span>` : ''}</span>
        <span class="player-sub">Last seen: ${esc(h.lastSeenWeek || '-')}</span>
      </div>
      <button class="btn btn-sm btn-danger" onclick="deleteHistoryItem(${idx})">✕</button>
    </div>
  `).join('') : '<div style="font-size:12px; color:var(--muted);">No matching guilds.</div>';
}

function deleteHistoryItem(idx) {
  if (!confirm('Remove this guild from History?')) return;
  state.history.splice(idx, 1);
  saveState();
  render();
}

let lastSimProposal = null;

function openSimModal(roundKey) {
  const r = state.rounds[roundKey];
  ensureRoundStructure(r);
  const enemy = state.enemies.find(e => e.id === r.enemyId);
  if (!enemy) {
    alert('Please select an opponent first!');
    return;
  }
  if (state.ownGuild.members.length < 3) {
    alert('Please add your guild members in the Guilds tab first!');
    return;
  }

  document.getElementById('simModal').classList.add('open');
  document.getElementById('simModalBody').innerHTML = `
    <div style="text-align:center; padding:20px; color:var(--accent);">
      ⏳ Running Forge Monte Carlo simulations...
    </div>
  `;

  setTimeout(() => {
    const memberMap = {};
    state.ownGuild.members.forEach(m => memberMap[m.id] = m);

    const currentLineup = {
      top: r.top.map(id => memberMap[id]).filter(Boolean),
      mid: r.mid.map(id => memberMap[id]).filter(Boolean),
      bot: r.bot.map(id => memberMap[id]).filter(Boolean)
    };

    const hasCurrent = (currentLineup.top.length + currentLineup.mid.length + currentLineup.bot.length) > 0;
    const currentStats = hasCurrent ? evaluateLineup(currentLineup, enemy, 2500, false) : null;
    const currentWorst = hasCurrent ? evaluateWorstCasePermutation(currentLineup, enemy, 350) : null;

    const lockedCount = r.locked.top.length + r.locked.mid.length + r.locked.bot.length;
    const best = findBest2Plus1Lineup(state.ownGuild.members, enemy, r.locked);
    lastSimProposal = best ? best.lineup : null;

    const formatLaneText = (title, arr) => {
      const sorted = [...arr].sort((a, b) => a.total - b.total);
      return `=== ${title} (${sorted.length}) ===\n` + sorted.map((m, i) => `${i + 1}. ${m.name} (${fmtK(m.atk)} / ${fmtK(m.def)})`).join('\n');
    };

    const copyableText = best ? [
      formatLaneText('TOP LANE', best.lineup.top),
      formatLaneText('MIDDLE LANE', best.lineup.mid),
      formatLaneText('BOTTOM LANE', best.lineup.bot)
    ].join('\n\n') : '';

    document.getElementById('simModalBody').innerHTML = `
      ${currentStats ? `
        <div class="card" style="background:var(--card-alt); margin-bottom:10px;">
          <div style="font-weight:700; margin-bottom:4px;">📊 Current Lineup Reality Check</div>
          <div class="sim-metric-grid">
            <div class="sim-metric-box">
              <div class="sim-metric-label">Known Lanes</div>
              <div class="sim-metric-val" style="color:${currentStats.winRate >= 50 ? 'var(--win)' : 'var(--lose)'};">${currentStats.winRate.toFixed(1)}%</div>
            </div>
            <div class="sim-metric-box">
              <div class="sim-metric-label">Worst-Case (${currentWorst.worstPermLabel})</div>
              <div class="sim-metric-val" style="color:${currentWorst.worstRate >= 50 ? 'var(--amber)' : 'var(--lose)'};">${currentWorst.worstRate.toFixed(1)}%</div>
            </div>
            <div class="sim-metric-box">
              <div class="sim-metric-label">Top / Mid / Bot</div>
              <div class="sim-metric-val" style="font-size:12px;">${currentStats.topRate.toFixed(0)}% / ${currentStats.midRate.toFixed(0)}% / ${currentStats.botRate.toFixed(0)}%</div>
            </div>
          </div>
        </div>
      ` : ''}

      ${best ? `
        <div class="card" style="background:var(--card-alt); border-color:var(--accent);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span style="font-weight:700; color:var(--accent);">🧪 Recommended 2+1 Lineup</span>
            ${lockedCount > 0 ? `<span class="tag-amber">🔒 ${lockedCount} locked</span>` : ''}
          </div>
          <div class="sim-metric-grid">
            <div class="sim-metric-box">
              <div class="sim-metric-label">Known Lanes</div>
              <div class="sim-metric-val" style="color:var(--win);">${best.stats.winRate.toFixed(1)}%</div>
            </div>
            <div class="sim-metric-box">
              <div class="sim-metric-label">Random Shuffle</div>
              <div class="sim-metric-val" style="color:var(--slate-blue);">${best.shuffleStats.winRate.toFixed(1)}%</div>
            </div>
            <div class="sim-metric-box">
              <div class="sim-metric-label">Worst-Case (${best.worstCase.worstPermLabel})</div>
              <div class="sim-metric-val" style="color:var(--amber);">${best.worstCase.worstRate.toFixed(1)}%</div>
            </div>
          </div>
          <div style="font-size:11px; color:var(--muted); margin-top:6px;">
            Lane Win Odds — Top: <b style="color:var(--text)">${best.stats.topRate.toFixed(0)}%</b> | Mid: <b style="color:var(--text)">${best.stats.midRate.toFixed(0)}%</b> | Bot: <b style="color:var(--text)">${best.stats.botRate.toFixed(0)}%</b>
          </div>

          <button class="btn btn-accent" style="width:100%; margin-top:10px;" onclick="applySimProposal('${roundKey}')">
            ✅ Apply Lineup to ${roundKey.toUpperCase()}
          </button>

          <label style="margin-top:10px;">Copyable Lineup List:</label>
          <textarea readonly style="min-height:150px; font-size:11px;">${esc(copyableText)}</textarea>
        </div>
      ` : ''}
    `;
  }, 50);
}

function applySimProposal(roundKey) {
  if (!lastSimProposal) return;
  state.rounds[roundKey].top = lastSimProposal.top.map(m => m.id);
  state.rounds[roundKey].mid = lastSimProposal.mid.map(m => m.id);
  state.rounds[roundKey].bot = lastSimProposal.bot.map(m => m.id);
  saveState();
  closeModal('simModal');
  render();
}

function render() {
  document.getElementById('weekInput').value = state.week;
  const main = document.getElementById('appMain');
  if (['r1', 'r2', 'r3', 'r4', 'r5'].includes(activeTab)) {
    main.innerHTML = renderRound(activeTab);
  } else if (activeTab === 'guilds') {
    main.innerHTML = renderGuilds();
  } else if (activeTab === 'results') {
    main.innerHTML = renderResults();
  } else if (activeTab === 'history') {
    main.innerHTML = renderHistory();
  }
}

loadState();
updateExportIndicator();
render();
