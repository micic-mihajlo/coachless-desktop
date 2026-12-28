const state = {
  rank: "emerald_plus",
  champion: "Kog'Maw",
  role: "bot",
  champions: [],
  tierRows: [],
  funBuilds: [],
  lastLcuKey: "",
  cmdIndex: 0,
  cmdFiltered: [],
};

const $ = (id) => document.getElementById(id);

function switchTab(tabName) {
  document.querySelectorAll(".nav-item").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabName);
  });
  document.querySelectorAll(".view").forEach((v) => {
    v.classList.toggle("active", v.id === `view-${tabName}`);
  });
  if (tabName === "roulette" && state.funBuilds.length === 0) loadFunBuilds();
  if (tabName === "tierlist" && state.tierRows.length === 0) loadTierList();
}

function img(src, alt = "", cls = "") {
  if (!src) return "";
  return `<img src="${src}" alt="${alt}" class="${cls}" loading="lazy" />`;
}

function tierClass(tier) {
  const t = String(tier || "").toUpperCase();
  if (t === "S+") return "tier-sp";
  if (t === "S") return "tier-s";
  if (t === "A") return "tier-a";
  if (t === "B") return "tier-b";
  return "tier-c";
}

function fmtWpa(wpa) {
  if (wpa === null || wpa === undefined) return "";
  const cls = wpa >= 0 ? "pos" : "neg";
  const sign = wpa >= 0 ? "+" : "";
  return `<span class="stat-num ${cls}">${sign}${wpa.toFixed(2)}</span>`;
}

function wireSegmented(containerId, hiddenId, onChange) {
  const el = $(containerId);
  if (!el) return;
  el.querySelectorAll(".seg").forEach((btn) => {
    btn.addEventListener("click", () => {
      el.querySelectorAll(".seg").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      $(hiddenId).value = btn.dataset.role;
      if (onChange) onChange(btn.dataset.role);
    });
  });
}

function setSegmented(containerId, hiddenId, val) {
  const norm = val === "adc" ? "bot" : val;
  $(hiddenId).value = norm;
  const el = $(containerId);
  if (!el) return;
  el.querySelectorAll(".seg").forEach((b) => {
    b.classList.toggle("active", b.dataset.role === norm);
  });
}

function renderBuildsHTML(data) {
  if (!data) return "";
  const vsHtml = data.vs
    ? `<span class="vs-pill">${img(data.vsIcon, data.vs)} vs ${data.vs}</span>`
    : "";
  const artStyle = data.championSplash ? `background-image:url('${data.championSplash}')` : "";

  let html = `
    <div class="hero">
      <div class="hero-art" style="${artStyle}"></div>
      <div class="hero-left">
        ${img(data.championIcon, data.champion, "hero-portrait")}
        <div>
          <div class="hero-title-row">
            <span class="hero-title">${data.champion}</span>
            <span class="tag">${data.role}</span>
            ${vsHtml}
          </div>
          <div class="hero-meta">
            <span>Patch ${data.patch}</span>
            <span>·</span>
            <span>${data.rank.replace("_", " ")}</span>
          </div>
        </div>
      </div>
      <div class="hero-right">
        <a class="btn ghost compact" href="${data.coachlessUrl}" target="_blank">Coachless ↗</a>
      </div>
    </div>
  `;

  if (data.notes && data.notes.length) {
    html += `<div class="notice">${data.notes.join("<br/>")}</div>`;
  }

  if (data.spellDuos && data.spellDuos.length) {
    const spellsHtml = data.spellDuos
      .map((sd) => {
        const pair = (sd.spellItems || [])
          .map((s) => `${img(s.icon, s.name)}<span>${s.name}</span>`)
          .join("<span class='sub'>+</span>");
        return `<div class="item-box small">${pair} ${fmtWpa(sd.wpa)}</div>`;
      })
      .join("");
    html += `
      <div class="spell-strip">
        <span class="kicker" style="margin:0;">Summoner Spells</span>
        <div class="item-path">${spellsHtml}</div>
      </div>`;
  }

  if (!data.builds || data.builds.length === 0) {
    const altRoles = (data.availableRoles || [])
      .map(
        (r) =>
          `<button class="btn ghost compact" type="button" onclick="openBuild('${data.champion.replace(/'/g, "\\'")}', '${r.role.toLowerCase()}')">${r.role} · ${r.winrate}% WR</button>`
      )
      .join("");
    html += `
      <div class="empty-state" style="margin:12px auto;">
        <h2>No single-patch builds for ${data.champion} ${data.role}</h2>
        <p class="sub">Switch to a higher-sample role or configure a Coachless Pro session for multi-patch data.</p>
        <div class="empty-btns">${altRoles}</div>
      </div>`;
    return html;
  }

  for (const b of data.builds) {
    const starters = (b.starterItems || [])
      .map((s) => `<span class="item-box small">${img(s.icon, s.name)} ${s.name}</span>`)
      .join("");
    const runes = (b.runeItems || [])
      .map((r) => `<span class="rune-pill">${img(r.icon, r.name)} ${r.name}</span>`)
      .join("");
    const shards = (b.selectedShards || [])
      .map((s) => `<span class="rune-pill">${s}</span>`)
      .join("");

    const maxWpa = Math.max(1, ...(b.topWpaRunes || []).map((x) => Math.abs(Number(x.wpa || 0))));
    const wpaRows = (b.topWpaRunes || [])
      .map((rs) => {
        const pct = Math.min(100, Math.max(6, (Math.max(0, rs.wpa) / maxWpa) * 100));
        return `
          <div class="wpa-row">
            <div class="wpa-row-top">
              <span class="wpa-name">${img(rs.icon, rs.rune)} ${rs.rune}</span>
              ${fmtWpa(rs.wpa)}
            </div>
            <div class="wpa-bar"><div class="wpa-fill" style="width:${pct}%"></div></div>
          </div>`;
      })
      .join("");

    html += `
      <div class="card">
        <div class="card-head">
          <div class="card-head-left">
            ${img(b.keystoneIcon, b.keystone, "keystone-icon")}
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong>${b.keystone}</strong>
                <span class="tag ${tierClass(b.tier)}">${b.tier}</span>
                ${b.mostPopular ? '<span class="tag">Popular</span>' : ""}
              </div>
              <div class="sub">${b.firstItem} → ${b.secondItem}</div>
            </div>
          </div>
          <div class="stat-cluster">
            <span class="wr-big ${b.winrate >= 50 ? "pos" : "neg"}">${b.winrate}%</span>
            <span class="sub stat-num">${b.games.toLocaleString()} games</span>
          </div>
        </div>

        <div class="build-grid">
          <div>
            <div class="kicker">Core Items</div>
            <div class="item-path">
              <span class="item-box core">${img(b.firstItemIcon, b.firstItem)} ${b.firstItem}</span>
              <span class="path-arrow">→</span>
              <span class="item-box core">${img(b.secondItemIcon, b.secondItem)} ${b.secondItem}</span>
            </div>
            <div class="kicker" style="margin-top:16px;">Starters</div>
            <div class="item-path">${starters}</div>
          </div>

          <div>
            <div class="kicker">Runes · ${b.primaryTree} / ${b.secondaryTree}</div>
            <div class="rune-row">${runes}</div>
            <div class="kicker" style="margin-top:14px;">Shards</div>
            <div class="rune-row">${shards}</div>
          </div>
        </div>

        ${
          wpaRows
            ? `<div class="wpa-section"><div class="kicker">Top WPA Runes</div><div class="wpa-list">${wpaRows}</div></div>`
            : ""
        }
      </div>
    `;
  }

  return html;
}

async function loadMeta() {
  const res = await fetch("/api/meta");
  const data = await res.json();
  $("patchBadge").textContent = data.patch || "--";
  $("proDot").classList.toggle("on", Boolean(data.proAuthConfigured));
  $("proStatusText").textContent = data.proAuthConfigured ? "Pro Active" : "Pro Session";
  state.champions = data.champions || [];
  $("championsDatalist").innerHTML = state.champions
    .map((c) => `<option value="${c.name}"></option>`)
    .join("");
}

async function loadBuilds(champion, role, vs = "") {
  state.champion = champion;
  state.role = role === "adc" ? "bot" : role;
  $("activeChampLabel").textContent = champion;
  setSegmented("buildRolePills", "roleSelect", state.role);

  const container = $("buildsResults");
  container.innerHTML = `<div class="empty-state" style="margin:24px auto;"><div class="pulse-ring"><span></span></div><p class="sub" style="margin-top:14px;">Loading ${champion} (${state.role})...</p></div>`;
  const params = new URLSearchParams({ champion, role: state.role, rank: state.rank });
  if (vs.trim()) params.set("vs", vs.trim());
  const res = await fetch(`/api/builds?${params}`);
  const data = await res.json();
  if (!res.ok) {
    container.innerHTML = `<div class="notice">${data.detail || "Failed to load builds"}</div>`;
    return;
  }
  container.innerHTML = renderBuildsHTML(data);
}

function openBuild(champion, role) {
  $("vsInput").value = "";
  $("clearVsBtn").classList.add("hidden");
  switchTab("builds");
  loadBuilds(champion, role || state.role);
}

async function loadFunBuilds() {
  const grid = $("funGrid");
  grid.innerHTML = `<div class="sub">Loading off-meta picks...</div>`;
  const params = new URLSearchParams({
    role: $("funRole").value,
    rank: state.rank,
    min_winrate: $("funMinWr").value,
    max_pick_rate: $("funMaxPr").value,
    limit: "12",
  });
  const res = await fetch(`/api/fun-builds?${params}`);
  const data = await res.json();
  state.funBuilds = data.funBuilds || [];
  if (!state.funBuilds.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><p class="sub">No off-meta builds matched those thresholds.</p></div>`;
    return;
  }
  grid.innerHTML = state.funBuilds
    .map(
      (b) => `
      <div class="offmeta-card" onclick="openBuild('${b.champion.replace(/'/g, "\\'")}', '${b.role.toLowerCase()}')">
        <div class="offmeta-art" style="background-image:url('${b.splash || ""}')">
          <div class="champ-cell">
            ${img(b.icon, b.champion)}
            <div>
              <div>${b.champion}</div>
              <div class="sub" style="font-size:11px;">${b.role} · ${b.pickRate}% PR</div>
            </div>
          </div>
          <span class="wr-big pos" style="font-size:14px;">${b.winrate}%</span>
        </div>
        <div class="offmeta-body">
          <div class="rune-row">
            ${b.keystone !== "None" ? `<span class="rune-pill">${img(b.keystoneIcon, b.keystone)} ${b.keystone}</span>` : ""}
            ${b.firstItem !== "None" ? `<span class="rune-pill">${img(b.firstItemIcon, b.firstItem)} ${b.firstItem}</span>` : ""}
          </div>
          <div class="offmeta-meta">
            <span class="stat-num">${b.games.toLocaleString()} games</span>
            <span>Open →</span>
          </div>
        </div>
      </div>`
    )
    .join("");
}

function renderSpotlight(pick) {
  const spot = $("spotlightCard");
  spot.classList.remove("hidden");
  spot.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:14px;">
        ${img(pick.icon, pick.champion, "hero-portrait")}
        <div>
          <div class="kicker" style="margin-bottom:3px;">Selected Pick</div>
          <div style="display:flex;align-items:center;gap:8px;font-size:18px;font-weight:700;">
            <span>${pick.champion}</span>
            <span class="tag">${pick.role}</span>
            <span class="wr-big pos">${pick.winrate}%</span>
          </div>
          <div class="sub">${pick.pickRate}% pick rate · ${pick.games.toLocaleString()} games ${pick.keystone !== "None" ? `· ${pick.keystone} + ${pick.firstItem}` : ""}</div>
        </div>
      </div>
      <button class="btn primary" type="button" onclick="openBuild('${pick.champion.replace(/'/g, "\\'")}', '${pick.role.toLowerCase()}')">Open Build</button>
    </div>`;
}

function spinRoulette() {
  if (!state.funBuilds.length) {
    loadFunBuilds().then(spinRoulette);
    return;
  }
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    renderSpotlight(state.funBuilds[Math.floor(Math.random() * state.funBuilds.length)]);
    return;
  }
  const spot = $("spotlightCard");
  spot.classList.remove("hidden");
  spot.classList.add("rolling");
  let ticks = 0;
  const timer = setInterval(() => {
    renderSpotlight(state.funBuilds[Math.floor(Math.random() * state.funBuilds.length)]);
    ticks += 1;
    if (ticks >= 6) {
      clearInterval(timer);
      spot.classList.remove("rolling");
    }
  }, 75);
}

async function loadTierList() {
  const tbody = $("tierTableBody");
  tbody.innerHTML = `<tr><td colspan="8" class="sub" style="padding:18px;">Loading tier list...</td></tr>`;
  const params = new URLSearchParams({
    role: $("tlRole").value,
    rank: state.rank,
    sort_by: $("tlSort").value,
    limit: "100",
  });
  if ($("tlOffMeta").checked) params.set("max_pick_rate", "2.5");
  const res = await fetch(`/api/tier-list?${params}`);
  const data = await res.json();
  state.tierRows = data.champions || [];
  renderTierTable();
}

function renderTierTable() {
  const q = $("tlSearch").value.trim().toLowerCase();
  const rows = state.tierRows.filter((r) => !q || r.champion.toLowerCase().includes(q));
  $("tierTableBody").innerHTML = rows
    .map(
      (r, i) => `
      <tr onclick="openBuild('${r.champion.replace(/'/g, "\\'")}', '${r.role.toLowerCase()}')">
        <td class="col-idx num">${i + 1}</td>
        <td><div class="champ-cell">${img(r.icon, r.champion)} ${r.champion}</div></td>
        <td class="sub">${r.role}</td>
        <td><span class="tag ${tierClass(r.tier)}">${r.tier}</span></td>
        <td class="num ${r.winrate >= 50 ? "pos" : "neg"}" style="font-weight:600;">${r.winrate}%</td>
        <td class="num">${r.pickRate}%</td>
        <td class="num">${r.banRate}%</td>
        <td class="num sub">${r.games.toLocaleString()}</td>
      </tr>`
    )
    .join("");
}

/* COMMAND PALETTE (Ctrl+K) */
function openCommandPalette() {
  $("cmdOverlay").classList.remove("hidden");
  $("cmdInput").value = "";
  state.cmdIndex = 0;
  renderCmdList("");
  $("cmdInput").focus();
}

function closeCommandPalette() {
  $("cmdOverlay").classList.add("hidden");
}

function renderCmdList(query) {
  const q = query.trim().toLowerCase();
  state.cmdFiltered = state.champions
    .filter((c) => !q || c.name.toLowerCase().includes(q))
    .slice(0, 12);
  if (state.cmdIndex >= state.cmdFiltered.length) state.cmdIndex = 0;
  $("cmdList").innerHTML = state.cmdFiltered
    .map(
      (c, i) => `
      <button type="button" class="cmd-row ${i === state.cmdIndex ? "selected" : ""}" data-idx="${i}">
        ${img(c.icon, c.name)}
        <span>${c.name}</span>
      </button>`
    )
    .join("");
  $("cmdList").querySelectorAll(".cmd-row").forEach((btn) => {
    btn.addEventListener("click", () => {
      const c = state.cmdFiltered[Number(btn.dataset.idx)];
      if (c) {
        closeCommandPalette();
        openBuild(c.name, state.role);
      }
    });
  });
}

async function pollLcu() {
  try {
    const res = await fetch(`/api/lcu/status?rank=${state.rank}`);
    const data = await res.json();
    const dot = $("lcuDot");
    const label = $("lcuLabel");

    if (!data.connected) {
      dot.className = "live-dot";
      label.textContent = "League Offline";
      $("liveEmpty").classList.remove("hidden");
      $("liveActive").classList.add("hidden");
      $("liveEmptyTitle").textContent = "League not detected";
      $("liveEmptyMsg").textContent = data.message;
      return;
    }

    if (!data.inChampSelect) {
      dot.className = "live-dot online";
      label.textContent = "League Connected";
      $("liveEmpty").classList.remove("hidden");
      $("liveActive").classList.add("hidden");
      $("liveEmptyTitle").textContent = "Waiting for Champ Select";
      $("liveEmptyMsg").textContent = data.message;
      return;
    }

    dot.className = "live-dot live";
    label.textContent = "In Champ Select";
    $("liveEmpty").classList.add("hidden");
    $("liveActive").classList.remove("hidden");

    const renderSlots = (list) =>
      (list || [])
        .map(
          (s) => `
          <div class="draft-row ${s.isLocalPlayer ? "me" : ""}">
            ${img(s.icon, s.championName)}
            <div>
              <div style="font-weight:600;font-size:13px;">${s.championName}</div>
              <div class="sub" style="font-size:11px;">${(s.role || "Flex").toUpperCase()}${s.isLocalPlayer ? " · You" : ""}</div>
            </div>
          </div>`
        )
        .join("");

    $("alliesList").innerHTML = renderSlots(data.allies);
    $("enemiesList").innerHTML = renderSlots(data.enemies);

    const key = `${data.localPlayer?.championId}-${data.localPlayer?.role}-${data.laneOpponentId}-${state.rank}`;
    if (key !== state.lastLcuKey) {
      state.lastLcuKey = key;
      $("liveBuildsContainer").innerHTML = data.recommendedBuilds
        ? renderBuildsHTML(data.recommendedBuilds)
        : `<div class="notice">Hover or lock a champion in League to load your Coachless build.</div>`;
    }
  } catch {
    // Ignore transient local polling errors
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  wireSegmented("buildRolePills", "roleSelect", (role) => {
    loadBuilds(state.champion, role, $("vsInput").value);
  });
  wireSegmented("funRolePills", "funRole", loadFunBuilds);
  wireSegmented("tlRolePills", "tlRole", loadTierList);

  $("globalRank").addEventListener("change", (e) => {
    state.rank = e.target.value;
    state.lastLcuKey = "";
    loadBuilds(state.champion, state.role, $("vsInput").value);
    if (state.funBuilds.length) loadFunBuilds();
    if (state.tierRows.length) loadTierList();
  });

  $("vsInput").addEventListener("change", () => {
    const val = $("vsInput").value.trim();
    $("clearVsBtn").classList.toggle("hidden", !val);
    loadBuilds(state.champion, state.role, val);
  });
  $("vsInput").addEventListener("input", () => {
    $("clearVsBtn").classList.toggle("hidden", !$("vsInput").value.trim());
  });
  $("clearVsBtn").addEventListener("click", () => {
    $("vsInput").value = "";
    $("clearVsBtn").classList.add("hidden");
    loadBuilds(state.champion, state.role, "");
  });

  $("openCmdBtn").addEventListener("click", openCommandPalette);
  $("pickChampBtn").addEventListener("click", openCommandPalette);
  $("cmdOverlay").addEventListener("click", (e) => {
    if (e.target === $("cmdOverlay")) closeCommandPalette();
  });
  $("cmdInput").addEventListener("input", (e) => {
    state.cmdIndex = 0;
    renderCmdList(e.target.value);
  });
  $("cmdInput").addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      state.cmdIndex = (state.cmdIndex + 1) % Math.max(1, state.cmdFiltered.length);
      renderCmdList($("cmdInput").value);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.cmdIndex =
        (state.cmdIndex - 1 + Math.max(1, state.cmdFiltered.length)) %
        Math.max(1, state.cmdFiltered.length);
      renderCmdList($("cmdInput").value);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const picked = state.cmdFiltered[state.cmdIndex];
      if (picked) {
        closeCommandPalette();
        openBuild(picked.name, state.role);
      }
    }
  });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openCommandPalette();
    } else if (e.key === "Escape") {
      closeCommandPalette();
      $("proModal").classList.add("hidden");
    }
  });

  $("spinBtn").addEventListener("click", spinRoulette);
  $("loadFunBtn").addEventListener("click", loadFunBuilds);
  $("tlSort").addEventListener("change", loadTierList);
  $("tlOffMeta").addEventListener("change", loadTierList);
  $("tlSearch").addEventListener("input", renderTierTable);
  $("refreshLcuBtn").addEventListener("click", () => {
    state.lastLcuKey = "";
    pollLcu();
  });

  $("openProModal").addEventListener("click", () => $("proModal").classList.remove("hidden"));
  $("closeProModal").addEventListener("click", () => $("proModal").classList.add("hidden"));
  $("proModal").addEventListener("click", (e) => {
    if (e.target === $("proModal")) $("proModal").classList.add("hidden");
  });
  $("saveProModal").addEventListener("click", async () => {
    const res = await fetch("/api/settings/pro-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cookie: $("proCookieInput").value, persist: true }),
    });
    const data = await res.json();
    $("proDot").classList.toggle("on", Boolean(data.proAuthConfigured));
    $("proStatusText").textContent = data.proAuthConfigured ? "Pro Active" : "Pro Session";
    $("proModal").classList.add("hidden");
  });

  loadMeta();
  loadBuilds("Kog'Maw", "bot");
  pollLcu();
  setInterval(pollLcu, 2500);
});
