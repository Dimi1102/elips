(() => {
  const LOCAL_ENTRIES_KEY = "elips_local_entries_v1";
  const LOCAL_USER_KEY = "elips_local_user_v1";

  function showToast(message, type = "info") {
    let el = document.getElementById("elipsFixToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "elipsFixToast";
      el.style.cssText = [
        "position:fixed",
        "right:20px",
        "bottom:20px",
        "z-index:99999",
        "padding:12px 16px",
        "border-radius:12px",
        "font-size:13px",
        "font-weight:600",
        "color:#fff",
        "box-shadow:0 10px 30px rgba(0,0,0,0.35)",
        "max-width:420px",
        "transition:opacity .25s ease,transform .25s ease"
      ].join(";");
      document.body.appendChild(el);
    }
    el.style.background =
      type === "success" ? "#15803d" : type === "error" ? "#b91c1c" : "#1e293b";
    el.textContent = message;
    el.style.opacity = "1";
    el.style.transform = "translateY(0)";
    clearTimeout(el._t);
    el._t = setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
    }, 4500);
  }

  function getLocalEntries() {
    try { return JSON.parse(localStorage.getItem(LOCAL_ENTRIES_KEY) || "[]"); }
    catch { return []; }
  }

  function saveLocalEntry(entry) {
    const list = getLocalEntries();
    const idx = list.findIndex((x) => x.id === entry.id);
    if (idx >= 0) list[idx] = entry;
    else list.unshift(entry);
    localStorage.setItem(LOCAL_ENTRIES_KEY, JSON.stringify(list));
  }

  function detectUsername() {
    try {
      const u = JSON.parse(localStorage.getItem(LOCAL_USER_KEY) || "null");
      if (u?.username) return String(u.username).trim();
    } catch {}
    const sidebarName = document.querySelector(".sidebar .user-name, [data-username], aside strong, aside .name");
    const txt = (sidebarName?.textContent || "").trim();
    if (txt && txt.length <= 32 && !/ruang pribadimu|beranda|diari/i.test(txt)) return txt;
    return "tamu_elips";
  }

  function extractDiaryPayload() {
    const titleEl = document.querySelector("#diaryTitle, #entryTitle, input[name='diaryTitle'], [data-diary-title]");
    const bodyEl = document.querySelector("#diaryEditor, #diaryContent, [contenteditable='true'], textarea#diaryText, textarea[name='diary']");
    const moodEl = document.querySelector("#diaryMood, select[name='mood'], [data-selected-mood]");
    const title = (titleEl?.value ?? titleEl?.textContent ?? "").trim() || "Cerita Tanpa Judul";
    const content = (bodyEl?.value ?? bodyEl?.innerText ?? bodyEl?.textContent ?? "").trim();
    const mood = (moodEl?.value ?? moodEl?.dataset?.selectedMood ?? "").trim();
    return { title, content, mood, entry_date: new Date().toISOString().slice(0, 10) };
  }

  async function saveDiary(overridePayload = null) {
    const payload = overridePayload || extractDiaryPayload();
    if (!payload.content) {
      showToast("Tulis isi cerita dulu sebelum menyimpan.", "error");
      return { ok: false };
    }

    const entry = {
      id: payload.id || `ent_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      username: detectUsername(),
      title: payload.title,
      content: payload.content,
      mood: payload.mood,
      entry_date: payload.entry_date,
      created_at: new Date().toISOString()
    };

    saveLocalEntry(entry);

    try {
      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(entry)
      });
      const rawText = await res.text();
      let data = {};
      try { data = JSON.parse(rawText); } catch {}

      if (res.ok && data.ok !== false) {
        showToast("Cerita tersimpan ke Turso.", "success");
        return { ok: true, entry: data.entry || entry, synced: true };
      }

      const reason = data.error || rawText?.slice(0, 120) || `HTTP ${res.status}`;
      showToast(`Gagal sinkron Turso (${res.status}): ${reason}`, "error");
      return { ok: true, entry, synced: false, error: reason };
    } catch (err) {
      showToast(`Gagal konek ke /api/entries: ${err?.message || "network error"}`, "error");
      return { ok: true, entry, synced: false };
    }
  }

  window.saveDiary = saveDiary;

  function bindSaveButtons() {
    document.querySelectorAll("button, a").forEach((btn) => {
      if (btn.dataset.elipsSaveBound === "1") return;
      const text = (btn.textContent || "").trim();
      if (/simpan cerita/i.test(text) || btn.id === "saveDiaryBtn") {
        btn.dataset.elipsSaveBound = "1";
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          saveDiary();
        });
      }
    });
  }

  function dedupeHistoryLocks() {
    const historyEl = document.getElementById("diaryHistory");
    if (!historyEl) return;
    const gates = historyEl.querySelectorAll("#elipsHistoryLockGate");
    for (let i = 1; i < gates.length; i++) gates[i].remove();
  }

  function init() {
    bindSaveButtons();
    dedupeHistoryLocks();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  new MutationObserver(() => {
    bindSaveButtons();
    dedupeHistoryLocks();
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
