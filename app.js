(function () {
  "use strict";
  const D = window.REVIEW_DATA;
  if (!D) return;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const STORE_KEY = "beisai-actions-v1";

  const state = {
    view: "chain",
    recFilter: "all",
    spFilter: "all",
    query: "",
    checked: loadChecked(),
    audioRec: null,
    audioSec: 0,
  };

  function loadChecked() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return new Set();
      const arr = JSON.parse(raw);
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (e) {
      return new Set();
    }
  }
  function saveChecked() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(Array.from(state.checked))); } catch (e) {}
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function highlight(text, q) {
    if (!q) return esc(text);
    const parts = String(text).split(new RegExp("(" + escapeRegExp(q) + ")", "gi"));
    return parts.map((p, i) => (i % 2 ? "<mark>" + esc(p) + "</mark>" : esc(p))).join("");
  }
  function spClass(sp) {
    if (sp === "老师") return "teacher";
    if (sp === "同学A") return "a";
    if (sp === "同学B") return "b";
    return "teacher";
  }
  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(sec / 60), s = sec % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }
  function recById(id) { return D.recordings.find((r) => r.id === id); }

  /* ---------- render static content ---------- */
  function renderHero() {
    const m = D.meta;
    $("#hero-kicker").textContent = m.kicker;
    $("#hero-title").innerHTML = esc(m.headline).replace("，", "，<br>");
    $("#hero-lede").textContent = m.lede;
    $("#hero-stats").innerHTML = m.stats.map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join("");
    $("#footer-text").textContent = m.footer + " " + m.method + "。";
  }

  function renderThread() {
    $("#thread-list").innerHTML = D.chain.map((n) => `
      <li>
        <button class="thread-btn" type="button" data-node="${esc(n.id)}">
          <span class="thread-idx">${esc(n.no)}</span>
          <span class="thread-text"><b>${esc(n.title)}</b><span>${esc(n.oneLiner)}</span></span>
        </button>
      </li>`).join("");
  }

  function renderRecords() {
    $("#record-grid").innerHTML = D.recordings.map((r) => `
      <button class="record-card" type="button" data-open-rec="${esc(r.id)}" aria-label="打开录音 ${esc(r.id)} 的精编对话">
        <div class="record-top">
          <span class="record-no">${esc(r.id)}</span>
          <span class="record-role">${esc(r.role)}</span>
        </div>
        <div class="record-title">${esc(r.title)}</div>
        <p class="record-summary">${esc(r.summary)}</p>
        <div class="record-tags">${r.tags.map((t) => `<span class="record-tag">${esc(t)}</span>`).join("")}</div>
        <div class="record-foot"><span>${esc(r.duration)} · 有效 ${esc(r.useful)}</span><span class="record-play"><svg class="icon" aria-hidden="true"><use href="#ic-tabler-headphones-outline"></use></svg> 听对话</span></div>
      </button>`).join("");
  }

  function actionRowHtml(id, compact) {
    const a = D.actions.find((x) => x.id === id);
    if (!a) return "";
    const pressed = state.checked.has(id);
    return `<button class="action-row" type="button" data-action-id="${esc(id)}" aria-pressed="${pressed}">
      <span class="check-dot" aria-hidden="true"><svg class="icon"><use href="#ic-tabler-check-outline"></use></svg></span>
      <span class="action-text">${esc(a.text)}<span class="action-source">${esc(a.source)}</span></span>
    </button>`;
  }

  function renderChain() {
    $("#chain-list").innerHTML = D.chain.map((n) => {
      const chips = n.from.map((r) => `<span class="source-chip">来自 ${esc(r)}</span>`).join("");
      const points = n.points.map((p) => `<div class="point"><b>${esc(p.h)}</b><p>${esc(p.p)}</p></div>`).join("");
      const acts = n.actionIds.slice(0, 3).map((id) => actionRowHtml(id, true)).join("");
      const more = n.actionIds.length > 3 ? `<button class="action-row" type="button" data-goto="actions"><span class="check-dot" style="visibility:hidden"></span><span class="action-text">还有 ${n.actionIds.length - 3} 项，去行动清单看全部 <span class="action-source">${esc(n.actionIds.length)} 项关联待办</span></span></button>` : "";
      const q = n.quote;
      return `<article class="chain-node" id="node-${esc(n.id)}">
        <span class="chain-no">${esc(n.no)}</span>
        <div class="chain-node-head"><span class="chain-kicker">${esc(n.kicker)}</span>${chips}</div>
        <h2 class="chain-title">${esc(n.title)}</h2>
        <p class="chain-one">${esc(n.oneLiner)}</p>
        <p class="chain-summary">${esc(n.summary)}</p>
        <div class="chain-points">${points}</div>
        <blockquote class="quote">
          <p class="quote-text">“${esc(q.text)}”</p>
          <div class="quote-meta">
            <span class="sp ${spClass(q.sp)}">${esc(q.sp)}</span>
            <span>${esc(q.rec)} · ${esc(q.time)}</span>
            <button class="play-time" type="button" data-play="${esc(q.rec)}" data-sec="${Number(q.sec) || 0}">
              <svg class="icon" aria-hidden="true"><use href="#ic-tabler-player-play-outline"></use></svg> 听这句
            </button>
          </div>
        </blockquote>
        <div class="chain-actions">${acts}${more}</div>
      </article>`;
    }).join("");
  }

  function renderFilters() {
    $("#rec-filter").innerHTML = `<button class="seg-btn ${state.recFilter === "all" ? "is-active" : ""}" type="button" data-seg="all">全部</button>` +
      D.recordings.map((r) => `<button class="seg-btn ${state.recFilter === r.id ? "is-active" : ""}" type="button" data-seg="${esc(r.id)}">${esc(r.id)}</button>`).join("");
    $("#speaker-filter").innerHTML = `<button class="sp-btn ${state.spFilter === "all" ? "is-active" : ""}" type="button" data-sp="all"><i></i>全部说话人</button>` +
      Object.keys(D.speakers).map((sp) => `<button class="sp-btn ${spClass(sp)} ${state.spFilter === sp ? "is-active" : ""}" type="button" data-sp="${esc(sp)}"><i></i>${esc(sp)}</button>`).join("");
  }

  function renderDialogue() {
    const q = state.query.trim();
    const list = $("#dialogue-list");
    const recs = D.recordings.filter((r) => state.recFilter === "all" || r.id === state.recFilter);
    let total = 0;
    let html = "";
    recs.forEach((r) => {
      const rows = (D.dialogue[r.id] || []).filter((row) => {
        if (state.spFilter !== "all" && row.sp !== state.spFilter) return false;
        if (q && !row.text.includes(q) && !row.sp.includes(q)) return false;
        return true;
      });
      total += rows.length;
      if (!rows.length) return;
      html += `<section class="dialogue-group">
        <div class="dialogue-group-head"><b>${esc(r.id)}</b><span>${esc(r.title)}</span><em>${esc(r.duration)} · ${esc(r.role)}</em></div>
        ${rows.map((row) => `<div class="dialogue-item">
          <button class="dialogue-time" type="button" data-play="${esc(r.id)}" data-sec="${Number(row.sec) || 0}" aria-label="从 ${esc(row.t)} 开始播放录音 ${esc(r.id)}">
            <svg class="icon" aria-hidden="true"><use href="#ic-tabler-player-play-outline"></use></svg>${esc(row.t)}
          </button>
          <span class="dialogue-sp ${spClass(row.sp)}">${esc(row.sp)}</span>
          <p class="dialogue-text">${highlight(row.text, q)}</p>
        </div>`).join("")}
      </section>`;
    });
    if (!total) {
      html = `<div class="empty">没有匹配的对话。换个关键词，或切回「全部」。</div>`;
    }
    list.innerHTML = html;
    $("#dialogue-count").textContent = `显示 ${total} 条关键对话` + (q ? ` · 关键词「${q}」` : "");
  }

  function renderActions() {
    const groups = [];
    D.actions.forEach((a) => {
      let g = groups.find((x) => x.name === a.group);
      if (!g) { g = { name: a.group, items: [] }; groups.push(g); }
      g.items.push(a);
    });
    $("#action-groups").innerHTML = groups.map((g) => `
      <section class="action-group">
        <h2>${esc(g.name)} <small>${g.items.length} 项</small></h2>
        <div class="action-group-list">${g.items.map((a) => actionRowHtml(a.id, false)).join("")}</div>
      </section>`).join("");
  }

  function renderCheck() {
    $("#speaker-list").innerHTML = Object.keys(D.speakers).map((sp) => {
      const s = D.speakers[sp];
      return `<div class="speaker-row"><span class="dialogue-sp ${spClass(sp)}">${esc(sp)}</span><p>${esc(s.role)}</p></div>`;
    }).join("");
    $("#glossary-list").innerHTML = D.glossary.map((g) => `<div><dt>${esc(g.term)}</dt><dd>${esc(g.note)}</dd></div>`).join("");
    $("#uncertainty-list").innerHTML = D.uncertainty.map((u) => `<li><b>${esc(u.term)}</b>：${esc(u.note)}</li>`).join("");
  }

  /* ---------- state sync ---------- */
  function updateActionsUI() {
    $$("[data-action-id]").forEach((el) => {
      const id = el.getAttribute("data-action-id");
      const pressed = state.checked.has(id);
      el.setAttribute("aria-pressed", pressed ? "true" : "false");
    });
    const total = D.actions.length;
    const done = D.actions.filter((a) => state.checked.has(a.id)).length;
    $("#progress-count").textContent = `${done} / ${total}`;
    $("#progress-label").textContent = done === 0 ? "还没有勾选" : done === total ? "全部完成，去走一遍现场" : `还剩 ${total - done} 项`;
    const pct = total ? Math.round((done / total) * 100) : 0;
    $("#progress-bar").style.width = pct + "%";
    const pb = $(".progress-bar");
    if (pb) pb.setAttribute("aria-valuenow", String(done));
  }

  function setView(name) {
    state.view = name;
    $$(".view").forEach((v) => { v.hidden = v.getAttribute("data-view") !== name; });
    $$(".tab").forEach((t) => t.classList.toggle("is-active", t.getAttribute("data-target") === name));
    try { history.replaceState(null, "", "#" + name); } catch (e) {}
    if (name === "dialogue") renderDialogue();
    if (name === "actions") renderActions();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openDialogue(rec) {
    state.recFilter = rec || "all";
    renderFilters();
    renderDialogue();
    setView("dialogue");
  }

  /* ---------- audio ---------- */
  const audio = $("#audio");
  const player = $("#player");

  function setPlayerTitle(rec) {
    const r = recById(rec);
    $("#player-title").textContent = r ? `${r.id} · ${r.title}` : "—";
  }

  function playAt(rec, sec) {
    const r = recById(rec);
    if (!r) return;
    const wasRec = state.audioRec;
    if (wasRec !== rec) {
      state.audioRec = rec;
      audio.src = r.file;
      audio.load();
      setPlayerTitle(rec);
    }
    player.hidden = false;
    const start = () => {
      try { audio.currentTime = Math.max(0, Number(sec) || 0); } catch (e) {}
      audio.play().then(() => {
        $("#player-icon").setAttribute("href", "#ic-tabler-player-pause-outline");
        $("#player-toggle").setAttribute("aria-label", "暂停");
      }).catch(() => {
        $("#player-title").textContent = (recById(rec)?.id || "") + " · 点播放";
      });
    };
    if (audio.readyState >= 1) start();
    else audio.addEventListener("loadedmetadata", start, { once: true });
  }

  audio.addEventListener("timeupdate", () => {
    const cur = audio.currentTime || 0;
    $("#player-time").textContent = fmt(cur) + " / " + fmt(audio.duration || 0);
    const seek = $("#player-seek");
    if (audio.duration) { seek.value = String(Math.round((cur / audio.duration) * 100)); }
  });
  audio.addEventListener("play", () => $("#player-icon").setAttribute("href", "#ic-tabler-player-pause-outline"));
  audio.addEventListener("pause", () => $("#player-icon").setAttribute("href", "#ic-tabler-player-play-outline"));
  audio.addEventListener("ended", () => {
    $("#player-icon").setAttribute("href", "#ic-tabler-player-play-outline");
    $("#player-toggle").setAttribute("aria-label", "播放");
  });
  $("#player-toggle").addEventListener("click", () => {
    if (audio.paused) audio.play().catch(() => {}); else audio.pause();
  });
  $("#player-seek").addEventListener("input", (e) => {
    if (audio.duration) audio.currentTime = (Number(e.target.value) / 100) * audio.duration;
  });
  $("#player-close").addEventListener("click", () => {
    audio.pause();
    player.hidden = true;
  });

  /* ---------- events ---------- */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("button, a");
    if (!el) return;

    if (el.matches("[data-target]")) {
      setView(el.getAttribute("data-target"));
      return;
    }
    if (el.matches("[data-goto]")) {
      const g = el.getAttribute("data-goto");
      setView(g);
      if (g === "chain") window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (el.matches("[data-node]")) {
      const node = document.getElementById("node-" + el.getAttribute("data-node"));
      if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (el.matches("[data-open-rec]")) {
      openDialogue(el.getAttribute("data-open-rec"));
      return;
    }
    if (el.matches("[data-seg]")) {
      state.recFilter = el.getAttribute("data-seg");
      renderFilters(); renderDialogue();
      return;
    }
    if (el.matches("[data-sp]")) {
      state.spFilter = el.getAttribute("data-sp");
      renderFilters(); renderDialogue();
      return;
    }
    if (el.matches("[data-play]")) {
      playAt(el.getAttribute("data-play"), Number(el.getAttribute("data-sec")) || 0);
      return;
    }
    if (el.matches("[data-action-id]")) {
      const id = el.getAttribute("data-action-id");
      if (state.checked.has(id)) state.checked.delete(id); else state.checked.add(id);
      saveChecked();
      updateActionsUI();
      return;
    }
  });

  $("#dialogue-search").addEventListener("input", (e) => {
    state.query = e.target.value || "";
    renderDialogue();
  });
  $("#reset-actions").addEventListener("click", () => {
    state.checked.clear();
    saveChecked();
    updateActionsUI();
  });

  /* ---------- boot ---------- */
  renderHero();
  renderThread();
  renderRecords();
  renderChain();
  renderFilters();
  renderDialogue();
  renderActions();
  renderCheck();
  updateActionsUI();

  const hash = (location.hash || "").replace("#", "");
  if (["chain", "dialogue", "actions", "check"].includes(hash)) {
    state.view = hash;
    $$(".view").forEach((v) => { v.hidden = v.getAttribute("data-view") !== hash; });
    $$(".tab").forEach((t) => t.classList.toggle("is-active", t.getAttribute("data-target") === hash));
  }
  if (state.view === "dialogue") renderDialogue();
  if (state.view === "actions") renderActions();
})();
