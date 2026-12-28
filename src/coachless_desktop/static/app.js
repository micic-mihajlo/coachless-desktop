const state = {
  rank: "emerald_plus",
  tierRows: [],
  funBuilds: [],
  lastLcuKey: "",
};

const $ = (id) => document.getElementById(id);

function switchTab(tabName) {
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `tab-${tabName}`);
  });
  if (tabName === "roulette" && state.funBuilds.length === 0) loadFunBuilds();
  if (tabName === "tierlist" && state.tierRows.length === 0) loadTierList();
}

function imgTag(src, alt = "", cls = "") {
  if (!src) return "";
  return `<img src="${src}" alt="${alt}" class="${cls}" loading="lazy" />`;
}

function tierBadgeClass(tier) {
  const t = String(tier || "").toUpperCase();
  if (t === "S+") return "tier-sp";
  if (t === "S") return "tier-s";
  if (t === "A") return "tier-a";
  if (t === "B") return "tier-b";
  return "tier-c";
}

function fmtWpa(wpa) {
  if (wpa === null || wpa === undefined) return "";
  const cls = wpa >= 0 ? "wpa-pos" : "wpa-neg";
  const sign = wpa >= 0 ? "+" : "";
  return `<span class="${cls}">${sign}${wpa.toFixed(2)} WPA</span>`;
}

function wireRolePills(containerId, hiddenInputId, onChange) {
  const container = $(containerId);
  if (!container) return;
  container.querySelectorAll(".role-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      container.querySelectorAll(".role-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      $(hiddenInputId).value = btn.dataset.role;
      if (onChange) onChange(btn.dataset.role);
    });
  });
}

function setRolePill(containerId, hiddenInputId, roleValue) {
  const norm = roleValue === "adc" ? "bot" : roleValue;
  $(hiddenInputId).value = norm;
  const container = $(containerId);
  if (!container) return;
  container.querySelectorAll(".role-pill").forEach((b) => {
    b.classList.toggle("active", b.dataset.role === norm);
  });
}

function renderBuildsHTML(data) {
  if (!data) return "";
  const vsHtml = data.vs
    ? `<span class="vs-chip">${imgTag(data.vsIcon, data.vs)} vs ${data.vs}</span>`
    : "";

  const splashStyle = data.championSplash
    ? `background-image: url('${data.championSplash}')`
    : "";

  let html = `
    <div class="hero-splash">
      <div class="hero-splash-bg" style="${splashStyle}"></div>
      <div class="hero-content">
        ${imgTag(data.championIcon, data.champion, "hero-avatar")}
        <div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span style="font-size:24px;font-weight:900;letter-spacing:-0.3px;">${data.champion}</span>
            <span class="badge tier-a">${data.role}</span>
            ${vsHtml}
          </div>
          <div class="muted" style="margin-top:6px;">
            Patch <strong>${data.patch}</strong> • ${data.rank.replace("_", " ").toUpperCase()}
          </div>
        </div>
      </div>
      <div class="hero-actions">
        <a class="btn-secondary" href="${data.coachlessUrl}" target="_blank" style="text-decoration:none;">Coachless.gg ↗</a>
      </div>
    </div>
  `;

  if (data.notes && data.notes.length) {
    html += `<div class="note-box">${data.notes.join("<br/>")}</div>`;
  }

  if (data.spellDuos && data.spellDuos.length) {
    const pills = data.spellDuos
      .map((sd) => {
        const icons = (sd.spellItems || [])
          .map((s) => `${imgTag(s.icon, s.name)}<span>${s.name}</span>`)
          .join(" <span class='muted'>+</span> ");
        return `<div class="item-chip">${icons} ${fmtWpa(sd.wpa)}</div>`;
      })
      .join("");
    html += `
      <div class="build-card" style="padding:14px 20px;">
        <div class="section-label">Summoner Spells</div>
        <div class="item-flow">${pills}</div>
      </div>`;
  }

  if (!data.builds || data.builds.length === 0) {
    const rolesHtml = (data.availableRoles || [])
      .map(
        (r) =>
          `<button class="btn-secondary" onclick="openBuild('${data.champion.replace(/'/g, "\\'")}', '${r.role.toLowerCase()}')">${r.role} (${r.winrate}% WR • ${r.games.toLocaleString()}g)</button>`
      )
      .join(" ");
    html += `
      <div class="empty-card glass-panel">
        <h3>No single-patch builds for ${data.champion} ${data.role}</h3>
        <p class="muted" style="margin-top:8px;">Try one of the higher-sample roles below or enable Pro multi-patch auth:</p>
        <div class="empty-actions">${rolesHtml || "<span class='muted'>No role data found</span>"}</div>
      </div>`;
    return html;
  }

  for (const b of data.builds) {
    const starters = (b.starterItems || [])
      .map((s) => `<span class="item-chip">${imgTag(s.icon, s.name)} ${s.name}</span>`)
      .join("");
    const runes = (b.runeItems || [])
      .map((r) => `<span class="rune-chip">${imgTag(r.icon, r.name)} ${r.name}</span>`)
      .join("");
    const shards = (b.selectedShards || [])
      .map((s) => `<span class="rune-chip">${s}</span>`)
      .join("");

    const maxWpa = Math.max(
      1,
      ...(b.topWpaRunes || []).map((rs) => Math.abs(Number(rs.wpa || 0)))
    );
    const topWpa = (b.topWpaRunes || [])
      .map((rs) => {
        const pct = Math.min(100, Math.max(8, (Math.max(0, rs.wpa) / maxWpa) * 100));
        return `
          <div class="wpa-tile">
            <div class="wpa-tile-top">
              <span class="wpa-tile-left">${imgTag(rs.icon, rs.rune)} ${rs.rune}</span>
              ${fmtWpa(rs.wpa)}
            </div>
            <div class="wpa-bar-track"><div class="wpa-bar-fill" style="width:${pct}%"></div></div>
          </div>`;
      })
      .join("");

    html += `
      <div class="build-card">
        <div class="build-header">
          <div style="display:flex;align-items:center;gap:12px;">
            <div class="keystone-ring">${imgTag(b.keystoneIcon, b.keystone)}</div>
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong style="font-size:16px;">${b.keystone}</strong>
                <span class="badge ${tierBadgeClass(b.tier)}">${b.tier}-Tier</span>
                ${b.mostPopular ? '<span class="badge badge-pop">Most Popular</span>' : ""}
              </div>
              <div class="muted">${b.firstItem} → ${b.secondItem}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="badge badge-wr" style="font-size:13px;padding:5px 11px;">${b.winrate}% WR</span>
            <span class="muted">${b.games.toLocaleString()} games</span>
          </div>
        </div>

        <div class="build-sections">
          <div>
            <div class="section-label">Core Build Path</div>
            <div class="item-flow">
              <span class="item-card-core">${imgTag(b.firstItemIcon, b.firstItem)} ${b.firstItem}</span>
              <span class="arrow">→</span>
              <span class="item-card-core">${imgTag(b.secondItemIcon, b.secondItem)} ${b.secondItem}</span>
            </div>
            <div class="section-label" style="margin-top:16px;">Starting Items</div>
            <div class="item-flow">${starters}</div>
          </div>

          <div>
            <div class="section-label">Runes • ${b.primaryTree} + ${b.secondaryTree}</div>
            <div class="rune-list">${runes}</div>
            <div class="section-label" style="margin-top:14px;">Stat Shards</div>
            <div class="rune-list">${shards}</div>
          </div>
        </div>

        ${
          topWpa
            ? `<div style="margin-top:18px;"><div class="section-label">Highest WPA Runes</div><div class="wpa-grid">${topWpa}</div></div>`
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
  $("patchBadge").textContent = `Patch ${data.patch || "--"}`;
  $("proStatusText").textContent = data.proAuthConfigured ? "Pro Auth: Active" : "Pro Auth: Off";
  const dl = $("championsDatalist");
  dl.innerHTML = (data.champions || []).map((c) => `<option value="${c.name}"></option>`).join("");
}

async function loadBuilds(champion, role, vs = "") {
  const container = $("buildsResults");
  container.innerHTML = `<div class="empty-card glass-panel"><div class="radar-ring"><div class="radar-core"></div></div><p class="muted">Loading Coachless WPA data for <strong>${champion}</strong> (${role})...</p></div>`;
  const params = new URLSearchParams({ champion, role, rank: state.rank });
  if (vs.trim()) params.set("vs", vs.trim());
  const res = await fetch(`/api/builds?${params}`);
  const data = await res.json();
  if (!res.ok) {
    container.innerHTML = `<div class="note-box">${data.detail || "Failed to load builds"}</div>`;
    return;
  }
  container.innerHTML = renderBuildsHTML(data);
}

function openBuild(champion, role) {
  $("champInput").value = champion;
  setRolePill("buildRolePills", "roleSelect", role);
  $("vsInput").value = "";
  switchTab("builds");
  loadBuilds(champion, $("roleSelect").value);
}

async function loadFunBuilds() {
  const grid = $("funGrid");
  grid.innerHTML = `<div class="muted">Fetching spicy off-meta builds...</div>`;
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
    grid.innerHTML = `<div class="empty-card glass-panel"><p class="muted">No builds matched those filters. Try lowering Min WR or raising Max PR.</p></div>`;
    return;
  }
  grid.innerHTML = state.funBuilds
    .map(
      (b) => `
      <div class="fun-card" onclick="openBuild('${b.champion.replace(/'/g, "\\'")}', '${b.role.toLowerCase()}')">
        <div class="fun-card-banner" style="background-image:url('${b.splash || ""}')">
          <div class="champ-cell">
            ${imgTag(b.icon, b.champion)}
            <div>
              <div style="font-size:15px;">${b.champion}</div>
              <div class="muted" style="font-size:11.5px;">${b.role} • ${b.pickRate}% PR</div>
            </div>
          </div>
          <span class="badge badge-wr">${b.winrate}% WR</span>
        </div>
        <div class="fun-card-body">
          <div class="item-flow">
            ${b.keystone !== "None" ? `<span class="rune-chip">${imgTag(b.keystoneIcon, b.keystone)} ${b.keystone}</span>` : ""}
            ${b.firstItem !== "None" ? `<span class="rune-chip">${imgTag(b.firstItemIcon, b.firstItem)} ${b.firstItem}</span>` : ""}
          </div>
          <div class="muted" style="margin-top:10px;font-size:12px;">${b.games.toLocaleString()} games • Click for full build →</div>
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
        ${imgTag(pick.icon, pick.champion, "hero-avatar")}
        <div>
          <div class="section-label" style="margin-bottom:3px;">✦ ROULETTE WINNER</div>
          <div style="font-size:21px;font-weight:900;display:flex;align-items:center;gap:10px;">
            ${pick.champion} <span class="badge tier-a">${pick.role}</span> <span class="badge badge-wr">${pick.winrate}% WR</span>
          </div>
          <div class="muted" style="margin-top:4px;">${pick.pickRate}% pick rate • ${pick.games.toLocaleString()} games ${pick.keystone !== "None" ? `• ${pick.keystone} + ${pick.firstItem}` : ""}</div>
        </div>
      </div>
      <button class="btn-gold" onclick="openBuild('${pick.champion.replace(/'/g, "\\'")}', '${pick.role.toLowerCase()}')">Open Full Build →</button>
    </div>
  `;
}

function spinRoulette() {
  if (!state.funBuilds.length) {
    loadFunBuilds().then(spinRoulette);
    return;
  }
  const spot = $("spotlightCard");
  spot.classList.remove("hidden");
  spot.classList.add("rolling");
  let ticks = 0;
  const timer = setInterval(() => {
    const temp = state.funBuilds[Math.floor(Math.random() * state.funBuilds.length)];
    renderSpotlight(temp);
    ticks += 1;
    if (ticks >= 7) {
      clearInterval(timer);
      spot.classList.remove("rolling");
    }
  }, 85);
}

async function loadTierList() {
  const tbody = $("tierTableBody");
  tbody.innerHTML = `<tr><td colspan="8" class="muted">Loading tier list...</td></tr>`;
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
      (r, idx) => `
      <tr onclick="openBuild('${r.champion.replace(/'/g, "\\'")}', '${r.role.toLowerCase()}')">
        <td class="muted">${idx + 1}</td>
        <td><div class="champ-cell">${imgTag(r.icon, r.champion)} ${r.champion}</div></td>
        <td>${r.role}</td>
        <td><span class="badge ${tierBadgeClass(r.tier)}">${r.tier}</span></td>
        <td class="${r.winrate >= 50 ? "wpa-pos" : "wpa-neg"}">${r.winrate}%</td>
        <td>${r.pickRate}%</td>
        <td>${r.banRate}%</td>
        <td class="muted">${r.games.toLocaleString()}</td>
      </tr>`
    )
    .join("");
}

async function pollLcu() {
  try {
    const res = await fetch(`/api/lcu/status?rank=${state.rank}`);
    const data = await res.json();
    const dot = $("lcuDot");
    const label = $("lcuLabel");

    if (!data.connected) {
      dot.className = "dot";
      label.textContent = "League Offline";
      $("liveEmpty").classList.remove("hidden");
      $("liveActive").classList.add("hidden");
      $("liveEmptyTitle").textContent = "League Client Not Detected";
      $("liveEmptyMsg").textContent = data.message;
      return;
    }

    if (!data.inChampSelect) {
      dot.className = "dot online";
      label.textContent = "League Connected";
      $("liveEmpty").classList.remove("hidden");
      $("liveActive").classList.add("hidden");
      $("liveEmptyTitle").textContent = "Connected — Waiting for Champ Select";
      $("liveEmptyMsg").textContent = data.message;
      return;
    }

    dot.className = "dot live";
    label.textContent = "In Champ Select!";
    $("liveEmpty").classList.add("hidden");
    $("liveActive").classList.remove("hidden");

    const renderSlots = (list) =>
      (list || [])
        .map(
          (s) => `
          <div class="slot-row ${s.isLocalPlayer ? "me" : ""}">
            ${imgTag(s.icon, s.championName)}
            <div>
              <strong>${s.championName}</strong>
              <div class="muted">${(s.role || "Flex").toUpperCase()}${s.isLocalPlayer ? " • YOU" : ""}</div>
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
        : `<div class="note-box">Hover or lock a champion in League to auto-load your Coachless build.</div>`;
    }
  } catch {
    // Ignore transient local polling errors
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  wireRolePills("buildRolePills", "roleSelect", (role) => {
    if ($("champInput").value.trim()) {
      loadBuilds($("champInput").value, role, $("vsInput").value);
    }
  });
  wireRolePills("funRolePills", "funRole", loadFunBuilds);
  wireRolePills("tlRolePills", "tlRole", loadTierList);

  $("globalRank").addEventListener("change", (e) => {
    state.rank = e.target.value;
    state.lastLcuKey = "";
    loadBuilds($("champInput").value, $("roleSelect").value, $("vsInput").value);
    if (state.funBuilds.length) loadFunBuilds();
    if (state.tierRows.length) loadTierList();
  });

  $("buildsForm").addEventListener("submit", (e) => {
    e.preventDefault();
    loadBuilds($("champInput").value, $("roleSelect").value, $("vsInput").value);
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
  $("saveProModal").addEventListener("click", async () => {
    const res = await fetch("/api/settings/pro-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cookie: $("proCookieInput").value, persist: true }),
    });
    const data = await res.json();
    $("proStatusText").textContent = data.proAuthConfigured ? "Pro Auth: Active" : "Pro Auth: Off";
    $("proModal").classList.add("hidden");
  });

  loadMeta();
  loadBuilds("Kog'Maw", "bot");
  pollLcu();
  setInterval(pollLcu, 2500);
});
