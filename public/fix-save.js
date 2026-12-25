(() => {
  const UNLOCK_KEY = "elips_diary_history_unlocked_v1";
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
        "font-size:14px",
        "font-weight:600",
        "color:#fff",
        "box-shadow:0 10px 30px rgba(0,0,0,0.28)",
        "transition:opacity .25s ease,transform .25s ease",
        "max-width:360px"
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
    }, 3400);
  }

  function getLocalEntries() {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_ENTRIES_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function saveLocalEntry(entry) {
    const list = getLocalEntries();
    const idx = list.findIndex((x) => x.id === entry.id);
    if (idx >= 0) list[idx] = entry;
    else list.unshift(entry);
    localStorage.setItem(LOCAL_ENTRIES_KEY, JSON.stringify(list));
  }

  async function sha256Hex(text) {
    const buf = new TextEncoder().encode(String(text || ""));
    const hash = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  function getCurrentUser() {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_USER_KEY) || "null");
    } catch {
      return null;
    }
  }

  function extractDiaryPayload() {
    const titleEl =
      document.querySelector("#diaryTitle, #entryTitle, input[name='diaryTitle'], [data-diary-title]");
    const bodyEl =
      document.querySelector("#diaryEditor, #diaryContent, [contenteditable='true'], textarea#diaryText, textarea[name='diary']");
    const moodEl = document.querySelector("#diaryMood, select[name='mood'], [data-selected-mood]");

    const title = (titleEl?.value ?? titleEl?.textContent ?? "").trim() || "Cerita Tanpa Judul";
    const content = (bodyEl?.value ?? bodyEl?.innerText ?? bodyEl?.textContent ?? "").trim();
    const mood = (moodEl?.value ?? moodEl?.dataset?.selectedMood ?? "").trim();
    const entry_date = new Date().toISOString().slice(0, 10);

    return { title, content, mood, entry_date };
  }

  async function syncAuthToTurso() {
    const authForm = document.querySelector("#authForm, #registerForm, #loginForm, form");
    if (!authForm || authForm.dataset.elipsTursoBound === "1") return;
    authForm.dataset.elipsTursoBound = "1";

    authForm.addEventListener("submit", async () => {
      const userInput = authForm.querySelector("input[name='username'], #authUsername, #regUsername, input[type='text']");
      const emailInput = authForm.querySelector("input[type='email'], #authEmail, #regEmail");
      const passInput = authForm.querySelector("input[type='password'], #authPassword, #regPassword");
      const username = (userInput?.value || "").trim();
      const email = (emailInput?.value || "").trim();
      const password = passInput?.value || "";
      if (!username || !password) return;

      const isRegister =
        Boolean(emailInput) ||
        /daftar|register|buat akun/i.test(authForm.innerHTML || "");
      const endpoint = isRegister ? "/api/auth/register" : "/api/auth/login";

      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ username, email, password })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          const pwHash = await sha256Hex(password);
          localStorage.setItem(
            LOCAL_USER_KEY,
            JSON.stringify({ username: data.user?.username || username, pwHash })
          );
          showToast("Akun tersinkron ke database Turso.", "success");
        }
      } catch {
        // Biarkan handler bawaan app.js tetap berjalan bila offline
      }
    });
  }

  async function saveDiary(overridePayload = null) {
    const payload = overridePayload || extractDiaryPayload();
    if (!payload.content) {
      showToast("Tulis isi cerita terlebih dahulu sebelum menyimpan.", "error");
      return { ok: false };
    }

    const user = getCurrentUser();
    const entry = {
      id: payload.id || `ent_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      username: user?.username || "tamu_elips",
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
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        showToast("Cerita berhasil disimpan ke Turso.", "success");
        if (typeof window.renderDiaryHistory === "function") {
          window.renderDiaryHistory();
        }
        return { ok: true, entry: data.entry || entry, synced: true };
      }
      showToast(data.error || "Tersimpan di lokal, gagal sinkron Turso.", "error");
      return { ok: true, entry, synced: false };
    } catch {
      showToast("Koneksi terputus: cerita disimpan sebagai cadangan lokal.", "error");
      return { ok: true, entry, synced: false };
    }
  }

  window.saveDiary = saveDiary;

  function bindSaveButtons() {
    const candidates = document.querySelectorAll("button, a");
    candidates.forEach((btn) => {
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

  function renderHistoryList(container) {
    const listWrap = container.querySelector("#elipsHistoryItems");
    if (!listWrap) return;
    const items = getLocalEntries();
    if (!items.length) {
      listWrap.innerHTML = `<p style="opacity:.7;font-size:13px;">Belum ada cerita tersimpan.</p>`;
      return;
    }
    listWrap.innerHTML = items
      .map(
        (item) => `
        <article style="padding:12px 14px;border-radius:12px;border:1px solid rgba(148,163,184,.25);margin-bottom:10px;background:rgba(255,255,255,.04);">
          <div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;opacity:.75;">
            <strong>${escapeHtml(item.title || "Tanpa Judul")}</strong>
            <span>${escapeHtml(item.entry_date || "")}</span>
          </div>
          <p style="margin:6px 0 0;font-size:14px;white-space:pre-wrap;">${escapeHtml(item.content || "")}</p>
        </article>`
      )
      .join("");
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setupDiaryHistoryLock() {
    const historyEl = document.getElementById("diaryHistory");
    if (!historyEl) return;

    let gate = document.getElementById("elipsHistoryLockGate");
    if (!gate) {
      gate = document.createElement("div");
      gate.id = "elipsHistoryLockGate";
      gate.style.cssText =
        "padding:18px;border-radius:14px;border:1px solid rgba(148,163,184,.3);background:rgba(15,23,42,.55);backdrop-filter:blur(8px);margin-bottom:12px;";
      gate.innerHTML = `
        <div style="font-weight:700;margin-bottom:6px;">🔒 Riwayat Cerita Terkunci</div>
        <div style="font-size:13px;opacity:.85;margin-bottom:10px;">Masukkan password akun untuk membuka daftar riwayat diari.</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="elipsHistoryPassword" type="password" placeholder="Password akun..." style="flex:1;min-width:180px;padding:9px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.4);background:rgba(2,6,23,.6);color:#fff;" />
          <button id="elipsUnlockHistoryBtn" type="button" style="padding:9px 14px;border-radius:10px;border:none;background:#2563eb;color:#fff;font-weight:600;cursor:pointer;">Buka Riwayat</button>
        </div>
        <div id="elipsHistoryLockMsg" style="font-size:12px;color:#fca5a5;margin-top:8px;min-height:16px;"></div>
      `;
      historyEl.prepend(gate);
    }

    let contentBox = document.getElementById("elipsHistoryUnlockedBox");
    if (!contentBox) {
      contentBox = document.createElement("div");
      contentBox.id = "elipsHistoryUnlockedBox";
      contentBox.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <span style="font-size:13px;font-weight:600;opacity:.85;">🔓 Riwayat Cerita Terbuka</span>
          <button id="elipsLockHistoryBtn" type="button" style="padding:6px 12px;border-radius:8px;border:1px solid rgba(148,163,184,.35);background:transparent;color:inherit;font-size:12px;font-weight:600;cursor:pointer;">🔒 Kunci Kembali</button>
        </div>
        <div id="elipsHistoryItems"></div>
      `;
      historyEl.appendChild(contentBox);
    }

    const applyLockState = (unlocked) => {
      sessionStorage.setItem(UNLOCK_KEY, unlocked ? "1" : "0");
      gate.style.display = unlocked ? "none" : "block";
      contentBox.style.display = unlocked ? "block" : "none";
      if (unlocked) renderHistoryList(contentBox);
    };

    // Terkunci secara default setiap sesi baru
    applyLockState(false);

    const unlockBtn = document.getElementById("elipsUnlockHistoryBtn");
    const lockBtn = document.getElementById("elipsLockHistoryBtn");
    const pwInput = document.getElementById("elipsHistoryPassword");
    const msgEl = document.getElementById("elipsHistoryLockMsg");

    const attemptUnlock = async () => {
      const pw = pwInput?.value || "";
      if (!pw) {
        msgEl.textContent = "Password tidak boleh kosong.";
        return;
      }
      msgEl.textContent = "Memverifikasi...";

      let verified = false;
      try {
        const res = await fetch("/api/auth/verify-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ password: pw })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok && data.verified) verified = true;
      } catch {}

      if (!verified) {
        const localUser = getCurrentUser();
        if (localUser?.pwHash) {
          const h = await sha256Hex(pw);
          verified = h === localUser.pwHash;
        }
      }

      if (verified) {
        pwInput.value = "";
        msgEl.textContent = "";
        applyLockState(true);
        showToast("Riwayat cerita dibuka.", "success");
      } else {
        msgEl.textContent = "Password salah. Coba lagi.";
      }
    };

    if (unlockBtn && unlockBtn.dataset.bound !== "1") {
      unlockBtn.dataset.bound = "1";
      unlockBtn.addEventListener("click", attemptUnlock);
    }
    if (pwInput && pwInput.dataset.bound !== "1") {
      pwInput.dataset.bound = "1";
      pwInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") attemptUnlock();
      });
    }
    if (lockBtn && lockBtn.dataset.bound !== "1") {
      lockBtn.dataset.bound = "1";
      lockBtn.addEventListener("click", () => {
        applyLockState(false);
        showToast("Riwayat cerita dikunci kembali.", "info");
      });
    }
  }

  function init() {
    syncAuthToTurso();
    bindSaveButtons();
    setupDiaryHistoryLock();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  const observer = new MutationObserver(() => {
    bindSaveButtons();
    if (document.getElementById("diaryHistory") && !document.getElementById("elipsHistoryLockGate")) {
      setupDiaryHistoryLock();
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
