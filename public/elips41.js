/* ============================================================
   ELIPS 4.1 — lapisan fitur
   dimuat setelah app.js:
   - chat teman yang lebih hidup + kosakata lebih luas
   - nama teman bisa dikustom
   - ribbon format ala Word di diari
   - cover profil lebih lebar + skala bisa diatur
   - jam intro terus bergerak
   - File Manager: fallback salin path
   - export / import backup JSON
   - pencarian cerita di riwayat & kalender
   - warna teks kertas otomatis (terang/gelap)
   - bentuk khas tiap karakter teman elips
   - obrolan teman yang nyambung (ingat topik)
   - reaksi ekspresif saat menulis diari
   - pengingat rutin (air, makan, tidur, pagi)
   - jam digital di atas kiri
   - anggota tubuh teman (kaki, tangan, ekor, sayap)
   - ekspresi & inisiatif teman (chip obrolan, cerita, reaksi)
   - tulis diari dengan mikrofon (tanpa mengetik)
   - checklist foto profil sebelum dipasang
   - rekap mingguan yang lebih tertata
   - kunci tulisan dengan konfirmasi password
   ============================================================ */

(function applyStoredThemeEarly() {
    const stored = localStorage.getItem("elipsTheme");
    const themes = ["light", "dark", "lavender", "cream", "ocean", "forest", "sunset", "rose", "midnight", "noir", "plum", "nebula", "oceanic", "ember", "forest-night"];
    if (!stored || themes.indexOf(stored) < 0) return;
    themes.forEach(name => document.body.classList.remove("theme-" + name));
    if (stored !== "light") document.body.classList.add("theme-" + stored);
})();

/* ---------- EDITOR DIARI (RICH TEXT) ---------- */

const DIARY_ALLOWED_TAGS = {
    B: 1, STRONG: 1, I: 1, EM: 1, U: 1, S: 1, STRIKE: 1, BR: 1,
    DIV: 1, P: 1, H2: 1, H3: 1, UL: 1, OL: 1, LI: 1, SPAN: 1, FONT: 1
};

const DIARY_ALLOWED_STYLES = [
    "color", "background-color", "font-size", "font-weight",
    "font-style", "text-decoration", "text-align"
];

function sanitizeDiaryHTML(html) {
    const tpl = document.createElement("template");
    tpl.innerHTML = String(html || "");

    const cleanAttrs = el => {
        Array.from(el.attributes).forEach(attr => {
            const name = attr.name.toLowerCase();

            if (name === "style") {
                const safe = [];
                String(el.getAttribute("style") || "").split(";").forEach(part => {
                    const index = part.indexOf(":");
                    if (index < 0) return;
                    const prop = part.slice(0, index).trim().toLowerCase();
                    const value = part.slice(index + 1).trim();
                    if (DIARY_ALLOWED_STYLES.indexOf(prop) < 0) return;
                    if (!value || /url\s*\(|expression|@import/i.test(value)) return;
                    safe.push(prop + ": " + value);
                });
                if (safe.length) el.setAttribute("style", safe.join("; "));
                else el.removeAttribute("style");
                return;
            }

            if (name === "color") return;
            el.removeAttribute(attr.name);
        });

        if (el.tagName === "FONT") {
            const color = el.getAttribute("color");
            if (color) el.style.color = color;
            el.removeAttribute("color");
        }
    };

    const walk = root => {
        Array.from(root.childNodes).forEach(node => {
            if (node.nodeType === 3) return;
            if (node.nodeType !== 1) {
                node.remove();
                return;
            }
            if (!DIARY_ALLOWED_TAGS[node.tagName]) {
                const parent = node.parentNode;
                while (node.firstChild) parent.insertBefore(node.firstChild, node);
                node.remove();
                return;
            }
            cleanAttrs(node);
            walk(node);
        });
    };

    for (let pass = 0; pass < 3; pass++) walk(tpl.content);
    return tpl.innerHTML;
}

const diaryEditor41 = $("diaryContent");

if (diaryEditor41 && diaryEditor41.tagName !== "TEXTAREA") {
    Object.defineProperty(diaryEditor41, "value", {
        configurable: true,
        get() {
            return this.innerText || "";
        },
        set(next) {
            this.innerHTML = "";
            if (next) this.textContent = String(next);
        }
    });

    diaryEditor41.addEventListener("paste", event => {
        event.preventDefault();
        const text = (event.clipboardData || window.clipboardData).getData("text/plain");
        document.execCommand("insertText", false, text);
    });
}

function ribbonKeep(event) {
    if (event) event.preventDefault();
}

function ribbonCmd(command, value) {
    const editor = $("diaryContent");
    if (!editor) return;

    editor.focus();
    document.execCommand("styleWithCSS", false, true);
    document.execCommand(command, false, value === undefined ? null : value);
}

function ribbonBlock(tag) {
    ribbonCmd("formatBlock", tag || "p");
}

function ribbonColor(command, color) {
    ribbonCmd(command, color);
}

const baseSaveDiary41 = saveDiary;
saveDiary = function () {
    const editor = $("diaryContent");
    const html = editor ? sanitizeDiaryHTML(editor.innerHTML) : "";
    const plain = editor ? editor.innerText.trim() : "";

    const before = getData("diaries");
    const beforeId = before[0] ? before[0].id : 0;

    allowCompanionVoice41(20000);
    baseSaveDiary41();
    resetDraftFeel41(true);

    if (!plain) return;

    const diaries = getData("diaries");
    const latest = diaries[0];
    if (!latest || latest.id === beforeId) return;

    latest.contentHtml = html;
    setData("diaries", diaries);

    if (editor) editor.innerHTML = "";
    renderDiaries();
};

const baseRenderDiaries41 = renderDiaries;
renderDiaries = function () {
    baseRenderDiaries41();

    const list = $("diaryHistory");
    if (!list) return;

    const diaries = getData("diaries");
    list.querySelectorAll(".history-item").forEach((item, index) => {
        const entry = diaries[index];
        if (!entry || !entry.contentHtml) return;

        const paragraph = item.querySelector("p");
        if (!paragraph) return;

        const rich = document.createElement("div");
        rich.className = "diary-rich";
        rich.innerHTML = sanitizeDiaryHTML(entry.contentHtml);
        paragraph.replaceWith(rich);
    });
};

function syncDiaryPlaceholder41() {
    const editor = $("diaryContent");
    if (!editor) return;
    editor.dataset.placeholder = pick4(
        "Mulai tulis apa pun yang ada di pikiranmu...",
        "Start writing whatever is on your mind..."
    );
}

/* ---------- NAMA TEMAN ELIPS ---------- */

function companionName41() {
    const state = companionState() || {};
    if (state.name) return state.name;
    const look = COMPANIONS[state.type] || COMPANIONS.elips;
    return look.label;
}

function syncCompanionName41() {
    const state = companionState() || {};
    const label = state.name || (COMPANIONS[state.type] || COMPANIONS.elips).label;

    const el = $("companion");
    if (el) el.title = label;

    const input = $("companionName");
    if (input && document.activeElement !== input) input.value = state.name || "";
}

function saveCompanionName() {
    const input = $("companionName");
    if (!input) return;

    const name = input.value.trim().slice(0, 18);
    const state = companionState();
    state.name = name;
    storeCompanion(state);
    syncCompanionName41();

    toast(name
        ? pick4("Nama temanmu sekarang " + name + ".", "Your companion is now called " + name + ".")
        : pick4("Nama khusus dihapus.", "Custom name removed."));

    companionSay(name
        ? pick4(
            "Hai, aku " + name + "! 💙",
            "Hi, I'm " + name + "! 💙"
        )
        : pick4(
            "Oke, panggil aku seperti biasa, ya.",
            "Okay, call me by my usual name."
        ));
}

/* ---------- BACKUP DATA (EXPORT / IMPORT JSON) ---------- */

const BACKUP_THEMES41 = ["light", "dark", "lavender", "cream", "ocean", "forest", "sunset", "rose", "midnight", "noir", "plum", "nebula", "oceanic", "ember", "forest-night"];
const BACKUP_ARRAYS41 = ["diaries", "moods", "tasks", "thoughts"];
const BACKUP_LANGS41 = ["id", "en", "es", "ja"];

function parseBackupCount41(raw) {
    try {
        const list = JSON.parse(raw);
        return Array.isArray(list) ? list.length : 0;
    } catch (error) {
        return 0;
    }
}

function buildBackupPayload41() {
    const data = {};
    const globals = {};

    Object.keys(localStorage).forEach(key => {
        if (!key.startsWith("elips") || key === "elipsSession") return;

        if (key === "elipsTheme" || key === "elipsLang" || key === "elipsSidebarWidth") {
            globals[key] = localStorage.getItem(key);
            return;
        }

        if (key.indexOf(currentUser) < 0) return;

        let value = localStorage.getItem(key);
        if (/^elipsAccount_/.test(key)) {
            try {
                const account = JSON.parse(value) || {};
                delete account.passwordHash;
                value = JSON.stringify(account);
            } catch (error) {
                return;
            }
        }

        data[key.split(currentUser).join("__USER__")] = value;
    });

    return {
        app: "ElipS",
        version: 1,
        exportedAt: new Date().toISOString(),
        data: data,
        globals: globals
    };
}

function exportBackup() {
    if (!currentUser) {
        return toast(pick4("Masuk dulu untuk membuat backup.", "Please sign in first to create a backup."));
    }

    const payload = buildBackupPayload41();
    if (!Object.keys(payload.data).length) {
        return toast(pick4("Belum ada data untuk dibackup.", "There's no data to back up yet."));
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "elips-backup-" + dateKey(new Date()) + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    markBackup41();

    const diaries = parseBackupCount41(payload.data.elips___USER___diaries);
    toast(pick4(
        "Backup dibuat: " + diaries + " cerita + profil.",
        "Backup created: " + diaries + " stories + profile."
    ));
}

function applyBackup41(payload, reload) {
    if (!payload || payload.app !== "ElipS" || !payload.data || typeof payload.data !== "object") {
        return toast(pick4("File backup tidak dikenali.", "This backup file isn't recognized."));
    }

    if (!currentUser) {
        return toast(pick4("Masuk dulu untuk memulihkan backup.", "Please sign in first to restore a backup."));
    }

    const currentAccount = getAccount() || {};
    const remapped = {};

    if (payload.globals && typeof payload.globals === "object") {
        ["elipsTheme", "elipsLang", "elipsSidebarWidth"].forEach(key => {
            if (key in payload.globals) remapped[key] = String(payload.globals[key]);
        });
    }

    Object.keys(payload.data).forEach(key => {
        const target = key.split("__USER__").join(currentUser);
        if (!target.startsWith("elips") || target === "elipsSession") return;
        if (/^elipsAccount_/.test(target) && target !== "elipsAccount_" + currentUser) return;
        if (target.indexOf(currentUser) < 0 && !/^elips(Theme|Lang|SidebarWidth)$/.test(target)) return;
        remapped[target] = payload.data[key];
    });

    const importedDiaries = parseBackupCount41(remapped["elips_" + currentUser + "_diaries"]);
    const existingDiaries = getData("diaries").length;

    const ok = window.confirm(pick4(
        "Impor backup berisi " + importedDiaries + " cerita? " + existingDiaries + " cerita di akun ini akan diganti.",
        "Import a backup with " + importedDiaries + " stories? The " + existingDiaries + " stories in this account will be replaced."
    ));
    if (!ok) return;

    const prefix = "elips_" + currentUser + "_";
    let written = 0;

    Object.keys(remapped).forEach(key => {
        const raw = remapped[key];
        let value = typeof raw === "string" ? raw : JSON.stringify(raw);

        if (key.startsWith(prefix) && BACKUP_ARRAYS41.indexOf(key.slice(prefix.length)) >= 0) {
            try {
                const list = JSON.parse(value);
                if (!Array.isArray(list)) return;
                value = JSON.stringify(list);
            } catch (error) {
                return;
            }
        } else if (key === "elipsAccount_" + currentUser) {
            try {
                const incoming = JSON.parse(value) || {};
                delete incoming.passwordHash;
                if (currentAccount.passwordHash) incoming.passwordHash = currentAccount.passwordHash;
                if (!incoming.createdAt && currentAccount.createdAt) incoming.createdAt = currentAccount.createdAt;
                value = JSON.stringify(incoming);
            } catch (error) {
                return;
            }
        } else if (key === "elipsCompanion_" + currentUser
            || key === "elipsPaper_" + currentUser) {
            try {
                const object = JSON.parse(value);
                if (!object || typeof object !== "object" || Array.isArray(object)) return;
                value = JSON.stringify(object);
            } catch (error) {
                return;
            }
        } else if (key === "elipsPhoto_" + currentUser + "_diary") {
            if (!value.startsWith("data:image/") || value.length > 8000000) return;
        } else if (key === "elipsTheme") {
            if (BACKUP_THEMES41.indexOf(value) < 0) return;
        } else if (key === "elipsLang") {
            if (BACKUP_LANGS41.indexOf(value) < 0) return;
        } else if (key === "elipsSidebarWidth") {
            const width = Number(value);
            if (!Number.isFinite(width) || width < 160 || width > 520) return;
            value = String(Math.round(width));
        } else {
            return;
        }

        localStorage.setItem(key, value);
        written++;
    });

    if (!written) {
        return toast(pick4("Tidak ada data yang bisa dipulihkan.", "There's nothing to restore in this file."));
    }

    if (reload === false) {
        return toast(pick4(
            "Backup dipulihkan: " + importedDiaries + " cerita.",
            "Backup restored: " + importedDiaries + " stories."
        ));
    }

    sessionStorage.setItem("elipsBackup41", String(importedDiaries));
    toast(pick4("Backup dipulihkan. Memuat ulang...", "Backup restored. Reloading..."));

    setTimeout(() => location.reload(), 800);
}

function importBackup() {
    if (!currentUser) {
        return toast(pick4("Masuk dulu untuk memulihkan backup.", "Please sign in first to restore a backup."));
    }

    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.style.display = "none";

    input.addEventListener("change", () => {
        const file = input.files && input.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            let payload;
            try {
                payload = JSON.parse(String(reader.result || ""));
            } catch (error) {
                return toast(pick4("File bukan JSON yang valid.", "This file isn't valid JSON."));
            }
            applyBackup41(payload);
        };
        reader.onerror = () => toast(pick4("Gagal membaca file backup.", "Couldn't read the backup file."));
        reader.readAsText(file);
        input.remove();
    });

    document.body.appendChild(input);
    input.click();
}

function setupBackupUI41() {
    const panel = document.querySelector("#settings .settings-panel");
    if (!panel || $("backupExport")) return;

    if (!$("backupHelpStyle41")) {
        const style = document.createElement("style");
        style.id = "backupHelpStyle41";
        style.textContent = `
.backup-help41 {
    margin: 8px 0 0;
    padding: 8px 11px;
    border-left: 3px solid var(--accent);
    border-radius: 0 10px 10px 0;
    background: var(--surface-2);
    color: var(--muted);
    font-size: 11.5px;
    line-height: 1.65;
}
`;
        document.head.appendChild(style);
    }

    const box = document.createElement("div");
    box.id = "backupBox";
    box.innerHTML = [
        '<h2 id="backupTitle"></h2>',
        '<p id="backupNote"></p>',
        '<p id="backupHelp" class="backup-help41"></p>',
        '<div class="inline-field">',
        '<button type="button" id="backupExport" class="primary-button" onclick="exportBackup()"></button>',
        '<button type="button" id="backupImport" class="ghost-button" onclick="importBackup()"></button>',
        "</div>"
    ].join("");
    panel.appendChild(box);
    syncBackupLabels41();
}

function syncBackupLabels41() {
    if (!$("backupTitle")) return;

    $("backupTitle").textContent = pick4("Backup Data", "Data Backup", "Copia de datos", "データのバックアップ");
    $("backupNote").textContent = pick4(
        "Simpan semua cerita, mood, dan profil ke satu file, lalu pulihkan kapan saja.",
        "Save all your stories, moods, and profile to one file, then restore anytime.",
        "Guarda todas tus historias, ánimos y perfil en un solo archivo y restáuralo cuando quieras.",
        "物語も気分もプロフィールも一つのファイルに保存して、いつでも戻せるよ。"
    );
    $("backupHelp").textContent = pick4(
        "Apa itu JSON? File JSON itu catatan digital berisi semua datamu dalam bentuk teks. Kamu tidak perlu membukanya — simpan filenya di Google Drive atau flashdisk, lalu pulihkan dari sini saat ganti HP.",
        "What is JSON? A JSON file is a digital record of all your data written as plain text. You never need to open it — keep it on Google Drive or a USB stick, then restore it here when you change devices.",
        "¿Qué es JSON? Un archivo JSON es un registro digital de todos tus datos en texto plano. No necesitas abrirlo: guárdalo en Google Drive o un USB y restáuralo aquí cuando cambies de dispositivo.",
        "JSONって何？JSONファイルは、あなたのデータをすべてテキストでまとめたデジタル記録だよ。開く必要はなくて、GoogleドライブやUSBに保存して、機種変更のときにここから戻せばいいよ。"
    );
    $("backupExport").textContent = pick4("Simpan Backup", "Save Backup", "Guardar copia", "バックアップ保存");
    $("backupImport").textContent = pick4("Pulihkan Backup", "Restore Backup", "Restaurar copia", "バックアップ復元");
}

/* ---------- PENCARIAN & FILTER ---------- */

let diarySearch41 = "";
let calendarSearch41 = "";

function normalizeSearch41(value) {
    return String(value || "").toLowerCase().replace(/\s+/g, " ").trim();
}

function diaryMatch41(entry, query) {
    if (!query) return true;
    const haystack = normalizeSearch41(
        (entry.title || "") + " " +
        (entry.content || "") + " " +
        (entry.contentHtml ? entry.contentHtml.replace(/<[^>]*>/g, " ") : "") + " " +
        (entry.date || "")
    );
    return haystack.indexOf(query) >= 0;
}

function ensureSearchStyles41() {
    if ($("searchStyles41")) return;

    const style = document.createElement("style");
    style.id = "searchStyles41";
    style.textContent = `
.search-bar41 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 0 14px;
    padding: 7px 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: color-mix(in srgb, var(--surface) 86%, transparent);
}
.search-bar41 .search-ico41 {
    font-size: 14px;
    color: var(--muted);
}
.search-bar41 input {
    flex: 1;
    min-width: 0;
    margin: 0;
    padding: 4px 0;
    border: 0;
    background: transparent;
    color: var(--ink);
    font-size: 12.5px;
    outline: none;
}
.search-bar41 input::-webkit-search-cancel-button {
    cursor: pointer;
}
.search-bar41 .search-count41 {
    font-size: 10.5px;
    letter-spacing: .5px;
    color: var(--muted);
    white-space: nowrap;
}
.calendar-cell.dimmed41 {
    opacity: .3;
}
.calendar-cell.match41 {
    box-shadow: inset 0 0 0 2px var(--accent);
}
`;
    document.head.appendChild(style);
}

function setupSearchUI41() {
    ensureSearchStyles41();

    const history = $("diaryHistory");
    if (history && !$("diarySearch")) {
        const bar = document.createElement("div");
        bar.className = "search-bar41";
        bar.innerHTML = '<span class="search-ico41" aria-hidden="true">⌕</span>' +
            '<input id="diarySearch" type="search" autocomplete="off" aria-label="Search stories" oninput="onDiarySearch41(this.value)">' +
            '<small id="diarySearchCount" class="search-count41"></small>';
        history.parentNode.insertBefore(bar, history);
    }

    const panel = document.querySelector("#calendar .calendar-panel");
    if (panel && !$("calendarSearch")) {
        const bar = document.createElement("div");
        bar.className = "search-bar41";
        bar.innerHTML = '<span class="search-ico41" aria-hidden="true">⌕</span>' +
            '<input id="calendarSearch" type="search" autocomplete="off" aria-label="Search calendar" oninput="onCalendarSearch41(this.value)">' +
            '<small id="calendarSearchCount" class="search-count41"></small>';
        panel.parentNode.insertBefore(bar, panel);
    }

    syncSearchLabels41();
}

function applyDiarySearch41() {
    const box = $("diaryHistory");
    if (!box) return;

    const query = normalizeSearch41(diarySearch41);
    const items = Array.from(box.querySelectorAll(".history-item"));
    const diaries = getData("diaries");
    let shown = 0;

    items.forEach((item, index) => {
        const entry = diaries[index];
        const match = !query || (entry && diaryMatch41(entry, query));
        item.classList.toggle("hidden", !match);
        if (match) shown++;
    });

    const oldEmpty = box.querySelector(".search-empty41");
    if (oldEmpty) oldEmpty.remove();

    if (query && items.length && !shown) {
        const empty = document.createElement("p");
        empty.className = "search-empty41";
        empty.textContent = pick4(
            "Tidak ada cerita yang cocok dengan \"" + diarySearch41.trim() + "\".",
            "No stories match \"" + diarySearch41.trim() + "\".",
            "Ninguna historia coincide con \"" + diarySearch41.trim() + "\".",
            "「" + diarySearch41.trim() + "」に一致する物語はないよ。"
        );
        box.appendChild(empty);
    }

    const count = $("diarySearchCount");
    if (count) {
        count.textContent = query && items.length
            ? shown + "/" + items.length + " " + pick4("cerita", "stories", "historias", "件")
            : "";
    }
}

function onDiarySearch41(value) {
    diarySearch41 = value;
    applyDiarySearch41();
}

function applyCalendarSearch41() {
    const grid = $("calendarGrid");
    if (!grid) return;

    const query = normalizeSearch41(calendarSearch41);
    const diaries = getData("diaries");
    let matched = 0;

    grid.querySelectorAll(".calendar-cell:not(.day-name)").forEach(cell => {
        const found = String(cell.getAttribute("onclick") || "").match(/selectCalendarDate\('([^']+)'\)/);
        const entries = found ? diaries.filter(d => d.date === found[1]) : [];
        const hit = Boolean(query) && entries.some(d => diaryMatch41(d, query));

        cell.classList.toggle("dimmed41", Boolean(query) && !hit);
        cell.classList.toggle("match41", hit);
        if (hit) matched++;
    });

    const count = $("calendarSearchCount");
    if (count) {
        count.textContent = query
            ? matched + " " + pick4("hari cocok", "days match", "días coinciden", "日が一致")
            : "";
    }
}

function renderCalendarMatches41(key) {
    const wrap = $("calendarDetail");
    if (!wrap) return;

    const query = normalizeSearch41(calendarSearch41);
    const entries = getData("diaries").filter(d => d.date === key && diaryMatch41(d, query));

    wrap.innerHTML = "<h2>" + escapeHTML(formatDate(key)) + "</h2>" +
        (entries.map(d => '<div class="history-item"><h3>' +
            escapeHTML(d.title || pick4("Tanpa judul", "Untitled", "Sin título", "無題")) +
            "</h3><p>" + escapeHTML(String(d.content || "").slice(0, 240)) + "</p></div>").join("") ||
        "<p>" + pick4(
            "Tidak ada cerita yang cocok di tanggal ini.",
            "No matching stories on this date.",
            "No hay historias coincidentes en esta fecha.",
            "この日に一致する物語はないよ。"
        ) + "</p>");
}

function onCalendarSearch41(value) {
    calendarSearch41 = value;
    selectCalendarDate(selectedCalendarDate);
}

function syncSearchLabels41() {
    const diary = $("diarySearch");
    if (diary) {
        diary.placeholder = pick4(
            "Cari judul atau isi cerita...",
            "Search titles or story text...",
            "Busca títulos o texto...",
            "タイトルや本文を検索..."
        );
    }

    const calendar = $("calendarSearch");
    if (calendar) {
        calendar.placeholder = pick4(
            "Cari cerita di kalender...",
            "Search stories on the calendar...",
            "Busca historias en el calendario...",
            "カレンダーの物語を検索..."
        );
    }

    if (normalizeSearch41(diarySearch41)) applyDiarySearch41();
    if (normalizeSearch41(calendarSearch41)) applyCalendarSearch41();
}

const baseRenderDiariesSearch41 = renderDiaries;
renderDiaries = function () {
    baseRenderDiariesSearch41();
    applyDiarySearch41();
};

const baseRenderCalendarSearch41 = renderCalendar;
renderCalendar = function () {
    baseRenderCalendarSearch41();
    applyCalendarSearch41();
};

const baseSelectCalendarDateSearch41 = selectCalendarDate;
selectCalendarDate = function (key) {
    baseSelectCalendarDateSearch41(key);
    if (normalizeSearch41(calendarSearch41)) renderCalendarMatches41(key);
};

/* ---------- KERTAS: WARNA TEKS OTOMATIS ---------- */

const PAPER_INK_DARK41 = "#2a2333";
const PAPER_INK_LIGHT41 = "#f6f2fb";

function paperLuminance41(color) {
    const match = String(color || "").trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!match) return 1;

    let hex = match[1];
    if (hex.length === 3) hex = hex.split("").map(c => c + c).join("");

    const channel = index => {
        const value = parseInt(hex.slice(index, index + 2), 16) / 255;
        return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
    };

    return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

function applyPaperInk41(target, bg) {
    const light = paperLuminance41(bg) > 0.35;

    target.dataset.paperTone = light ? "light" : "dark";
    target.style.setProperty("--paper-ink", light ? PAPER_INK_DARK41 : PAPER_INK_LIGHT41);
    target.style.setProperty("--paper-muted", light ? "rgba(42, 35, 51, .64)" : "rgba(246, 242, 251, .68)");
    target.style.setProperty("--paper-field", light ? "rgba(255, 255, 255, .58)" : "rgba(255, 255, 255, .08)");
    target.style.setProperty("--paper-border", light ? "rgba(42, 35, 51, .16)" : "rgba(246, 242, 251, .22)");
}

function ensurePaperInkStyles41() {
    if ($("paperInkStyles41")) return;

    const style = document.createElement("style");
    style.id = "paperInkStyles41";
    style.textContent = `
#journal .journal-date-card,
#journal .panel {
    color: var(--paper-ink, var(--ink));
    border-color: var(--paper-border, var(--line));
}
#journal .journal-date-card h2,
#journal .panel h2,
#journal .task-item,
#journal .task-item span {
    color: var(--paper-ink, var(--ink));
}
#journal .journal-date-card .eyebrow,
#journal .panel p,
#journal .task-item small,
#journal .task-item button {
    color: var(--paper-muted, var(--muted));
}
#journal .journal-day-icon {
    background: color-mix(in srgb, var(--paper-ink, var(--ink)) 12%, transparent);
    color: var(--paper-ink, var(--ink));
}
#journal .panel input,
#journal .panel select,
#journal .panel textarea {
    background: var(--paper-field, var(--surface-2));
    border-color: var(--paper-border, var(--line));
    color: var(--paper-ink, var(--ink));
}
#journal .panel input::placeholder,
#journal .panel textarea::placeholder {
    color: var(--paper-muted, var(--muted));
    opacity: .8;
}
#journal .task-item {
    border-color: var(--paper-border, var(--line));
    background: color-mix(in srgb, var(--paper-field, var(--surface-2)) 60%, transparent);
}
#journal[data-paper-tone="light"] input[type="time"] {
    color-scheme: light;
}
#journal[data-paper-tone="dark"] input[type="time"] {
    color-scheme: dark;
}
#diaryPaper .paper-header {
    color: var(--paper-muted, var(--muted));
    border-bottom-color: var(--paper-border, var(--line));
}
#diaryPaper .paper-header span:last-child {
    color: var(--paper-ink, var(--ink));
}
#diaryPaper .diary-title {
    color: var(--paper-ink, var(--ink));
    border-bottom-color: var(--paper-border, var(--line));
}
#diaryPaper .diary-title::placeholder,
#diaryPaper .diary-writing::placeholder {
    color: var(--paper-muted, var(--muted));
    opacity: .75;
}
#diaryPaper .diary-writing {
    color: var(--paper-ink, var(--ink));
}
#diaryPaper .paper-footer {
    color: var(--paper-muted, var(--muted));
    border-top-color: var(--paper-border, var(--line));
}
`;
    document.head.appendChild(style);
}

const baseApplyPaper41 = applyPaper;
applyPaper = function (page) {
    baseApplyPaper41(page);

    const target = page === "diary" ? $("diaryPaper") : $("journal");
    if (!target) return;

    const state = paperState()[page] || {};
    applyPaperInk41(target, state.bg || "#fffdf8");
};

ensurePaperInkStyles41();

/* ---------- CHAT TEMAN 2.0 ---------- */

const CHAT_HAPPY41 = [
    "senang", "bahagia", "syukur", "bangga", "lega", "ceria", "semangat",
    "berhasil", "tertawa", "lucu", "keren", "hebat", "asik", "asyik", "mantap",
    "akhirnya", "happy", "glad", "great", "excited", "proud", "grateful",
    "yay", "hore", "finally", "うれしい", "嬉しい", "楽しい", "最高"
];

const CHAT_SAD41 = [
    "sedih", "capek", "lelah", "marah", "kesal", "kecewa", "takut", "cemas",
    "khawatir", "stress", "stres", "nangis", "menangis", "sakit", "kesepian",
    "hancur", "sendiri", "patah hati", "putus asa", "insecure", "gagal",
    "bodoh", "jelek", "benci", "overthinking", "overwhelmed", "burnout",
    "sad", "tired", "angry", "upset", "anxious", "cry", "alone", "hurt",
    "lonely", "depressed", "exhausted", "悲しい", "疲れ", "不安", "つらい"
];

function chatMood41(text) {
    const value = String(text || "").toLowerCase();
    let happy = 0;
    let sad = 0;

    CHAT_HAPPY41.forEach(word => {
        if (value.indexOf(word) >= 0) happy++;
    });
    CHAT_SAD41.forEach(word => {
        if (value.indexOf(word) >= 0) sad++;
    });

    if (sad > happy) return "sad";
    if (happy > sad) return "happy";
    return "calm";
}

buildCompanionReply = function (message) {
    const raw = String(message || "").trim();
    const low = raw.toLowerCase();
    const tokens = low.split(/[\s,.!?;:'"()\[\]{}…]+/).filter(Boolean);
    const has = list => list.some(word => low.indexOf(word) >= 0);
    const hasTok = list => list.some(word => tokens.indexOf(word) >= 0);
    const mood = chatMood41(raw);

    const account = getAccount();
    const userName = account && account.name ? String(account.name).split(" ")[0] : "";
    const self = companionName41();

    if (mood === "sad") companionChatLog.sadStreak += 1;
    else if (mood === "happy") companionChatLog.sadStreak = 0;

    const rotate = list => list[Math.max(0, companionChatLog.turns - 1) % list.length];

    const done = (replyMood, text) => {
        let value = text;
        if (value === companionChatLog.lastReply) {
            value += " " + pick4("Aku masih di sini, kok.", "I'm still right here.");
        }
        return { mood: replyMood, text: value };
    };

    const snip = raw.length > 54 ? raw.slice(0, 54).replace(/\s+\S*$/, "") + "…" : raw;

    /* --- peluk --- */
    if (has(["peluk", "hug", "abraz", "ハグ", "抱"])) {
        return {
            mood: "happy",
            hug: true,
            text: pick4(
                "Sini" + (userName ? ", " + userName : "") + ", aku peluk erat. 🫂",
                "Come here" + (userName ? ", " + userName : "") + " — a big hug. 🫂"
            )
        };
    }

    /* --- sapaan --- */
    if (has(["selamat pagi", "selamat siang", "selamat sore", "selamat malam", "halo", "hola", "ohayo", "konnichiwa", "こんにちは", "おはよう"])
        || hasTok(["hi", "hey", "hai", "hello"])) {
        return done("happy", rotate([
            pick4(
                "Hai" + (userName ? ", " + userName : "") + "! Gimana harimu sejauh ini?",
                "Hi" + (userName ? ", " + userName : "") + "! How's your day so far?"
            ),
            pick4(
                "Halo! Aku " + self + ". Lagi ada apa?",
                "Hello! I'm " + self + ". What's up?"
            ),
            pick4(
                "Hai! Mau mulai cerita dari mana?",
                "Hi! Where should we start?"
            )
        ]));
    }

    /* --- kabar --- */
    if (has(["apa kabar", "gimana kabar", "how are you", "cómo estás", "como estas", "genki", "元気"])) {
        return done("happy", pick4(
            "Aku baik! Kamu gimana, jujur?",
            "I'm good! How about you, honestly?"
        ));
    }

    /* --- identitas --- */
    if (has(["siapa kamu", "siapa namamu", "namamu siapa", "who are you", "your name", "quién eres", "quien eres", "dare", "だれ", "名前"])) {
        return done("happy", pick4(
            "Aku " + self + ", teman kecilmu di ElipS.",
            "I'm " + self + ", your little friend in ElipS."
        ));
    }

    /* --- terima kasih --- */
    if (has(["makasih", "terima kasih", "thanks", "thank you", "gracias", "arigato", "ありがとう"])) {
        return done("happy", pick4(
            "Sama-sama! 💙",
            "Anytime! 💙"
        ));
    }

    /* --- pamit --- */
    if (has(["sampai jumpa", "dadah", "goodbye", "adiós", "adios", "ja ne", "じゃあね", "またね"]) || hasTok(["bye"])) {
        return done("calm", pick4(
            "Sampai jumpa! Aku di sini kalau kamu balik.",
            "See you! I'll be here when you're back."
        ));
    }

    /* --- sayang / afeksi --- */
    if (has(["sayang", "cinta", "love you", "aku suka kamu", "te quiero", "suki", "好き"])) {
        return done("happy", pick4(
            "Aku juga sayang kamu. 💙",
            "I care about you too. 💙"
        ));
    }

    /* --- minta maaf --- */
    if (has(["maaf", "sorry", "sori", "minta maaf"])) {
        return done("calm", pick4(
            "Nggak apa-apa. Ceritakan saja.",
            "It's okay. Tell me."
        ));
    }

    /* --- marah --- */
    if (has(["marah", "kesal", "benci", "enojado", "okotte", "怒"]) || hasTok(["angry", "mad"])) {
        return done("sad", rotate([
            pick4(
                "Wajar kok marah. Tarik napas dulu, ya.",
                "It's okay to be angry. Breathe first."
            ),
            pick4(
                "Masih kesal? Aku di sini. Mau cerita?",
                "Still upset? I'm here. Want to talk?"
            )
        ]));
    }

    /* --- cemas --- */
    if (has(["takut", "cemas", "khawatir", "nervous", "worried", "miedo", "ansiedad", "shinpai", "不安"]) || hasTok(["anxious"])) {
        return done("sad", rotate([
            pick4(
                "Cemas itu berat. Tarik napas pelan, aku temani.",
                "Anxiety is heavy. Breathe slowly, I'm with you."
            ),
            pick4(
                "Pikiranmu muter ya? Apa yang paling mengganggu?",
                "Mind spinning? What bothers you most?"
            )
        ]));
    }

    /* --- capek / tidur --- */
    if (has(["capek", "lelah", "ngantuk", "insomnia", "tired", "exhausted", "cansado", "tsukareta", "疲れ"]) || hasTok(["sleepy"])) {
        return done("sad", pick4(
            "Istirahat itu kebutuhan, bukan kemalasan.",
            "Rest is a need, not laziness."
        ));
    }

    /* --- kesepian --- */
    if (has(["kesepian", "sendirian", "nggak ada yang", "lonely", "alone", "ひとり", "寂しい"])) {
        return done("sad", pick4(
            "Aku di sini, dengerin kamu.",
            "I'm here, listening."
        ));
    }

    /* --- ragu pada diri sendiri --- */
    if (has(["gagal", "nggak berguna", "tidak berguna", "bodoh", "jelek", "insecure", "nggak bisa", "worthless", "stupid", "ugly", "ダメ", "嫌い"])) {
        return done("sad", pick4(
            "Kamu terlalu keras pada dirimu. Pelan-pelan, ya.",
            "You're being hard on yourself. Gently, okay?"
        ));
    }

    /* --- sekolah / kerja --- */
    if (has(["sekolah", "kuliah", "tugas", "ujian", "belajar", "kerja", "kantor", "deadline", "exam", "school", "work", "study", "office"])) {
        return done("calm", pick4(
            "Pilih satu hal kecil dulu. Yang lain nanti.",
            "Pick one small thing first. The rest can wait."
        ));
    }

    /* --- keluarga --- */
    if (has(["keluarga", "ibu", "ayah", "orang tua", "ortu", "kakak", "adik", "family", "mom", "dad", "parents", "sister", "brother"])) {
        return done("calm", pick4(
            "Keluarga memang berat. Mau cerita bagian mana?",
            "Family can be heavy. Which part hurts most?"
        ));
    }

    /* --- teman / hubungan --- */
    if (has(["teman", "sahabat", "pacar", "gebetan", "putus", "patah hati", "nikah", "friend", "boyfriend", "girlfriend", "breakup", "relationship"])) {
        return done("calm", pick4(
            "Nggak semua itu salahmu. Ceritakan pelan-pelan.",
            "Not all of it is your fault. Tell me slowly."
        ));
    }

    /* --- uang --- */
    if (has(["uang", "gaji", "tagihan", "hutang", "miskin", "money", "salary", "bills", "debt", "broke"])) {
        return done("calm", pick4(
            "Satu langkah kecil dulu, ya.",
            "One small step first, okay?"
        ));
    }

    /* --- masa depan --- */
    if (has(["masa depan", "cita", "mimpi", "takut gagal", "future", "dream", "goal", "afraid to fail"])) {
        return done("calm", pick4(
            "Satu langkah cukup. Nggak harus tahu semuanya.",
            "One step is enough. You don't need all the answers."
        ));
    }

    /* --- makan --- */
    if (has(["makan", "lapar", "diet", "food", "hungry", "eat"])) {
        return done("calm", pick4(
            "Sudah makan belum? Jangan lupa, ya.",
            "Have you eaten? Don't forget, okay?"
        ));
    }

    /* --- bosan --- */
    if (has(["bosan", "bosen", "gabut", "bored", "nothing to do"])) {
        return done("calm", pick4(
            "Coba satu hal kecil yang baru, yuk.",
            "Want to try one small new thing?"
        ));
    }

    /* --- menunda --- */
    if (has(["males", "malas", "nunda", "procrastinat", "lazy", "later"])) {
        return done("calm", pick4(
            "Kecilkan: 5 menit saja, lalu boleh berhenti.",
            "Shrink it: just 5 minutes, then you can stop."
        ));
    }

    /* --- sakit --- */
    if (has(["sakit", "pusing", "demam", "mual", "nyeri", "sick", "headache", "fever", "pain"])) {
        return done("sad", pick4(
            "Jangan dipaksa. Minum air dan istirahat, ya.",
            "Don't push it. Water and rest, okay?"
        ));
    }

    /* --- cuaca --- */
    if (has(["hujan", "panas", "dingin", "cuaca", "rain", "hot", "cold", "weather"])) {
        return done("calm", pick4(
            "Cuaca ikut ubah suasana, ya.",
            "Weather really shifts the mood."
        ));
    }

    /* --- musik --- */
    if (has(["lagu", "musik", "dengerin", "playlist", "song", "music", "listen"])) {
        return done("happy", pick4(
            "Ada lagu yang lagi sering kamu ulang?",
            "Any song you keep replaying lately?"
        ));
    }

    /* --- game --- */
    if (has(["game", "main", "gim", "gaming", "play"])) {
        return done("happy", pick4(
            "Main boleh. Balik pelan-pelan setelahnya, ya.",
            "Playing is fine. Ease back in after, okay?"
        ));
    }

    /* --- hobi & tontonan --- */
    if (has(["anime", "manga", "kartun", "nonton", "film", "bioskop", "movie", "series", "drama"])) {
        return done("happy", pick4(
            "Anime atau film apa yang lagi bikin kamu betah? Aku suka dengar ceritanya.",
            "What anime or film has you hooked lately? I love hearing about it.",
            "¿Qué anime o película te tiene enganchado? Me encanta escuchar esas historias.",
            "最近ハマってるアニメや映画は？そういう話、聞くの好きだよ。"
        ));
    }

    if (has(["buku", "novel", "komik"]) || hasTok(["baca", "book", "reading"])) {
        return done("calm", pick4(
            "Lagi baca apa? Ada bagian yang masih nempel di kepala?",
            "What are you reading? Any part still stuck with you?",
            "¿Qué estás leyendo? ¿Algo se te quedó dando vueltas?",
            "今読んでる本は？心に残ってる場面はある？"
        ));
    }

    if (has(["coding", "ngoding", "koding", "komputer", "laptop", "error", "bug", "website", "program"])) {
        return done("happy", pick4(
            "Lagi ngoding ya? Kalau ada error, ceritakan—kadang ngomonginnya malah bantu.",
            "Coding? Tell me the error—saying it out loud can actually help.",
            "¿Programando? Cuéntame el error: a veces hablarlo ayuda.",
            "コード書いてるの？エラーがあったら聞かせて。話すと解決のヒントになるかも。"
        ));
    }

    if (has(["olahraga", "basket", "sepakbola", "futsal", "gym", "renang", "badminton", "jogging", "sepeda", "marathon"]) || hasTok(["lari"])) {
        return done("happy", pick4(
            "Olahraga apa hari ini? Habis gerak biasanya kepala lebih ringan.",
            "What sport today? Moving usually makes the head lighter.",
            "¿Qué deporte hoy? Moverse suele despejar la cabeza.",
            "今日は何のスポーツ？体を動かすと頭が軽くなるよね。"
        ));
    }

    if (has(["kucing", "anjing", "hewan", "peliharaan"]) || hasTok(["pet", "cat", "dog"])) {
        return done("happy", pick4(
            "Hewan peliharaan? Ceritakan tingkah lucunya, aku mau dengar.",
            "A pet? Tell me the cute things they do—I want to hear.",
            "¿Una mascota? Cuéntame sus gracias, quiero saber.",
            "ペットがいるの？かわいい話、聞かせて。"
        ));
    }

    if (has(["liburan", "jalan-jalan", "travel", "pantai", "gunung", "trip", "vacation"])) {
        return done("happy", pick4(
            "Mau jalan-jalan ke mana? Atau lagi pengin ke mana?",
            "Where did you go—or where do you want to go?",
            "¿A dónde fuiste o a dónde quieres ir?",
            "どこか行った？それとも行きたい場所がある？"
        ));
    }

    /* --- ElipS & obrolan santai --- */
    if (has(["bisa apa", "kamu itu apa", "what can you do", "qué puedes hacer", "何ができる"])) {
        return done("happy", pick4(
            "Aku bisa dengerin, nemenin nulis, dan ngobrol ringan. Mau mulai dari mana?",
            "I can listen, keep you company while writing, and chat lightly. Where should we start?",
            "Puedo escucharte, acompañarte al escribir y charlar un rato. ¿Por dónde empezamos?",
            "聞くこと、書くお供、軽いおしゃべりができるよ。どこから始める？"
        ));
    }

    if (has(["lagi apa", "kamu lagi apa", "sedang apa", "what are you doing", "qué haces", "何してる"])) {
        return done("calm", pick4(
            "Aku di sini, nungguin kamu. Kamu lagi apa?",
            "I'm right here, waiting for you. What are you up to?",
            "Aquí estoy, esperándote. ¿Qué estás haciendo tú?",
            "ここで待ってるよ。君は何してる？"
        ));
    }

    if (has(["kamu suka apa", "kesukaanmu", "what do you like", "qué te gusta", "好きなもの"])) {
        return done("happy", pick4(
            "Aku suka hujan kecil, cerita pendek, dan kamu yang mampir. Kamu suka apa?",
            "I like light rain, short stories, and you stopping by. What do you like?",
            "Me gustan la lluvia suave, los cuentos cortos y que vengas a visitarme. ¿A ti qué te gusta?",
            "小雨と短いお話と、立ち寄ってくれる君が好き。君は何が好き？"
        ));
    }

    /* --- pendapat & saran --- */
    if (/menurut(mu|kamu)|pendapatmu|kalau kamu|saran|tips|gimana cara|bagaimana cara|what do you think|how (do|can|should) i|qué opinas|cómo (puedo|hago)|どう思う|どうすれば/.test(low)) {
        return done("calm", rotate([
            pick4(
                "Jujur, aku bukan yang paling tahu soal itu. Tapi coba versi paling kecil dulu—apa satu langkah yang bisa kamu lakukan hari ini?",
                "Honestly, I don't know best about that. Try the smallest version—what's one step you could take today?",
                "Sinceramente, no soy quien más sabe de eso. Prueba la versión más pequeña: ¿un paso que puedas dar hoy?",
                "正直、そのことの専門家じゃないんだ。一番小さい一歩から試してみよう。今日できることは何？"
            ),
            pick4(
                "Menurutku, kamu sudah tahu jawabannya lebih dari yang kamu kira. Kalau diringkas satu kalimat, jadi apa?",
                "I think you know the answer more than you realize. If you summed it up in one sentence, what would it be?",
                "Creo que sabes la respuesta más de lo que piensas. Si la resumieras en una frase, ¿cuál sería?",
                "君は思ってるよりずっと答えを知ってると思うよ。一文にするとしたら、どんな感じ？"
            )
        ]));
    }

    /* --- pujian ke teman --- */
    if (has(["kamu lucu", "kamu baik", "kamu manis", "you are cute", "you're kind", "you are kind", "kamu hebat"])) {
        return done("happy", pick4(
            "Makasih! Tapi kamu yang lebih hebat. 😊",
            "Thanks! But you're the greater one. 😊"
        ));
    }

    /* --- jawaban singkat --- */
    if (hasTok(["iya", "iyaa", "oh", "oke", "ok", "hmm", "hm", "ya", "yap", "sip", "siap"])) {
        return done("calm", rotate([
            pick4(
                "Aku dengar. Mau lanjut cerita?",
                "I hear you. Want to keep going?"
            ),
            pick4(
                "Oke, aku nggak buru-buru.",
                "Okay, no rush."
            )
        ]));
    }

    /* --- sentimen --- */
    if (mood === "sad") {
        return done("sad", rotate([
            pick4(
                "Aku dengar. Pelan-pelan saja, ya.",
                "I hear you. Take it slowly."
            ),
            pick4(
                "Aku temani sampai kamu lebih tenang.",
                "I'll stay until you feel calmer."
            ),
            pick4(
                "Kamu nggak sendirian.",
                "You're not alone."
            )
        ]));
    }

    if (mood === "happy") {
        return done("happy", rotate([
            pick4(
                "Asik! Bagian mana yang paling bikin senang?",
                "Nice! What made you happiest?"
            ),
            pick4(
                "Aku ikut bahagia! ✨",
                "I'm happy for you! ✨"
            )
        ]));
    }

    /* --- pertanyaan --- */
    if (raw.endsWith("?")) {
        const fact = /^(apa|apakah|siapa|kapan|di ?mana|kenapa|mengapa|berapa|what|who|when|where|why|which|qué|quién|cuándo|dónde|por qué|何|誰|いつ|どこ|なぜ|どうして)/i.test(low);
        if (fact) {
            return done("calm", pick4(
                "Jujur, aku belum tahu jawabannya. Tapi aku penasaran—apa yang bikin kamu bertanya soal itu?",
                "Honestly, I don't know the answer yet. But I'm curious—what made you ask?",
                "Sinceramente, aún no sé la respuesta. Pero me da curiosidad: ¿qué te hizo preguntar eso?",
                "正直、まだ答えを知らないんだ。でも気になるな。どうしてそれを聞きたくなったの？"
            ));
        }
        return done("calm", rotate([
            pick4(
                "Hmm, menurutmu sendiri gimana?",
                "Hmm, what do you think?",
                "Mmm, ¿tú qué piensas?",
                "うーん、君はどう思う？"
            ),
            pick4(
                "Aku suka cara kamu berpikir. Menurutmu?",
                "I like how you think. What do you reckon?",
                "Me gusta cómo piensas. ¿Tú qué opinas?",
                "君の考え方、いいな。どう思う？"
            )
        ]));
    }

    /* --- fallback: pantulkan kata-kata pengguna --- */
    return done("calm", rotate([
        pick4(
            "Aku catat: \"" + snip + "\". Bagian mana yang paling kamu pikirkan?",
            "Noted: \"" + snip + "\". Which part is on your mind the most?",
            "Anotado: «" + snip + "». ¿Qué parte te ronda más la cabeza?",
            "「" + snip + "」ってメモしたよ。一番気になってるのはどこ？"
        ),
        pick4(
            "Oh, soal \"" + snip + "\". Gimana perasaanmu setelah itu?",
            "Oh, about \"" + snip + "\". How did you feel after?",
            "Ah, sobre «" + snip + "». ¿Cómo te sentiste después?",
            "あ、その話ね。その後、どんな気持ちだった？"
        ),
        pick4(
            "Aku masih dengar. Dari \"" + snip + "\", apa yang paling ingin kamu ubah?",
            "Still listening. About \"" + snip + "\", what would you most want to change?",
            "Sigo escuchando. De «" + snip + "», ¿qué te gustaría cambiar?",
            "まだ聞いてるよ。「" + snip + "」で、どれを変えたい？"
        ),
        pick4(
            "Tentang \"" + snip + "\"—kalau diibaratkan cuaca, lagi hujan atau cerah?",
            "About \"" + snip + "\"—if it were weather, rainy or sunny?",
            "Sobre «" + snip + "»: si fuera clima, ¿lluvia o sol?",
            "「" + snip + "」って、天気でたとえると雨？晴れ？"
        )
    ]));
};

/* ---------- JAM INTRO TERUS BERGERAK ---------- */

startIntroWallClock = function () {
    const wall = $("introWall");
    const hourHand = $("iwHour");
    const minuteHand = $("iwMinute");
    const secondHand = $("iwSecond");
    if (!wall || !hourHand || !minuteHand || !secondHand) return;

    wall.classList.remove("zoom");
    const started = performance.now();
    const introScreen = $("introScreen");

    const tick = () => {
        const time = new Date();
        const seconds = time.getSeconds() + time.getMilliseconds() / 1000;
        const minutes = time.getMinutes() + seconds / 60;
        const hours = (time.getHours() % 12) + minutes / 60;

        secondHand.style.transform = "rotate(" + (seconds * 6) + "deg)";
        minuteHand.style.transform = "rotate(" + (minutes * 6) + "deg)";
        hourHand.style.transform = "rotate(" + (hours * 30) + "deg)";

        const visible = introScreen && !introScreen.classList.contains("hidden");
        if (visible && performance.now() - started < 15000) requestAnimationFrame(tick);
    };

    tick();
    setTimeout(() => wall.classList.add("zoom"), 1150);
};

/* ---------- COVER PROFIL: SKALA (TANPA POSISI) ---------- */

function adjustCover(field, value) {
    const account = getAccount();
    if (!account) return;

    if (field !== "scale") return;

    const number = Number(value);
    account.coverScale = Math.min(220, Math.max(100, number || 100));
    delete account.coverPos;

    try {
        localStorage.setItem("elipsAccount_" + currentUser, JSON.stringify(account));
    } catch (error) {
        toast(pick4("Gagal menyimpan pengaturan background.", "Failed to save background settings."));
        return;
    }

    renderProfileCover();
}

const baseRenderProfileCover41 = renderProfileCover;
renderProfileCover = function () {
    baseRenderProfileCover41();

    const cover = $("profileCover");
    const account = getAccount();
    const box = $("coverAdjust");
    const hasCover = Boolean(account && account.cover);

    const posInput = $("coverPos");
    if (posInput) {
        const label = posInput.closest("label");
        if (label) label.remove();
        else posInput.remove();
    }

    if (box) box.classList.toggle("hidden", !hasCover);
    if (!cover || !hasCover) return;

    const scale = Math.min(220, Math.max(100, Number(account.coverScale) || 100));

    cover.style.backgroundSize = scale <= 100 ? "cover" : scale + "% auto";
    cover.style.backgroundPosition = "center center";

    const scaleInput = $("coverScale");
    if (scaleInput) scaleInput.value = String(scale);
};

/* ---------- FILE MANAGER FALLBACK ---------- */

const baseOpenApp41 = openApp;
openApp = function (target) {
    if (!target) return;

    if (/^file:/i.test(target)) {
        const path = decodeURIComponent(target.replace(/^file:\/\/\//i, "").replace(/\//g, "\\")) || "C:\\";

        const link = document.createElement("a");
        link.href = target;
        link.target = "_blank";
        link.rel = "noopener";
        document.body.appendChild(link);
        link.click();
        link.remove();

        let copied = false;
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(path);
                copied = true;
            }
        } catch (error) {}

        toast(copied
            ? pick4(
                "Browser memblokir File Manager. Path " + path + " sudah disalin — tempel di address bar Explorer.",
                "The browser blocks File Manager. " + path + " is copied — paste it into Explorer's address bar."
            )
            : pick4(
                "Browser memblokir File Manager. Buka Explorer lalu tempel path " + path + ".",
                "The browser blocks File Manager. Open Explorer and paste " + path + "."
            ), 6200);
        return;
    }

    baseOpenApp41(target);
};

/* ---------- SINKRONISASI ---------- */

function sync41() {
    syncCompanionName41();
    syncDiaryPlaceholder41();
    syncBackupLabels41();
    syncSearchLabels41();
    updateClockLabels41();
    renderProfileCover();
}

const baseInitializeApp41 = initializeApp;
initializeApp = function () {
    baseInitializeApp41();
    setupBackupUI41();
    setupSearchUI41();
    sync41();
};

const baseChangeLanguage41 = changeLanguage;
changeLanguage = function (code) {
    baseChangeLanguage41(code);
    sync41();
};

setupSearchUI41();
sync41();

(function backupToast41() {
    let flag = null;
    try {
        flag = sessionStorage.getItem("elipsBackup41");
    } catch (error) {}
    if (flag === null) return;

    try {
        sessionStorage.removeItem("elipsBackup41");
    } catch (error) {}

    setTimeout(() => {
        toast(pick4(
            "Backup dipulihkan: " + flag + " cerita.",
            "Backup restored: " + flag + " stories."
        ));
    }, 2400);
})();

const langSelect41 = $("langSelect");
if (langSelect41) {
    langSelect41.addEventListener("change", () => setTimeout(sync41, 40));
}

const companionSelect41 = $("companionSelect");
if (companionSelect41) {
    companionSelect41.addEventListener("change", () => setTimeout(sync41, 40));
}

/* ---------- BENTUK KHAS TIAP TEMAN ELIPS ---------- */

function ensureCompanionShapes41() {
    if ($("companionShapes41")) return;

    const style = document.createElement("style");
    style.id = "companionShapes41";
    style.textContent = `
/* Elpy: elips klasik + bulan kecil */
#companion[data-type="elips"] .cb-blob::before {
    content: "☾";
    position: absolute;
    top: -17%;
    right: -11%;
    font-size: 15px;
    line-height: 1;
    color: #fff4c9;
    text-shadow: 0 0 10px var(--cb-glow);
    animation: cbSpark 4.6s ease-in-out infinite;
}
#companion[data-type="elips"] .cb-blob::after {
    content: "";
    position: absolute;
    top: 12%;
    left: -13%;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--cb-glow);
    opacity: .8;
    animation: cbSpark 5.2s ease-in-out .8s infinite;
}

/* Momo: telinga kucing */
#companion[data-type="mint"] .cb-blob {
    border-radius: 50% 50% 45% 45% / 58% 58% 42% 42%;
}
#companion[data-type="mint"] .cb-blob::before,
#companion[data-type="mint"] .cb-blob::after {
    content: "";
    position: absolute;
    top: -17%;
    width: 31%;
    height: 35%;
    background:
        radial-gradient(60% 55% at 50% 66%, rgba(255, 255, 255, .55) 0%, rgba(255, 255, 255, 0) 62%),
        linear-gradient(160deg, var(--cb-main) 10%, var(--cb-deep) 90%);
    clip-path: polygon(50% 0%, 100% 100%, 0% 100%);
    transform-origin: 50% 100%;
}
#companion[data-type="mint"] .cb-blob::before { left: 5%; transform: rotate(-15deg); }
#companion[data-type="mint"] .cb-blob::after { right: 5%; transform: rotate(15deg); }

/* Peachy: telinga rubah lebar */
#companion[data-type="peach"] .cb-blob {
    border-radius: 50% 50% 42% 42% / 60% 60% 40% 40%;
}
#companion[data-type="peach"] .cb-blob::before,
#companion[data-type="peach"] .cb-blob::after {
    content: "";
    position: absolute;
    top: -15%;
    width: 38%;
    height: 35%;
    background:
        radial-gradient(55% 50% at 50% 70%, rgba(255, 246, 236, .6) 0%, rgba(255, 246, 236, 0) 62%),
        linear-gradient(155deg, var(--cb-main) 12%, var(--cb-deep) 92%);
    clip-path: polygon(50% 0%, 100% 100%, 0% 100%);
    transform-origin: 50% 100%;
}
#companion[data-type="peach"] .cb-blob::before { left: 1%; transform: rotate(-24deg); }
#companion[data-type="peach"] .cb-blob::after { right: 1%; transform: rotate(24deg); }

/* Sora: antena bintang */
#companion[data-type="sky"] .cb-blob {
    border-radius: 50% 50% 48% 48% / 54% 54% 46% 46%;
}
#companion[data-type="sky"] .cb-blob::before {
    content: "✦";
    position: absolute;
    top: -31%;
    left: 50%;
    transform: translateX(-50%);
    font-size: 15px;
    line-height: 1;
    color: #fff6d1;
    text-shadow: 0 0 12px var(--cb-glow);
    animation: cbSpark 3s ease-in-out infinite;
}
#companion[data-type="sky"] .cb-blob::after {
    content: "";
    position: absolute;
    top: -14%;
    left: 50%;
    width: 2px;
    height: 17%;
    transform: translateX(-50%);
    border-radius: 2px;
    background: linear-gradient(180deg, var(--cb-glow), transparent);
}

/* Lulu: telinga kelinci panjang */
#companion[data-type="rose"] .cb-blob::before,
#companion[data-type="rose"] .cb-blob::after {
    content: "";
    position: absolute;
    top: -56%;
    width: 23%;
    height: 70%;
    border-radius: 50% 50% 42% 42%;
    background:
        radial-gradient(52% 50% at 50% 60%, rgba(255, 255, 255, .62) 0%, rgba(255, 255, 255, 0) 58%),
        linear-gradient(180deg, var(--cb-main) 5%, var(--cb-deep) 95%);
    transform-origin: 50% 100%;
}
#companion[data-type="rose"] .cb-blob::before { left: 15%; transform: rotate(-8deg); }
#companion[data-type="rose"] .cb-blob::after { right: 15%; transform: rotate(8deg); }

/* Nova: cincin planet */
#companion[data-type="gold"] .cb-blob {
    height: calc(var(--cb-size) * .84);
}
#companion[data-type="gold"] .cb-blob::before {
    content: "";
    position: absolute;
    left: -22%;
    right: -22%;
    top: 64%;
    height: 22%;
    border: 3px solid rgba(255, 224, 150, .9);
    border-radius: 50%;
    transform: rotate(-14deg);
    box-shadow: 0 0 14px var(--cb-glow), inset 0 0 10px rgba(255, 224, 150, .5);
    pointer-events: none;
}
#companion[data-type="gold"] .cb-blob::after {
    content: "";
    position: absolute;
    top: 2%;
    right: -14%;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: #ffe9a8;
    box-shadow: 0 0 10px #ffe9a8;
    animation: cbSpark 3.8s ease-in-out infinite;
}
`;
    document.head.appendChild(style);
}

/* ---------- CHAT TEMAN YANG NYAMBUNG ---------- */

const TOPICS41 = [
    { key: "work", words: ["kerja", "kantor", "tugas", "sekolah", "kuliah", "ujian", "belajar", "deadline", "proyek", "atasan", "school", "work", "study", "office", "exam", "project", "boss"], labelId: "kerjaan dan tugasmu", labelEn: "work and tasks" },
    { key: "family", words: ["keluarga", "ibu", "ayah", "orang tua", "ortu", "kakak", "adik", "family", "mom", "dad", "parents", "brother", "sister"], labelId: "keluargamu", labelEn: "your family" },
    { key: "love", words: ["pacar", "gebetan", "putus", "patah hati", "nikah", "crush", "boyfriend", "girlfriend", "breakup", "relationship"], labelId: "hubunganmu", labelEn: "your relationship" },
    { key: "friend", words: ["teman", "sahabat", "bestie", "friend"], labelId: "pertemananmu", labelEn: "your friendship" },
    { key: "money", words: ["uang", "gaji", "tagihan", "hutang", "miskin", "money", "salary", "bills", "debt", "broke"], labelId: "soal uang", labelEn: "money" },
    { key: "health", words: ["sakit", "pusing", "demam", "mual", "nyeri", "insomnia", "sick", "headache", "fever", "pain"], labelId: "kesehatanmu", labelEn: "your health" },
    { key: "tired", words: ["capek", "lelah", "ngantuk", "tired", "exhausted", "sleepy", "burnout"], labelId: "rasa capekmu", labelEn: "feeling tired" },
    { key: "anxiety", words: ["cemas", "takut", "khawatir", "overthinking", "anxious", "worried", "nervous", "panic"], labelId: "rasa cemasmu", labelEn: "your anxiety" },
    { key: "self", words: ["insecure", "gagal", "nggak berguna", "tidak berguna", "bodoh", "jelek", "worthless", "stupid", "ugly"], labelId: "perasaanmu tentang dirimu", labelEn: "how you see yourself" },
    { key: "sad", words: ["sedih", "nangis", "menangis", "kecewa", "kesepian", "sendiri", "sad", "cry", "lonely", "alone", "hurt"], labelId: "perasaan sedihmu", labelEn: "your sadness" },
    { key: "happy", words: ["senang", "bahagia", "senyum", "syukur", "happy", "glad", "excited", "proud"], labelId: "kebahagiaanmu", labelEn: "your happiness" },
    { key: "future", words: ["masa depan", "cita", "mimpi", "future", "dream", "goal"], labelId: "masa depanmu", labelEn: "your future" },
    { key: "bored", words: ["bosan", "bosen", "gabut", "bored"], labelId: "rasa bosanmu", labelEn: "boredom" },
    { key: "food", words: ["makan", "lapar", "diet", "hungry", "eat"], labelId: "makanmu", labelEn: "eating" },
    { key: "music", words: ["lagu", "musik", "playlist", "song", "music"], labelId: "musik", labelEn: "music" },
    { key: "game", words: ["game", "gim", "gaming"], labelId: "game", labelEn: "games" },
    { key: "anime", words: ["anime", "manga", "kartun", "nonton", "film", "movie", "series", "drama"], labelId: "tontonan dan ceritamu", labelEn: "shows and stories" },
    { key: "book", words: ["buku", "novel", "komik", "reading"], labelId: "bacaanmu", labelEn: "your reading" },
    { key: "tech", words: ["coding", "ngoding", "koding", "komputer", "laptop", "website", "error", "bug"], labelId: "proyek teknologimu", labelEn: "your tech project" },
    { key: "sport", words: ["olahraga", "basket", "sepakbola", "futsal", "gym", "renang", "badminton", "jogging", "sepeda"], labelId: "olahragamu", labelEn: "your sport" },
    { key: "pet", words: ["kucing", "anjing", "hewan", "peliharaan"], labelId: "hewan peliharaanmu", labelEn: "your pet" },
    { key: "travel", words: ["liburan", "jalan-jalan", "travel", "pantai", "gunung", "trip"], labelId: "rencana jalan-jalanmu", labelEn: "your travel plans" }
];

function detectTopic41(value) {
    const low = String(value || "").toLowerCase();
    const found = TOPICS41.find(topic => topic.words.some(word => low.indexOf(word) >= 0));
    return found ? found.key : "";
}

function topicLabel41(key) {
    const topic = TOPICS41.find(item => item.key === key);
    if (!topic) return pick4("cerita kita tadi", "what we talked about");
    return pick4(topic.labelId, topic.labelEn);
}

function isShortFollow41(value) {
    const low = String(value || "").toLowerCase().replace(/[?.!,]+$/g, "").trim();
    if (!low || low.length > 18) return false;
    if (low.split(/\s+/).length > 3) return false;
    return /^(iya+|ya|yap|yup|oke|ok|oh+|hmm+|hm|gitu|begitu|trus|terus|lalu|gimana|kok|kenapa|maksudnya|beneran|serius|masa|tapi|dan|abis|lanjut|gitu ya|oh gitu|kok bisa|terus gimana|trus gimana)$/i.test(low);
}

const baseBuildCompanionReplyChat41 = buildCompanionReply;
buildCompanionReply = function (message) {
    const raw = String(message || "").trim();
    const low = raw.toLowerCase();
    const has = list => list.some(word => low.indexOf(word) >= 0);

    companionChatLog.history41 = companionChatLog.history41 || [];
    companionChatLog.history41.push(raw);
    if (companionChatLog.history41.length > 10) companionChatLog.history41.shift();

    const greeting = /^(halo|hai|hi|hey|hello|pagi|siang|sore|malam|selamat (pagi|siang|sore|malam)|hola|ohayo|konnichiwa|こんにちは|おはよう)/i.test(raw);
    const affection = has(["peluk", "hug", "abraz", "ハグ", "抱"]);
    const recall = has(["masih ingat", "ingat nggak", "ingat ga", "tadi aku bilang", "tadi aku cerita", "tadi bilang", "remember", "yang tadi"]);
    const topic = detectTopic41(low);

    if (recall) {
        let memory = "";
        for (let index = companionChatLog.history41.length - 2; index >= 0; index--) {
            if (String(companionChatLog.history41[index]).trim().length > 6) {
                memory = companionChatLog.history41[index];
                break;
            }
        }
        if (memory) {
            const snip = memory.length > 62 ? memory.slice(0, 62).replace(/\s+\S*$/, "") + "…" : memory;
            return {
                mood: chatMood41(memory) === "sad" ? "sad" : "calm",
                text: pick4(
                    "Masih. Tadi kamu bilang \"" + snip + "\". 😊",
                    "I do. You said \"" + snip + "\". 😊"
                )
            };
        }
    }

    if (!greeting && !affection && companionChatLog.topic41 && isShortFollow41(raw)) {
        const label = topicLabel41(companionChatLog.topic41);
        const variants = [
            pick4(
                "Kita tadi bahas " + label + ". Lanjut dari mana?",
                "We talked about " + label + ". Where to pick up?"
            ),
            pick4(
                "Soal " + label + ", apa yang paling kepikiran?",
                "About " + label + ", what's on your mind?"
            ),
            pick4(
                "Langkah paling kecil untuk " + label + " apa, ya?",
                "Smallest step for " + label + "?"
            )
        ];
        return { mood: "calm", text: variants[(companionChatLog.turns || 1) % variants.length] };
    }

    const reply = baseBuildCompanionReplyChat41(message);

    if (topic) companionChatLog.topic41 = topic;

    if (greeting && companionChatLog.topic41 && companionChatLog.turns % 2 === 0) {
        reply.text += " " + pick4(
            "Kita bisa lanjut soal " + topicLabel41(companionChatLog.topic41) + " kalau mau.",
            "We can pick up " + topicLabel41(companionChatLog.topic41) + " if you want."
        );
    }

    return reply;
};

/* ---------- TEMAN IKUT MERASA SAAT MENULIS ---------- */

const FEEL_WORDS41 = {
    sad: [
        "sedih", "nangis", "menangis", "mewek", "kecewa", "hancur", "patah hati", "putus",
        "sendiri", "kesepian", "sepi", "murung", "galau", "putus asa", "gagal", "sakit hati",
        "sad", "cry", "crying", "tears", "unhappy", "heartbroken", "lonely",
        "alone", "hurt", "depressed", "miserable", "gloomy",
        "悲しい", "泣", "寂しい", "つらい", "落ち込"
    ],
    happy: [
        "senang", "seneng", "bahagia", "gembira", "syukur", "bersyukur", "lega", "bangga", "ceria",
        "semangat", "tertawa", "ketawa", "lucu", "keren", "hebat", "berhasil", "akhirnya",
        "seru", "asik", "asyik", "mantap", "alhamdulillah", "yeay", "yey",
        "happy", "glad", "great", "grateful", "excited", "proud", "laugh",
        "joyful", "yay", "hore",
        "嬉しい", "楽しい", "幸せ", "最高", "うれしい"
    ],
    angry: [
        "marah", "kesal", "kesel", "bete", "sebel", "benci", "jengkel", "geram", "dongkol",
        "frustrasi", "frustasi", "ngamuk", "murka", "emosi",
        "angry", "mad", "furious", "annoyed", "frustrated",
        "hate", "rage",
        "怒", "腹立", "むかつく", "イライラ"
    ],
    anxious: [
        "cemas", "khawatir", "takut", "panik", "gelisah", "gugup", "overthinking",
        "deg-degan", "was-was", "gundah", "bimbang",
        "nervous", "anxious", "worried", "scared", "afraid", "panic", "overthink",
        "不安", "怖い", "心配", "緊張"
    ],
    tired: [
        "capek", "cape", "lelah", "ngantuk", "mengantuk", "letih", "burnout", "pegal",
        "penat", "lemes", "stres", "stress",
        "tired", "exhausted", "sleepy", "drained", "weary",
        "疲れ", "眠い", "疲れた", "だるい"
    ],
    love: [
        "sayang", "cinta", "peluk", "rangkul", "kasih", "kangen", "rindu",
        "baper", "pacar", "gebetan", "crush", "jadian", "nikah", "tunangan",
        "kencan", "pdkt", "ditembak", "nembak",
        "love", "hug", "lovely", "kiss", "dear",
        "大好き", "愛", "ハグ", "抱きしめ"
    ]
};

const FEEL_ORDER41 = ["sad", "angry", "anxious", "tired", "love", "happy"];

let draftFeelTimer41 = null;
let draftApplyTimer41 = null;
let draftIdleTimer41 = null;
let draftWatchTimer41 = null;
let draftKind41 = "calm";
let draftExprAt41 = 0;
let draftLastInput41 = 0;
let draftFeelKey41 = "";
let draftGazeRaf41 = 0;

function draftText41(source) {
    if (source === "note") return (($("moodNote") || {}).value || "");
    if (source === "thought") return (($("thoughtInput") || {}).value || "");
    const editor = $("diaryContent");
    if (!editor) return "";
    return editor.innerText || editor.textContent || "";
}

function draftFeel41(text) {
    const raw = String(text || "").toLowerCase();
    if (!raw.trim()) return { kind: "calm", hit: false, key: "" };

    const parts = raw.split(/[.!?…,;。！？、，\n]+/).map(part => part.trim()).filter(Boolean);
    let best = { kind: "calm", score: 0, key: "" };

    for (let index = Math.max(0, parts.length - 3); index < parts.length; index++) {
        const clause = parts[index].length > 170 ? parts[index].slice(-170) : parts[index];
        FEEL_ORDER41.forEach(kind => {
            const score = FEEL_WORDS41[kind].reduce(
                (total, word) => total + (clause.indexOf(word) >= 0 ? 1 : 0),
                0
            );
            if (score > 0 && score >= best.score) {
                best = { kind, score, key: index + "|" + kind };
            }
        });
    }

    return { kind: best.score ? best.kind : "calm", hit: best.score > 0, key: best.key };
}

function draftMood41(kind) {
    if (kind === "happy" || kind === "love") return "happy";
    if (kind === "sad" || kind === "angry" || kind === "anxious") return "sad";
    return "calm";
}

function watchDraft41() {
    const el = $("companion");
    if (!el) return;
    el.classList.add("watch41");
    clearTimeout(draftWatchTimer41);
}

function scheduleUnwatch41(delay) {
    clearTimeout(draftWatchTimer41);
    draftWatchTimer41 = setTimeout(() => {
        if (sourceOfEditTarget41(document.activeElement)) return;
        const live = $("companion");
        if (live && !live.classList.contains("dragging")) live.classList.remove("watch41");
    }, Number(delay) > 0 ? Number(delay) : 1400);
}

function stopWatchDraft41() {
    clearTimeout(draftWatchTimer41);
    const el = $("companion");
    if (el) el.classList.remove("watch41");
}

function editorOfSource41(source) {
    if (source === "note") return $("moodNote");
    if (source === "thought") return $("thoughtInput");
    return $("diaryContent");
}

function caretRect41(editor) {
    if (!editor) return null;

    if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
        const index = typeof editor.selectionStart === "number"
            ? editor.selectionStart
            : String(editor.value || "").length;
        const style = window.getComputedStyle(editor);
        const mirror = document.createElement("div");
        mirror.style.cssText = "position:absolute;top:-9999px;left:-9999px;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;";
        mirror.style.width = editor.clientWidth + "px";
        mirror.style.boxSizing = style.boxSizing;
        mirror.style.fontFamily = style.fontFamily;
        mirror.style.fontSize = style.fontSize;
        mirror.style.fontWeight = style.fontWeight;
        mirror.style.lineHeight = style.lineHeight;
        mirror.style.letterSpacing = style.letterSpacing;
        mirror.style.padding = style.padding;
        mirror.textContent = String(editor.value || "").slice(0, index);
        const marker = document.createElement("span");
        marker.textContent = "\u200b";
        mirror.appendChild(marker);
        document.body.appendChild(mirror);

        const box = editor.getBoundingClientRect();
        const caret = {
            left: box.left + editor.clientLeft + marker.offsetLeft - editor.scrollLeft,
            top: box.top + editor.clientTop + marker.offsetTop - editor.scrollTop,
            height: parseFloat(style.lineHeight) || 18
        };
        mirror.remove();
        return caret;
    }

    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return null;
    const range = selection.getRangeAt(0);
    if (range.startContainer !== editor && !editor.contains(range.startContainer)) return null;

    const rects = range.getClientRects();
    const rect = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) return null;
    return rect;
}

function updateGaze41(source) {
    const el = $("companion");
    if (!el || el.classList.contains("hidden") || el.classList.contains("dragging")) return;

    const blob = el.querySelector(".cb-blob");
    const editor = editorOfSource41(source);
    if (!blob || !editor) return;

    const box = editor.getBoundingClientRect();
    let caret = caretRect41(editor);
    if (!caret) {
        caret = { left: box.left + box.width * 0.25, top: box.top + box.height / 2, height: 16 };
    }

    const body = blob.getBoundingClientRect();
    const centerX = body.left + body.width / 2;
    const centerY = body.top + body.height * 0.42;
    const offsetX = caret.left - centerX;
    const offsetY = (caret.top + (caret.height || 16) / 2) - centerY;
    const distance = Math.hypot(offsetX, offsetY);

    let lookX = 0;
    let lookY = 2;

    if (distance > 8) {
        const reach = 0.5 + 0.5 * Math.min(1, distance / 220);
        lookX = (offsetX / distance) * 6.5 * reach;
        lookY = (offsetY / distance) * 5 * reach;
    }

    el.style.setProperty("--cb41-lookx", lookX.toFixed(2) + "%");
    el.style.setProperty("--cb41-looky", lookY.toFixed(2) + "%");
}

function queueGaze41(source) {
    if (draftGazeRaf41) return;
    draftGazeRaf41 = requestAnimationFrame(() => {
        draftGazeRaf41 = 0;
        updateGaze41(source);
    });
}

function sourceOfEditTarget41(node) {
    if (!node) return "";
    if (node === $("moodNote")) return "note";
    if (node === $("thoughtInput")) return "thought";
    if (node === $("diaryContent") || (node.closest && node.closest("#diaryContent"))) return "diary";
    return "";
}

function applyDraftFeel41(kind) {
    const el = $("companion");
    if (!el || el.classList.contains("hidden")) return;
    if (document.body.classList.contains("privacy-locked41")) return;

    setCompanionMood(draftMood41(kind));

    if (kind === "calm") {
        EXPR_CLASSES41.forEach(name => el.classList.remove(name));
        return;
    }

    companionExpr41(kind === "tired" ? "sleepy" : kind, 5200);
    draftExprAt41 = Date.now();
}

function reactToDraft41(kind) {
    const el = $("companion");
    if (!el || el.classList.contains("hidden")) return;

    if (kind === draftKind41 && Date.now() - draftExprAt41 < 900) return;

    draftKind41 = kind;
    clearTimeout(draftApplyTimer41);
    applyDraftFeel41(kind);
}

function resetDraftFeel41(silent) {
    draftKind41 = "calm";
    draftFeelKey41 = "";
    clearTimeout(draftFeelTimer41);
    clearTimeout(draftApplyTimer41);
    clearTimeout(draftIdleTimer41);
    stopWatchDraft41();
    if (!silent) applyDraftFeel41("calm");
}

function scheduleTypingReact41(source) {
    if (!currentUser) return;
    if (document.body.classList.contains("privacy-locked41")) return;

    const state = companionState() || {};
    if (state.read === false) return;

    draftLastInput41 = Date.now();
    watchDraft41();
    queueGaze41(source);

    clearTimeout(draftIdleTimer41);
    draftIdleTimer41 = setTimeout(() => {
        if (Date.now() - draftLastInput41 < 9000) return;
        draftKind41 = "calm";
        draftFeelKey41 = "";
        applyDraftFeel41("calm");
    }, 11000);

    clearTimeout(draftFeelTimer41);
    draftFeelTimer41 = setTimeout(() => {
        const text = draftText41(source).trim();

        if (!text) {
            draftKind41 = "calm";
            draftFeelKey41 = "";
            applyDraftFeel41("calm");
            return;
        }

        const feel = draftFeel41(text);
        if (feel.hit && feel.key !== draftFeelKey41) {
            draftFeelKey41 = feel.key;
            reactToDraft41(feel.kind);
        }
    }, 200);
}

function initTypingReactions41() {
    const bind = (element, source) => {
        if (!element || element.dataset.react41) return;
        element.dataset.react41 = "1";
        element.addEventListener("input", () => scheduleTypingReact41(source));

        const wake = () => {
            watchDraft41();
            queueGaze41(source);
        };

        element.addEventListener("focusin", () => {
            wake();
            setTimeout(() => queueGaze41(source), 60);
        });
        element.addEventListener("focusout", () => scheduleUnwatch41(1400));
        element.addEventListener("pointerdown", wake);
        element.addEventListener("click", wake);
        element.addEventListener("keyup", event => {
            if (/^(Arrow|Home|End|Page)/.test(event.key)) wake();
        });
    };

    bind($("diaryContent"), "diary");
    bind($("moodNote"), "note");
    bind($("thoughtInput"), "thought");

    if (!initTypingReactions41.gaze) {
        initTypingReactions41.gaze = true;
        document.addEventListener("selectionchange", () => {
            const el = $("companion");
            if (!el || el.classList.contains("hidden")) return;
            const source = sourceOfEditTarget41(document.activeElement);
            if (!source) return;
            watchDraft41();
            queueGaze41(source);
        });
        window.addEventListener("scroll", () => {
            const source = sourceOfEditTarget41(document.activeElement);
            if (source) queueGaze41(source);
        }, { passive: true });
    }
}

/* klik teman = geli + pilihan emote (tanpa pesan/obrolan) */
openCompanionChat = function () {
    const el = $("companion");
    if (!el || el.classList.contains("hidden")) return;
    if (document.body.classList.contains("privacy-locked41")) return;

    allowCompanionVoice41(0);
    tickleCompanion41();
    toggleCompanionEmotes41();
};

/* ---------- EMOTE PILIHAN, GELI, DAN KELILING ---------- */

const ORBIT_SPARKS41 = ["✨", "💫", "💛", "🎉", "💜", "⭐"];

function emoteChoices41() {
    return [
        { id: "happy", icon: "😊", kind: "happy", mood: "happy", label: pick4("Senang", "Happy", "Feliz", "うれしい") },
        { id: "love", icon: "🥰", kind: "love", mood: "happy", label: pick4("Sayang", "Love", "Cariño", "だいすき") },
        { id: "sad", icon: "😢", kind: "sad", mood: "sad", label: pick4("Sedih", "Sad", "Triste", "かなしい") },
        { id: "angry", icon: "😠", kind: "angry", mood: "sad", label: pick4("Marah", "Angry", "Enojado", "おこ") },
        { id: "anxious", icon: "😰", kind: "anxious", mood: "sad", label: pick4("Cemas", "Anxious", "Ansioso", "ふあん") },
        { id: "tired", icon: "😴", kind: "sleepy", mood: "calm", label: pick4("Ngantuk", "Sleepy", "Con sueño", "ねむい") },
        { id: "proud", icon: "🌟", kind: "proud", mood: "happy", label: pick4("Bangga", "Proud", "Orgulloso", "えらい") },
        { id: "curious", icon: "👀", kind: "curious", mood: "calm", label: pick4("Penasaran", "Curious", "Curioso", "きになる") },
        { id: "hug", icon: "🤗", action: "hug", label: pick4("Peluk", "Hug", "Abrazo", "ハグ") },
        { id: "orbit", icon: "🌀", action: "orbit", label: pick4("Keliling", "Fly around", "Dar una vuelta", "ぐるぐる") }
    ];
}

function hideCompanionBubble41() {
    const bubble = $("companionBubble");
    if (bubble) bubble.classList.remove("show");
}

const TICKLE_VARIANTS41 = ["tickled-a41", "tickled-b41", "tickled-c41"];

function tickleCompanion41() {
    const el = $("companion");
    if (!el || el.classList.contains("hidden")) return;

    hideCompanionBubble41();
    setCompanionMood("happy");
    playCompanionChime41("giggle");
    EXPR_CLASSES41.forEach(name => el.classList.remove(name));
    clearTimeout(exprTimer41);

    el.classList.remove("tickled41");
    TICKLE_VARIANTS41.forEach(name => el.classList.remove(name));
    void el.offsetWidth;

    const variant = TICKLE_VARIANTS41[Math.floor(Math.random() * TICKLE_VARIANTS41.length)];
    el.classList.add("tickled41", variant);

    clearTimeout(tickleCompanion41.timer);
    tickleCompanion41.timer = setTimeout(() => {
        el.classList.remove("tickled41");
        TICKLE_VARIANTS41.forEach(name => el.classList.remove(name));
    }, 520);
}

function buildCompanionEmotes41() {
    let menu = $("companionEmotes41");

    if (!menu) {
        menu = document.createElement("div");
        menu.id = "companionEmotes41";
        menu.className = "companion-emotes41";
        menu.setAttribute("role", "menu");
        document.body.appendChild(menu);

        menu.addEventListener("click", event => {
            const soundBtn = event.target.closest("button[data-sound-toggle]");
            if (soundBtn) {
                event.preventDefault();
                toggleCompanionSound41();
                return;
            }

            const button = event.target.closest("button[data-emote]");
            if (!button) return;
            event.preventDefault();
            applyCompanionEmote41(button.dataset.emote);
        });
    }

    if (menu.dataset.lang !== lang) {
        menu.dataset.lang = lang;
        menu.setAttribute("aria-label", pick4("Pilih emote", "Choose an emote", "Elige un emote", "エモートを選ぶ"));
        menu.innerHTML = "";

        emoteChoices41().forEach(item => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "companion-emote-btn41";
            button.dataset.emote = item.id;
            button.title = item.label;
            button.setAttribute("aria-label", item.label);
            button.textContent = item.icon;
            menu.appendChild(button);
        });

        const soundBtn = document.createElement("button");
        soundBtn.type = "button";
        soundBtn.className = "companion-sound-btn41";
        soundBtn.dataset.soundToggle = "1";
        menu.appendChild(soundBtn);
    }

    syncCompanionSoundBtn41();

    return menu;
}

function placeCompanionEmotes41(menu) {
    const el = $("companion");
    if (!el) return;

    const rect = el.getBoundingClientRect();
    menu.classList.add("ready");
    menu.classList.remove("show");

    const mw = menu.offsetWidth || 220;
    const mh = menu.offsetHeight || 96;
    let left = rect.left + rect.width / 2 - mw / 2;
    left = Math.max(8, Math.min(window.innerWidth - mw - 8, left));

    let top = rect.top - mh - 44;
    const below = top < 8;
    if (below) top = Math.min(window.innerHeight - mh - 8, rect.bottom + 12);

    menu.style.left = left + "px";
    menu.style.top = top + "px";
    menu.dataset.below = below ? "1" : "";

    requestAnimationFrame(() => menu.classList.add("show"));
}

function toggleCompanionEmotes41() {
    const el = $("companion");
    if (!el || el.classList.contains("hidden")) return;
    if (document.body.classList.contains("privacy-locked41")) return;

    stopCompanionOrbit41(true);
    hideCompanionBubble41();

    const menu = buildCompanionEmotes41();
    if (menu.classList.contains("show")) {
        closeCompanionEmotes41();
        return;
    }

    placeCompanionEmotes41(menu);
}

function closeCompanionEmotes41() {
    const menu = $("companionEmotes41");
    if (!menu) return;
    menu.classList.remove("show", "ready");
}

function applyCompanionEmote41(id) {
    const item = emoteChoices41().find(entry => entry.id === id);
    if (!item) return;

    const el = $("companion");
    if (!el || el.classList.contains("hidden")) return;
    if (document.body.classList.contains("privacy-locked41")) return;

    closeCompanionEmotes41();

    if (item.action === "hug") {
        companionHug();
        return;
    }

    if (item.action === "orbit") {
        startCompanionOrbit41();
        return;
    }

    setCompanionMood(item.mood);
    companionExpr41(item.kind, 5200);
}

/* ---------- SUARA IMUT TEMAN ELIPS (tiap kali dia ber-emote) ---------- */

let companionAudioCtx41 = null;
let companionSoundAt41 = 0;

function companionSoundOn41() {
    try {
        return localStorage.getItem("elipsCompanionSound41") !== "off";
    } catch (error) {
        return true;
    }
}

function setCompanionSound41(on) {
    try {
        localStorage.setItem("elipsCompanionSound41", on ? "on" : "off");
    } catch (error) {}
    syncCompanionSoundBtn41();
    return !!on;
}

function toggleCompanionSound41() {
    const on = !companionSoundOn41();
    setCompanionSound41(on);

    if (on) {
        companionSoundAt41 = 0;
        playCompanionChime41("happy");
    }

    toast(on
        ? pick4("Suara teman Elips: menyala 🔊", "Elips friend sound: on 🔊", "Sonido del amigo Elips: activado 🔊", "エリプスのともだちの音: オン 🔊")
        : pick4("Suara teman Elips: dibisukan 🔇", "Elips friend sound: muted 🔇", "Sonido del amigo Elips: silenciado 🔇", "エリプスのともだちの音: ミュート 🔇"));
}

function syncCompanionSoundBtn41() {
    const btn = document.querySelector(".companion-sound-btn41");
    if (!btn) return;

    const on = companionSoundOn41();
    btn.classList.toggle("muted41", !on);
    btn.dataset.on = on ? "1" : "0";
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.title = on
        ? pick4("Suara menyala — klik untuk bisukan", "Sound on — click to mute", "Sonido activado — clic para silenciar", "サウンド ON — クリックでミュート")
        : pick4("Sedang bisu — klik untuk nyalakan", "Muted — click to unmute", "Silenciado — clic para activar", "ミュート中 — クリックで解除");
    btn.innerHTML = '<span class="cs-icon41">' + (on ? "🔊" : "🔇") + "</span>"
        + '<span class="cs-text41">' + (on
            ? pick4("Suara teman", "Friend sound", "Sonido del amigo", "ともだちの音")
            : pick4("Bisu", "Muted", "Silencio", "ミュート")) + "</span>";
}

/* formant vokal ala anak kecil (F1, F2, F3) */
const COMP_FORMANTS41 = {
    a: [1000, 1500, 3200],
    i: [380, 3200, 3800],
    u: [430, 1100, 3100],
    e: [720, 2600, 3400],
    o: [560, 1150, 3200],
    m: [280, 900, 2200]
};

function companionSyllable41(ctx, s, t) {
    const dur = s.dur;
    const f0a = s.f0a;
    const f0b = s.f0b || s.f0a;
    const formants = COMP_FORMANTS41[s.vowel] || COMP_FORMANTS41.a;

    // sumber suara: gelombang gergaji ber-nada tinggi (nada anak kecil) + getaran
    const src = ctx.createOscillator();
    src.type = "sawtooth";
    src.frequency.setValueAtTime(f0a, t);
    src.frequency.exponentialRampToValueAtTime(Math.max(60, f0b), t + dur * 0.9);

    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    vib.frequency.value = s.vibRate || 16;
    vibG.gain.value = s.vib || 10;
    vib.connect(vibG);
    vibG.connect(src.frequency);
    vib.start(t);
    vib.stop(t + dur + 0.05);

    // amplop volume suku kata
    const out = ctx.createGain();
    const peak = s.gain || 0.2;
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.04, dur * 0.35));
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const soft = ctx.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = 4200;
    soft.Q.value = 0.7;

    // 3 puncak formant membentuk huruf vokal
    const formantAmps = [0.85, 0.5, 0.28];
    const formantQ = [9, 11, 13];
    formants.forEach((freq, index) => {
        const band = ctx.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.setValueAtTime(freq, t);
        band.Q.value = formantQ[index];
        if (f0a !== f0b) band.frequency.linearRampToValueAtTime(freq * (f0b / f0a), t + dur * 0.9);

        const level = ctx.createGain();
        level.gain.value = formantAmps[index];
        src.connect(band);
        band.connect(level);
        level.connect(out);
    });

    // sedikit sinyal mentah biar terasa "bernyawa"
    const raw = ctx.createGain();
    raw.gain.value = 0.07;
    src.connect(raw);
    raw.connect(out);

    out.connect(soft);
    soft.connect(ctx.destination);

    src.start(t);
    src.stop(t + dur + 0.06);
}

/* celoteh khas tiap emote: deretan suku kata (vokal + nada + durasi) */
const COMP_VOICES41 = {
    happy: [
        { vowel: "a", dur: .12, f0a: 400, f0b: 540, gain: .24 },
        { vowel: "i", dur: .16, f0a: 600, f0b: 740, gain: .22, del: .11 }
    ],
    love: [
        { vowel: "a", dur: .22, f0a: 340, f0b: 430, gain: .22, vib: 12, vibRate: 6 },
        { vowel: "o", dur: .24, f0a: 440, f0b: 490, gain: .20, vib: 14, vibRate: 6, del: .19 }
    ],
    sad: [
        { vowel: "a", dur: .42, f0a: 360, f0b: 240, gain: .22, vib: 10, vibRate: 5 },
        { vowel: "o", dur: .30, f0a: 300, f0b: 200, gain: .19, vib: 8, vibRate: 5, del: .34 }
    ],
    sleepy: [
        { vowel: "a", dur: .36, f0a: 310, f0b: 250, gain: .21, vib: 8, vibRate: 4.5 },
        { vowel: "m", dur: .34, f0a: 260, f0b: 200, gain: .19, vib: 6, vibRate: 4, del: .30 }
    ],
    proud: [
        { vowel: "o", dur: .10, f0a: 380, f0b: 440, gain: .22 },
        { vowel: "a", dur: .10, f0a: 480, f0b: 560, gain: .22, del: .10 },
        { vowel: "i", dur: .24, f0a: 640, f0b: 780, gain: .24, del: .20 }
    ],
    curious: [
        { vowel: "m", dur: .12, f0a: 300, f0b: 390, gain: .21 },
        { vowel: "i", dur: .15, f0a: 560, f0b: 430, gain: .21, del: .11 }
    ],
    angry: [
        { vowel: "m", dur: .09, f0a: 370, f0b: 300, gain: .21 },
        { vowel: "a", dur: .12, f0a: 330, f0b: 230, gain: .21, del: .08 }
    ],
    anxious: [
        { vowel: "e", dur: .06, f0a: 420, f0b: 380, gain: .19 },
        { vowel: "e", dur: .06, f0a: 470, f0b: 400, gain: .19, del: .08 },
        { vowel: "e", dur: .06, f0a: 420, f0b: 370, gain: .19, del: .16 },
        { vowel: "e", dur: .11, f0a: 480, f0b: 380, gain: .17, del: .24 }
    ],
    giggle: [
        { vowel: "e", dur: .06, f0a: 520, f0b: 620, gain: .22 },
        { vowel: "e", dur: .06, f0a: 570, f0b: 660, gain: .22, del: .08 },
        { vowel: "e", dur: .06, f0a: 520, f0b: 620, gain: .22, del: .16 },
        { vowel: "i", dur: .12, f0a: 620, f0b: 740, gain: .22, del: .24 }
    ]
};

/* celoteh khusus emote keliling: panjangnya mengikuti durasi dia mutar */
function buildOrbitVoice41(ms) {
    const total = Math.max(1.5, (Number(ms) || 7000) / 1000);
    const vowels = ["a", "e", "i", "o", "u"];
    const seq = [{ vowel: "i", dur: .5, f0a: 420, f0b: 800, gain: .22, vib: 18, vibRate: 8, del: 0 }];

    let acc = .6;
    let index = 0;
    while (acc < total - 0.8) {
        seq.push({
            vowel: vowels[index % vowels.length],
            dur: .2,
            f0a: 470 + ((index % 3) * 80),
            f0b: 540 + ((index % 3) * 110),
            gain: .19,
            vib: 12,
            vibRate: 7,
            del: acc
        });
        acc += .42;
        index++;
    }

    seq.push({ vowel: "i", dur: .6, f0a: 760, f0b: 400, gain: .22, vib: 20, vibRate: 8, del: Math.max(.7, total - .7) });
    return seq;
}

function playCompanionChime41(kind, ms) {
    if (!companionSoundOn41()) return;

    const nowMs = Date.now();
    if (nowMs - companionSoundAt41 < 260) return;
    companionSoundAt41 = nowMs;

    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;

        companionAudioCtx41 = companionAudioCtx41 || new Ctx();
        const ctx = companionAudioCtx41;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});

        const t = ctx.currentTime + 0.02;
        const voice = kind === "orbit" ? buildOrbitVoice41(ms) : (COMP_VOICES41[kind] || COMP_VOICES41.happy);
        voice.forEach(s => companionSyllable41(ctx, s, t + (s.del || 0)));
    } catch (error) {}
}

let orbitFrame41 = 0;
let orbitTicker41 = 0;
let orbitSaved41 = null;

function orbitSpark41(x, y) {
    const spark = document.createElement("span");
    spark.className = "cb-orbit-spark41";
    spark.textContent = ORBIT_SPARKS41[Math.floor(Math.random() * ORBIT_SPARKS41.length)];
    spark.style.left = (x + Math.random() * 30 - 15) + "px";
    spark.style.top = (y + Math.random() * 30 - 15) + "px";
    spark.style.fontSize = (11 + Math.random() * 9) + "px";
    document.body.appendChild(spark);
    setTimeout(() => spark.remove(), 950);
}

function startCompanionOrbit41() {
    const el = $("companion");
    if (!el || el.classList.contains("hidden") || el.classList.contains("orbit41")) return;
    if (document.body.classList.contains("privacy-locked41")) return;

    closeCompanionEmotes41();
    hideCompanionBubble41();
    stopWatchDraft41();

    const rect = el.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;

    orbitSaved41 = {
        left: el.style.left,
        top: el.style.top,
        right: el.style.right,
        bottom: el.style.bottom
    };

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const rx = Math.max(90, Math.min(cx - w / 2 - 14, 440));
    const ry = Math.max(70, Math.min(cy - h / 2 - 14, 320));

    const start = Math.atan2((rect.top + h / 2 - cy) / ry, (rect.left + w / 2 - cx) / rx);
    const turns = Math.PI * 4;
    const duration = 7000;
    const startedAt = performance.now();

    el.classList.add("orbit41");
    setCompanionMood("happy");
    companionExpr41("happy", duration, "orbit");

    orbitTicker41 = setInterval(() => {
        const current = $("companion");
        if (!current || !current.classList.contains("orbit41")) return;
        const live = current.getBoundingClientRect();
        orbitSpark41(live.left + live.width / 2, live.top + live.height / 2);
    }, 150);

    const tick = () => {
        const current = $("companion");
        if (!current || !current.classList.contains("orbit41")
            || current.classList.contains("hidden") || document.hidden
            || document.body.classList.contains("privacy-locked41")) {
            stopCompanionOrbit41(true);
            return;
        }

        const ratio = Math.min(1, (performance.now() - startedAt) / duration);
        const angle = start + turns * ratio;
        current.style.left = (cx + Math.cos(angle) * rx - w / 2) + "px";
        current.style.top = (cy + Math.sin(angle) * ry - h / 2) + "px";
        current.style.right = "auto";
        current.style.bottom = "auto";

        if (ratio >= 1) {
            stopCompanionOrbit41(false);
            return;
        }

        orbitFrame41 = requestAnimationFrame(tick);
    };

    orbitFrame41 = requestAnimationFrame(tick);
}

function stopCompanionOrbit41(instant) {
    const el = $("companion");
    if (!el) return;

    cancelAnimationFrame(orbitFrame41);
    orbitFrame41 = 0;
    clearInterval(orbitTicker41);
    orbitTicker41 = 0;

    if (!el.classList.contains("orbit41")) return;

    if (instant) el.style.transition = "none";
    el.classList.remove("orbit41");

    if (orbitSaved41) {
        el.style.left = orbitSaved41.left;
        el.style.top = orbitSaved41.top;
        el.style.right = orbitSaved41.right;
        el.style.bottom = orbitSaved41.bottom;
        orbitSaved41 = null;
    }

    if (instant) {
        void el.offsetWidth;
        el.style.transition = "";
    }
}

function initCompanionEmotes41() {
    if (initCompanionEmotes41.done) return;
    initCompanionEmotes41.done = true;

    document.addEventListener("pointerdown", event => {
        const menu = $("companionEmotes41");
        if (!menu || !menu.classList.contains("show")) return;
        if (event.target.closest("#companionEmotes41") || event.target.closest("#companion")) return;
        closeCompanionEmotes41();
    }, true);

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") closeCompanionEmotes41();
    });

    window.addEventListener("resize", closeCompanionEmotes41);

    const el = $("companion");
    if (el) {
        el.addEventListener("pointerdown", () => {
            if (el.classList.contains("orbit41")) stopCompanionOrbit41(true);
        }, true);
    }
}

/* ---------- PENGINGAT RUTIN ---------- */

function routineState41(user) {
    try {
        return JSON.parse(localStorage.getItem("elipsRoutine_" + user)) || {};
    } catch (error) {
        return {};
    }
}

function storeRoutine41(user, state) {
    try {
        localStorage.setItem("elipsRoutine_" + user, JSON.stringify(state));
    } catch (error) {}
}

function checkRoutine41() {
    if (!currentUser) return;

    const el = $("companion");
    if (!el || el.classList.contains("hidden")) return;
    if (document.hidden) return;

    const chat = $("companionChat");
    if (chat && !chat.classList.contains("hidden")) return;

    const auth = $("authScreen");
    if (auth && !auth.classList.contains("hidden")) return;

    const now = new Date();
    const hour = now.getHours();
    const today = dateKey(now);

    let state = routineState41(currentUser);
    if (state.date !== today) {
        state = {
            date: today,
            flags: {},
            lastAny: state.lastAny || 0,
            lastSleepAt: state.lastSleepAt || 0,
            lastWaterAt: state.lastWaterAt || 0
        };
    }
    state.flags = state.flags || {};

    const flags = state.flags;
    if (now.getTime() - (state.lastAny || 0) < 20 * 60 * 1000) return;

    const fire = (key, text) => {
        flags[key] = true;
        state.lastAny = now.getTime();
        state.lastFired = { key, at: now.getTime() };
        storeRoutine41(currentUser, state);
        allowCompanionVoice41(9000);
        companionSay(text, 7200);
        if (document.hidden) notifyRoutine41(text);
    };

    if ((hour >= 22 || hour < 4) && now.getTime() - (state.lastSleepAt || 0) > 8 * 3600000) {
        state.lastSleepAt = now.getTime();
        fire("sleep", pick4(
            "Sudah malam, lho. Kalau bisa, simpan dulu layarnya dan tidur, ya. Aku jaga sampai besok. 🌙",
            "It's late. If you can, put the screen down and get some sleep. I'll keep watch until tomorrow. 🌙"
        ));
        return;
    }

    if ((hour === 18 || hour === 19) && !flags.dinner) {
        fire("dinner", pick4(
            "Sudah makan malam belum? Jangan sampai lupa, ya. 🍚",
            "Have you had dinner yet? Please don't skip it. 🍚"
        ));
        return;
    }

    if ((hour === 12 || hour === 13) && !flags.lunch) {
        fire("lunch", pick4(
            "Sudah waktu makan siang. Istirahat sebentar dan makan, ya. 🍽️",
            "It's lunch time. Take a short break and eat something. 🍽️"
        ));
        return;
    }

    if (hour >= 6 && hour <= 10 && !flags.morning) {
        fire("morning", pick4(
            "Selamat pagi! Semoga hari ini berjalan pelan-pelan dan baik. ☀️",
            "Good morning! I hope today goes gently and well. ☀️"
        ));
        return;
    }

    if (hour >= 8 && hour <= 21 && now.getTime() - (state.lastWaterAt || 0) > 2 * 3600000) {
        state.lastWaterAt = now.getTime();
        fire("water", pick4(
            "Waktunya minum air putih. Tubuhmu juga butuh diperhatikan. 💧",
            "Time for some water. Your body deserves attention too. 💧"
        ));
    }
}

let routineInterval41 = null;

function startRoutine41() {
    if (routineInterval41) return;

    setTimeout(checkRoutine41, 12000);
    routineInterval41 = setInterval(checkRoutine41, 60000);
}

/* ---------- JAM DIGITAL ATAS KIRI ---------- */

let clockTick41 = null;

function updateClock41() {
    const main = $("clockMain41");
    const sec = $("clockSec41");
    if (!main || !sec) return;

    const now = new Date();
    main.textContent = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    sec.textContent = ":" + String(now.getSeconds()).padStart(2, "0");
}

function updateClockLabels41() {
    const box = $("clock41");
    if (!box) return;
    box.title = pick4("Waktu sekarang", "Current time");
    box.setAttribute("aria-label", pick4("Jam digital", "Digital clock"));
}

function setupClock41() {
    if ($("clock41")) {
        updateClock41();
        return;
    }

    const sidebar = $("sidebar");
    if (!sidebar) return;

    if (!$("clockStyles41")) {
        const style = document.createElement("style");
        style.id = "clockStyles41";
        style.textContent = `
.clock41 {
    display: flex;
    align-items: baseline;
    gap: 1px;
    margin: 0 6px 16px;
    font-family: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace;
    color: var(--sidebar-ink);
    line-height: 1;
    user-select: none;
    pointer-events: none;
}
.clock41 #clockMain41 {
    font-size: 21px;
    font-weight: 600;
    letter-spacing: 1.6px;
    font-variant-numeric: tabular-nums;
}
.clock41 #clockSec41 {
    font-size: 11px;
    letter-spacing: 1px;
    color: var(--sidebar-muted);
    font-variant-numeric: tabular-nums;
}
@media (max-width: 980px) {
    .clock41 {
        margin: 0 0 10px;
        justify-content: center;
    }
    .clock41 #clockMain41 {
        font-size: 13px;
        letter-spacing: .6px;
    }
    .clock41 #clockSec41 {
        display: none;
    }
}
@media (max-width: 680px) {
    .clock41 {
        margin: 0 8px 0 2px;
    }
}
`;
        document.head.appendChild(style);
    }

    const box = document.createElement("div");
    box.id = "clock41";
    box.className = "clock41";
    box.innerHTML = '<span id="clockMain41">00:00</span><span id="clockSec41">:00</span>';
    sidebar.insertBefore(box, sidebar.firstChild);

    updateClockLabels41();
    updateClock41();
    if (!clockTick41) clockTick41 = setInterval(updateClock41, 1000);
}

/* ---------- ANGGOTA TUBUH TEMAN ---------- */

function ensureCompanionParts41() {
    const blob = document.querySelector("#companion .cb-blob");
    if (!blob) return;

    if (!blob.querySelector(".cb-wing")) {
        ["cb-wing cb-wing-l", "cb-wing cb-wing-r", "cb-tail", "cb-foot cb-foot-l", "cb-foot cb-foot-r"].forEach(name => {
            const span = document.createElement("span");
            span.className = name;
            blob.insertBefore(span, blob.firstChild);
        });
    }

    if (document.getElementById("companionParts41")) return;
    const style = document.createElement("style");
    style.id = "companionParts41";
    style.textContent = `
.companion .cb-wing,
.companion .cb-tail,
.companion .cb-foot {
    position: absolute;
    opacity: 0;
    pointer-events: none;
}

/* sayap */
.companion .cb-wing {
    top: 26%;
    width: 42%;
    height: 50%;
    border-radius: 74% 18% 62% 26% / 84% 26% 72% 20%;
    background:
        radial-gradient(78% 62% at 32% 24%, rgba(255, 255, 255, .9) 0%, rgba(255, 255, 255, 0) 58%),
        linear-gradient(158deg, #ffffff 0%, var(--cb-main) 38%, var(--cb-deep) 96%);
    box-shadow: inset -6px -8px 12px rgba(20, 10, 40, .18), 0 10px 18px -10px rgba(20, 10, 40, .45);
    transform-origin: 92% 50%;
}
.companion .cb-wing-l { left: -30%; }
.companion .cb-wing-r { right: -30%; transform-origin: 8% 50%; }
.companion .cb-wing::before {
    content: "";
    position: absolute;
    inset: 18% 20% 26% 16%;
    border-radius: inherit;
    background: linear-gradient(158deg, rgba(255, 255, 255, .75), rgba(255, 255, 255, 0) 70%);
}

/* sayap Sora dilebarkan ke samping */
#companion[data-type="sky"] .cb-wing {
    top: 22%;
    width: 58%;
    height: 58%;
}
#companion[data-type="sky"] .cb-wing-l { left: -46%; }
#companion[data-type="sky"] .cb-wing-r { right: -46%; }

/* tangan peluk lebih panjang ke samping */
.companion .cb-arm {
    width: 48%;
    height: 23%;
}
.companion .cb-arm-l { left: -36%; }
.companion .cb-arm-r { right: -36%; }
@keyframes cbHugL {
    0%, 100% { transform: rotate(80deg) translateX(12px) scale(1.04); }
    50% { transform: rotate(88deg) translateX(18px) scale(1.08); }
}
@keyframes cbHugR {
    0%, 100% { transform: rotate(-80deg) translateX(-12px) scale(1.04); }
    50% { transform: rotate(-88deg) translateX(-18px) scale(1.08); }
}

/* ekor */
.companion .cb-tail { transform-origin: 50% 100%; }
#companion[data-type="mint"] .cb-tail {
    opacity: 1;
    --tail-rot: 20deg;
    right: -10%;
    bottom: 6%;
    width: 13%;
    height: 40%;
    border-radius: 999px;
    background: linear-gradient(170deg, var(--cb-main), var(--cb-deep));
    box-shadow: inset -2px -4px 6px rgba(20, 10, 40, .2);
    transform: rotate(var(--tail-rot));
    animation: cbTailWag41 2.8s ease-in-out infinite;
}
#companion[data-type="peach"] .cb-tail {
    opacity: 1;
    --tail-rot: 30deg;
    right: -24%;
    bottom: 0%;
    width: 32%;
    height: 44%;
    border-radius: 72% 72% 52% 52%;
    background:
        radial-gradient(64% 44% at 50% 90%, rgba(255, 248, 240, .98) 0 62%, rgba(255, 248, 240, 0) 64%),
        linear-gradient(160deg, var(--cb-main), var(--cb-deep));
    box-shadow: inset -3px -5px 7px rgba(20, 10, 40, .16);
    transform: rotate(var(--tail-rot));
    animation: cbTailWag41 3.4s ease-in-out infinite;
}
#companion[data-type="rose"] .cb-tail {
    opacity: 1;
    right: -9%;
    bottom: 14%;
    width: 16%;
    height: 16%;
    border-radius: 50%;
    background: radial-gradient(circle at 34% 30%, #ffffff 0%, #ffe3ec 55%, #f4b8cc 100%);
    box-shadow: inset -2px -3px 5px rgba(160, 70, 100, .28), 0 4px 8px -4px rgba(20, 10, 40, .4);
    animation: cbTailPuff41 2.6s ease-in-out infinite;
}

/* kaki */
.companion .cb-foot {
    bottom: -6%;
    width: 23%;
    height: 10%;
    border-radius: 50%;
    background: linear-gradient(180deg, var(--cb-main) 0%, var(--cb-deep) 100%);
    box-shadow: inset 0 2px 3px rgba(255, 255, 255, .4), 0 6px 10px -6px rgba(20, 10, 40, .5);
}
.companion .cb-foot-l { left: 14%; }
.companion .cb-foot-r { right: 14%; }
#companion[data-type="elips"] .cb-foot,
#companion[data-type="mint"] .cb-foot,
#companion[data-type="peach"] .cb-foot,
#companion[data-type="rose"] .cb-foot { opacity: 1; }

/* tangan diam untuk sebagian karakter */
#companion[data-type="elips"] .cb-arm,
#companion[data-type="mint"] .cb-arm,
#companion[data-type="rose"] .cb-arm { opacity: .95; }
#companion[data-type="elips"] .cb-arm-l,
#companion[data-type="mint"] .cb-arm-l,
#companion[data-type="rose"] .cb-arm-l { transform: scale(.5) rotate(26deg); }
#companion[data-type="elips"] .cb-arm-r,
#companion[data-type="mint"] .cb-arm-r,
#companion[data-type="rose"] .cb-arm-r { transform: scale(.5) rotate(-26deg); }

/* sayap Sora */
#companion[data-type="sky"] .cb-wing { opacity: .92; }
#companion[data-type="sky"] .cb-wing-l {
    transform: rotate(-16deg) scale(.95);
    animation: cbWingRestL41 4.2s ease-in-out infinite;
}
#companion[data-type="sky"] .cb-wing-r {
    border-radius: 18% 74% 26% 62% / 26% 84% 20% 72%;
    background:
        radial-gradient(78% 62% at 68% 24%, rgba(255, 255, 255, .9) 0%, rgba(255, 255, 255, 0) 58%),
        linear-gradient(202deg, #ffffff 0%, var(--cb-main) 38%, var(--cb-deep) 96%);
    transform: rotate(16deg) scale(.95);
    animation: cbWingRestR41 4.2s ease-in-out infinite;
}
#companion[data-type="sky"] .cb-wing-r::before {
    inset: 18% 16% 26% 20%;
    background: linear-gradient(202deg, rgba(255, 255, 255, .75), rgba(255, 255, 255, 0) 70%);
}

/* reaksi saat digeser / disentuh */
#companion.dragging .cb-wing-l { animation: cbWingFlapL41 .3s ease-in-out infinite; }
#companion.dragging .cb-wing-r { animation: cbWingFlapR41 .3s ease-in-out infinite; }
#companion.poked .cb-wing-l { animation: cbWingFlapL41 .42s ease-in-out 3; }
#companion.poked .cb-wing-r { animation: cbWingFlapR41 .42s ease-in-out 3; }
#companion.dragging .cb-tail { animation: cbTailFlail41 .34s ease-in-out infinite; }
#companion.poked .cb-tail { animation: cbTailFlail41 .42s ease-in-out 2; }
#companion.dragging .cb-foot-l { animation: cbFootStep41 .42s ease-in-out infinite; }
#companion.dragging .cb-foot-r { animation: cbFootStep41 .42s ease-in-out .21s infinite; }

@keyframes cbWingRestL41 {
    0%, 100% { transform: rotate(-14deg) scale(.94); }
    50% { transform: rotate(-26deg) scale(1); }
}
@keyframes cbWingRestR41 {
    0%, 100% { transform: rotate(14deg) scale(.94); }
    50% { transform: rotate(26deg) scale(1); }
}
@keyframes cbWingFlapL41 {
    0%, 100% { transform: rotate(-6deg) scale(1); }
    50% { transform: rotate(-54deg) scale(1.05); }
}
@keyframes cbWingFlapR41 {
    0%, 100% { transform: rotate(6deg) scale(1); }
    50% { transform: rotate(54deg) scale(1.05); }
}
@keyframes cbTailWag41 {
    0%, 100% { transform: rotate(var(--tail-rot, 0deg)); }
    50% { transform: rotate(calc(var(--tail-rot, 0deg) - 11deg)); }
}
@keyframes cbTailFlail41 {
    0%, 100% { transform: rotate(calc(var(--tail-rot, 0deg) + 12deg)); }
    50% { transform: rotate(calc(var(--tail-rot, 0deg) - 18deg)); }
}
@keyframes cbTailPuff41 {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.14); }
}
@keyframes cbFootStep41 {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(35%); }
}
`;
    document.head.appendChild(style);
}

/* ---------- EMOJI, NAMA TERBARU, DAN TEMAN YANG LEBIH AKTIF ---------- */

const EMOJI_RE41 = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u;

function hasEmoji41(text) {
    return EMOJI_RE41.test(String(text || ""));
}

function addEmoji41(text, mood) {
    const raw = String(text || "").trim();
    if (!raw || hasEmoji41(raw)) return raw;

    const pool = mood === "sad"
        ? ["💙", "🫂", "🌧️", "🤍", "🌙"]
        : mood === "happy"
            ? ["✨", "🌷", "💛", "😊", "🌼"]
            : ["🌙", "🫶", "🌿", "☁️", "🕊️"];

    return raw + " " + pool[Math.floor(Math.random() * pool.length)];
}

const baseBuildCompanionReplyEmoji41 = buildCompanionReply;
buildCompanionReply = function (message) {
    const reply = baseBuildCompanionReplyEmoji41(message);
    if (reply && typeof reply === "object") {
        reply.text = addEmoji41(reply.text, reply.mood || chatMood41(message));
        return reply;
    }
    return addEmoji41(reply, chatMood41(message));
};

const baseCompanionSayEmoji41 = companionSay;
companionSay = function (message, duration, keepChat) {
    return baseCompanionSayEmoji41(addEmoji41(message, chatMood41(message)), duration, keepChat);
};

changeCompanion = function (type) {
    const state = companionState();
    state.type = LEGACY_COMPANIONS[type] || type;
    storeCompanion(state);
    applyCompanion();

    if (type !== "off") {
        const label = companionName41();
        companionSay(pick4(
            "Halo! Aku " + label + ", temanmu. 🌷",
            "Hi! I'm " + label + ", your friend. 🌷"
        ));
        setCompanionMood("happy");
    }
};

const baseSaveMoodFeel41 = saveMood;
saveMood = function () {
    if (selectedMood) allowCompanionVoice41(12000);
    baseSaveMoodFeel41();
    resetDraftFeel41(true);
};

const CARE_LINES41 = {
    id: [
        "Aku masih di sini. Mau cerita? 🫂",
        "Sudah tarik napas? Aku temani. 🌿",
        "Ada hal kecil yang bikin senyum hari ini? 🌷",
        "Kamu nggak harus kuat sendirian. 🌙",
        "Kepalamu penuh? Tulis di diari, aku baca. 🫶"
    ],
    en: [
        "I'm still here. Want to talk? 🫂",
        "Taken a slow breath? I'm here. 🌿",
        "Anything small make you smile today? 🌷",
        "You don't have to be strong alone. 🌙",
        "Head full? Write in your diary, I'll read. 🫶"
    ]
};

function careState41() {
    try {
        return JSON.parse(localStorage.getItem("elipsCare41_" + currentUser)) || {};
    } catch (error) {
        return {};
    }
}

function storeCareState41(state) {
    try {
        localStorage.setItem("elipsCare41_" + currentUser, JSON.stringify(state));
    } catch (error) {}
}

function checkCompanionCare41() {
    if (!currentUser) return;
    if (document.hidden) return;
    if (privacyLocked41) return;
    if (document.body.classList.contains("privacy-locked41")) return;

    const el = $("companion");
    if (!el || el.classList.contains("hidden")) return;

    const chat = $("companionChat");
    if (chat && !chat.classList.contains("hidden")) return;

    const state = companionState() || {};
    if (state.read === false) return;

    const routine = routineState41(currentUser);
    if (routine.date === dateKey(new Date()) && routine.lastAny && Date.now() - routine.lastAny < 25 * 60000) return;

    const today = dateKey(new Date());
    const info = careState41();
    const care = info.date === today ? info : { date: today, count: 0, lastAt: 0 };

    if (care.count >= 4) return;
    if (care.lastAt && Date.now() - care.lastAt < 30 * 60000) return;

    const self = companionName41();
    const lines = (CARE_LINES41[lang] || CARE_LINES41.en).slice();
    let line = care.count === 0
        ? "Aku, " + self + ", di sini. Mau cerita? 🫂"
        : lines[care.count % lines.length];

    const diary = getData("diaries")[0];
    let mood = "calm";
    if (diary) {
        const when = new Date(diary.createdAt || diary.date).getTime();
        if (!Number.isNaN(when) && Date.now() - when < 36 * 3600000) {
            mood = analyzeSentiment((diary.title || "") + " " + (diary.content || ""));
            if (mood === "sad") {
                line = pick4(
                    "Aku masih di sini. Kalau mau lanjut cerita, aku siap. 🫂",
                    "I'm still here. If you want to keep talking, I'm ready. 🫂"
                );
            }
        }
    }

    setCompanionMood(mood);
    companionSay(line, 5600);

    care.count += 1;
    care.lastAt = Date.now();
    storeCareState41(care);
}

let careInterval41 = null;

function startCompanionCare41() {
    setTimeout(checkCompanionCare41, 90000);
    if (!careInterval41) careInterval41 = setInterval(checkCompanionCare41, 5 * 60000);
}

/* ---------- TEMAN ELIPS: EKSPRESI, INISIATIF, CERITA ---------- */

const EXPR_CLASSES41 = ["expr41-happy", "expr41-sad", "expr41-curious", "expr41-love", "expr41-sleepy", "expr41-proud", "expr41-angry", "expr41-anxious"];
let exprTimer41 = null;

function exprKind41(text, mood) {
    const low = String(text || "").toLowerCase();

    if (/peluk|sayang|love|hug|🫂|💙|💛/.test(low)) return "love";
    if (/tidur|ngantuk|capek|lelah|istirahat|malam|🌙|😴/.test(low)) return "sleepy";
    if (mood === "sad" || /sedih|maaf|kecewa|nangis|berat/.test(low)) return "sad";
    if (/bangga|hebat|berhasil|selesai|keren|🎉|✨/.test(low)) return "proud";
    if (/\?|gimana|bagaimana|mau cerita|ceritakan|penasaran/.test(low)) return "curious";
    if (mood === "happy") return "happy";
    return "curious";
}

function companionExpr41(kind, duration, soundKind) {
    const el = $("companion");
    if (!el) return;

    const useSound = soundKind === undefined ? kind : soundKind;
    if (useSound !== null) playCompanionChime41(useSound, duration);

    EXPR_CLASSES41.forEach(name => el.classList.remove(name));
    void el.offsetWidth;
    el.classList.add("expr41-" + kind);

    clearTimeout(exprTimer41);
    exprTimer41 = setTimeout(() => {
        el.classList.remove("expr41-" + kind);
    }, Math.min(6000, Math.max(1800, Number(duration) || 2600)));
}

function ensureCompanionExtras41() {
    const el = $("companion");
    if (el && !el.querySelector(".cb-zz41")) {
        const zz = document.createElement("span");
        zz.className = "cb-zz41";
        zz.setAttribute("aria-hidden", "true");
        zz.textContent = "z z";
        el.appendChild(zz);
    }

    if (!$("companionExtras41")) {
        const style = document.createElement("style");
        style.id = "companionExtras41";
        style.textContent = `
#companion .cb-zz41 {
    position: absolute;
    right: -15%;
    top: 8%;
    font-family: var(--serif);
    font-size: 13px;
    letter-spacing: 2px;
    color: var(--cb-deep);
    opacity: 0;
    pointer-events: none;
}
#companion.expr41-sleepy .cb-zz41 {
    animation: cbZzz41 2.1s ease-in-out infinite;
}
#companion.expr41-happy { animation: cbExprHappy41 .8s ease-in-out 2; }
#companion.expr41-curious { animation: cbExprCurious41 1.1s ease-in-out 2; }
#companion.expr41-love { animation: cbExprLove41 1.1s ease-in-out 2; }
#companion.expr41-sad { animation: cbExprSad41 1.8s ease-in-out; }
#companion.expr41-sleepy { animation: cbExprSleepy41 2.4s ease-in-out; }
#companion.expr41-proud { animation: cbExprProud41 .9s ease-in-out 2; }
@keyframes cbExprHappy41 {
    0%, 100% { transform: translateY(0) scale(1); }
    45% { transform: translateY(-9px) scale(1.035); }
}
@keyframes cbExprCurious41 {
    0%, 100% { transform: rotate(0); }
    30% { transform: rotate(-4deg); }
    65% { transform: rotate(3deg); }
}
@keyframes cbExprLove41 {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.07); }
}
@keyframes cbExprSad41 {
    0%, 100% { transform: translateY(0) scale(1); }
    45% { transform: translateY(4px) scale(.97); }
}
@keyframes cbExprSleepy41 {
    0%, 100% { transform: translateY(0) rotate(0); }
    50% { transform: translateY(4px) rotate(-2deg); }
}
@keyframes cbExprProud41 {
    0%, 100% { transform: translateY(0); }
    40% { transform: translateY(-11px); }
    70% { transform: translateY(-3px); }
}
@keyframes cbZzz41 {
    0% { transform: translateY(0) scale(.9); opacity: .15; }
    50% { opacity: .9; }
    100% { transform: translateY(-9px) scale(1.08); opacity: 0; }
}
/* mata mengikuti posisi tulisan; menatap ke depan saat pengguna berhenti */
#companion .cb-eye {
    transition: left .2s ease, right .2s ease, top .2s ease;
}
#companion.watch41 .cb-eye { top: calc(38% + var(--cb41-looky, 2%)); }
#companion.watch41 .cb-eye-l { left: calc(27% + var(--cb41-lookx, -4%)); }
#companion.watch41 .cb-eye-r { right: calc(27% - var(--cb41-lookx, -4%)); }

/* geli saat diklik: tiga variasi kalem, dipilih acak */
#companion.tickled41 .cb-blob {
    animation-duration: .5s;
    animation-timing-function: ease-in-out;
    animation-iteration-count: 1;
}
#companion.tickled41.tickled-a41 .cb-blob { animation-name: cbTickleA41; }
#companion.tickled41.tickled-b41 .cb-blob { animation-name: cbTickleB41; }
#companion.tickled41.tickled-c41 .cb-blob { animation-name: cbTickleC41; }
#companion.tickled41 .cb-eye {
    animation: none;
    top: 36%;
    height: 8%;
    background: transparent;
    box-shadow: none;
    border-top: 3px solid #2a2140;
    border-radius: 50% 50% 12% 12% / 90% 90% 12% 12%;
    transform: scaleX(1.2);
}
#companion.tickled41 .cb-eye::after { display: none; }
#companion.tickled41 .cb-mouth {
    width: 24%;
    height: 16%;
    background: #2a2140;
    border: 0;
    border-radius: 42% 42% 56% 56%;
    overflow: hidden;
}
#companion.tickled41 .cb-mouth::after {
    content: "";
    position: absolute;
    left: 50%;
    bottom: 4%;
    width: 52%;
    height: 38%;
    border-radius: 50%;
    background: #ff8fa8;
    transform: translateX(-50%);
}
#companion.tickled41 .cb-cheek {
    opacity: 1;
    transform: scale(1.2);
}
@keyframes cbTickleA41 {
    0%, 100% { transform: translateY(0) scale(1); }
    45% { transform: translateY(-4px) scale(1.03); }
}
@keyframes cbTickleB41 {
    0%, 100% { transform: rotate(0); }
    30% { transform: rotate(-4deg); }
    68% { transform: rotate(3deg); }
}
@keyframes cbTickleC41 {
    0%, 100% { transform: translateX(0) scale(1); }
    30% { transform: translateX(-2px) scale(1.02, .98); }
    65% { transform: translateX(2px) scale(.98, 1.02); }
}

/* menu pilihan emote */
.companion-emotes41 {
    position: fixed;
    z-index: 170;
    display: none;
    grid-template-columns: repeat(5, 38px);
    gap: 4px;
    padding: 9px;
    border: 1px solid var(--line);
    border-radius: 16px;
    background: color-mix(in srgb, var(--surface) 92%, transparent);
    box-shadow: 0 18px 40px -18px rgba(30, 20, 50, .5);
    backdrop-filter: blur(10px);
    opacity: 0;
    transform: translateY(8px) scale(.92);
    transform-origin: bottom center;
    transition: opacity .18s ease, transform .18s ease;
    pointer-events: none;
}
.companion-emotes41.ready { display: grid; }
.companion-emotes41.show {
    opacity: 1;
    transform: translateY(0) scale(1);
    pointer-events: auto;
}
.companion-emotes41[data-below="1"] { transform-origin: top center; }
.companion-emote-btn41 {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 12px;
    background: transparent;
    font-size: 19px;
    line-height: 1;
    cursor: pointer;
    transition: background .15s ease, transform .15s ease, border-color .15s ease;
}
.companion-emote-btn41:hover,
.companion-emote-btn41:focus-visible {
    background: var(--surface-2);
    border-color: var(--line);
    transform: translateY(-2px);
    outline: none;
}
.companion-emote-btn41:active { transform: scale(.9); }
.companion-sound-btn41 {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    margin-top: 3px;
    padding: 6px 10px;
    border: 1px solid var(--line);
    border-radius: 11px;
    background: var(--surface-2);
    color: var(--ink);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: background .15s ease, border-color .15s ease, color .15s ease;
}
.companion-sound-btn41:hover,
.companion-sound-btn41:focus-visible {
    border-color: var(--accent);
    background: var(--accent-soft);
    outline: none;
}
.companion-sound-btn41:active { transform: scale(.97); }
.companion-sound-btn41 .cs-icon41 { font-size: 14px; line-height: 1; }
.companion-sound-btn41 .cs-text41 {
    min-width: 0;
    line-height: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.companion-sound-btn41.muted41 {
    color: var(--muted);
    background: transparent;
    border-style: dashed;
}

/* emote keliling */
#companion.orbit41 {
    transition: none !important;
    z-index: 175;
    animation: cbCompanionSpin360 1.2s linear infinite;
}
#companion.orbit41 .cb-blob {
    animation: cbOrbitBob41 .9s ease-in-out infinite;
}
#companion.orbit41 .cb-wing-l { animation: cbWingFlapL41 .3s ease-in-out infinite; }
#companion.orbit41 .cb-wing-r { animation: cbWingFlapR41 .3s ease-in-out infinite; }
@keyframes cbCompanionSpin360 {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
}
@keyframes cbOrbitBob41 {
    0%, 100% { transform: translateY(0) rotate(-6deg) scale(1); }
    50% { transform: translateY(-6px) rotate(6deg) scale(1.05); }
}
.cb-orbit-spark41 {
    position: fixed;
    z-index: 159;
    pointer-events: none;
    line-height: 1;
    animation: cbOrbitSpark41 .9s ease-out forwards;
    filter: drop-shadow(0 2px 4px rgba(80, 40, 120, .25));
}
@keyframes cbOrbitSpark41 {
    0% { opacity: 0; transform: scale(.4) rotate(0); }
    25% { opacity: 1; }
    100% { opacity: 0; transform: translateY(-26px) scale(1.05) rotate(35deg); }
}
#companion.expr41-angry { animation: cbExprAngry41 .52s ease-in-out 3; }
@keyframes cbExprAngry41 {
    0%, 100% { transform: translateX(0) rotate(0); }
    25% { transform: translateX(-3px) rotate(-2deg); }
    75% { transform: translateX(3px) rotate(2deg); }
}
#companion.expr41-anxious { animation: cbExprAnxious41 .44s ease-in-out 4; }
#companion.expr41-anxious .cb-eye {
    width: 14%;
    height: 22%;
}
@keyframes cbExprAnxious41 {
    0%, 100% { transform: translateX(0); }
    50% { transform: translateX(1.5px); }
}

/* ===== WAJAH COMPANION MENGIKUTI EMOTE ===== */

/* 😊 Senang: mata melengkung bahagia */
#companion.expr41-happy .cb-eye {
    height: 7%;
    background: transparent;
    box-shadow: none;
    border: 0;
    border-top: 3px solid #2a2140;
    border-radius: 50% 50% 0 0 / 100% 100% 0 0;
    animation: none;
}
#companion.expr41-happy .cb-eye::after { display: none; }

/* 🥰 Sayang: mata hati + pipi merona */
#companion.expr41-love .cb-eye {
    background: transparent;
    box-shadow: none;
    animation: none;
}
#companion.expr41-love .cb-eye::after { display: none; }
#companion.expr41-love .cb-eye::before {
    content: "♥";
    position: absolute;
    inset: -45% 0;
    display: grid;
    place-items: center;
    font-size: 15px;
    line-height: 1;
    color: #ff5a86;
    text-shadow: 0 0 7px rgba(255, 90, 134, .75);
}

/* 😢 Sedih: butiran air mata jatuh */
#companion.expr41-sad .cb-eye-l::before {
    content: "";
    position: absolute;
    left: 50%;
    top: 128%;
    width: 8px;
    height: 8px;
    margin-left: -4px;
    background: linear-gradient(160deg, #9adcff, #4aa8f0);
    border-radius: 50% 0 50% 50%;
    box-shadow: 0 0 5px rgba(74, 168, 240, .6);
    animation: cbTear41 1.5s ease-in infinite;
}
@keyframes cbTear41 {
    0% { opacity: 0; transform: rotate(45deg) translateY(-2px) scale(.6); }
    25% { opacity: 1; }
    100% { opacity: 0; transform: rotate(45deg) translateY(12px) scale(1); }
}

/* 😠 Marah: alis turun ke tengah (lihat blok alis di bawah) */
#companion.expr41-angry .cb-eye { animation: none; }

/* 😰 Cemas: keringat gugup di dahi */
#companion.expr41-anxious .cb-eye-r::before {
    content: "";
    position: absolute;
    right: -42%;
    top: -135%;
    width: 9px;
    height: 9px;
    background: linear-gradient(160deg, #a9e4ff, #5cb4f5);
    border-radius: 50% 0 50% 50%;
    box-shadow: 0 0 6px rgba(92, 180, 245, .65);
    animation: cbSweat41 1.4s ease-in-out infinite;
}
@keyframes cbSweat41 {
    0%, 100% { opacity: 0; transform: rotate(45deg) translateY(-2px) scale(.7); }
    40% { opacity: 1; }
    70% { opacity: 1; transform: rotate(45deg) translateY(6px) scale(1); }
}

/* 😴 Ngantuk: mata terpejam + mulut menganga kecil */
#companion.expr41-sleepy .cb-eye {
    height: 5%;
    background: transparent;
    box-shadow: none;
    border: 0;
    border-bottom: 2.5px solid #2a2140;
    border-radius: 0 0 50% 50% / 0 0 100% 100%;
    animation: none;
}
#companion.expr41-sleepy .cb-eye::after { display: none; }
#companion.expr41-sleepy .cb-mouth {
    width: 9%;
    height: 9%;
    border: 0;
    background: #2a2140;
    border-radius: 50%;
}

/* 🌟 Bangga: mata bintang */
#companion.expr41-proud .cb-eye {
    background: transparent;
    box-shadow: none;
    animation: none;
}
#companion.expr41-proud .cb-eye::after { display: none; }
#companion.expr41-proud .cb-eye::before {
    content: "✦";
    position: absolute;
    inset: -55% 0;
    display: grid;
    place-items: center;
    font-size: 16px;
    line-height: 1;
    color: #ffd23f;
    text-shadow: 0 0 8px rgba(255, 210, 63, .85);
}

/* 👀 Penasaran: mata membelalak */
#companion.expr41-curious .cb-eye {
    width: 16%;
    height: 23%;
}
#companion.expr41-curious .cb-eye::after {
    width: 38%;
    height: 38%;
}

/* ===== ALIS DINAMIS (muncul saat ekspresi aktif) ===== */
#companion .cb-brow {
    position: absolute;
    top: 30%;
    width: 14%;
    height: 5%;
    min-height: 3px;
    border-radius: 999px;
    background: #2a2140;
    opacity: 0;
    transform: translateY(2px);
    transition: opacity .18s ease, transform .22s ease;
    pointer-events: none;
}
#companion .cb-brow-l { left: 26%; }
#companion .cb-brow-r { right: 26%; }

/* senang, sayang, bangga, penasaran: alis terangkat ke luar */
#companion.expr41-happy .cb-brow,
#companion.expr41-love .cb-brow,
#companion.expr41-proud .cb-brow,
#companion.expr41-curious .cb-brow {
    opacity: .95;
}
#companion.expr41-happy .cb-brow-l,
#companion.expr41-love .cb-brow-l,
#companion.expr41-proud .cb-brow-l { transform: translateY(-2px) rotate(-8deg); }
#companion.expr41-happy .cb-brow-r,
#companion.expr41-love .cb-brow-r,
#companion.expr41-proud .cb-brow-r { transform: translateY(-2px) rotate(8deg); }
#companion.expr41-curious .cb-brow-l { transform: translateY(-3px) rotate(-5deg); }
#companion.expr41-curious .cb-brow-r { transform: translateY(-3px) rotate(5deg); }

/* sedih & cemas: ujung dalam naik (khawatir) */
#companion.expr41-sad .cb-brow,
#companion.expr41-anxious .cb-brow {
    opacity: .95;
}
#companion.expr41-sad .cb-brow-l,
#companion.expr41-anxious .cb-brow-l { transform: translateY(-1px) rotate(-18deg); }
#companion.expr41-sad .cb-brow-r,
#companion.expr41-anxious .cb-brow-r { transform: translateY(-1px) rotate(18deg); }

/* marah: ujung dalam turun (tegang) */
#companion.expr41-angry .cb-brow { opacity: 1; }
#companion.expr41-angry .cb-brow-l { transform: translateY(1px) rotate(17deg); }
#companion.expr41-angry .cb-brow-r { transform: translateY(1px) rotate(-17deg); }

/* ngantuk: alis turun santai */
#companion.expr41-sleepy .cb-brow { opacity: .75; }
#companion.expr41-sleepy .cb-brow-l { transform: translateY(2px) rotate(6deg); }
#companion.expr41-sleepy .cb-brow-r { transform: translateY(2px) rotate(-6deg); }

.companion-chat .companion-chips { flex-wrap: wrap; }
`;
        document.head.appendChild(style);
    }

    ensureCompanionChips41();
}

const baseCompanionSayExpr41 = companionSay;
companionSay = function (message, duration, keepChat) {
    const result = baseCompanionSayExpr41(message, duration, keepChat);
    try {
        const el = $("companion");
        if (el && !el.classList.contains("hidden")
            && !document.body.classList.contains("privacy-locked41")) {
            companionExpr41(exprKind41(message, chatMood41(message)), duration);
        }
    } catch (error) {}
    return result;
};

const IDLE_EXTRA41 = {
    id: [
        "Pelan-pelan, ya.",
        "Mata lelah? Lihat jauh.",
        "Senyum hari ini?",
        "Ngobrol atau diam?",
        "Diam itu peduli.",
        "Minum air, ya. 💧",
        "Langitmu gimana?",
        "Aku belajar darimu.",
        "Bertahan hari ini cukup.",
        "Senang kamu mampir."
    ],
    en: [
        "Take your time.",
        "Eyes tired? Look far.",
        "Smiled today?",
        "Talk or just be?",
        "Quiet is care too.",
        "Had water? 💧",
        "How's your sky?",
        "I learn from you.",
        "Surviving today is enough.",
        "Glad you stopped by."
    ],
    es: [
        "Tómate tu tiempo.",
        "¿Vista cansada? Mira lejos.",
        "¿Sonreíste hoy?",
        "¿Hablar o estar?",
        "El silencio cuida.",
        "¿Tomaste agua? 💧",
        "¿Cómo va tu cielo?",
        "Aprendo de ti.",
        "Sobrevivir hoy basta.",
        "Me alegra que vengas."
    ],
    ja: [
        "ゆっくりでいいよ。",
        "目が疲れた？遠くを見て。",
        "今日、笑った？",
        "話す？それとも一緒に？",
        "静けさも思いやり。",
        "お水飲んだ？💧",
        "空はどんな感じ？",
        "君から学んでるよ。",
        "今日を乗り切れば十分。",
        "来てくれてうれしい。"
    ]
};

let idleExtraSlot41 = 0;

idleLines = function () {
    const pool = IDLE_EXTRA41[lang] || IDLE_EXTRA41.en;
    const line = pool[idleExtraSlot41 % pool.length];
    idleExtraSlot41++;
    return [line];
};

const SMALLTALK41 = {
    id: [
        "Sudah istirahat?",
        "Hari ini warna apa?",
        "Nulis? Aku temani.",
        "Ada yang mau dilepas?",
        "Tarik napas dulu.",
        "Pagi atau malam?",
        "Satu hal kecil hari ini?",
        "Mau dengar cerita?"
    ],
    en: [
        "Rested today?",
        "Today's color?",
        "Write with me?",
        "Something to let go?",
        "Breathe first.",
        "Morning or night?",
        "One small thing today?",
        "Want a story?"
    ],
    es: [
        "¿Descansaste hoy?",
        "¿Color de hoy?",
        "¿Escribimos juntos?",
        "¿Algo que soltar?",
        "Respira primero.",
        "¿Mañana o noche?",
        "¿Una cosita hoy?",
        "¿Un cuento?"
    ],
    ja: [
        "休んだ？",
        "今日の色は？",
        "一緒に書く？",
        "手放したいこと？",
        "深呼吸してね。",
        "朝と夜どっち？",
        "小さいこと一つ？",
        "お話聞く？"
    ]
};

let smallTalkSlot41 = 0;
let smallTalkLast41 = 0;

function companionMoment41() {
    if (!currentUser || document.hidden) return;
    if (document.body.classList.contains("privacy-locked41")) return;

    const el = $("companion");
    if (!el || el.classList.contains("hidden")) return;

    const bubble = $("companionBubble");
    if (bubble && bubble.classList.contains("show")) return;

    const state = companionState() || {};
    if (state.read === false) return;

    const now = Date.now();
    if (now - (privacyLastActive41 || now) > 25 * 60000) return;
    if (now - smallTalkLast41 < 4.5 * 60000) return;

    const lines = SMALLTALK41[lang] || SMALLTALK41.en;
    const line = lines[smallTalkSlot41 % lines.length];
    smallTalkSlot41++;
    smallTalkLast41 = now;

    if (/[?？]/.test(line)) {
        try { openCompanionChat(); } catch (error) {}
        companionSay(line, 15000, true);
        return;
    }

    companionSay(line, 7000);
}

function startCompanionMoments41() {
    if (startCompanionMoments41.timer) return;
    setTimeout(companionMoment41, 3 * 60000);
    startCompanionMoments41.timer = setInterval(companionMoment41, 90000);
}

const QUICK_CHIPS41 = [
    ["lonely", "🫂", "Temani aku", "Stay with me", "Acompáñame", "そばにいて"],
    ["anxious", "🌧", "Aku cemas", "I'm anxious", "Tengo ansiedad", "不安だよ"],
    ["work", "📚", "Tugas numpuk", "Work is piling up", "Tengo mucho trabajo", "課題が多い"],
    ["story", "✨", "Cerita dong", "Tell me a story", "Cuéntame un cuento", "お話して"],
    ["love", "💛", "Aku sayang kamu", "I care about you", "Te aprecio", "大好きだよ"]
];

function ensureCompanionChips41() {
    const chips = document.querySelector("#companionChat .companion-chips");
    if (!chips || chips.dataset.ext41) return;

    chips.dataset.ext41 = "1";
    QUICK_CHIPS41.forEach(([kind, icon, ...labels]) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.kind = kind;
        button.textContent = icon;
        button.title = pick4(...labels);
        button.setAttribute("aria-label", button.title);
        button.addEventListener("click", () => companionQuick(kind));
        chips.appendChild(button);
    });
}

const baseCompanionQuick41 = companionQuick;
companionQuick = function (kind) {
    const phrases = {
        sad: pick4("Aku sedang sedih hari ini.", "I'm feeling sad today.", "Hoy me siento triste.", "今日は悲しい気分です。"),
        tired: pick4("Aku capek banget hari ini.", "I'm really tired today.", "Estoy muy cansado hoy.", "今日はすごく疲れた。"),
        happy: pick4("Aku senang hari ini!", "I'm happy today!", "¡Hoy estoy feliz!", "今日はうれしい！"),
        hug: pick4("Aku butuh peluk.", "I need a hug.", "Necesito un abrazo.", "ぎゅってしてほしい。"),
        lonely: pick4("Aku merasa sendirian hari ini.", "I feel lonely today.", "Hoy me siento solo.", "今日はさみしいんだ。"),
        anxious: pick4("Aku cemas dan pikiranku muter terus.", "I'm anxious and my mind keeps spinning.", "Estoy ansioso y mi mente no para.", "不安で頭がぐるぐるしてる。"),
        work: pick4("Tugasku numpuk banget hari ini.", "My work is piling up today.", "Tengo mucho trabajo hoy.", "今日は課題が山積みなんだ。"),
        story: pick4("Cerita dong.", "Tell me a story.", "Cuéntame un cuento.", "お話して。"),
        love: pick4("Aku sayang kamu, teman kecil.", "I care about you, little friend.", "Te aprecio, pequeño amigo.", "小さな友だち、大好きだよ。")
    };

    if (!phrases[kind]) return baseCompanionQuick41(kind);

    const input = $("companionInput");
    if (!input) return;
    input.value = phrases[kind];
    sendCompanionChat();
};

const STORIES41 = [
    [
        "Dulu ada lentera kecil yang merasa nyalanya terlalu redup. Suatu malam, seseorang berhenti dan berkata, \"Aku bisa melihat jalan karena kamu.\" Sejak itu lentera kecil tahu: cahaya sekecil apa pun tetap cahaya. 🌙",
        "Once there was a little lantern who felt its light was too dim. One night, someone stopped and said, \"I can see the way because of you.\" Since then the little lantern knew: even the smallest light is still light. 🌙",
        "Había una vez una linterna pequeña que sentía que su luz era muy tenue. Una noche, alguien se detuvo y dijo: «Puedo ver el camino gracias a ti». Desde entonces la pequeña linterna supo que incluso la luz más pequeña sigue siendo luz. 🌙",
        "むかし、自分の光は弱すぎると思っている小さなランタンがいました。ある夜、誰かが立ち止まって言いました。「君のおかげで道が見えるよ」。その日から、小さなランタンは知ったのです。どんなに小さな光でも、光は光なんだって。🌙"
    ],
    [
        "Sebuah biji kecil menunggu di dalam tanah. Ia mendengar bunga-bunga di atas bercerita tentang matahari, dan ia takut tidak akan pernah sampai ke sana. Lalu hujan datang dan berbisik, \"Tumbuh itu bukan lomba.\" Akhirnya ia mekar, tepat pada waktunya. 🌷",
        "A little seed waited underground. It heard the flowers above talk about the sun and feared it would never get there. Then the rain came and whispered, \"Growing is not a race.\" In the end it bloomed, right on time. 🌷",
        "Una semillita esperaba bajo tierra. Oía a las flores de arriba hablar del sol y temía no llegar nunca. Entonces llegó la lluvia y susurró: «Crecer no es una carrera». Al final floreció, justo a tiempo. 🌷",
        "小さな種が土の中で待っていました。上の花たちが太陽の話をするのを聞いて、自分はたどり着けないのではと怖くなりました。すると雨が来てささやきました。「育つことは競争じゃないよ」。そして最後には、ちょうどいい時に花を咲かせたのです。🌷"
    ],
    [
        "Bulan elips pernah malu karena bentuknya tidak bulat sempurna. Langit mendengar dan berkata, \"Setiap bentuk punya orbitnya sendiri.\" Sejak itu bulan elips berhenti membandingkan, dan malam-malamnya terasa lebih lapang. ☾",
        "An ellipse moon once felt ashamed for not being perfectly round. The sky heard and said, \"Every shape has its own orbit.\" Since then the ellipse moon stopped comparing, and its nights felt more spacious. ☾",
        "Una luna elipse se avergonzaba por no ser perfectamente redonda. El cielo lo escuchó y dijo: «Cada forma tiene su propia órbita». Desde entonces la luna elipse dejó de compararse, y sus noches se sintieron más amplias. ☾",
        "楕円の月は、まんまるじゃないことを恥ずかしく思っていました。空はそれを聞いて言いました。「どんな形にも、その形の軌道があるんだよ」。それから楕円の月は比べるのをやめて、夜がもっと広く感じられるようになりました。☾"
    ],
    [
        "Ada buku catatan tua yang halamannya hampir penuh. Ia sedih karena tinggal sedikit ruang. Tapi pemiliknya tersenyum dan berkata, \"Justru karena itu, setiap halaman baru terasa berharga.\" Buku itu pun tenang. 📖",
        "There was an old notebook whose pages were almost full. It felt sad for having so little space left. But its owner smiled and said, \"That's exactly why every new page feels precious.\" And the notebook felt at peace. 📖",
        "Había un cuaderno viejo casi lleno. Se entristecía por el poco espacio que quedaba. Pero su dueño sonrió y dijo: «Justo por eso cada página nueva se siente valiosa». Y el cuaderno se quedó en paz. 📖",
        "ほとんどページが埋まった古いノートがありました。残りの余白が少なくて悲しくなりました。でも持ち主は笑って言いました。「だからこそ、新しいページが大切に感じるんだよ」。ノートは静かに安心しました。📖"
    ]
];

let storySlot41 = 0;

function storyReply41(message) {
    const low = String(message || "").toLowerCase();
    if (!/cerita dong|ceritakan cerita|dongeng|tell me a story|story time|cuéntame algo|cuentame algo|お話して|物語/.test(low)) return null;

    const story = STORIES41[storySlot41 % STORIES41.length];
    storySlot41++;
    return { mood: "calm", text: pick4(...story) };
}

const baseBuildReplyStory41 = buildCompanionReply;
buildCompanionReply = function (message) {
    const story = storyReply41(message);
    if (story) {
        story.text = addEmoji41(story.text, story.mood);
        return story;
    }
    return baseBuildReplyStory41(message);
};

const baseToggleTask41 = toggleTask;
toggleTask = function (id) {
    let before = false;
    try {
        const task = getData("tasks").find(item => item.id === id);
        before = Boolean(task && task.done);
    } catch (error) {}

    const result = baseToggleTask41(id);

    try {
        const task = getData("tasks").find(item => item.id === id);
        if (!before && task && task.done) {
            setCompanionMood("happy");
            companionExpr41("proud", 2600);
        }
    } catch (error) {}

    return result;
};

function syncCompanionExtras41() {
    const chips = document.querySelectorAll("#companionChat .companion-chips button[data-kind]");
    chips.forEach(button => {
        const found = QUICK_CHIPS41.find(item => item[0] === button.dataset.kind);
        if (!found) return;
        const label = pick4(found[2], found[3], found[4], found[5]);
        button.title = label;
        button.setAttribute("aria-label", label);
    });
}

/* ---------- TULIS DIARI DENGAN SUARA (REAL-TIME MURNI) ---------- */

let diaryMicOn41 = false;
let diaryMicRec41 = null;
let diaryMicLiveSpan41 = null;

function diarySpeechCtor41() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function diarySpeechLang41() {
    return { id: "id-ID", en: "en-US", es: "es-ES", ja: "ja-JP" }[lang] || "id-ID";
}

function setDiaryMicUI41() {
    const button = $("diaryMic41");
    if (!button) return;

    button.classList.toggle("listening41", diaryMicOn41);
    button.setAttribute("aria-pressed", diaryMicOn41 ? "true" : "false");

    const label = $("diaryMicLabel41");
    if (label) {
        label.textContent = diaryMicOn41
            ? pick4("Berhenti", "Stop", "Detener", "止める")
            : pick4("Bicara", "Speak", "Hablar", "話す");
    }

    const status = $("diaryMicStatus41");
    if (status) {
        status.textContent = diaryMicOn41
            ? pick4("Mendengarkan langsung…", "Listening live…", "Escuchando en vivo…", "聞き取り中…")
            : "";
    }
}

function ensureLiveSpan41(editor) {
    if (diaryMicLiveSpan41 && editor.contains(diaryMicLiveSpan41)) {
        return diaryMicLiveSpan41;
    }
    const span = document.createElement("span");
    span.className = "diary-live-interim41";
    span.style.opacity = "0.6";

    const current = editor.innerText || "";
    if (current && !/\s$/.test(current)) {
        editor.appendChild(document.createTextNode(" "));
    }
    editor.appendChild(span);
    diaryMicLiveSpan41 = span;
    return span;
}

function commitLiveSpeech41(finalText) {
    const editor = $("diaryContent");
    if (!editor) return;

    const clean = String(finalText || "").replace(/\s+/g, " ").trim();
    if (diaryMicLiveSpan41 && diaryMicLiveSpan41.parentNode) {
        diaryMicLiveSpan41.remove();
    }
    diaryMicLiveSpan41 = null;

    if (!clean) return;

    const current = editor.innerText || "";
    const prefix = current && !/\s$/.test(current) ? " " : "";
    editor.appendChild(document.createTextNode(prefix + clean + " "));

    try {
        const range = document.createRange();
        const sel = window.getSelection();
        range.selectNodeContents(editor);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
    } catch (e) {}

    editor.dispatchEvent(new Event("input", { bubbles: true }));
}

function stopDiaryMic41(silent) {
    diaryMicOn41 = false;
    if (diaryMicLiveSpan41) {
        const leftover = diaryMicLiveSpan41.textContent;
        commitLiveSpeech41(leftover);
    }

    const rec = diaryMicRec41;
    diaryMicRec41 = null;
    if (rec) {
        rec.onresult = null;
        rec.onend = null;
        rec.onerror = null;
        try { rec.stop(); } catch (e) {}
    }
    setDiaryMicUI41();
}

function startDiaryMic41() {
    const Ctor = diarySpeechCtor41();
    if (!Ctor) {
        return toast(pick4("Browser belum mendukung mikrofon. Gunakan Chrome atau Edge.", "Browser doesn't support voice input. Use Chrome or Edge."));
    }

    stopDiaryMic41(true);
    const editor = $("diaryContent");
    if (editor) editor.focus();

    const rec = new Ctor();
    diaryMicRec41 = rec;
    diaryMicOn41 = true;

    rec.lang = diarySpeechLang41();
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
        if (diaryMicRec41 !== rec) return;
        diaryMicOn41 = true;
        setDiaryMicUI41();
    };

    rec.onresult = event => {
        if (diaryMicRec41 !== rec) return;
        const editor = $("diaryContent");
        if (!editor) return;

        let finalBatch = "";
        let interimBatch = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const transcript = res[0] ? res[0].transcript : "";
            if (res.isFinal) finalBatch += transcript + " ";
            else interimBatch += transcript;
        }

        if (finalBatch.trim()) {
            commitLiveSpeech41(finalBatch);
        }

        if (interimBatch.trim()) {
            const span = ensureLiveSpan41(editor);
            span.textContent = interimBatch.replace(/\s+/g, " ").trim();
            editor.dispatchEvent(new Event("input", { bubbles: true }));
        }
    };

    rec.onerror = event => {
        if (event && (event.error === "not-allowed" || event.error === "service-not-allowed")) {
            stopDiaryMic41(true);
            toast(pick4("Izin mikrofon ditolak. Aktifkan izin mikrofon di browser.", "Microphone permission denied."));
        }
    };

    rec.onend = () => {
        if (diaryMicRec41 !== rec || !diaryMicOn41) return;
        try { rec.start(); } catch (e) {}
    };

    try {
        rec.start();
    } catch (e) {
        stopDiaryMic41(true);
    }
}

function toggleDiaryMic41() {
    if (diaryMicOn41) stopDiaryMic41();
    else startDiaryMic41();
}

function ensureDiaryMic41() {
    if (!$("diaryMic41")) {
        const footer = document.querySelector("#diaryPaper .paper-footer");
        if (!footer) return;

        const wrap = document.createElement("span");
        wrap.className = "diary-mic-wrap41";
        wrap.innerHTML = '<button type="button" id="diaryMic41" class="diary-mic41" aria-pressed="false">'
            + '<span class="mic-ico41" aria-hidden="true">🎙️</span><span id="diaryMicLabel41"></span>'
            + '</button><small id="diaryMicStatus41"></small>';

        const save = footer.querySelector("button:not(.diary-mic41)");
        footer.insertBefore(wrap, save || null);
        $("diaryMic41").addEventListener("click", toggleDiaryMic41);
    }
    setDiaryMicUI41();
}

const baseSaveDiaryMic41 = saveDiary;
saveDiary = function () {
    stopDiaryMic41(true);
    return baseSaveDiaryMic41();
};
/* ---------- FOTO PROFIL: CHECKLIST ---------- */

function syncCropUseLabel41() {
    const label = $("cropUseLabel41");
    if (label) {
        label.textContent = pick4(
            "Pakai foto ini sebagai foto profil",
            "Use this photo as my profile picture",
            "Usar esta foto como foto de perfil",
            "この写真をプロフィール写真にする"
        );
    }
}

function ensureCropUse41() {
    const actions = document.querySelector("#cropOverlay .crop-actions");
    if (actions && !$("cropUse41")) {
        const label = document.createElement("label");
        label.id = "cropUseWrap41";
        label.className = "crop-use41 hidden41";
        label.innerHTML = '<input type="checkbox" id="cropUse41"><span id="cropUseLabel41"></span>';
        actions.parentNode.insertBefore(label, actions);
        syncCropUseLabel41();
    }

    if (!$("avatarCheckStyles41")) {
        const style = document.createElement("style");
        style.id = "avatarCheckStyles41";
        style.textContent = `
.crop-use41 {
    display: flex;
    align-items: center;
    gap: 9px;
    margin: 0 0 12px;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.5;
    cursor: pointer;
}
.crop-use41.hidden41 { display: none; }
.crop-use41 input {
    width: 16px;
    height: 16px;
    margin: 0;
    accent-color: var(--accent);
    cursor: pointer;
}
.avatar-check41 {
    position: absolute;
    right: 6px;
    bottom: 6px;
    z-index: 4;
    width: 22px;
    height: 22px;
    display: grid;
    place-items: center;
    border: 2px solid var(--surface);
    border-radius: 50%;
    background: #548b70;
    color: #fff;
    font-size: 12px;
    font-weight: 700;
    box-shadow: 0 6px 14px -6px rgba(20, 40, 30, .65);
    pointer-events: none;
}
.avatar-check41.hidden { display: none; }
.crop-overlay {
    align-items: center;
    justify-items: center;
    overflow-y: auto;
    padding: 8px 12px;
}
#cropOverlay .crop-card {
    display: flex;
    flex-direction: column;
    max-height: calc(100vh - 16px);
    max-height: calc(100dvh - 16px);
    margin: 0 auto;
    padding: 14px 16px 12px;
    padding-bottom: calc(12px + env(safe-area-inset-bottom, 0px));
    overflow: hidden;
}
#cropOverlay .crop-head {
    flex: 0 0 auto;
    margin-bottom: 8px;
}
#cropOverlay .crop-stage {
    position: relative;
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 0;
    padding: 4px;
}
#cropOverlay #cropCanvas {
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: 100%;
}
.crop-circle41 {
    position: absolute;
    display: none;
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, .8);
    box-shadow: 0 0 0 9999px rgba(9, 7, 14, .58);
    pointer-events: none;
    z-index: 3;
}
#cropOverlay .crop-zoom {
    flex: 0 0 auto;
    margin-top: 6px;
}
#cropOverlay .crop-hint {
    flex: 0 0 auto;
    margin-top: 4px;
}
#cropOverlay .crop-actions {
    flex: 0 0 auto;
    margin-top: 10px;
}
@media (max-height: 560px) {
    #cropOverlay { padding: 6px 10px; }
    #cropOverlay .crop-card {
        padding: 10px 14px 10px;
        padding-bottom: calc(10px + env(safe-area-inset-bottom, 0px));
        border-radius: 16px;
    }
    #cropOverlay .crop-head { margin-bottom: 6px; }
    #cropOverlay .crop-head h3 { font-size: 16px; }
    #cropOverlay .crop-hint { display: none; }
    #cropOverlay .crop-zoom { margin-top: 4px; }
    #cropOverlay .crop-actions { margin-top: 8px; }
    #cropOverlay .crop-use41.crop-use41 { margin-top: 6px; padding: 7px 10px; }
}
@media (max-height: 430px) {
    #cropOverlay .crop-use41.crop-use41 { font-size: 11px; line-height: 1.35; }
    #cropOverlay .crop-actions .primary-button,
    #cropOverlay .crop-actions .ghost-button { padding-top: 8px; padding-bottom: 8px; }
}
.crop-use41.crop-use41 {
    margin: 12px 0 0;
    padding: 10px 12px;
    border: 1px dashed var(--accent);
    border-radius: 12px;
    background: rgba(84, 139, 112, .08);
    color: var(--ink);
    font-weight: 600;
}
`;
        document.head.appendChild(style);
    }
}

function syncAvatarCheck41() {
    const wrap = document.querySelector("#profile .profile-avatar-wrap");
    if (!wrap) return;

    const account = typeof getAccount === "function" ? getAccount() : null;
    const hasAvatar = Boolean(account && account.avatar);

    let badge = $("avatarCheck41");
    if (!badge) {
        badge = document.createElement("span");
        badge.id = "avatarCheck41";
        badge.className = "avatar-check41";
        badge.setAttribute("aria-hidden", "true");
        badge.textContent = "✓";
        wrap.appendChild(badge);
    }

    badge.classList.toggle("hidden", !hasAvatar);
    badge.title = hasAvatar
        ? pick4("Foto profil sudah dipilih", "Profile photo selected", "Foto de perfil elegida", "プロフィール写真を選んだよ")
        : "";
}

const baseRenderAvatarCheck41 = renderAvatar;
renderAvatar = function () {
    const result = baseRenderAvatarCheck41();
    syncAvatarCheck41();
    return result;
};

function fitCropCanvas41() {
    const overlay = $("cropOverlay");
    const canvas = $("cropCanvas");
    const stage = canvas && canvas.parentElement;
    if (!overlay || !canvas || !stage) return;

    if (overlay.classList.contains("hidden") || !overlay.clientHeight) return;

    const stageStyle = getComputedStyle(stage);
    const padX = (parseFloat(stageStyle.paddingLeft) || 0) + (parseFloat(stageStyle.paddingRight) || 0);
    const padY = (parseFloat(stageStyle.paddingTop) || 0) + (parseFloat(stageStyle.paddingBottom) || 0);

    const card = stage.parentElement;
    if (!card) return;

    const availW = Math.max(80, stage.clientWidth - padX);
    const availH = Math.max(80, overlay.clientHeight - 20 - (card.scrollHeight - stage.offsetHeight) - padY);

    const ratio = canvas.height ? canvas.width / canvas.height : 1;
    let width = Math.min(availW, 480);
    let height = width / ratio;
    if (height > availH) {
        height = availH;
        width = height * ratio;
    }

    const nextW = Math.floor(width) + "px";
    const nextH = Math.floor(height) + "px";
    if (canvas.style.width !== nextW) canvas.style.width = nextW;
    if (canvas.style.height !== nextH) canvas.style.height = nextH;
}

function syncCropCircle41() {
    const canvas = $("cropCanvas");
    const stage = canvas && canvas.parentElement;
    if (!canvas || !stage) return;

    try { fitCropCanvas41(); } catch (error) {}

    let circle = stage.querySelector(".crop-circle41");
    if (!circle) {
        circle = document.createElement("span");
        circle.className = "crop-circle41";
        stage.appendChild(circle);
    }

    const overlay = $("cropOverlay");
    const show = Boolean(overlay && canvas.offsetWidth
        && typeof cropState !== "undefined" && cropState.mode === "avatar" && cropState.image);

    if (!show) {
        circle.style.display = "none";
        return;
    }

    const size = Math.min(canvas.offsetWidth, canvas.offsetHeight);
    circle.style.display = "block";
    circle.style.left = (canvas.offsetLeft + (canvas.offsetWidth - size) / 2) + "px";
    circle.style.top = (canvas.offsetTop + (canvas.offsetHeight - size) / 2) + "px";
    circle.style.width = size + "px";
    circle.style.height = size + "px";
}

const baseDrawCrop41 = drawCrop;
drawCrop = function () {
    const result = baseDrawCrop41();
    try { syncCropCircle41(); } catch (error) {}
    return result;
};

window.addEventListener("resize", () => {
    try { syncCropCircle41(); } catch (error) {}
});

window.addEventListener("orientationchange", () => {
    setTimeout(() => {
        try { syncCropCircle41(); } catch (error) {}
    }, 250);
});

let cropCircleObserver41 = null;

function watchCropCircle41() {
    const canvas = $("cropCanvas");
    if (!canvas || cropCircleObserver41 || typeof ResizeObserver === "undefined") return;

    cropCircleObserver41 = new ResizeObserver(() => {
        try { syncCropCircle41(); } catch (error) {}
    });
    cropCircleObserver41.observe(canvas);
}

const baseOpenCrop41 = openCrop;
openCrop = function (file, mode) {
    const result = baseOpenCrop41(file, mode);
    const isAvatar = mode !== "cover";

    const wrap = $("cropUseWrap41");
    const use = $("cropUse41");
    if (wrap && use) {
        wrap.classList.toggle("hidden41", !isAvatar);
        if (isAvatar) use.checked = true;
        syncCropUseLabel41();
    }

    const zoom = $("cropZoom");
    if (zoom) {
        zoom.min = isAvatar ? "0.5" : "1";
        zoom.value = "1";
    }

    const hint = document.querySelector("#cropOverlay .crop-hint");
    if (hint) {
        hint.textContent = isAvatar
            ? pick4(
                "Geser foto untuk posisi. Kecilkan zoom untuk melihat seluruh foto.",
                "Drag to position. Zoom out to see the whole photo.",
                "Arrastra para colocar. Aleja el zoom para ver toda la foto.",
                "ドラッグで位置を調整。ズームを下げると写真全体が見えるよ。"
            )
            : pick4(
                "Geser foto untuk mengatur posisi, pakai slider untuk zoom.",
                "Drag the photo to position it, use the slider to zoom.",
                "Arrastra la foto para posicionarla, usa el control para el zoom.",
                "ドラッグで位置を調整、スライダーでズームしてね。"
            );
    }

    let tries = 0;
    const waitCircle41 = () => {
        const overlay = $("cropOverlay");
        const canvas = $("cropCanvas");
        const ready = Boolean(overlay && !overlay.classList.contains("hidden")
            && typeof cropState !== "undefined" && cropState.image
            && canvas && canvas.getBoundingClientRect().width > 0);
        if (ready) {
            syncCropCircle41();
            return;
        }
        if (++tries < 50) setTimeout(waitCircle41, 50);
    };
    setTimeout(waitCircle41, 0);
    return result;
};

const baseApplyCrop41 = applyCrop;
applyCrop = function () {
    if (cropState.mode === "avatar") {
        const use = $("cropUse41");
        if (use && !use.checked) {
            toast(pick4(
                "Centang \"Pakai foto ini\" dulu, ya, supaya fotonya dipasang.",
                "Tick \"Use this photo\" first so it gets applied.",
                "Marca \"Usar esta foto\" primero para aplicarla.",
                "先に「この写真を使う」にチェックしてね。"
            ));
            return;
        }
    }
    return baseApplyCrop41();
};

function setupCompanionExtras41() {
    ensureCompanionExtras41();
    initCompanionEmotes41();
    ensureDiaryMic41();
    ensureCropUse41();
    watchCropCircle41();
    syncAvatarCheck41();
    syncCropUseLabel41();
}

/* ---------- REKAP MINGGUAN: TATA LETAK BARU ---------- */

function plainText41(value) {
    const div = document.createElement("div");
    div.innerHTML = String(value || "");
    return (div.textContent || "").replace(/\s+/g, " ").trim();
}

function recapWeek41() {
    const weekAgo = Date.now() - 7 * 86400000;
    const weekAgoKey = dateKey(new Date(weekAgo));

    const diaries = getData("diaries")
        .filter(item => {
            const time = new Date(item.createdAt || item.date).getTime();
            return !Number.isNaN(time) && time >= weekAgo;
        })
        .sort((a, b) => new Date(b.createdAt || b.date) - new Date(a.createdAt || a.date));

    const moods = getData("moods").filter(item => item.date >= weekAgoKey);
    const tasks = getData("tasks").filter(item => item.done && item.date >= weekAgoKey);

    const moodCounts = {};
    moods.forEach(item => {
        const name = item.mood || item.name;
        if (!name) return;
        moodCounts[name] = (moodCounts[name] || 0) + 1;
    });

    const days = [];
    for (let offset = 6; offset >= 0; offset--) {
        const day = new Date();
        day.setHours(0, 0, 0, 0);
        day.setDate(day.getDate() - offset);
        const key = dateKey(day);
        const count = diaries.filter(item => dateKey(new Date(item.createdAt || item.date)) === key).length;
        days.push({
            key,
            day,
            count,
            label: day.toLocaleDateString(locale(), { weekday: "narrow" })
        });
    }

    return { diaries, moods, tasks, moodCounts, days };
}

function ensureRecap41() {
    const section = $("recap");
    if (!section) return;

    section.classList.add("recap41");

    const summary = section.querySelector(".weekly-summary");
    if (summary && !$("recap41Meta41")) {
        const meta = document.createElement("div");
        meta.id = "recap41Meta41";
        meta.className = "recap41-meta";
        summary.appendChild(meta);
    }

    section.querySelectorAll(".recap-stats .panel").forEach((panel, index) => {
        panel.classList.add("recap41-stat");
        panel.dataset.kind = ["entries", "words", "tasks"][index] || "entries";
    });

    const recentTitle = section.querySelector("#recentPanel h2");
    if (recentTitle) recentTitle.id = "recentTitle41";

    if (!$("recapStyles41")) {
        const style = document.createElement("style");
        style.id = "recapStyles41";
        style.textContent = `
#recap.recap41 .weekly-summary {
    position: relative;
    overflow: hidden;
    padding: 30px 32px 28px;
    margin-bottom: 28px;
    background:
        radial-gradient(120% 140% at 100% 0%, color-mix(in srgb, var(--accent) 14%, transparent) 0%, transparent 56%),
        var(--surface);
}
#recap.recap41 .weekly-summary::after {
    content: "✧";
    position: absolute;
    right: -12px;
    top: -34px;
    font-family: var(--serif);
    font-size: 150px;
    line-height: 1;
    color: var(--accent);
    opacity: .07;
    pointer-events: none;
}
#recap.recap41 .weekly-summary h2 {
    position: relative;
    z-index: 1;
}
.recap41-meta {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px 40px;
    margin-top: 24px;
    padding-top: 22px;
    border-top: 1px dashed var(--line);
}
.recap41-block {
    display: flex;
    flex-direction: column;
    gap: 11px;
    min-width: 0;
}
.recap41-block-wide { grid-column: 1 / -1; }
.recap41-label {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--muted);
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 1.5px;
    text-transform: uppercase;
}
.recap41-label::before {
    content: "";
    width: 16px;
    height: 1px;
    background: var(--accent);
    opacity: .55;
}
.recap41-moodrow {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
}
.recap41-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border: 1px solid color-mix(in srgb, var(--accent) 18%, var(--line));
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent-soft) 55%, transparent);
    color: var(--ink);
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: .3px;
}
.recap41-chip i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--accent);
}
.recap41-chip[data-mood="sad"] i { background: #b74e66; }
.recap41-chip[data-mood="happy"] i { background: #548b70; }
.recap41-chip[data-mood="tired"] i { background: #b98a3d; }
.recap41-nomood {
    color: var(--muted);
    font-size: 11px;
    letter-spacing: .3px;
}
.recap41-days {
    display: grid;
    grid-template-columns: repeat(7, minmax(24px, 1fr));
    gap: 8px;
}
.recap41-day {
    text-align: center;
    color: var(--muted);
    font-size: 9px;
    font-weight: 700;
    letter-spacing: .5px;
    text-transform: uppercase;
}
.recap41-day i {
    display: block;
    width: 7px;
    height: 7px;
    margin: 6px auto 0;
    border-radius: 50%;
    background: var(--line);
    transition: transform .2s;
}
.recap41-day.on i {
    background: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
}
.recap41-day.today {
    color: var(--accent);
}
.recap41-day.today i {
    transform: scale(1.25);
}
.recap41-compare41 {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 12px;
    color: var(--muted);
    font-size: 11.5px;
    line-height: 1.55;
}
.recap41-compare41 strong {
    color: var(--accent);
    font-size: 12.5px;
    font-weight: 700;
}
.recap41-bars41 {
    display: grid;
    grid-template-columns: repeat(7, minmax(18px, 1fr));
    gap: 10px;
    align-items: end;
    height: 64px;
}
.recap41-bar41 {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    gap: 4px;
    height: 100%;
}
.recap41-bar41 b {
    display: block;
    width: 100%;
    max-width: 16px;
    min-height: 3px;
    border-radius: 5px 5px 3px 3px;
    background: color-mix(in srgb, var(--accent) 30%, transparent);
}
.recap41-bar41.on b { background: var(--accent); }
.recap41-bar41 span {
    color: var(--muted);
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: .4px;
    text-transform: uppercase;
}
#recap.recap41 .page-heading {
    padding-bottom: 30px;
}
.recap-replay41 {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-top: 16px;
    padding: 9px 18px;
    border: 1px solid color-mix(in srgb, var(--accent) 42%, var(--line));
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 9%, var(--surface));
    color: var(--accent);
    font: inherit;
    font-size: 12.5px;
    font-weight: 600;
    letter-spacing: .2px;
    cursor: pointer;
    transition: transform .18s ease, box-shadow .18s ease, background .18s ease;
}
.recap-replay41:hover {
    transform: translateY(-1px);
    background: color-mix(in srgb, var(--accent) 15%, var(--surface));
    box-shadow: 0 10px 22px -16px var(--accent);
}
.recap-replay41:active { transform: translateY(0); }
.recap-replay41[hidden] { display: none; }
.recap-replay41 span[aria-hidden] { font-size: 14px; }
#recap.recap41 .recap-stats {
    margin: 0 0 28px;
    gap: 16px;
}
#recap.recap41 .recap-stats .panel {
    position: relative;
    overflow: hidden;
    padding: 22px 22px 24px;
}
#recap.recap41 .recap-stats .panel h2 {
    margin-top: 10px;
    font-size: 36px;
}
#recap.recap41 .recap-stats .panel::before {
    position: absolute;
    right: 14px;
    top: 10px;
    font-size: 28px;
    line-height: 1;
    opacity: .16;
    pointer-events: none;
}
#recap.recap41 .recap-stats .panel[data-kind="entries"]::before { content: "✎"; }
#recap.recap41 .recap-stats .panel[data-kind="words"]::before { content: "❝"; }
#recap.recap41 .recap-stats .panel[data-kind="tasks"]::before { content: "✓"; }
#recap.recap41 .recap-stats .panel h2 {
    position: relative;
    z-index: 1;
}
#recap.recap41 #recentPanel {
    padding: 26px 28px 28px;
}
#recap.recap41 #recentPanel h2 {
    margin-bottom: 16px;
}
#recap41Recent {
    display: grid;
    gap: 12px;
    margin-top: 14px;
}
.recap41-entry {
    display: grid;
    grid-template-columns: 74px minmax(0, 1fr);
    gap: 2px 14px;
    padding: 14px 16px;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--surface-2);
    cursor: pointer;
    transition: border-color .18s, transform .18s, box-shadow .18s;
}
.recap41-entry:hover {
    border-color: var(--accent);
    transform: translateY(-2px);
    box-shadow: 0 14px 26px -22px var(--accent);
}
.recap41-entry time {
    grid-row: 1 / span 2;
    color: var(--muted);
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: .6px;
    text-transform: uppercase;
    padding-top: 3px;
}
.recap41-entry h3 {
    margin: 0;
    font-family: var(--serif);
    font-size: 15px;
    font-weight: 600;
    color: var(--ink);
}
.recap41-entry p {
    margin: 0;
    color: var(--muted);
    font-size: 12.5px;
    line-height: 1.65;
}
.recap41-empty {
    padding: 26px 16px;
    border: 1px dashed var(--line);
    border-radius: 16px;
    text-align: center;
    color: var(--muted);
    font-size: 12.5px;
    line-height: 1.7;
}

/* animasi halaman rekap - sinkron dengan penerbangan teman elips */
#recap.recap41.recapArrive41 .page-heading { animation: recapRiseHead41 4s cubic-bezier(.4,.08,.3,1) both; }
#recap.recap41.recapArrive41 .weekly-summary { animation: recapRiseSummary41 4s cubic-bezier(.4,.08,.3,1) both; }
#recap.recap41.recapArrive41 .recap-stats { animation: recapRiseStats41 4s cubic-bezier(.4,.08,.3,1) both; }
#recap.recap41.recapArrive41 #recentPanel { animation: recapRiseRecent41 4s cubic-bezier(.4,.08,.3,1) both; }

@keyframes recapRiseHead41 {
    0% { opacity: 0; transform: translateY(-24px) scale(.96); }
    8% { opacity: .5; transform: translateY(-10px) scale(.98); }
    15% { opacity: 1; transform: translateY(-2px) scale(1.01); }
    22% { opacity: 1; transform: translateY(0) scale(1); }
    100% { opacity: 1; transform: none; }
}

@keyframes recapRiseSummary41 {
    0% { opacity: 0; transform: translateX(30px) scale(.94); }
    8% { opacity: 0; transform: translateX(22px) scale(.95); }
    15% { opacity: .2; transform: translateX(10px) scale(.97); }
    22% { opacity: .5; transform: translateX(0) scale(.99); }
    30% { opacity: 1; transform: translateX(-4px) scale(1.01); }
    38% { opacity: 1; transform: none; }
    100% { opacity: 1; transform: none; }
}

@keyframes recapRiseStats41 {
    0% { opacity: 0; transform: translateY(28px) scale(.92); }
    15% { opacity: 0; transform: translateY(22px) scale(.93); }
    22% { opacity: .15; transform: translateY(12px) scale(.95); }
    30% { opacity: .45; transform: translateY(4px) scale(.98); }
    38% { opacity: .8; transform: translateY(-2px) scale(1); }
    50% { opacity: 1; transform: translateY(-6px) scale(1.02); }
    100% { opacity: 1; transform: none; }
}

@keyframes recapRiseRecent41 {
    0% { opacity: 0; transform: translateY(40px) scale(.9); }
    22% { opacity: 0; transform: translateY(32px) scale(.91); }
    30% { opacity: .1; transform: translateY(20px) scale(.93); }
    38% { opacity: .3; transform: translateY(10px) scale(.96); }
    50% { opacity: .7; transform: translateY(0) scale(1); }
    62% { opacity: 1; transform: translateY(-6px) scale(1.02); }
    100% { opacity: 1; transform: none; }
}

/* maskot terbang */
#companion.recap-flying41 {
    z-index: 355;
    pointer-events: none;
    filter: drop-shadow(0 16px 30px rgba(44, 22, 74, .38)) drop-shadow(0 0 20px var(--cb-glow, rgba(150, 120, 220, .6)));
    animation: recapSpinFly41 1.2s linear infinite;
}
@keyframes recapSpinFly41 {
    0% { transform: rotate(0deg) scale(1.08); }
    50% { transform: rotate(180deg) scale(1.15); }
    100% { transform: rotate(360deg) scale(1.08); }
}
#companion.recap-charge41 {
    filter: drop-shadow(0 20px 36px rgba(44, 22, 74, .4)) drop-shadow(0 0 32px rgba(255, 196, 120, .8));
    animation: recapSpinCharge41 .5s linear infinite;
}
@keyframes recapSpinCharge41 {
    0% { transform: rotate(0deg) scale(1.2); }
    100% { transform: rotate(360deg) scale(1.25); }
}
#companion.recap-charge41 {
    filter: drop-shadow(0 20px 36px rgba(44, 22, 74, .4)) drop-shadow(0 0 26px rgba(255, 196, 120, .65));
}
#companion.recap-charge41 .cb-blob {
    animation: cbCharge41 .42s ease-in-out infinite;
}
@keyframes cbCharge41 {
    0%, 100% { transform: rotate(-2.5deg) scale(1.02); }
    50% { transform: rotate(2.5deg) scale(1.07); }
}
#companion.recap-charge41 .cb-eye {
    top: 33%;
    height: 21%;
    animation: none;
}
#companion.recap-charge41 .cb-eye::after {
    width: 42%;
    height: 42%;
}
#companion.recap-charge41 .cb-cheek {
    opacity: 1;
}
#companion.recap-charge41 .cb-mouth {
    top: 57%;
    width: 27%;
    height: 22%;
    border: 0;
    border-radius: 50% 50% 46% 46% / 38% 38% 62% 62%;
    background: #2a2140;
    overflow: hidden;
}
#companion.recap-charge41 .cb-mouth::after {
    content: "";
    position: absolute;
    left: 50%;
    bottom: 9%;
    width: 58%;
    height: 40%;
    transform: translateX(-50%);
    border-radius: 50%;
    background: #ff8fa8;
    opacity: .95;
}
#recapTrailLayer41 {
    position: fixed;
    inset: 0;
    z-index: 354;
    overflow: hidden;
    pointer-events: none;
}
.recap-trail41 {
    position: absolute;
    border-radius: 50%;
    opacity: .9;
    animation: recapTrailFade41 .85s ease-out forwards;
    pointer-events: none;
}
.recap-trail41.glow41 {
    filter: blur(7px);
    opacity: .32;
    animation-duration: 1.05s;
}
.recap-trail41.star41 {
    border-radius: 0;
    clip-path: polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%);
    animation-duration: 1s;
}
@keyframes recapTrailFade41 {
    0% { opacity: .92; transform: translate(0, 0) scale(1) rotate(0deg); }
    100% { opacity: 0; transform: translate(var(--dx, 10px), var(--dy, 26px)) scale(.22) rotate(140deg); }
}

/* ledakan BOOM */
#recapBoom41 {
    position: fixed;
    inset: 0;
    z-index: 345;
    overflow: hidden;
    pointer-events: none;
}
#recapBoom41 .boom-dim41 {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at var(--bx, 50%) var(--by, 30%), rgba(255,255,255,.32), rgba(24,16,40,.14) 70%);
    opacity: 0;
    animation: boomDim41 .9s ease-out forwards;
}
#recapBoom41 .boom-flash41 {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at var(--bx, 50%) var(--by, 30%), rgba(255,255,255,.95) 0%, rgba(255,255,255,0) 46%);
    opacity: 0;
    animation: boomFlash41 .6s ease-out .02s forwards;
}
.boom-ring41 {
    position: absolute;
    left: var(--bx, 50%);
    top: var(--by, 30%);
    width: 90px;
    height: 90px;
    margin: -45px 0 0 -45px;
    border-radius: 50%;
    border: 2px solid color-mix(in srgb, var(--accent) 65%, white);
    opacity: 0;
    animation: boomRing41 1.05s cubic-bezier(.12,.62,.3,1) var(--delay, 0s) forwards;
}
@keyframes boomRing41 {
    0% { opacity: .9; transform: scale(.22); }
    68% { opacity: .32; }
    100% { opacity: 0; transform: scale(4.2); }
}
#recapBoom41 .boom-halo41 {
    position: absolute;
    left: var(--bx, 50%);
    top: var(--by, 30%);
    width: 220px;
    height: 220px;
    margin: -110px 0 0 -110px;
    border-radius: 50%;
    background: radial-gradient(circle, color-mix(in srgb, var(--accent) 55%, transparent) 0%, rgba(255, 190, 120, .25) 46%, rgba(255, 255, 255, 0) 72%);
    filter: blur(6px);
    opacity: 0;
    animation: boomHalo41 .9s ease-out forwards;
}
@keyframes boomHalo41 {
    0% { opacity: 0; transform: scale(.3); }
    22% { opacity: .85; }
    100% { opacity: 0; transform: scale(2.3); }
}
#recapBoom41 .boom-burst41 {
    position: absolute;
    left: var(--bx, 50%);
    top: var(--by, 30%);
    width: 160px;
    height: 160px;
    margin: -80px 0 0 -80px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 255, 255, .98) 0%, #ffd88a 22%, #f6a35c 46%, rgba(232, 109, 143, .6) 62%, rgba(232, 109, 143, 0) 76%);
    opacity: 0;
    animation: boomBurst41 .5s cubic-bezier(.1,.7,.3,1) forwards;
}
@keyframes boomBurst41 {
    0% { opacity: 0; transform: scale(.15); }
    18% { opacity: 1; transform: scale(.85); }
    100% { opacity: 0; transform: scale(2.1); }
}
#recapBoom41 .boom-core41 {
    position: absolute;
    left: var(--bx, 50%);
    top: var(--by, 30%);
    width: 70px;
    height: 70px;
    margin: -35px 0 0 -35px;
    border-radius: 50%;
    background: radial-gradient(circle, #fff 0%, #fff3c4 55%, rgba(255, 243, 196, 0) 75%);
    opacity: 0;
    animation: boomCore41 .34s ease-out forwards;
}
@keyframes boomCore41 {
    0% { opacity: 1; transform: scale(.2); }
    100% { opacity: 0; transform: scale(1.6); }
}
#recapBoom41 .boom-ray41 {
    position: absolute;
    left: var(--bx, 50%);
    top: var(--by, 30%);
    width: 3px;
    height: var(--len, 90px);
    margin-left: -1.5px;
    border-radius: 3px;
    background: linear-gradient(180deg, rgba(255, 255, 255, .95), rgba(255, 214, 130, .7) 40%, rgba(255, 255, 255, 0));
    transform-origin: 50% 0;
    opacity: 0;
    animation: boomRay41 .6s ease-out forwards;
}
@keyframes boomRay41 {
    0% { opacity: 0; transform: rotate(var(--a)) scaleY(.15); }
    16% { opacity: .95; }
    100% { opacity: 0; transform: rotate(var(--a)) scaleY(1.8); }
}
#recapBoom41 .boom-debris41 {
    position: absolute;
    left: var(--bx, 50%);
    top: var(--by, 30%);
    width: 9px;
    height: 9px;
    margin: -4.5px 0 0 -4.5px;
    border-radius: 2px;
    background: var(--bg, var(--accent));
    box-shadow: 0 0 10px color-mix(in srgb, var(--bg, var(--accent)) 70%, transparent);
    opacity: 0;
    animation: boomDebris41 .95s cubic-bezier(.15,.75,.3,1) forwards;
}
@keyframes boomDebris41 {
    0% { opacity: 1; transform: rotate(var(--a)) translateY(14px) rotate(0deg) scale(1); }
    100% { opacity: 0; transform: rotate(var(--a)) translateY(var(--d, 160px)) rotate(var(--r, 200deg)) scale(.35); }
}
#recapBoom41 .boom-smoke41 {
    position: absolute;
    left: var(--bx, 50%);
    top: var(--by, 30%);
    width: 28px;
    height: 28px;
    margin: -14px 0 0 -14px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(92, 78, 120, .45) 0%, rgba(92, 78, 120, 0) 70%);
    filter: blur(4px);
    opacity: 0;
    animation: boomSmoke41 1.15s ease-out forwards;
}
@keyframes boomSmoke41 {
    0% { opacity: 0; transform: rotate(var(--a)) translateY(12px) scale(.5); }
    28% { opacity: .7; }
    100% { opacity: 0; transform: rotate(var(--a)) translateY(var(--d, 90px)) scale(2); }
}
@keyframes boomFlash41 {
    0% { opacity: 0; }
    16% { opacity: .9; }
    100% { opacity: 0; }
}
@keyframes boomDim41 {
    0% { opacity: 0; }
    28% { opacity: 1; }
    100% { opacity: 0; }
}
.boom-word41 {
    position: absolute;
    left: var(--bx, 50%);
    top: calc(var(--by, 30%) - 118px);
    transform: translateX(-50%) scale(.5) rotate(-10deg);
    font-family: var(--serif);
    font-size: clamp(46px, 6.4vw, 78px);
    font-weight: 700;
    letter-spacing: .01em;
    color: var(--accent);
    opacity: 0;
    text-shadow: 0 4px 0 rgba(255, 255, 255, .8), 0 14px 36px rgba(74, 47, 109, .4);
    animation: boomWord41 1.2s cubic-bezier(.2,1.15,.3,1) .05s forwards;
}
@keyframes boomWord41 {
    0% { opacity: 0; transform: translateX(-50%) scale(.4) rotate(-12deg); }
    22% { opacity: 1; transform: translateX(-50%) scale(1.12) rotate(-5deg); }
    58% { opacity: 1; transform: translateX(-50%) scale(1) rotate(-4deg); }
    100% { opacity: 0; transform: translateX(-50%) translateY(-30px) scale(1.04) rotate(-2deg); }
}
.boom-spark41 {
    position: absolute;
    left: var(--bx, 50%);
    top: var(--by, 30%);
    width: var(--s, 7px);
    height: var(--s, 7px);
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 12px var(--accent);
    opacity: 0;
    animation: boomSpark41 .95s cubic-bezier(.15,.8,.3,1) var(--delay, 0s) forwards;
}
@keyframes boomSpark41 {
    0% { opacity: 1; transform: rotate(var(--a)) translateY(12px) scale(1); }
    100% { opacity: 0; transform: rotate(var(--a)) translateY(var(--d, 150px)) scale(.2); }
}
.recap-shake41 { animation: recapShake41 .5s cubic-bezier(.36,.07,.19,.97) both; }
@keyframes recapShake41 {
    10%, 90% { transform: translate3d(-2px, 0, 0); }
    20%, 80% { transform: translate3d(4px, 0, 0); }
    30%, 50%, 70% { transform: translate3d(-6px, 0, 0); }
    40%, 60% { transform: translate3d(6px, 0, 0); }
}

/* panel cerita rekap */
body.recap-lock41 { overflow: hidden; }
#recapStory41 {
    position: fixed;
    inset: 0;
    z-index: 350;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding: clamp(12px, 2.6vw, 28px);
    background: linear-gradient(180deg, rgba(24,16,40,.18), rgba(24,16,40,.52));
    backdrop-filter: blur(7px);
    opacity: 0;
    pointer-events: none;
    transition: opacity .32s ease;
}
#recapStory41.show41 { opacity: 1; pointer-events: auto; }
.recap-story-card41 {
    position: relative;
    display: flex;
    flex-direction: column;
    width: min(600px, 100%);
    max-height: min(74vh, 680px);
    overflow: hidden;
    padding: 28px 32px 24px;
    border: 1px solid var(--line);
    border-radius: 26px;
    background: var(--surface);
    box-shadow: 0 44px 90px -34px rgba(30, 18, 50, .6);
    transform: translateY(46px) scale(.97);
    transition: transform .48s cubic-bezier(.16,1.2,.3,1);
}
#recapStory41.show41 .recap-story-card41 { transform: none; }
.recap-story-body41 {
    display: flex;
    flex-direction: column;
    min-height: 0;
}
.recap-story-scroll41 {
    min-height: 0;
    overflow-y: auto;
    padding-right: 6px;
    margin-right: -6px;
}
.recap-story-scroll41.fade41 {
    -webkit-mask-image: linear-gradient(180deg, #000 calc(100% - 34px), transparent);
    mask-image: linear-gradient(180deg, #000 calc(100% - 34px), transparent);
}
.recap-story-head41 {
    display: flex;
    align-items: center;
    gap: 16px;
    padding-right: 42px;
}
.recap-story-avatar41 {
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    width: 58px;
    height: 58px;
    border: 1px solid var(--line);
    border-radius: 50%;
    background: radial-gradient(120% 120% at 30% 20%, #fff, var(--accent-soft));
    box-shadow: inset 0 0 0 4px rgba(255, 255, 255, .5);
    animation: rsFloat41 3s ease-in-out infinite;
}
@keyframes rsFloat41 {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-4px); }
}
.rs-blob41 {
    position: relative;
    width: 34px;
    height: 30px;
    border-radius: 52% 48% 55% 45% / 58% 52% 48% 42%;
    background: linear-gradient(150deg, #fff 0%, var(--cb-main, var(--accent)) 42%, var(--cb-deep, #4a2f6d) 100%);
    box-shadow: inset -3px -4px 6px rgba(20, 10, 40, .2);
}
.rs-blob41 i {
    position: absolute;
    top: 34%;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #241733;
}
.rs-blob41 i:first-child { left: 22%; }
.rs-blob41 i:last-child { right: 22%; }
.recap-story-kicker41 {
    color: var(--accent);
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 1.6px;
    text-transform: uppercase;
}
.recap-story-head41 h2 {
    margin: 3px 0 2px;
    font-family: var(--serif);
    font-size: 24px;
    font-weight: 600;
}
.recap-story-range41 {
    margin: 0;
    color: var(--muted);
    font-size: 11.5px;
}
.recap-story-stats41 {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin: 18px 0 16px;
}
.recap-story-stat41 {
    padding: 12px 14px;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--surface-2);
}
.recap-story-stat41 strong {
    display: block;
    font-family: var(--serif);
    font-size: 24px;
    line-height: 1.1;
    color: var(--accent);
}
.recap-story-stat41 span {
    color: var(--muted);
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 1.2px;
    text-transform: uppercase;
}
.recap-story-lines41 {
    display: grid;
    gap: 10px;
}
.recap-story-line41 {
    display: flex;
    gap: 10px;
    margin: 0;
    color: var(--ink);
    font-size: 13px;
    line-height: 1.62;
}
.recap-story-line41 i {
    flex: 0 0 auto;
    margin-top: 2px;
    color: var(--accent);
    font-style: normal;
    font-size: 11px;
}
.recap-story-actions41 {
    flex: 0 0 auto;
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 18px;
    padding-top: 14px;
    border-top: 1px dashed var(--line);
}
.recap-story-close41 {
    position: absolute;
    top: 16px;
    right: 16px;
    width: 34px;
    height: 34px;
    border: 1px solid var(--line);
    border-radius: 50%;
    background: var(--surface-2);
    color: var(--muted);
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
}
.recap-story-close41:hover { color: var(--ink); border-color: var(--accent); }
.recap-story-close41:focus { outline: none; }
.recap-story-close41:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
}

@media (max-width: 680px) {
    #recap.recap41 .weekly-summary { padding: 22px 20px 24px; margin-bottom: 22px; }
    #recap.recap41 .page-heading { padding-bottom: 24px; }
    .recap41-meta { grid-template-columns: 1fr; gap: 20px; }
    #recap.recap41 .recap-stats { margin-bottom: 22px; gap: 12px; }
    #recap.recap41 #recentPanel { padding: 22px 20px 24px; }
    .recap41-entry { grid-template-columns: 1fr; }
    .recap41-entry time { grid-row: auto; }
    .recap-story-card41 { padding: 24px 20px 20px; max-height: 74vh; }
    .recap-story-head41 { gap: 12px; padding-right: 38px; }
    .recap-story-avatar41 { width: 48px; height: 48px; }
    .rs-blob41 { width: 28px; height: 25px; }
    .recap-story-head41 h2 { font-size: 20px; }
    .recap-story-stats41 { gap: 8px; margin: 16px 0 14px; }
    .recap-story-stat41 { padding: 10px 10px 11px; }
    .recap-story-stat41 strong { font-size: 20px; }
    .recap-story-actions41 .primary-button { width: 100%; }
}
`;
        document.head.appendChild(style);
    }
}

function syncRecapLabels41() {
    const section = $("recap");
    if (!section) return;

    const labels = [
        pick4("Cerita", "Stories", "Historias", "物語"),
        pick4("Kata", "Words", "Palabras", "言葉"),
        pick4("Rencana selesai", "Tasks done", "Tareas hechas", "達成した予定")
    ];

    section.querySelectorAll(".recap-stats .panel span").forEach((span, index) => {
        if (labels[index]) span.textContent = labels[index];
    });

    const recentTitle = $("recentTitle41");
    if (recentTitle) {
        recentTitle.textContent = pick4(
            "Cerita terbaru minggu ini",
            "Your recent reflections",
            "Tus reflexiones recientes",
            "今週の新しい物語"
        );
    }
}

function renderRecapEnhance41() {
    const section = $("recap");
    if (!section) return;

    ensureRecap41();
    syncRecapLabels41();
    ensureRecapReplay41();

    const data = recapWeek41();
    const meta = $("recap41Meta41");

    if (meta) {
        const moodEntries = Object.keys(data.moodCounts)
            .sort((a, b) => data.moodCounts[b] - data.moodCounts[a])
            .slice(0, 3);

        const chips = moodEntries.length
            ? moodEntries.map(name => '<span class="recap41-chip" data-mood="' + escapeHTML(String(name).toLowerCase()) + '"><i></i>' + escapeHTML(moodLabel(name)) + " · " + data.moodCounts[name] + "</span>").join("")
            : '<span class="recap41-nomood">' + pick4("Belum ada mood tercatat minggu ini.", "No mood logged this week yet.", "Aún no hay estado de ánimo esta semana.", "今週はまだ気分が記録されていないよ。") + "</span>";

        const todayKey = dateKey(new Date());
        const days = data.days.map(day => {
            const classes = ["recap41-day"];
            if (day.count) classes.push("on");
            if (day.key === todayKey) classes.push("today");
            return '<span class="' + classes.join(" ") + '" title="' + escapeHTML(formatDate(day.key)) + " · " + day.count + " " + pick4("cerita", "stories", "historias", "物語") + '">'
                + escapeHTML(day.label) + "<i></i></span>";
        }).join("");

        const allDiaries = getData("diaries");
        const nowMs = Date.now();
        const weekMs = 7 * 86400000;

        const prevDiaries = allDiaries.filter(item => {
            const time = new Date(item.createdAt || item.date).getTime();
            return !Number.isNaN(time) && time >= nowMs - 2 * weekMs && time < nowMs - weekMs;
        });

        const countWords = list => list.reduce((total, item) => {
            const words = plainText41(item.content || "").split(/\s+/).filter(Boolean).length;
            return total + words;
        }, 0);

        const diff = data.diaries.length - prevDiaries.length;
        const trendText = diff === 0
            ? pick4("Jumlah cerita sama dengan minggu lalu", "Same number of stories as last week", "Misma cantidad de historias que la semana pasada", "先週と同じ数の物語だよ")
            : diff > 0
                ? pick4("+" + diff + " cerita dari minggu lalu", "+" + diff + " stories from last week", "+" + diff + " historias que la semana pasada", "先週より " + diff + " 話多いよ")
                : pick4(diff + " cerita dari minggu lalu", diff + " stories from last week", diff + " historias que la semana pasada", "先週より " + (-diff) + " 話少ないよ");

        const prevText = pick4(
            "Minggu lalu: " + prevDiaries.length + " cerita · " + countWords(prevDiaries) + " kata",
            "Last week: " + prevDiaries.length + " stories · " + countWords(prevDiaries) + " words",
            "Semana pasada: " + prevDiaries.length + " historias · " + countWords(prevDiaries) + " palabras",
            "先週：" + prevDiaries.length + " 話・" + countWords(prevDiaries) + " 語"
        );

        let streak = 0;
        try {
            const written = new Set(allDiaries.map(item => dateKey(new Date(item.createdAt || item.date))));
            const cursor = new Date();
            cursor.setHours(0, 0, 0, 0);
            if (!written.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
            while (written.has(dateKey(cursor)) && streak < 999) {
                streak++;
                cursor.setDate(cursor.getDate() - 1);
            }
        } catch (error) {}

        const streakText = streak >= 2
            ? pick4("🔥 " + streak + " hari berturut-turut menulis", "🔥 " + streak + " days writing in a row", "🔥 " + streak + " días seguidos escribiendo", "🔥 " + streak + " 日連続で書いてるよ")
            : "";

        const maxCount = Math.max(1, ...data.days.map(day => day.count));
        const bars = '<div class="recap41-bars41" aria-hidden="true">' + data.days.map(day => {
            const height = day.count ? Math.max(14, Math.round((day.count / maxCount) * 100)) : 5;
            return '<span class="recap41-bar41' + (day.count ? " on" : "") + '" title="' + escapeHTML(formatDate(day.key)) + " · " + day.count + '">'
                + '<b style="height:' + height + '%"></b><span>' + escapeHTML(day.label) + "</span></span>";
        }).join("") + "</div>";

        meta.innerHTML = '<div class="recap41-block"><span class="recap41-label">'
            + pick4("Suasana hati", "Mood", "Ánimo", "気分") + '</span><div class="recap41-moodrow">' + chips + "</div></div>"
            + '<div class="recap41-block"><span class="recap41-label">'
            + pick4("Hari menulis", "Days written", "Días escritos", "書いた日") + '</span><div class="recap41-days">' + days + "</div></div>"
            + '<div class="recap41-block recap41-block-wide"><span class="recap41-label">'
            + pick4("Cerita per hari", "Stories per day", "Historias por día", "1日の物語") + "</span>" + bars + "</div>"
            + '<div class="recap41-block recap41-block-wide"><div class="recap41-compare41"><strong>' + escapeHTML(trendText) + "</strong><span>"
            + escapeHTML(prevText) + (streakText ? " · " + escapeHTML(streakText) : "") + "</span></div></div>";
    }

    const box = $("recapContent");
    if (!box) return;

    if (!data.diaries.length) {
        box.innerHTML = '<div class="recap41-empty">' + pick4(
            "Belum ada cerita minggu ini. Mulai satu hari ini, pelan-pelan saja. Aku menunggu di sana 🌷",
            "No stories this week yet. Start one today, gently. I'll be waiting there 🌷",
            "Aún no hay historias esta semana. Empieza una hoy, con calma. Te espero allí 🌷",
            "今週はまだ物語がないね。今日、ゆっくり一つ始めてみて。待ってるよ🌷"
        ) + "</div>";
        return;
    }

    box.innerHTML = data.diaries.slice(0, 6).map(item => {
        const text = plainText41(item.content || "");
        const mood = analyzeSentiment((item.title || "") + " " + text);
        const excerpt = text.length > 130 ? text.slice(0, 130).trim() + "…" : text;
        return '<article class="recap41-entry" data-mood="' + mood + '">'
            + "<time>" + escapeHTML(formatDate(item.createdAt || item.date)) + "</time>"
            + "<h3>" + escapeHTML(item.title || pick4("Tanpa judul", "Untitled", "Sin título", "無題")) + "</h3>"
            + "<p>" + escapeHTML(excerpt || pick4("Tulisan tanpa teks.", "An entry without text.", "Una entrada sin texto.", "本文のない記録。")) + "</p>"
            + "</article>";
    }).join("");

    box.querySelectorAll(".recap41-entry").forEach(card => {
        card.addEventListener("click", () => navigate("diary"));
    });
}

const baseRenderRecap41 = renderRecap;
renderRecap = function () {
    baseRenderRecap41();
    try {
        renderRecapEnhance41();
    } catch (error) {}
};

/* ---------- REKAP MINGGUAN: ANIMASI HALAMAN & CERITA HARI MINGGU ---------- */

let recapArriveTimer41 = 0;
let recapShowBusy41 = false;
let recapFlight41 = null;
let recapAudioCtx41 = null;

function isSunday41() {
    return new Date().getDay() === 0;
}

function replayRecapArrival41(delay) {
    const section = $("recap");
    if (!section) return;
    section.classList.remove("recapArrive41");
    void section.offsetWidth;
    const start = () => {
        if (!section.classList.contains("active-page")) return;
        section.classList.add("recapArrive41");
    };
    if (delay > 0) {
        clearTimeout(recapArriveTimer41);
        recapArriveTimer41 = setTimeout(start, delay);
    } else {
        start();
    }
}

function ensureRecapOverlayBlur41(x, y) {
    let overlay = $("recapOverlayBlur41");
    if (!overlay) {
        overlay = document.createElement("div");
        overlay.id = "recapOverlayBlur41";
        overlay.setAttribute("aria-hidden", "true");
        document.body.appendChild(overlay);
    }
    overlay.style.setProperty("--bx", Math.round(x) + "px");
    overlay.style.setProperty("--by", Math.round(y) + "px");
    return overlay;
}

function triggerRecapOrbitSparks41(x, y) {
    const layer = ensureRecapTrailLayer41();
    const colors = ["#ffd88a", "#ffffff", "#f6a35c", "var(--accent)", "#e86d8f"];
    for (let index = 0; index < 16; index++) {
        const spark = document.createElement("span");
        spark.className = "recap-orbit-spark41";
        const angle = (360 / 16) * index + (Math.random() * 16 - 8);
        const rad = (angle * Math.PI) / 180;
        const dist = 60 + Math.random() * 120;
        spark.style.left = x + "px";
        spark.style.top = y + "px";
        spark.style.background = colors[index % colors.length];
        spark.style.setProperty("--ox", Math.round(Math.cos(rad) * (dist * 0.5)) + "px");
        spark.style.setProperty("--oy", Math.round(Math.sin(rad) * (dist * 0.5)) + "px");
        spark.style.setProperty("--dx", Math.round(Math.cos(rad) * dist) + "px");
        spark.style.setProperty("--dy", Math.round(Math.sin(rad) * dist) + "px");
        layer.appendChild(spark);
        setTimeout(() => spark.remove(), 900);
    }
}
function boomAt41(x, y) {
    const old = $("recapBoom41");
    if (old) old.remove();

    const layer = document.createElement("div");
    layer.id = "recapBoom41";
    layer.setAttribute("aria-hidden", "true");
    layer.style.setProperty("--bx", Math.round(x) + "px");
    layer.style.setProperty("--by", Math.round(y) + "px");

    let html = '<span class="boom-dim41"></span><span class="boom-flash41"></span>'
        + '<span class="boom-halo41"></span><span class="boom-burst41"></span><span class="boom-core41"></span>'
        + '<span class="boom-ring41" style="--delay:0s"></span>'
        + '<span class="boom-ring41" style="--delay:.08s"></span>'
        + '<span class="boom-ring41" style="--delay:.17s"></span>'
        + '<span class="boom-ring41" style="--delay:.28s"></span>'
        + '<span class="boom-word41">BOOM!</span>';

    for (let index = 0; index < 12; index++) {
        const angle = 30 * index + (Math.random() * 8 - 4);
        html += '<span class="boom-ray41" style="--a:' + angle.toFixed(1) + "deg;--len:" + Math.round(70 + Math.random() * 70) + 'px"></span>';
    }

    for (let index = 0; index < 24; index++) {
        const angle = (360 / 24) * index + (Math.random() * 14 - 7);
        const distance = 90 + Math.random() * 150;
        const size = 4 + Math.random() * 8;
        html += '<span class="boom-spark41" style="--a:' + angle.toFixed(1) + "deg;--d:" + Math.round(distance) + 'px;--s:' + size.toFixed(1) + "px;--delay:" + (Math.random() * 0.06).toFixed(2) + 's"></span>';
    }

    const debrisColors = ["var(--accent)", "#f6c453", "#e86d8f", "#9a7bd6"];
    for (let index = 0; index < 12; index++) {
        const angle = 30 * index + (Math.random() * 20 - 10);
        const distance = 130 + Math.random() * 110;
        html += '<span class="boom-debris41" style="--a:' + angle.toFixed(1) + "deg;--d:" + Math.round(distance) + "px;--r:" + Math.round(Math.random() * 540 - 270) + "deg;--bg:" + debrisColors[index % debrisColors.length] + '"></span>';
    }

    for (let index = 0; index < 6; index++) {
        const angle = Math.random() * 360;
        const distance = 30 + Math.random() * 90;
        html += '<span class="boom-smoke41" style="--a:' + angle.toFixed(1) + "deg;--d:" + Math.round(distance) + 'px"></span>';
    }

    layer.innerHTML = html;
    document.body.appendChild(layer);
    setTimeout(() => {
        if (layer.parentNode) layer.remove();
    }, 2200);
}

function playBoomSound41() {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        recapAudioCtx41 = recapAudioCtx41 || new Ctx();
        const ctx = recapAudioCtx41;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});

        const now = ctx.currentTime;

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(46, now + 0.55);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.86);

        const length = Math.floor(ctx.sampleRate * 0.35);
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let index = 0; index < length; index++) {
            data[index] = (Math.random() * 2 - 1) * Math.pow(1 - index / length, 3);
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = 1200;
        const noiseGain = ctx.createGain();
        noiseGain.gain.value = 0.07;
        source.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(ctx.destination);
        source.start(now + 0.02);
    } catch (error) {}
}

let recapTrailTimer41 = 0;

function ensureRecapTrailLayer41() {
    let layer = $("recapTrailLayer41");
    if (!layer) {
        layer = document.createElement("div");
        layer.id = "recapTrailLayer41";
        layer.setAttribute("aria-hidden", "true");
        document.body.appendChild(layer);
    }
    return layer;
}

function startRecapTrail41() {
    stopRecapTrail41();

    const companionEl = $("companion");
    if (!companionEl) return;

    const layer = ensureRecapTrailLayer41();
    const colors = [];
    try {
        const styles = getComputedStyle(companionEl);
        ["--cb-main", "--cb-deep", "--cb-glow"].forEach(name => {
            const value = String(styles.getPropertyValue(name) || "").trim();
            if (value) colors.push(value);
        });
    } catch (error) {}
    if (!colors.length) colors.push("#9a7bd6");

    let tick = 0;
    recapTrailTimer41 = setInterval(() => {
        const el = $("companion");
        if (!el || !el.classList.contains("recap-flying41")) {
            stopRecapTrail41();
            return;
        }

        const rect = el.getBoundingClientRect();
        if (!rect.width) return;
        tick++;

        for (let index = 0; index < 2; index++) {
            const star = tick % 6 === 0 && index === 0;
            const spark = document.createElement("span");
            spark.className = "recap-trail41" + (star ? " star41" : "");
            const size = star ? 9 + Math.random() * 6 : 4 + Math.random() * 6;
            spark.style.left = (rect.left + rect.width * (0.18 + Math.random() * 0.64)) + "px";
            spark.style.top = (rect.top + rect.height * (0.18 + Math.random() * 0.64)) + "px";
            spark.style.width = size + "px";
            spark.style.height = size + "px";
            spark.style.background = colors[Math.floor(Math.random() * colors.length)];
            spark.style.setProperty("--dx", Math.round(Math.random() * 36 - 18) + "px");
            spark.style.setProperty("--dy", Math.round(12 + Math.random() * 34) + "px");
            layer.appendChild(spark);
            setTimeout(() => spark.remove(), 1150);
        }

        if (tick % 4 === 0) {
            const glow = document.createElement("span");
            glow.className = "recap-trail41 glow41";
            const size = 20 + Math.random() * 16;
            glow.style.left = (rect.left + rect.width * (0.2 + Math.random() * 0.4)) + "px";
            glow.style.top = (rect.top + rect.height * (0.2 + Math.random() * 0.4)) + "px";
            glow.style.width = size + "px";
            glow.style.height = size + "px";
            glow.style.background = colors[0];
            layer.appendChild(glow);
            setTimeout(() => glow.remove(), 1300);
        }
    }, 55);
}

function stopRecapTrail41() {
    if (recapTrailTimer41) {
        clearInterval(recapTrailTimer41);
        recapTrailTimer41 = 0;
    }
    const layer = $("recapTrailLayer41");
    if (layer) {
        setTimeout(() => {
            if (layer.childElementCount === 0) layer.remove();
        }, 1300);
    }
}

function flyCompanionForRecap41() {
    const el = $("companion");
    if (!el || el.classList.contains("hidden")) return null;
    try {
        if (companionState().type === "off") return null;
    } catch (error) {}

    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const insetX = Math.max(84, Math.round(vw * 0.2));
    const insetY = Math.max(78, Math.round(vh * 0.16));
    const left = insetX - cx;
    const right = vw - insetX - cx;
    const top = insetY - cy;
    const bottom = vh - insetY - cy;
    const centerX = vw / 2;
    const centerY = Math.max(96, Math.round(vh * 0.18));
    const dx = centerX - cx;
    const dy = centerY - cy;

    if (recapFlight41) {
        try { recapFlight41.cancel(); } catch (error) {}
        recapFlight41 = null;
    }

    el.classList.add("recap-flying41");
    el.classList.remove("recap-charge41");
    startRecapTrail41();

    const animation = el.animate([
        { transform: "translate(0px, 0px) rotate(0deg) scale(1)", offset: 0 },
        { transform: "translate(" + left + "px," + top + "px) rotate(200deg) scale(.86)", offset: 0.12 },
        { transform: "translate(" + right + "px," + top + "px) rotate(400deg) scale(.86)", offset: 0.26 },
        { transform: "translate(" + right + "px," + bottom + "px) rotate(600deg) scale(.86)", offset: 0.4 },
        { transform: "translate(" + left + "px," + bottom + "px) rotate(800deg) scale(.86)", offset: 0.54 },
        { transform: "translate(" + (left * 0.45) + "px," + (top * 0.55) + "px) rotate(872deg) scale(.95)", offset: 0.64 },
        { transform: "translate(" + dx + "px," + dy + "px) rotate(900deg) scale(1.28)", offset: 0.74 },
        { transform: "translate(" + dx + "px," + dy + "px) rotate(900deg) scale(1.14)", offset: 0.79 },
        { transform: "translate(" + dx + "px," + dy + "px) rotate(900deg) scale(1.42)", offset: 0.86 },
        { transform: "translate(" + dx + "px," + dy + "px) rotate(900deg) scale(1.3)", offset: 0.92 },
        { transform: "translate(" + dx + "px," + dy + "px) rotate(900deg) scale(1.52)", offset: 1 }
    ], { duration: 4000, easing: "cubic-bezier(.4,.08,.3,1)", fill: "forwards" });
    animation.onfinish = () => {
        if (!el.classList.contains("recap-charge41")) stopRecapTrail41();
    };

    recapFlight41 = animation;
    return { centerX, centerY };
}

function returnCompanionFromRecap41() {
    stopRecapTrail41();

    const main = document.querySelector(".main-content");
    if (main) main.classList.remove("recap-blur-charge41");
    const blurOverlay = $("recapOverlayBlur41");
    if (blurOverlay) blurOverlay.classList.remove("active41");

    const el = $("companion");
    if (!el) return;

    const animation = recapFlight41;
    recapFlight41 = null;

    el.classList.remove("recap-charge41");

    if (!animation) {
        el.classList.remove("recap-flying41");
        return;
    }

    let current = "none";
    try { current = getComputedStyle(el).transform; } catch (error) {}
    try { animation.cancel(); } catch (error) {}

    const back = el.animate([
        { transform: current === "none" ? "translate(0px,0px) scale(1.2)" : current },
        { transform: "none" }
    ], { duration: 520, easing: "cubic-bezier(.3,.8,.3,1)" });

    back.onfinish = () => {
        el.classList.remove("recap-flying41");
    };
}

function abortRecapShow41() {
    recapShowBusy41 = false;
    stopRecapTrail41();
    const main = document.querySelector(".main-content");
    if (main) main.classList.remove("recap-blur-charge41");
    const blurOverlay = $("recapOverlayBlur41");
    if (blurOverlay) blurOverlay.classList.remove("active41");
    if (recapFlight41) {
        returnCompanionFromRecap41();
    } else {
        const el = $("companion");
        if (el) {
            el.classList.remove("recap-flying41");
            el.classList.remove("recap-charge41");
        }
    }
    const boom = $("recapBoom41");
    if (boom) boom.remove();
}

function ensureRecapStory41() {
    let overlay = $("recapStory41");
    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.id = "recapStory41";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.innerHTML = '<div class="recap-story-card41">'
        + '<button type="button" class="recap-story-close41" aria-label="Tutup">×</button>'
        + '<div class="recap-story-body41" id="recapStoryBody41"></div>'
        + "</div>";
    document.body.appendChild(overlay);

    overlay.querySelector(".recap-story-close41").addEventListener("click", closeRecapStory41);
    overlay.addEventListener("click", event => {
        if (event.target === overlay) closeRecapStory41();
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && overlay.classList.contains("show41")) closeRecapStory41();
    });

    return overlay;
}

function closeRecapStory41() {
    const overlay = $("recapStory41");
    if (!overlay || !overlay.classList.contains("show41")) return;

    overlay.classList.remove("show41");
    document.body.classList.remove("recap-lock41");
    returnCompanionFromRecap41();
}

function recapStoryLines41(data) {
    const lines = [];
    const diaries = data.diaries;
    const count = diaries.length;
    const totalWords = diaries.reduce((sum, item) => {
        return sum + plainText41(item.content || "").split(/\s+/).filter(Boolean).length;
    }, 0);

    const allDiaries = getData("diaries");
    const nowMs = Date.now();
    const weekMs = 7 * 86400000;
    const prevCount = allDiaries.filter(item => {
        const time = new Date(item.createdAt || item.date).getTime();
        return !Number.isNaN(time) && time >= nowMs - 2 * weekMs && time < nowMs - weekMs;
    }).length;
    const diff = count - prevCount;

    if (count === 0) {
        lines.push(pick4(
            "Minggu ini belum ada cerita baru. Itu tidak apa-apa — kadang minggu memang butuh ruang bernapas.",
            "No new stories this week. That's okay — some weeks just need room to breathe.",
            "Esta semana no hay historias nuevas. No pasa nada: algunas semanas solo necesitan respirar.",
            "今週は新しい物語がまだないね。それで大丈夫、深呼吸の週もあるよ。"
        ));
    } else {
        const trend = diff > 0
            ? pick4(" Itu " + diff + " cerita lebih banyak dari minggu lalu!", " That's " + diff + " more " + (diff === 1 ? "story" : "stories") + " than last week!", " ¡Son " + diff + " historias más que la semana pasada!", " 先週より " + diff + " 話多いよ！")
            : diff < 0
                ? pick4(" Minggu lalu " + (-diff) + " cerita lebih banyak, dan itu tidak apa-apa — pelan-pelan saja.", " Last week had " + (-diff) + " more, and that's okay — gently does it.", " La semana pasada hubo " + (-diff) + " más, y no pasa nada: paso a paso.", " 先週は " + (-diff) + " 話多かったけど、大丈夫。ゆっくりいこう。")
                : pick4(" Jumlahnya sama seperti minggu lalu — ritme kamu stabil.", " Same as last week — a steady rhythm.", " Igual que la semana pasada: un ritmo estable.", " 先週と同じ数だね。いいリズムだよ。");

        lines.push(pick4(
            "Minggu ini kamu menulis " + count + " cerita dengan total " + totalWords + " kata." + trend,
            "This week you wrote " + count + (count === 1 ? " story" : " stories") + " — " + totalWords + " words in total." + trend,
            "Esta semana escribiste " + count + " " + (count === 1 ? "historia" : "historias") + " y " + totalWords + " palabras." + trend,
            "今週は " + count + " 話、合計 " + totalWords + " 語書いたよ。" + trend
        ));
    }

    const moodEntries = Object.keys(data.moodCounts).sort((a, b) => data.moodCounts[b] - data.moodCounts[a]);
    if (moodEntries.length) {
        const top = moodEntries.slice(0, 2)
            .map(name => escapeHTML(moodLabel(name)) + " (" + data.moodCounts[name] + "×)")
            .join(", ");
        const heavy = ["sad", "tired", "anxious", "angry"].indexOf(String(moodEntries[0]).toLowerCase()) >= 0;
        lines.push(pick4(
            "Mood yang paling sering muncul: " + top + "." + (heavy ? " Kalau minggu ini terasa berat, aku menemani dari sini." : " Minggumu terasa cukup berwarna."),
            "Your most frequent moods: " + top + "." + (heavy ? " If this week felt heavy, I'm right here with you." : " Your week had some colour in it."),
            "Tus estados de ánimo más frecuentes: " + top + "." + (heavy ? " Si esta semana pesó, aquí estoy contigo." : " Tu semana tuvo color."),
            "よく出てきた気分は " + top + "。" + (heavy ? " 今週が少し重かったなら、ここで一緒にいるよ。" : " 今週は色があったね。")
        ));
    } else {
        lines.push(pick4(
            "Aku belum melihat catatan mood minggu ini. Kalau mau, catat satu perasaan hari ini.",
            "No mood logged this week yet. If you like, note one feeling today.",
            "Aún no hay estados de ánimo esta semana. Si quieres, anota uno hoy.",
            "今週の気分はまだ記録がないね。よかったら今日の気持ちを一つ書いてみて。"
        ));
    }

    const writtenDays = data.days.filter(day => day.count).length;
    const best = data.days.reduce((a, b) => (b.count > a.count ? b : a), data.days[0]);
    let streak = 0;
    try {
        const written = new Set(allDiaries.map(item => dateKey(new Date(item.createdAt || item.date))));
        const cursor = new Date();
        cursor.setHours(0, 0, 0, 0);
        if (!written.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
        while (written.has(dateKey(cursor)) && streak < 999) {
            streak++;
            cursor.setDate(cursor.getDate() - 1);
        }
    } catch (error) {}

    if (writtenDays > 0) {
        const bestText = best && best.count > 1
            ? pick4(
                " Hari paling ramai: " + best.day.toLocaleDateString(locale(), { weekday: "long" }) + " (" + best.count + " cerita).",
                " Busiest day: " + best.day.toLocaleDateString(locale(), { weekday: "long" }) + " (" + best.count + " stories).",
                " Día más activo: " + best.day.toLocaleDateString(locale(), { weekday: "long" }) + " (" + best.count + " historias).",
                " 一番にぎやかだったのは" + best.day.toLocaleDateString(locale(), { weekday: "long" }) + "（" + best.count + " 話）。"
            )
            : "";
        const streakText = streak >= 2
            ? pick4(
                " Kamu juga sedang " + streak + " hari berturut-turut menulis.",
                " You're also on a " + streak + "-day writing streak.",
                " Además llevas " + streak + " días seguidos escribiendo.",
                " しかも " + streak + " 日連続で書けてるよ。"
            )
            : "";
        lines.push(pick4(
            "Kamu menulis di " + writtenDays + " dari 7 hari minggu ini." + bestText + streakText,
            "You wrote on " + writtenDays + " of the 7 days this week." + bestText + streakText,
            "Escribiste en " + writtenDays + " de los 7 días de esta semana." + bestText + streakText,
            "今週は7日間のうち " + writtenDays + " 日に書いたよ。" + bestText + streakText
        ));
    } else {
        lines.push(pick4(
            "Belum ada hari menulis minggu ini. Satu paragraf hari ini sudah cukup untuk memulai.",
            "No writing days this week yet. One paragraph today is enough to begin.",
            "Aún no hay días de escritura esta semana. Un párrafo hoy basta para empezar.",
            "今週はまだ書いた日がないね。今日一段落でも始めれば十分だよ。"
        ));
    }

    const weekKeys = new Set(data.days.map(day => day.key));
    const goals = readJournalList41(goalsKey41());
    const doneGoals = goals.filter(goal => goal.done && goal.date && weekKeys.has(goal.date)).length;

    const habits = readJournalList41(habitsKey41());
    let checkins = 0;
    let bestHabit = null;
    let bestHabitCount = 0;
    habits.forEach(habit => {
        const checks = habit.checks || {};
        const total = Object.keys(checks).filter(key => weekKeys.has(key) && checks[key]).length;
        checkins += total;
        if (total > bestHabitCount) {
            bestHabitCount = total;
            bestHabit = habit;
        }
    });

    if (data.tasks.length || doneGoals || checkins) {
        const parts = [];
        if (data.tasks.length) {
            parts.push(pick4(data.tasks.length + " rencana selesai", data.tasks.length + " plans done", data.tasks.length + " planes completados", data.tasks.length + " 個の予定を達成"));
        }
        if (doneGoals) {
            parts.push(pick4(doneGoals + " target tercapai", doneGoals + " goals reached", doneGoals + " metas logradas", doneGoals + " 個の目標を達成"));
        }
        if (checkins) {
            parts.push(pick4(checkins + " centang kebiasaan", checkins + " habit check-ins", checkins + " marcas de hábitos", checkins + " 回の習慣チェック"));
        }
        const habitText = bestHabit && bestHabitCount >= 2
            ? pick4(
                " Kebiasaan paling rajin: " + escapeHTML(bestHabit.title) + ".",
                " Most consistent habit: " + escapeHTML(bestHabit.title) + ".",
                " Hábito más constante: " + escapeHTML(bestHabit.title) + ".",
                " 一番続けられた習慣は「" + escapeHTML(bestHabit.title) + "」。"
            )
            : "";
        lines.push(pick4(
            "Di luar menulis, minggu ini ada " + parts.join(", ") + "." + habitText,
            "Beyond writing, this week had " + parts.join(", ") + "." + habitText,
            "Además de escribir, esta semana hubo " + parts.join(", ") + "." + habitText,
            "書くこと以外では、今週は " + parts.join("、") + "。" + habitText
        ));
    } else {
        lines.push(pick4(
            "Belum ada rencana atau kebiasaan yang dicentang minggu ini. Tidak apa-apa, mulai satu besok.",
            "No plans or habits checked off this week yet. That's fine — start one tomorrow.",
            "Aún no hay planes ni hábitos marcados esta semana. No pasa nada: empieza uno mañana.",
            "今週はまだ予定や習慣のチェックがないね。大丈夫、明日ひとつ始めよう。"
        ));
    }

    let closing = "";
    if (count >= 4 || streak >= 3) {
        closing = pick4(
            "Aku bangga kamu konsisten. Lanjutkan pelan-pelan, jangan sampai kelelahan.",
            "I'm proud of how consistent you've been. Keep going gently — don't burn out.",
            "Estoy orgulloso de tu constancia. Sigue con calma, sin agotarte.",
            "続けられていてすごいな。ゆっくりでいいから、無理しないでね。"
        );
    } else if (count > 0) {
        closing = pick4(
            "Setiap cerita kecilmu berarti. Aku menunggu cerita berikutnya.",
            "Every little story of yours matters. I'll be waiting for the next one.",
            "Cada pequeña historia tuya importa. Esperaré la siguiente.",
            "小さな物語も、ちゃんと意味があるよ。次のお話、待ってるね。"
        );
    } else {
        closing = pick4(
            "Mulai lagi kapan pun kamu siap. Aku tetap di sini menemanimu.",
            "Start again whenever you're ready. I'll stay right here with you.",
            "Empieza otra vez cuando quieras. Yo me quedo aquí contigo.",
            "準備ができたら、また始めよう。ずっとここにいるよ。"
        );
    }

    if (isSunday41()) {
        closing = pick4(
            "Hari ini Minggu, waktu yang pas untuk menutup minggu dengan lembut. ",
            "Today is Sunday, a gentle time to close the week. ",
            "Hoy es domingo, un buen momento para cerrar la semana con calma. ",
            "今日は日曜日。今週をやさしく閉じる日だよ。"
        ) + closing;
    }

    lines.push(closing);

    return lines;
}

function openRecapStory41() {
    const overlay = ensureRecapStory41();
    const body = $("recapStoryBody41");
    if (!body) return;

    const data = recapWeek41();
    const count = data.diaries.length;
    const totalWords = data.diaries.reduce((sum, item) => {
        return sum + plainText41(item.content || "").split(/\s+/).filter(Boolean).length;
    }, 0);
    const range = data.days.length
        ? formatDate(data.days[0].key) + " – " + formatDate(data.days[data.days.length - 1].key)
        : "";

    const stat = (label, value) => '<div class="recap-story-stat41"><strong>' + value + "</strong><span>" + escapeHTML(label) + "</span></div>";
    const lines = recapStoryLines41(data);

    body.innerHTML = '<div class="recap-story-scroll41">'
        + '<div class="recap-story-head41">'
        + '<div class="recap-story-avatar41"><span class="rs-blob41"><i></i><i></i></span></div>'
        + "<div>"
        + '<span class="recap-story-kicker41">' + pick4("ELIPS BICARA", "ELIPS SPEAKS", "ELIPS HABLA", "エリプスが話す") + "</span>"
        + "<h2>" + pick4("Ini rekap mingguanmu", "Here's your weekly recap", "Este es tu resumen semanal", "これが今週のまとめだよ") + "</h2>"
        + '<p class="recap-story-range41">' + escapeHTML(range) + "</p>"
        + "</div></div>"
        + '<div class="recap-story-stats41">'
        + stat(pick4("Cerita", "Stories", "Historias", "物語"), count)
        + stat(pick4("Kata", "Words", "Palabras", "言葉"), totalWords)
        + stat(pick4("Rencana selesai", "Plans done", "Planes hechos", "達成した予定"), data.tasks.length)
        + "</div>"
        + '<div class="recap-story-lines41">'
        + lines.map(line => '<p class="recap-story-line41"><i>✦</i><span>' + line + "</span></p>").join("")
        + "</div></div>"
        + '<div class="recap-story-actions41">'
        + '<button type="button" class="primary-button" id="recapStoryOk41">'
        + pick4("Siap, lanjut", "Got it", "Entendido", "わかった")
        + "</button></div>";

    const companionEl = $("companion");
    const card = overlay.querySelector(".recap-story-card41");
    if (companionEl && card) {
        const styles = getComputedStyle(companionEl);
        const main = styles.getPropertyValue("--cb-main").trim();
        const deep = styles.getPropertyValue("--cb-deep").trim();
        if (main) card.style.setProperty("--cb-main", main);
        if (deep) card.style.setProperty("--cb-deep", deep);
    }

    const ok = $("recapStoryOk41");
    if (ok) ok.addEventListener("click", closeRecapStory41);

    const scroller = overlay.querySelector(".recap-story-scroll41");
    if (scroller) {
        const updateFade = () => {
            scroller.classList.toggle("fade41", scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 8);
        };
        scroller.addEventListener("scroll", updateFade, { passive: true });
        requestAnimationFrame(updateFade);
        setTimeout(updateFade, 500);
    }

    document.body.classList.add("recap-lock41");
    overlay.classList.add("show41");

    const close = overlay.querySelector(".recap-story-close41");
    if (close) setTimeout(() => { try { close.focus(); } catch (error) {} }, 120);
}

function recapShownKey41() {
    return "elipsRecapShown41_" + currentUser;
}

function hasRecapShown41() {
    try {
        return localStorage.getItem(recapShownKey41()) === dateKey(new Date());
    } catch (error) {
        return false;
    }
}

function markRecapShown41() {
    try {
        localStorage.setItem(recapShownKey41(), dateKey(new Date()));
    } catch (error) {}
}

function ensureRecapReplay41() {
    const section = $("recap");
    if (!section) return null;

    let button = $("recapReplay41");
    if (!button) {
        const heading = section.querySelector(".page-heading");
        if (!heading) return null;
        button = document.createElement("button");
        button.type = "button";
        button.id = "recapReplay41";
        button.className = "recap-replay41";
        button.addEventListener("click", () => {
            try { startRecapShow41(); } catch (error) {}
        });
        heading.appendChild(button);
    }

    button.innerHTML = '<span aria-hidden="true">🎬</span>' + escapeHTML(pick4(
        "Putar ulang animasi",
        "Replay the animation",
        "Repetir la animación",
        "アニメをもう一度"
    ));
    button.hidden = !isSunday41();
    return button;
}

function startRecapShow41() {
    if (recapShowBusy41 || privacyLocked41) return;
    if (!isSunday41()) return;

    const section = $("recap");
    if (!section || !section.classList.contains("active-page")) return;

    markRecapShown41();
    recapShowBusy41 = true;
    allowCompanionVoice41(14000);

    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const companionEl = $("companion");
    let companionVisible = !!(companionEl && !companionEl.classList.contains("hidden"));
    if (companionVisible) {
        try { companionVisible = companionState().type !== "off"; } catch (error) {}
    }

    if (!companionVisible) {
        recapShowBusy41 = false;
        openRecapStory41();
        return;
    }

    if (reduce) {
        recapShowBusy41 = false;
        boomAt41(window.innerWidth / 2, Math.max(96, window.innerHeight * 0.18));
        setTimeout(() => {
            if (!section.classList.contains("active-page")) return;
            openRecapStory41();
        }, 700);
        return;
    }

    const flight = flyCompanionForRecap41();
    if (!flight) {
        recapShowBusy41 = false;
        openRecapStory41();
        return;
    }

    setTimeout(() => {
        if (!section.classList.contains("active-page")) {
            abortRecapShow41();
            return;
        }
        if (companionEl) companionEl.classList.add("recap-charge41");
        const main = document.querySelector(".main-content");
        if (main) main.classList.add("recap-blur-charge41");
        const blurOverlay = ensureRecapOverlayBlur41(flight.centerX, flight.centerY);
        blurOverlay.classList.add("active41");
        triggerRecapOrbitSparks41(flight.centerX, flight.centerY);
    }, 2960);

    setTimeout(() => {
        if (!section.classList.contains("active-page")) {
            abortRecapShow41();
            return;
        }
        stopRecapTrail41();
        const main = document.querySelector(".main-content");
        if (main) main.classList.remove("recap-blur-charge41");
        const blurOverlay = $("recapOverlayBlur41");
        if (blurOverlay) blurOverlay.classList.remove("active41");

        boomAt41(flight.centerX, flight.centerY);
        playBoomSound41();
        if (main) {
            main.classList.add("recap-shake41");
            setTimeout(() => main.classList.remove("recap-shake41"), 760);
        }
    }, 4080);

    setTimeout(() => {
        recapShowBusy41 = false;
        stopRecapTrail41();
        if (!section.classList.contains("active-page")) {
            abortRecapShow41();
            return;
        }
        openRecapStory41();
    }, 4800);
}

const baseShowWeekIntroPrivacy41 = showWeekIntro;
showWeekIntro = function () {
    if (privacyLocked41) return;
    baseShowWeekIntroPrivacy41();
};

/* ---------- KUNCI TULISAN (KONFIRMASI PASSWORD) ---------- */

const PRIVACY_AWAY_MS41 = 3 * 60 * 1000;
const PRIVACY_IDLE_MS41 = 12 * 60 * 1000;

let privacyLocked41 = false;
let privacyHiddenAt41 = 0;
let privacyLastActive41 = Date.now();
let privacyIdleTimer41 = null;

function ensurePrivacyGate41() {
    if (!$("privacyGate41")) {
        const gate = document.createElement("div");
        gate.id = "privacyGate41";
        gate.className = "privacy-gate41 hidden";
        gate.innerHTML = `
<div class="privacy-card41" role="dialog" aria-modal="true" aria-labelledby="privacyTitle41">
    <div class="privacy-badge41" aria-hidden="true">🔒</div>
    <span class="eyebrow" id="privacyEyebrow41"></span>
    <h2 id="privacyTitle41"></h2>
    <p id="privacyText41"></p>
    <label class="privacy-field41">
        <input type="password" id="privacyInput41" autocomplete="current-password">
        <button type="button" id="privacyEye41" aria-label="Show password">👁</button>
    </label>
    <span class="privacy-error41" id="privacyError41"></span>
    <button type="button" class="primary-button" id="privacyUnlock41"></button>
    <div class="privacy-foot41">
        <button type="button" class="privacy-link41" id="privacyLogout41"></button>
    </div>
    <span class="privacy-note41" id="privacyNote41"></span>
</div>`;
        document.body.appendChild(gate);

        const input = $("privacyInput41");
        if (input) {
            input.addEventListener("keydown", event => {
                if (event.key === "Enter") {
                    event.preventDefault();
                    unlockPrivacy41();
                }
            });
        }

        const unlock = $("privacyUnlock41");
        if (unlock) unlock.addEventListener("click", unlockPrivacy41);

        const eye = $("privacyEye41");
        if (eye) {
            eye.addEventListener("click", () => {
                const field = $("privacyInput41");
                if (!field) return;
                const show = field.type === "password";
                field.type = show ? "text" : "password";
                eye.textContent = show ? "🙈" : "👁";
                field.focus();
            });
        }

        const logoutButton = $("privacyLogout41");
        if (logoutButton) logoutButton.addEventListener("click", () => logout());
    }

    if (!$("lockNow41")) {
        const bottom = document.querySelector(".sidebar-bottom");
        const logoutButton = bottom ? bottom.querySelector(".logout") : null;
        if (bottom) {
            const lock = document.createElement("button");
            lock.type = "button";
            lock.id = "lockNow41";
            lock.className = "lock41";
            lock.innerHTML = '<span aria-hidden="true">🔒</span><span id="lockNowLabel41"></span>';
            bottom.insertBefore(lock, logoutButton || null);
            lock.addEventListener("click", lockApp41);
        }
    }

    if (!$("privacyStyles41")) {
        const style = document.createElement("style");
        style.id = "privacyStyles41";
        style.textContent = `
.privacy-gate41 {
    position: fixed;
    inset: 0;
    z-index: 320;
    display: grid;
    place-items: center;
    padding: 24px;
    background: rgba(15, 10, 24, .68);
    backdrop-filter: blur(18px) saturate(.9);
    animation: privacyFade41 .28s ease;
}
.privacy-gate41.hidden { display: none; }
.privacy-gate41.leaving41 {
    opacity: 0;
    pointer-events: none;
    transition: opacity .32s ease;
}
.privacy-card41 {
    position: relative;
    width: min(420px, 100%);
    padding: 30px 28px 24px;
    border: 1px solid color-mix(in srgb, var(--line) 72%, transparent);
    border-radius: 26px;
    background: color-mix(in srgb, var(--surface) 93%, transparent);
    box-shadow: 0 44px 90px -34px rgba(12, 6, 24, .78);
    text-align: center;
    overflow: hidden;
}
.privacy-card41::before {
    content: "";
    position: absolute;
    inset: -40% -30% auto;
    height: 70%;
    background: radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--accent) 26%, transparent), transparent 68%);
    pointer-events: none;
}
.privacy-badge41 {
    position: relative;
    width: 56px;
    height: 56px;
    margin: 0 auto 14px;
    display: grid;
    place-items: center;
    border-radius: 18px;
    background: linear-gradient(145deg, color-mix(in srgb, var(--accent) 86%, #ffffff), var(--accent));
    color: #fff;
    font-size: 23px;
    box-shadow: 0 16px 30px -16px var(--accent), inset 0 1px 0 rgba(255, 255, 255, .35);
}
.privacy-card41 h2 {
    position: relative;
    margin: 5px 0 8px;
    font-family: var(--serif);
    font-size: 26px;
}
.privacy-card41 p {
    position: relative;
    margin: 0 0 18px;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.7;
}
.privacy-field41 {
    position: relative;
    display: block;
    margin-bottom: 8px;
    text-align: left;
}
.privacy-field41 input {
    width: 100%;
    padding: 13px 46px 13px 15px;
    border: 1px solid var(--line);
    border-radius: 13px;
    background: var(--surface-2);
    color: var(--ink);
    font-family: inherit;
    font-size: 13.5px;
    letter-spacing: .4px;
}
.privacy-field41 input:focus {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 4px var(--accent-soft);
    background: var(--surface);
}
#privacyEye41 {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: 9px;
    background: transparent;
    font-size: 14px;
    cursor: pointer;
}
#privacyEye41:hover { background: var(--surface); }
.privacy-error41 {
    display: block;
    min-height: 16px;
    margin: 2px 0 8px;
    color: #b74e66;
    font-size: 11.5px;
}
.privacy-card41 .primary-button {
    width: 100%;
    margin: 0;
}
.privacy-foot41 { margin-top: 12px; }
.privacy-link41 {
    border: 0;
    background: transparent;
    color: var(--muted);
    font-size: 11.5px;
    text-decoration: underline;
    cursor: pointer;
}
.privacy-link41:hover { color: var(--accent); }
.privacy-note41 {
    display: block;
    margin-top: 14px;
    color: var(--muted);
    font-size: 10px;
    letter-spacing: .4px;
    opacity: .7;
}
.privacy-gate41.shake41 .privacy-card41 { animation: privacyShake41 .42s ease; }
@keyframes privacyShake41 {
    0%, 100% { transform: translateX(0); }
    20% { transform: translateX(-8px); }
    40% { transform: translateX(7px); }
    60% { transform: translateX(-5px); }
    80% { transform: translateX(3px); }
}
@keyframes privacyFade41 {
    from { opacity: 0; }
    to { opacity: 1; }
}
body.privacy-locked41 #app {
    filter: blur(17px) saturate(.72);
    pointer-events: none;
    user-select: none;
}
body.privacy-locked41 .week-intro,
body.privacy-locked41 .crop-overlay {
    filter: blur(14px);
}
.sidebar-bottom .lock41 {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
    margin: 8px 0 0;
    padding: 8px 10px;
    border: 1px dashed var(--line);
    border-radius: 10px;
    background: transparent;
    color: var(--muted);
    font-family: inherit;
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: .4px;
    cursor: pointer;
    transition: color .18s, border-color .18s, background .18s;
}
.sidebar-bottom .lock41:hover {
    color: var(--accent);
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent-soft) 40%, transparent);
}
`;
        document.head.appendChild(style);
    }

    if (!privacyIdleTimer41) {
        document.addEventListener("pointerdown", () => { privacyLastActive41 = Date.now(); }, true);
        document.addEventListener("keydown", () => { privacyLastActive41 = Date.now(); }, true);

        document.addEventListener("visibilitychange", () => {
            if (document.hidden) {
                privacyHiddenAt41 = Date.now();
                return;
            }
            if (!privacyLocked41 && privacyHiddenAt41 && Date.now() - privacyHiddenAt41 > PRIVACY_AWAY_MS41) {
                lockApp41();
            }
        });

        privacyIdleTimer41 = setInterval(() => {
            if (privacyLocked41 || !currentUser) return;
            if (document.hidden) return;
            if (Date.now() - privacyLastActive41 > PRIVACY_IDLE_MS41) lockApp41();
        }, 60000);
    }

    syncPrivacyLabels41();
}

function lockApp41() {
    if (!currentUser) return;
    if (!getAccount()) return;

    const gate = $("privacyGate41");
    if (!gate) return;

    privacyLocked41 = true;
    document.body.classList.add("privacy-locked41");
    gate.classList.remove("hidden", "leaving41");
    gate.classList.add("shake41");
    setTimeout(() => gate.classList.remove("shake41"), 430);

    const error = $("privacyError41");
    if (error) error.textContent = "";

    const input = $("privacyInput41");
    if (input) {
        input.value = "";
        input.type = "password";
        setTimeout(() => input.focus(), 140);
    }

    const eye = $("privacyEye41");
    if (eye) eye.textContent = "👁";

    syncPrivacyLabels41();

    if (typeof closeWeekIntro === "function") {
        try { closeWeekIntro(); } catch (error) {}
    }
}

async function unlockPrivacy41() {
    const input = $("privacyInput41");
    const error = $("privacyError41");
    const button = $("privacyUnlock41");

    if (!input || !button) return;

    const value = input.value;
    if (!value) {
        if (error) error.textContent = pick4("Masukkan kata sandi dulu.", "Enter your password first.", "Introduce tu contraseña primero.", "まずパスワードを入れてね。");
        return;
    }

    const account = getAccount();
    if (!account || !account.passwordHash) {
        if (error) error.textContent = pick4("Akun ini belum punya kata sandi.", "This account has no password yet.", "Esta cuenta aún no tiene contraseña.", "このアカウントにはまだパスワードがないよ。");
        return;
    }

    button.disabled = true;
    button.textContent = pick4("Membuka...", "Unlocking...", "Abriendo...", "開けてる...");

    let hash = "";
    try {
        hash = await hashPassword(value);
    } catch (hashError) {}

    button.disabled = false;
    syncPrivacyLabels41();

    if (hash && hash === account.passwordHash) {
        privacyLocked41 = false;
        privacyLastActive41 = Date.now();
        document.body.classList.remove("privacy-locked41");

        const gate = $("privacyGate41");
        if (gate) {
            gate.classList.add("leaving41");
            setTimeout(() => {
                gate.classList.add("hidden");
                gate.classList.remove("leaving41");
            }, 320);
        }

        if (input) input.value = "";
        if (error) error.textContent = "";

        setTimeout(() => companionSay(pick4(
            "Pintu terbuka. Aku jaga di luar, ya 🔐🌙",
            "The door's open. I'll keep watch outside 🔐🌙"
        ), 4200), 420);
        return;
    }

    if (error) error.textContent = pick4(
        "Kata sandi belum tepat. Coba sekali lagi, pelan-pelan.",
        "That password isn't right. Try again, slowly.",
        "La contraseña no es correcta. Inténtalo otra vez, con calma.",
        "パスワードが違うみたい。もう一度ゆっくり試してね。"
    );

    const gate = $("privacyGate41");
    if (gate) {
        gate.classList.add("shake41");
        setTimeout(() => gate.classList.remove("shake41"), 430);
    }

    if (input) {
        input.select();
        input.focus();
    }
}

function syncPrivacyLabels41() {
    const set = (id, text) => {
        const node = $(id);
        if (node) node.textContent = text;
    };

    const account = getAccount();
    const name = account && account.name ? String(account.name).split(" ")[0] : "";

    set("privacyEyebrow41", pick4("HANYA UNTUKMU", "JUST FOR YOU", "SOLO PARA TI", "あなただけの場所"));
    set("privacyTitle41", name
        ? pick4("Hai, " + name + ". Ruang ini terkunci.", "Hi, " + name + ". This room is locked.", "Hola, " + name + ". Esta habitación está cerrada.", name + "、こんにちは。この部屋は鍵がかかってるよ。")
        : pick4("Ruang ini terkunci.", "This room is locked.", "Esta habitación está cerrada.", "この部屋は鍵がかかってるよ。"));
    set("privacyText41", pick4(
        "Semua tulisanmu aman. Masukkan kata sandi untuk membukanya lagi.",
        "All your writings are safe. Enter your password to open them again.",
        "Todos tus textos están a salvo. Introduce tu contraseña para abrirlos.",
        "書いたものは全部安全だよ。もう一度開くにはパスワードを入れてね。"
    ));

    const input = $("privacyInput41");
    if (input) input.placeholder = pick4("Kata sandi", "Password", "Contraseña", "パスワード");

    const button = $("privacyUnlock41");
    if (button) button.textContent = pick4("Buka tulisanku", "Open my writings", "Abrir mis textos", "書いたものを開く");

    set("privacyLogout41", pick4("Bukan aku — keluar", "Not me — sign out", "No soy yo — salir", "自分じゃない — ログアウト"));
    set("privacyNote41", pick4(
        "Kata sandi hanya dicek di perangkatmu, tidak dikirim ke mana pun.",
        "The password is checked only on your device, never sent anywhere.",
        "La contraseña solo se comprueba en tu dispositivo, nunca se envía.",
        "パスワードはこの端末の中だけで確認されるよ。どこにも送信されない。"
    ));

    set("lockNowLabel41", pick4("Kunci tulisan", "Lock writings", "Bloquear textos", "書いたものをロック"));
    const lockButton = $("lockNow41");
    if (lockButton) {
        lockButton.title = pick4("Kunci sekarang, buka lagi dengan kata sandi", "Lock now, reopen with your password", "Bloquear ahora, reabrir con contraseña", "今ロックして、パスワードでもう一度開く");
    }

    const eye = $("privacyEye41");
    if (eye) {
        eye.title = pick4("Lihat kata sandi", "Show password", "Mostrar contraseña", "パスワードを表示");
    }
}

/* ---------- DATA LOKAL: PERINGATAN & PENGINGAT BACKUP ---------- */

function localNoticeKey41() {
    return "elipsLocalNotice41_" + currentUser;
}

function backupAtKey41() {
    return "elipsBackupAt41_" + currentUser;
}

function backupNudgeKey41() {
    return "elipsBackupNudge41_" + currentUser;
}

function lastBackupAt41() {
    const value = Number(localStorage.getItem(backupAtKey41()) || 0);
    return Number.isFinite(value) ? value : 0;
}

function markBackup41() {
    if (!currentUser) return;
    try {
        localStorage.setItem(backupAtKey41(), String(Date.now()));
    } catch (error) {}
    try {
        syncLocalData41();
    } catch (error) {}
}

function ensureLocalDataUI41() {
    if (!$("localDataStyles41")) {
        const style = document.createElement("style");
        style.id = "localDataStyles41";
        style.textContent = `
.local-notice41 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 18px 0 0;
    padding: 10px 14px;
    border: 1px solid color-mix(in srgb, var(--accent) 26%, var(--line));
    border-radius: 14px;
    background: color-mix(in srgb, var(--accent-soft) 58%, transparent);
    color: var(--ink);
}
.local-notice41.hidden { display: none; }
.local-notice41 p {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-size: 12.5px;
    line-height: 1.6;
}
.local-notice-ico41 {
    font-size: 15px;
    line-height: 1;
}
.local-notice-close41 {
    flex: 0 0 auto;
    padding: 5px 11px;
    border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--line));
    border-radius: 999px;
    background: var(--surface);
    color: var(--ink);
    font-family: inherit;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    transition: border-color .18s, color .18s;
}
.local-notice-close41:hover {
    border-color: var(--accent);
    color: var(--accent);
}
.local-data-box41 {
    margin-top: 22px;
    padding-top: 18px;
    border-top: 1px dashed var(--line);
}
.local-data-box41 h2 { margin-top: 0; }
.local-data-box41 p {
    margin: 0 0 10px;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.7;
}
.local-data-status41 { font-weight: 600; }
.local-data-status41.overdue41 { color: #b98a3d; }
.legal-links41 {
    position: relative;
    z-index: 170;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
}
.legal-links41 button {
    padding: 7px 12px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--ink);
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    transition: border-color .18s, color .18s;
}
.legal-links41 button:hover {
    border-color: var(--accent);
    color: var(--accent);
}
.legal-modal41 {
    position: fixed;
    inset: 0;
    z-index: 260;
    display: grid;
    place-items: center;
    padding: 14px;
    background: rgba(14, 10, 24, .62);
    backdrop-filter: blur(6px);
}
.legal-modal41.hidden { display: none; }
.legal-card41 {
    display: flex;
    flex-direction: column;
    width: min(680px, 100%);
    max-height: calc(100vh - 28px);
    max-height: calc(100dvh - 28px);
    padding: 20px 22px 16px;
    border: 1px solid var(--line);
    border-radius: 20px;
    background: var(--surface);
    box-shadow: var(--shadow);
}
.legal-head41 {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 6px;
}
.legal-head41 h2 {
    margin: 0;
    font-family: var(--serif);
    font-size: 19px;
}
.legal-close41 {
    flex: 0 0 auto;
    width: 34px;
    height: 34px;
    border: 1px solid var(--line);
    border-radius: 50%;
    background: var(--surface);
    color: var(--ink);
    font-family: inherit;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
}
.legal-close41:hover {
    border-color: var(--accent);
    color: var(--accent);
}
.legal-body41 {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    margin-top: 8px;
    padding-right: 6px;
}
.legal-updated41 {
    margin: 0 0 12px;
    color: var(--muted);
    font-size: 11px;
    letter-spacing: .3px;
}
.legal-intro41 {
    margin: 0 0 14px;
    font-size: 12.5px;
    line-height: 1.7;
}
.legal-body41 h3 {
    margin: 16px 0 4px;
    font-size: 13px;
}
.legal-body41 p {
    margin: 0;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.7;
}
.legal-contact41 {
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px dashed var(--line);
    font-size: 11.5px;
    color: var(--muted);
}
@media (max-height: 560px) {
    .legal-modal41 { padding: 6px; }
    .legal-card41 {
        max-height: calc(100vh - 12px);
        max-height: calc(100dvh - 12px);
        padding: 14px 16px 12px;
        border-radius: 16px;
    }
    .legal-head41 h2 { font-size: 16px; }
    .legal-intro41 { margin-bottom: 8px; }
}
@media (max-width: 680px) {
    .local-notice41 {
        margin-top: 12px;
        padding: 9px 12px;
        align-items: flex-start;
    }
    .local-notice41 p { font-size: 11.5px; }
}
`;
        document.head.appendChild(style);
    }

    const main = document.querySelector("#app .main-content");
    if (main && !$("localNotice41")) {
        const banner = document.createElement("div");
        banner.id = "localNotice41";
        banner.className = "local-notice41 hidden";
        banner.innerHTML = '<span class="local-notice-ico41" aria-hidden="true">💾</span>'
            + '<p id="localNoticeText41"></p>'
            + '<button type="button" id="localNoticeClose41" class="local-notice-close41"></button>';
        main.insertBefore(banner, main.firstChild);

        const close = $("localNoticeClose41");
        if (close) {
            close.addEventListener("click", () => {
                if (!currentUser) return;
                try {
                    localStorage.setItem(localNoticeKey41(), "1");
                } catch (error) {}
                banner.classList.add("hidden");
            });
        }
    }

    const panel = document.querySelector("#settings .settings-panel");
    if (panel && !$("localDataBox41")) {
        const box = document.createElement("div");
        box.id = "localDataBox41";
        box.className = "local-data-box41";
        box.innerHTML = '<h2 id="localDataTitle41"></h2>'
            + '<p id="localDataText41"></p>'
            + '<p id="localDataStatus41" class="local-data-status41"></p>'
            + '<div class="inline-field">'
            + '<button type="button" class="primary-button" id="localDataBackup41" onclick="exportBackup()"></button>'
            + '</div>'
            + '<div class="legal-links41">'
            + '<button type="button" id="legalPrivacyBtn41"></button>'
            + '<button type="button" id="legalTermsBtn41"></button>'
            + '</div>';
        panel.appendChild(box);

        const privacyBtn = $("legalPrivacyBtn41");
        if (privacyBtn) privacyBtn.addEventListener("click", () => openLegal41("privacy"));
        const termsBtn = $("legalTermsBtn41");
        if (termsBtn) termsBtn.addEventListener("click", () => openLegal41("terms"));
    }

    if (!$("legalModal41")) {
        const modal = document.createElement("div");
        modal.id = "legalModal41";
        modal.className = "legal-modal41 hidden";
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.innerHTML = '<div class="legal-card41">'
            + '<div class="legal-head41"><h2 id="legalTitle41"></h2>'
            + '<button type="button" id="legalClose41" class="legal-close41" aria-label="Tutup">×</button></div>'
            + '<div id="legalBody41" class="legal-body41"></div>'
            + "</div>";
        document.body.appendChild(modal);

        modal.addEventListener("click", event => {
            if (event.target === modal) closeLegal41();
        });
        const close = $("legalClose41");
        if (close) close.addEventListener("click", closeLegal41);
        document.addEventListener("keydown", event => {
            const box = $("legalModal41");
            if (event.key === "Escape" && box && !box.classList.contains("hidden")) closeLegal41();
        });
    }

    syncLocalData41();
}

function syncLocalData41() {
    const banner = $("localNotice41");
    if (banner) {
        let dismissed = true;
        try {
            dismissed = currentUser ? localStorage.getItem(localNoticeKey41()) === "1" : true;
        } catch (error) {
            dismissed = false;
        }

        banner.classList.toggle("hidden", !currentUser || dismissed);

        const text = $("localNoticeText41");
        if (text) {
            text.textContent = pick4(
                "Data ElipS hanya tersimpan di browser ini. Backup rutin di Pengaturan supaya ceritamu tidak hilang.",
                "Your ElipS data lives only in this browser. Back it up from Settings so your stories aren't lost.",
                "Los datos de ElipS solo viven en este navegador. Haz copias de seguridad en Ajustes para no perder tus historias.",
                "ElipSのデータはこのブラウザの中だけに保存されているよ。物語をなくさないように、設定からバックアップしてね。"
            );
        }

        const close = $("localNoticeClose41");
        if (close) close.textContent = pick4("Mengerti", "Got it", "Entendido", "わかった");
    }

    if (!$("localDataBox41")) return;

    const title = $("localDataTitle41");
    if (title) title.textContent = pick4("Privasi & Data", "Privacy & Data", "Privacidad y datos", "プライバシーとデータ");

    const text = $("localDataText41");
    if (text) {
        text.textContent = pick4(
            "Semua cerita dan profil disimpan di perangkat ini saja, tidak dikirim ke server. Jika data browser dihapus, ceritamu ikut hilang. Kunci tulisan hanya menjaga di perangkat ini.",
            "All stories and profile data stay on this device and are never sent to a server. Clearing browser data erases your stories. The writing lock only guards this device.",
            "Todas tus historias y tu perfil se guardan solo en este dispositivo y nunca se envían a un servidor. Si borras los datos del navegador, tus historias se pierden. El bloqueo de escritura solo protege este dispositivo.",
            "物語もプロフィールもこの端末の中だけに保存されて、サーバーには送られないよ。ブラウザのデータを消すと物語も消えるから気をつけて。書き込みロックはこの端末の中だけで守るものだよ。"
        );
    }

    const button = $("localDataBackup41");
    if (button) button.textContent = pick4("Backup sekarang", "Back up now", "Crear copia ahora", "今すぐバックアップ");

    const privacyBtn = $("legalPrivacyBtn41");
    if (privacyBtn) privacyBtn.textContent = pick4("Kebijakan Privasi", "Privacy Policy", "Política de privacidad", "プライバシーポリシー");

    const termsBtn = $("legalTermsBtn41");
    if (termsBtn) termsBtn.textContent = pick4("Ketentuan Layanan", "Terms of Service", "Términos del servicio", "利用規約");

    const legalModal = $("legalModal41");
    if (legalModal && !legalModal.classList.contains("hidden")) renderLegal41();

    const status = $("localDataStatus41");
    if (status) {
        const last = lastBackupAt41();
        const days = last ? Math.floor((Date.now() - last) / 86400000) : 0;
        const when = last
            ? new Date(last).toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short" })
            : "";

        status.textContent = last
            ? pick4(
                "Backup terakhir: " + when + " (" + days + " hari lalu).",
                "Last backup: " + when + " (" + days + " days ago).",
                "Última copia: " + when + " (hace " + days + " días).",
                "最後のバックアップ: " + when + "（" + days + "日前）。"
            )
            : pick4("Belum pernah backup.", "No backup yet.", "Aún no hay copia de seguridad.", "まだバックアップがないよ。");

        status.classList.toggle("overdue41", !last || days >= 14);
    }
}

/* Isi dengan email kontakmu kalau sudah ada; kalau kosong, baris kontak disembunyikan. */
const LEGAL_EMAIL41 = "";

function hasLegalEmail41() {
    const email = String(LEGAL_EMAIL41 || "").trim();
    return Boolean(email) && !/contoh\.com|example\.com/i.test(email);
}

const LEGAL41 = {
    id: {
        updated: "Terakhir diperbarui: Desember 2026",
        contact: "Pertanyaan? Hubungi: {EMAIL}",
        privacy: {
            title: "Kebijakan Privasi",
            intro: "ElipS adalah ruang jurnal pribadi. Ringkasan ini menjelaskan data apa saja yang disimpan dan bagaimana caranya.",
            sections: [
                { h: "Disimpan di perangkatmu", p: "Cerita, mood, tugas, catatan, profil, dan foto disimpan di penyimpanan browser perangkat ini. ElipS tidak mengunggahnya ke server mana pun." },
                { h: "Tanpa iklan dan pelacakan", p: "ElipS tidak menampilkan iklan dan tidak memakai analitik atau pelacak pihak ketiga." },
                { h: "Kata sandi", p: "Kata sandi akun disimpan sebagai hash di perangkat ini, bukan teks asli. Tetap aktifkan kunci layar perangkatmu." },
                { h: "Dikte suara", p: "Saat kamu menekan Bicara, audio diproses oleh layanan pengenalan suara browsermu, misalnya Google di Chrome. ElipS hanya menerima teksnya dan tidak menyimpan audio." },
                { h: "Backup", p: "File backup JSON berisi datamu dan disimpan di lokasi yang kamu pilih sendiri. Jaga file itu seperti dokumen pribadi." },
                { h: "Menghapus data", p: "Data terhapus jika kamu membersihkan data situs di browser. Karena itu, backup rutin sangat disarankan." },
                { h: "Perubahan", p: "Jika kebijakan ini berubah, versi terbaru akan ditampilkan di aplikasi." }
            ]
        },
        terms: {
            title: "Ketentuan Layanan",
            intro: "Dengan memakai ElipS, kamu menyetujui ketentuan berikut.",
            sections: [
                { h: "Penggunaan pribadi", p: "ElipS dibuat untuk jurnal dan refleksi pribadi. Kamu bertanggung jawab atas isi yang kamu tulis." },
                { h: "Bukan layanan medis", p: "ElipS bukan pengganti psikolog, dokter, atau layanan darurat. Jika kamu dalam bahaya, segera hubungi layanan darurat setempat." },
                { h: "Isi milikmu", p: "Tulisan dan fotomu tetap milikmu. ElipS tidak mengklaim hak atas isinya." },
                { h: "Tanggung jawab data", p: "Karena data hanya tersimpan di perangkatmu, kehilangan data akibat pembersihan browser atau ganti perangkat bukan tanggung jawab pengembang. Backup rutin dianjurkan." },
                { h: "Perubahan layanan", p: "Fitur dan ketentuan dapat berubah. Versi terbaru selalu ditampilkan di aplikasi." }
            ]
        }
    },
    en: {
        updated: "Last updated: December 2026",
        contact: "Questions? Contact: {EMAIL}",
        privacy: {
            title: "Privacy Policy",
            intro: "ElipS is a private journaling space. This summary explains what data is stored and how.",
            sections: [
                { h: "Stored on your device", p: "Stories, moods, tasks, notes, profile, and photos are saved in this device's browser storage. ElipS does not upload them to any server." },
                { h: "No ads, no tracking", p: "ElipS shows no ads and uses no third-party analytics or trackers." },
                { h: "Passwords", p: "Your account password is stored as a hash on this device, not as plain text. Keep your device screen lock on." },
                { h: "Voice dictation", p: "When you tap Speak, audio is processed by your browser's speech service, such as Google in Chrome. ElipS only receives the resulting text and never stores audio." },
                { h: "Backups", p: "The JSON backup file contains your data and is saved wherever you choose. Treat it like a private document." },
                { h: "Deleting data", p: "Data is erased if you clear site data in your browser. That is why regular backups are strongly recommended." },
                { h: "Changes", p: "If this policy changes, the latest version will be shown inside the app." }
            ]
        },
        terms: {
            title: "Terms of Service",
            intro: "By using ElipS, you agree to the following terms.",
            sections: [
                { h: "Personal use", p: "ElipS is made for personal journaling and reflection. You are responsible for what you write." },
                { h: "Not a medical service", p: "ElipS is not a replacement for a therapist, doctor, or emergency service. If you are in danger, contact your local emergency number." },
                { h: "Your content", p: "Your writing and photos remain yours. ElipS claims no rights over them." },
                { h: "Data responsibility", p: "Because data lives only on your device, loss caused by clearing browser data or switching devices is not the developer's responsibility. Regular backups are advised." },
                { h: "Service changes", p: "Features and terms may change. The latest version is always shown in the app." }
            ]
        }
    },
    es: {
        updated: "Última actualización: diciembre de 2026",
        contact: "¿Preguntas? Contacto: {EMAIL}",
        privacy: {
            title: "Política de privacidad",
            intro: "ElipS es un espacio privado para escribir un diario. Este resumen explica qué datos se guardan y cómo.",
            sections: [
                { h: "Guardado en tu dispositivo", p: "Las historias, los moods, las tareas, las notas, el perfil y las fotos se guardan en el almacenamiento del navegador de este dispositivo. ElipS no los sube a ningún servidor." },
                { h: "Sin anuncios ni rastreo", p: "ElipS no muestra anuncios y no usa análisis ni rastreadores de terceros." },
                { h: "Contraseñas", p: "La contraseña de tu cuenta se guarda como hash en este dispositivo, no en texto plano. Mantén el bloqueo de pantalla activado." },
                { h: "Dictado por voz", p: "Al pulsar Hablar, el audio lo procesa el servicio de voz de tu navegador, por ejemplo Google en Chrome. ElipS solo recibe el texto y nunca guarda el audio." },
                { h: "Copias de seguridad", p: "El archivo JSON de copia contiene tus datos y se guarda donde tú elijas. Trátalo como un documento privado." },
                { h: "Borrar datos", p: "Los datos se borran si limpias los datos del sitio en el navegador. Por eso se recomiendan copias de seguridad periódicas." },
                { h: "Cambios", p: "Si esta política cambia, la versión más reciente se mostrará en la aplicación." }
            ]
        },
        terms: {
            title: "Términos del servicio",
            intro: "Al usar ElipS, aceptas los siguientes términos.",
            sections: [
                { h: "Uso personal", p: "ElipS está pensado para escribir y reflexionar de forma personal. Tú eres responsable de lo que escribes." },
                { h: "No es un servicio médico", p: "ElipS no sustituye a un psicólogo, un médico ni a los servicios de emergencia. Si estás en peligro, llama al número de emergencias local." },
                { h: "Tu contenido", p: "Tus textos y fotos siguen siendo tuyos. ElipS no reclama ningún derecho sobre ellos." },
                { h: "Responsabilidad de los datos", p: "Como los datos solo están en tu dispositivo, la pérdida por limpiar el navegador o cambiar de dispositivo no es responsabilidad del desarrollador. Se recomienda hacer copias con frecuencia." },
                { h: "Cambios del servicio", p: "Las funciones y los términos pueden cambiar. La versión más reciente siempre se muestra en la app." }
            ]
        }
    },
    ja: {
        updated: "最終更新: 2026年12月",
        contact: "お問い合わせ: {EMAIL}",
        privacy: {
            title: "プライバシーポリシー",
            intro: "ElipSはあなただけの日記スペースだよ。ここでは、どんなデータがどう保存されるかをまとめているよ。",
            sections: [
                { h: "端末の中に保存", p: "物語、気分、タスク、メモ、プロフィール、写真はこの端末のブラウザストレージに保存されるよ。ElipSがサーバーに送ることはないよ。" },
                { h: "広告も追跡もなし", p: "ElipSは広告を表示しないし、第三者の分析やトラッカーも使わないよ。" },
                { h: "パスワード", p: "アカウントのパスワードは端末の中でハッシュとして保存され、そのままの形では保存されないよ。端末の画面ロックも忘れずにね。" },
                { h: "音声入力", p: "「話す」を押すと、音声はブラウザの音声サービス（ChromeならGoogleなど）で処理されるよ。ElipSは文字になった結果だけを受け取り、音声は保存しないよ。" },
                { h: "バックアップ", p: "JSONバックアップにはあなたのデータが入っていて、選んだ場所に保存されるよ。大切な書類と同じように扱ってね。" },
                { h: "データの削除", p: "ブラウザでサイトデータを消すと、データも消えちゃうよ。だから定期的なバックアップがおすすめ。" },
                { h: "変更", p: "このポリシーが変わったときは、新しい内容をアプリの中で表示するよ。" }
            ]
        },
        terms: {
            title: "利用規約",
            intro: "ElipSを使うと、次の内容に同意したことになるよ。",
            sections: [
                { h: "個人での利用", p: "ElipSは個人的な日記と振り返りのためのものだよ。書いた内容については自分で責任を持ってね。" },
                { h: "医療サービスではない", p: "ElipSは心理士や医師、緊急サービスの代わりにはならないよ。危険を感じたら、地域の緊急連絡先に連絡してね。" },
                { h: "あなたのコンテンツ", p: "書いた文章と写真はあなたのものだよ。ElipSが権利を主張することはないよ。" },
                { h: "データの責任", p: "データは端末の中だけにあるから、ブラウザのデータ削除や機種変更で消えた場合の責任は開発者にはないよ。こまめなバックアップがおすすめ。" },
                { h: "サービスの変更", p: "機能や規約が変わることはあるよ。最新版はいつもアプリの中で表示されるよ。" }
            ]
        }
    }
};

let currentLegalKind41 = "privacy";

function renderLegal41() {
    const modal = $("legalModal41");
    if (!modal) return;

    const pack = LEGAL41[lang] || LEGAL41.en;
    const doc = pack[currentLegalKind41] || pack.privacy;

    const title = $("legalTitle41");
    if (title) title.textContent = doc.title;

    const body = $("legalBody41");
    if (!body) return;
    body.innerHTML = "";

    const updated = document.createElement("p");
    updated.className = "legal-updated41";
    updated.textContent = pack.updated;
    body.appendChild(updated);

    const intro = document.createElement("p");
    intro.className = "legal-intro41";
    intro.textContent = doc.intro;
    body.appendChild(intro);

    doc.sections.forEach(section => {
        const heading = document.createElement("h3");
        heading.textContent = section.h;
        body.appendChild(heading);
        const paragraph = document.createElement("p");
        paragraph.textContent = section.p;
        body.appendChild(paragraph);
    });

    if (hasLegalEmail41()) {
        const contact = document.createElement("p");
        contact.className = "legal-contact41";
        contact.textContent = pack.contact.replace("{EMAIL}", LEGAL_EMAIL41);
        body.appendChild(contact);
    }
}

function openLegal41(kind) {
    currentLegalKind41 = kind === "terms" ? "terms" : "privacy";
    const modal = $("legalModal41");
    if (!modal) return;
    renderLegal41();
    modal.classList.remove("hidden");
    const body = $("legalBody41");
    if (body) body.scrollTop = 0;
}

function closeLegal41() {
    const modal = $("legalModal41");
    if (modal) modal.classList.add("hidden");
}

function scheduleBackupNudge41() {
    setTimeout(() => {
        try {
            if (!currentUser || document.hidden || privacyLocked41) return;

            const last = lastBackupAt41();
            if (!last) return;

            const days = Math.floor((Date.now() - last) / 86400000);
            if (days < 14) return;

            const today = dateKey(new Date());
            if (localStorage.getItem(backupNudgeKey41()) === today) return;
            localStorage.setItem(backupNudgeKey41(), today);

            toast(pick4(
                "Sudah " + days + " hari tanpa backup. Data ElipS hanya ada di browser ini.",
                "It's been " + days + " days without a backup. Your ElipS data lives only in this browser.",
                "Han pasado " + days + " días sin copia de seguridad. Tus datos de ElipS solo están en este navegador.",
                "バックアップしてから" + days + "日たっているよ。ElipSのデータはこのブラウザの中だけにあるんだ。"
            ));
        } catch (error) {}
    }, 4500);
}

const baseSync41LocalData = sync41;
sync41 = function () {
    baseSync41LocalData();
    syncLocalData41();
};

const baseInitializeAppLocalData = initializeApp;
initializeApp = function () {
    baseInitializeAppLocalData();
    ensureLocalDataUI41();
    syncLocalData41();
    scheduleBackupNudge41();
};

ensureLocalDataUI41();

/* ---------- MUSIK & PROFIL: PENYESUAIAN KECIL ---------- */

function fixMusicLauncher41() {
    document.querySelectorAll(".app-launcher button").forEach(button => {
        const handler = button.getAttribute("onclick") || "";
        if (handler.indexOf("file:///C:/") < 0) return;
        const label = pick4("File Explorer", "File Explorer", "Explorador de archivos", "ファイル エクスプローラー");
        button.innerHTML = '<span aria-hidden="true">📁</span>' + label;
        button.title = label;
    });
}

function polishProfile41() {
    const wrap = document.querySelector("#profile .profile-avatar-wrap");
    if (wrap && !wrap.dataset.polish41) {
        wrap.dataset.polish41 = "1";
        wrap.addEventListener("click", event => {
            if (event.target.closest("input, .avatar-edit, .avatar-remove")) return;
            const input = $("avatarInput");
            if (input) input.click();
        });
    }

    const change = document.querySelector("#profile .avatar-change");
    if (change) {
        const text = pick4("Ganti foto dari file", "Change photo from file", "Cambiar foto desde archivo", "ファイルから写真を選ぶ");
        change.title = text;
        Array.from(change.childNodes).forEach(node => {
            if (node.nodeType === 3 && node.textContent.trim()) node.textContent = " " + text + " ";
        });
    }

    const avatar = $("sidebarAvatar");
    if (avatar) {
        avatar.style.cursor = "pointer";
        avatar.title = pick4("Buka profil", "Open profile", "Abrir perfil", "プロフィールを開く");
        if (!avatar.dataset.polish41) {
            avatar.dataset.polish41 = "1";
            avatar.addEventListener("click", () => navigate("profile"));
        }
    }
}

/* ---------- NAVIGASI & SINKRONISASI TAMBAHAN ---------- */

const baseNavigateExtras41 = navigate;
navigate = function (page) {
    if (page !== "diary") stopDiaryMic41(true);
    baseNavigateExtras41(page);
};

const baseSync41Extras = sync41;
sync41 = function () {
    baseSync41Extras();
    syncCompanionExtras41();
    syncRecapLabels41();
    syncPrivacyLabels41();
    syncCropUseLabel41();
    syncAvatarCheck41();
    fixMusicLauncher41();
    polishProfile41();
    syncNavGuide41();
    try { setDiaryMicUI41(); } catch (error) {}
};

const baseLockAppMic41 = lockApp41;
lockApp41 = function () {
    stopDiaryMic41(true);
    return baseLockAppMic41();
};

/* ---------- LABEL & PANDUAN MENU DI HP ---------- */

const NAV_GUIDE41 = [
    {
        icon: "⌂",
        labels: ["Beranda", "Home", "Inicio", "ホーム"],
        descs: [
            "Ringkasan hari ini: sapaan, kartu cepat, dan pengingat kecil.",
            "Today at a glance: greeting, shortcuts, and a little reminder.",
            "Tu día de un vistazo: saludo, atajos y un recordatorio.",
            "今日のまとめ：あいさつ、ショートカット、小さなリマインダー。"
        ]
    },
    {
        icon: "▤",
        labels: ["Diari Saya", "My Diary", "Mi diario", "日記"],
        descs: [
            "Menulis cerita, curhat, atau apa pun yang ada di kepalamu.",
            "Write stories, rants, or whatever is on your mind.",
            "Escribe historias, desahogos o lo que tengas en mente.",
            "物語でも愚痴でも、頭にあることを書く場所。"
        ]
    },
    {
        icon: "◷",
        labels: ["Jurnal Harian", "Daily Journal", "Diario del día", "デイリージャーナル"],
        descs: [
            "Mencatat rencana dan jadwal hari ini, satu langkah kecil.",
            "Plan your day and schedule, one small step at a time.",
            "Organiza tu día y tu horario, paso a paso.",
            "今日の予定とやることを、小さな一歩ずつ。"
        ]
    },
    {
        icon: "▦",
        labels: ["Kalender", "Calendar", "Calendario", "カレンダー"],
        descs: [
            "Melihat cerita dan suasana per tanggal, seperti album.",
            "Browse your stories and moods by date, like an album.",
            "Mira tus historias y ánimos por fecha, como un álbum.",
            "日付ごとに物語と気分を見られるアルバム。"
        ]
    },
    {
        icon: "☻",
        labels: ["Mood Tracker", "Mood Tracker", "Ánimo", "気分トラッカー"],
        descs: [
            "Mencatat perasaan hari ini dan melihat riwayatnya.",
            "Log how you feel today and see your history.",
            "Registra cómo te sientes y mira tu historial.",
            "今日の気分を記録して、履歴を見られるよ。"
        ]
    },
    {
        icon: "♡",
        labels: ["Ruang Curhat", "Safe Space", "Espacio seguro", "心の部屋"],
        descs: [
            "Tempat meluapkan isi kepala, melepas, corat-coret, dan melihat insight emosi.",
            "A place to vent, release, doodle, and see your emotional insight.",
            "Un lugar para desahogarte, soltar, garabatear y ver tu emoción.",
            "気持ちを吐き出し、手放し、らくがきして、心の傾向を見る場所。"
        ]
    },
    {
        icon: "♫",
        labels: ["Musik", "Music", "Música", "音楽"],
        descs: [
            "Pintasan playlist untuk menemani tulisanmu.",
            "Playlist shortcuts to accompany your writing.",
            "Atajos de listas para acompañar lo que escribes.",
            "書くときのためのプレイリストへの近道。"
        ]
    },
    {
        icon: "✧",
        labels: ["Rekap Mingguan", "Weekly Recap", "Resumen semanal", "週間まとめ"],
        descs: [
            "Ringkasan mingguan dari cerita dan mood-mu.",
            "A weekly summary of your stories and moods.",
            "Un resumen semanal de tus historias y ánimos.",
            "物語と気分の週間まとめ。"
        ]
    },
    {
        icon: "♙",
        labels: ["Profil", "Profile", "Perfil", "プロフィール"],
        descs: [
            "Foto, nama, bio, dan latar profilmu.",
            "Your photo, name, bio, and profile cover.",
            "Tu foto, nombre, bio y portada.",
            "写真、名前、自己紹介、プロフィールの背景。"
        ]
    },
    {
        icon: "⚙",
        labels: ["Pengaturan", "Settings", "Ajustes", "設定"],
        descs: [
            "Bahasa, tema, kunci tulisan, backup, dan privasi.",
            "Language, theme, writing lock, backup, and privacy.",
            "Idioma, tema, bloqueo, copia y privacidad.",
            "言語、テーマ、ロック、バックアップ、プライバシー。"
        ]
    }
];

function ensureNavGuideStyles41() {
    if ($("navGuideStyles41")) return;

    const style = document.createElement("style");
    style.id = "navGuideStyles41";
    style.textContent = `
@media (min-width: 681px) and (max-width: 980px) {
    .nav-item {
        flex-direction: column;
        justify-content: center;
        gap: 3px;
        padding: 9px 4px;
        font-size: 17px;
        line-height: 1;
    }
    .nav-item span {
        display: block;
        font-size: 8.5px;
        font-weight: 700;
        letter-spacing: 0;
        line-height: 1.1;
        text-align: center;
        white-space: normal;
        overflow-wrap: anywhere;
    }
}
@media (max-width: 680px) {
    .sidebar { gap: 6px; padding: 6px 8px; }
    .sidebar .logo { font-size: 16px; margin-right: 0; }
    .sidebar nav { gap: 2px; }
    .nav-item {
        flex: 0 0 auto;
        flex-direction: column;
        justify-content: center;
        gap: 3px;
        width: auto;
        min-width: 56px;
        padding: 7px 8px 6px;
        font-size: 18px;
        line-height: 1;
        border-radius: 12px;
    }
    .nav-item span {
        display: block;
        font-size: 9px;
        font-weight: 700;
        letter-spacing: .2px;
        line-height: 1.15;
        max-width: 62px;
        text-align: center;
        white-space: normal;
    }
}
.nav-guide41 { position: relative; z-index: 171; }
.ng-overlay41 {
    position: fixed;
    inset: 0;
    z-index: 270;
    display: grid;
    place-items: center;
    padding: 12px;
    background: rgba(14, 10, 24, .62);
    backdrop-filter: blur(6px);
}
.ng-overlay41.hidden { display: none; }
.ng-card41 {
    display: flex;
    flex-direction: column;
    width: min(560px, 100%);
    max-height: calc(100vh - 24px);
    max-height: calc(100dvh - 24px);
    padding: 18px 20px 14px;
    border: 1px solid var(--line);
    border-radius: 18px;
    background: var(--surface);
    box-shadow: var(--shadow);
}
.ng-head41 {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 4px;
}
.ng-head41 h2 {
    margin: 0;
    font-family: var(--serif);
    font-size: 18px;
}
.ng-close41 {
    flex: 0 0 auto;
    width: 32px;
    height: 32px;
    border: 1px solid var(--line);
    border-radius: 50%;
    background: var(--surface);
    color: var(--ink);
    font-family: inherit;
    font-size: 17px;
    line-height: 1;
    cursor: pointer;
}
.ng-close41:hover { border-color: var(--accent); color: var(--accent); }
.ng-intro41 {
    margin: 2px 0 10px;
    color: var(--muted);
    font-size: 11.5px;
    line-height: 1.6;
}
.ng-list41 {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    display: grid;
    gap: 8px;
    padding-right: 4px;
}
.ng-row41 {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--surface-2);
}
.ng-ico41 {
    flex: 0 0 auto;
    width: 26px;
    height: 26px;
    display: grid;
    place-items: center;
    border-radius: 8px;
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    color: var(--accent);
    font-size: 14px;
}
.ng-row41 b { display: block; font-size: 12px; }
.ng-row41 p { margin: 2px 0 0; color: var(--muted); font-size: 11px; line-height: 1.5; }
@media (max-height: 520px) {
    .ng-overlay41 { padding: 6px; }
    .ng-card41 { max-height: calc(100vh - 12px); padding: 12px 14px 10px; }
    .ng-intro41 { display: none; }
}
`;
    document.head.appendChild(style);
}

function renderNavGuide41() {
    const list = $("navGuideList41");
    if (!list) return;

    const title = $("navGuideTitle41");
    if (title) {
        title.textContent = pick4("Kenali menu ElipS", "Meet the ElipS menu", "Conoce el menú de ElipS", "ElipSのメニュー");
    }

    const intro = $("navGuideIntro41");
    if (intro) {
        intro.textContent = pick4(
            "Ketuk ikon mana pun untuk pindah halaman. Ini arti tiap menu:",
            "Tap any icon to switch pages. Here's what each menu is for:",
            "Toca cualquier icono para cambiar de página. Este es el significado de cada menú:",
            "アイコンをタップするとページを移動できるよ。各メニューの意味はこちら："
        );
    }

    list.innerHTML = "";
    NAV_GUIDE41.forEach(item => {
        const row = document.createElement("div");
        row.className = "ng-row41";

        const icon = document.createElement("span");
        icon.className = "ng-ico41";
        icon.textContent = item.icon;
        icon.setAttribute("aria-hidden", "true");

        const text = document.createElement("div");
        const name = document.createElement("b");
        name.textContent = pick4(item.labels[0], item.labels[1], item.labels[2], item.labels[3]);
        const desc = document.createElement("p");
        desc.textContent = pick4(item.descs[0], item.descs[1], item.descs[2], item.descs[3]);
        text.appendChild(name);
        text.appendChild(desc);

        row.appendChild(icon);
        row.appendChild(text);
        list.appendChild(row);
    });
}

function openNavGuide41() {
    const modal = $("navGuideModal41");
    if (!modal) return;
    renderNavGuide41();
    modal.classList.remove("hidden");
    const list = $("navGuideList41");
    if (list) list.scrollTop = 0;
}

function closeNavGuide41() {
    const modal = $("navGuideModal41");
    if (modal) modal.classList.add("hidden");
}

function ensureNavGuide41() {
    ensureNavGuideStyles41();

    const nav = document.querySelector(".sidebar nav");
    if (nav && !$("navGuideBtn41")) {
        const button = document.createElement("button");
        button.type = "button";
        button.id = "navGuideBtn41";
        button.className = "nav-item nav-guide41";
        button.innerHTML = "ⓘ <span></span>";
        button.addEventListener("click", openNavGuide41);
        nav.appendChild(button);
    }

    if (!$("navGuideModal41")) {
        const modal = document.createElement("div");
        modal.id = "navGuideModal41";
        modal.className = "ng-overlay41 hidden";
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.innerHTML = '<div class="ng-card41">'
            + '<div class="ng-head41"><h2 id="navGuideTitle41"></h2>'
            + '<button type="button" id="navGuideClose41" class="ng-close41" aria-label="Tutup">×</button></div>'
            + '<p id="navGuideIntro41" class="ng-intro41"></p>'
            + '<div id="navGuideList41" class="ng-list41"></div>'
            + "</div>";

        modal.addEventListener("click", event => {
            if (event.target === modal) closeNavGuide41();
        });
        document.body.appendChild(modal);

        const close = $("navGuideClose41");
        if (close) close.addEventListener("click", closeNavGuide41);

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") closeNavGuide41();
        });
    }

    syncNavGuide41();
}

function syncNavGuide41() {
    const button = $("navGuideBtn41");
    if (button) {
        const label = pick4("Panduan", "Guide", "Guía", "ガイド");
        const span = button.querySelector("span");
        if (span) span.textContent = label;
        button.title = label;
        button.setAttribute("aria-label", label);
    }

    const modal = $("navGuideModal41");
    if (modal && !modal.classList.contains("hidden")) renderNavGuide41();
}

/* ---------- AKUN SERVER & SINKRONISASI ---------- */

const SERVER_SYNC_DEBOUNCE41 = 1500;
const SERVER_SYNC_RETRY41 = 10000;
const SERVER_RELOAD_FLAG41 = "elipsServerReload41";

let serverSyncTimer41 = 0;
let serverSyncVersion41 = 0;
let serverSyncDirty41 = false;
let serverSyncBusy41 = false;
let applyingServerState41 = false;

function stateSyncKey41(user) {
    return "elipsStateSync41_" + user;
}

function syncTimesKey41(user) {
    return "elipsSyncTimes41_" + user;
}

function readSyncTimes41(user) {
    try {
        const value = JSON.parse(localStorage.getItem(syncTimesKey41(user)) || "{}");
        return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch (error) {
        return {};
    }
}

function writeSyncTimes41(user, times) {
    try {
        rawSetItem41.call(localStorage, syncTimesKey41(user), JSON.stringify(times || {}));
    } catch (error) {}
}

function noteSyncTime41(key, stamp) {
    if (!currentUser || applyingServerState41) return;
    if (!isServerStateKey41(String(key))) return;

    const times = readSyncTimes41(currentUser);
    times[key] = Number(stamp) || Date.now();
    writeSyncTimes41(currentUser, times);
}

function serverBackupKey41(user) {
    return "elipsServerBackup41_" + user;
}

async function api41(path, options) {
    const config = options || {};
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
        const response = await fetch(path, {
            method: config.method || "GET",
            credentials: "same-origin",
            headers: config.body ? { "Content-Type": "application/json" } : undefined,
            body: config.body ? JSON.stringify(config.body) : undefined,
            signal: controller.signal
        });

        let data = null;
        try {
            data = await response.json();
        } catch (error) {}

        return { ok: response.ok, status: response.status, data };
    } finally {
        clearTimeout(timer);
    }
}

function isServerStateKey41(key) {
    if (!currentUser) return false;
    if (!key.startsWith("elips")) return false;
    if (key === "elipsSession" || key === "elipsTheme" || key === "elipsLang" || key === "elipsSidebarWidth") return false;
    if (key === stateSyncKey41(currentUser) || key === serverBackupKey41(currentUser)) return false;
    if (key === syncTimesKey41(currentUser)) return false;

    return key.endsWith("_" + currentUser)
        || key.startsWith("elips_" + currentUser + "_")
        || key.startsWith("elipsPhoto_" + currentUser + "_");
}

function collectServerState41() {
    const keys = {};

    Object.keys(localStorage).forEach(key => {
        if (!isServerStateKey41(key)) return;

        let value = localStorage.getItem(key);
        if (value === null) return;

        if (key === "elipsAccount_" + currentUser) {
            try {
                const account = JSON.parse(value) || {};
                delete account.passwordHash;
                value = JSON.stringify(account);
            } catch (error) {
                return;
            }
        }

        keys[key] = value;
    });

    return keys;
}

function collectServerTimes41() {
    if (!currentUser) return {};

    const local = readSyncTimes41(currentUser);
    const times = {};

    Object.keys(local).forEach(key => {
        if (!key.startsWith("elips")) return;
        if (!isServerStateKey41(key)) return;
        const stamp = Math.round(Number(local[key]));
        if (!Number.isFinite(stamp) || stamp <= 0) return;
        times[key] = stamp;
    });

    return times;
}

function applyServerState41(remoteKeys, remoteTimes) {
    applyServerState41.ahead = false;
    if (!remoteKeys || typeof remoteKeys !== "object" || Array.isArray(remoteKeys)) return 0;

    const remote = remoteKeys;
    const remoteTimeMap = remoteTimes && typeof remoteTimes === "object" && !Array.isArray(remoteTimes)
        ? remoteTimes
        : {};
    const times = readSyncTimes41(currentUser);

    let localHash = "";
    try {
        const account = JSON.parse(localStorage.getItem("elipsAccount_" + currentUser) || "null") || {};
        localHash = account.passwordHash || "";
    } catch (error) {}

    const current = collectServerState41();
    if (Object.keys(current).length) {
        try {
            localStorage.setItem(serverBackupKey41(currentUser), JSON.stringify({
                savedAt: new Date().toISOString(),
                keys: current
            }));
        } catch (error) {}
    }

    applyingServerState41 = true;
    let written = 0;

    try {
        Object.keys(localStorage).forEach(key => {
            if (!isServerStateKey41(key)) return;
            if (key in remote) return;

            const remoteStamp = Math.round(Number(remoteTimeMap[key])) || 0;
            const localStamp = Math.round(Number(times[key])) || 0;

            if (remoteStamp > localStamp) {
                rawRemoveItem41.call(localStorage, key);
                times[key] = remoteStamp;
                written++;
            }
        });

        Object.keys(remote).forEach(key => {
            const value = remote[key];
            if (typeof value !== "string") return;
            if (!isServerStateKey41(key)) return;

            const remoteStamp = Math.round(Number(remoteTimeMap[key])) || 0;
            const localStamp = Math.round(Number(times[key])) || 0;
            const localValue = localStorage.getItem(key);

            if (localValue !== null && localStamp > remoteStamp) return;

            if (key === "elipsAccount_" + currentUser) {
                try {
                    const account = JSON.parse(value) || {};
                    delete account.passwordHash;
                    if (localHash) account.passwordHash = localHash;
                    rawSetItem41.call(localStorage, key, JSON.stringify(account));
                } catch (error) {
                    return;
                }
                times[key] = remoteStamp > 0 ? remoteStamp : localStamp;
                written++;
                return;
            }

            rawSetItem41.call(localStorage, key, value);
            times[key] = remoteStamp > 0 ? remoteStamp : localStamp;
            written++;
        });

        Object.keys(localStorage).forEach(key => {
            if (!isServerStateKey41(key)) return;

            const remoteStamp = Math.round(Number(remoteTimeMap[key])) || 0;
            const localStamp = Math.round(Number(times[key])) || 0;

            if (!(key in remote) || localStamp > remoteStamp) {
                applyServerState41.ahead = true;
            }
        });
    } finally {
        applyingServerState41 = false;
    }

    writeSyncTimes41(currentUser, times);
    return written;
}

function markStateSynced41(ms) {
    if (!currentUser) return;
    try {
        localStorage.setItem(stateSyncKey41(currentUser), String(Number(ms) || Date.now()));
    } catch (error) {}
}

function scheduleServerRetry41() {
    if (!serverSyncDirty41 || !currentUser) return;
    clearTimeout(serverSyncTimer41);
    serverSyncTimer41 = setTimeout(() => pushServerState41(), SERVER_SYNC_RETRY41);
}

async function pushServerState41() {
    if (!currentUser || applyingServerState41 || serverSyncBusy41) return;

    serverSyncBusy41 = true;
    const version = serverSyncVersion41;
    clearTimeout(serverSyncTimer41);
    serverSyncTimer41 = 0;

    try {
        const result = await api41("/api/state", {
            method: "PUT",
            body: { keys: collectServerState41(), times: collectServerTimes41() }
        });

        if (result.ok && result.data) {
            if (version === serverSyncVersion41) serverSyncDirty41 = false;
            markStateSynced41(result.data.updatedAtMs);
        } else if (result.status !== 401) {
            scheduleServerRetry41();
        }
    } catch (error) {
        scheduleServerRetry41();
    } finally {
        serverSyncBusy41 = false;
    }
}

function queueServerSync41() {
    if (!currentUser || applyingServerState41) return;

    serverSyncVersion41++;
    serverSyncDirty41 = true;
    clearTimeout(serverSyncTimer41);
    serverSyncTimer41 = setTimeout(() => pushServerState41(), SERVER_SYNC_DEBOUNCE41);
}

async function pullServerState41() {
    if (!currentUser) return false;

    let result;
    try {
        result = await api41("/api/state");
    } catch (error) {
        return false;
    }

    if (!result.ok || !result.data) return false;

    const remote = result.data.data;
    const remoteMs = Number(result.data.updatedAtMs) || 0;
    const marker = Number(localStorage.getItem(stateSyncKey41(currentUser))) || 0;

    if (!remote || !remote.keys || !Object.keys(remote.keys).length) {
        await pushServerState41();
        return false;
    }

    if (remoteMs <= marker) return false;

    const applied = applyServerState41(remote.keys, remote.times);
    markStateSynced41(remoteMs);

    if (applyServerState41.ahead) {
        try { await pushServerState41(); } catch (error) {}
    }

    return applied > 0;
}

async function syncOnStart41() {
    if (!currentUser) return;

    try {
        if (sessionStorage.getItem(SERVER_RELOAD_FLAG41) === "1") {
            sessionStorage.removeItem(SERVER_RELOAD_FLAG41);
        }
    } catch (error) {}

    let result;
    try {
        result = await api41("/api/state");
    } catch (error) {
        return;
    }

    if (!result.ok || !result.data) return;

    const remote = result.data.data;
    const remoteMs = Number(result.data.updatedAtMs) || 0;
    const marker = Number(localStorage.getItem(stateSyncKey41(currentUser))) || 0;

    if (!remote || !remote.keys || !Object.keys(remote.keys).length || remoteMs <= marker) return;

    const applied = applyServerState41(remote.keys, remote.times);
    markStateSynced41(remoteMs);

    if (applyServerState41.ahead) {
        try { await pushServerState41(); } catch (error) {}
    }

    if (!applied) return;

    try {
        sessionStorage.setItem(SERVER_RELOAD_FLAG41, "1");
    } catch (error) {}

    toast(pick4(
        "Data terbaru dari server dimuat.",
        "Latest data loaded from the server.",
        "Se cargaron los datos más recientes del servidor.",
        "サーバーの最新データを読み込んだよ。"
    ));
    setTimeout(() => location.reload(), 700);
}

async function ensureLocalAccount41(username, password, displayName) {
    const key = "elipsAccount_" + username;
    if (localStorage.getItem(key)) return;

    const account = {
        name: displayName || username,
        passwordHash: await hashPassword(password),
        birthday: "",
        createdAt: new Date().toISOString()
    };

    localStorage.setItem(key, JSON.stringify(account));
}

const baseRegisterLocal41 = register;
register = async function () {
    const name = ($("registerName").value || "").trim();
    const password = $("registerPassword").value || "";
    const confirm = $("confirmPassword").value || "";
    const username = name.toLowerCase();

    if (!name || !password || !confirm || password.length < 6 || password !== confirm) {
        return baseRegisterLocal41();
    }

    let result = null;
    try {
        result = await api41("/api/register", { method: "POST", body: { username, password } });
    } catch (error) {
        return baseRegisterLocal41();
    }

    if (!result) return baseRegisterLocal41();

    if (result.ok) {
        const displayName = result.data && result.data.user ? result.data.user.username : name;
        currentUser = username;
        await ensureLocalAccount41(username, password, displayName);
        await pullServerState41();
        localStorage.setItem("elipsSession", username);
        try { sessionStorage.setItem("elipsAuthFresh41", "1"); } catch (error) {}
        if (result.data && result.data.recoveryCode) {
            showRecoveryCode41(result.data.recoveryCode, true);
        }
        enterApp();
        return;
    }

    if (result.status === 409) {
        return authError(pick4(
            "Nama tersebut sudah digunakan.",
            "That name is already taken.",
            "Ese nombre ya está en uso.",
            "その名前はもう使われているよ。"
        ));
    }

    if (result.status === 400) {
        return authError(pick4(
            "Nama 3–24 karakter (huruf, angka, spasi, garis bawah). Password minimal 6 karakter.",
            "Use 3–24 letters/numbers/spaces/underscore. Password at least 6 characters.",
            "Usa 3–24 letras/números/espacios/guion bajo. Contraseña de al menos 6 caracteres.",
            "名前は3～24文字の英数字・スペース・_。パスワードは6文字以上だよ。"
        ));
    }

    return baseRegisterLocal41();
};

const baseLoginLocal41 = login;
login = async function () {
    const username = ($("loginName").value || "").trim().toLowerCase();
    const password = $("loginPassword").value || "";

    if (!username || !password) return baseLoginLocal41();

    let result = null;
    try {
        result = await api41("/api/login", { method: "POST", body: { username, password } });
    } catch (error) {
        result = null;
    }

    if (!result) return baseLoginLocal41();

    if (result.ok) {
        const displayName = result.data && result.data.user ? result.data.user.username : username;
        currentUser = username;
        await ensureLocalAccount41(username, password, displayName);
        await pullServerState41();
        localStorage.setItem("elipsSession", username);
        enterApp();
        return;
    }

    let local = null;
    try {
        local = JSON.parse(localStorage.getItem("elipsAccount_" + username) || "null");
    } catch (error) {}

    const localHash = await hashPassword(password);

    if (local && local.passwordHash === localHash) {
        if (/^[a-zA-Z0-9_ ]{3,24}$/.test(username)) {
            try {
                const migrated = await api41("/api/register", {
                    method: "POST",
                    body: { username, password }
                });

                if (migrated && migrated.ok) {
                    currentUser = username;
                    await pullServerState41();
                    localStorage.setItem("elipsSession", username);
                    enterApp();
                    return;
                }
            } catch (error) {}
        }

        currentUser = username;
        localStorage.setItem("elipsSession", username);
        enterApp();
        return;
    }

    authError(pick4(
        "Username atau password salah.",
        "Wrong username or password.",
        "Usuario o contraseña incorrectos.",
        "ユーザー名かパスワードが違うよ。"
    ));
};

const baseLogoutLocal41 = logout;
logout = function () {
    try {
        fetch("/api/logout", {
            method: "POST",
            credentials: "same-origin",
            keepalive: true
        }).catch(() => {});
    } catch (error) {}

    baseLogoutLocal41();
};

/* ---------- TARGET & KEBIASAAN (JURNAL) ---------- */

function goalsKey41() {
    return "elipsGoals41_" + currentUser;
}

function habitsKey41() {
    return "elipsHabits41_" + currentUser;
}

function readJournalList41(key) {
    try {
        const value = JSON.parse(localStorage.getItem(key) || "[]");
        return Array.isArray(value) ? value : [];
    } catch (error) {
        return [];
    }
}

function writeJournalList41(key, list) {
    localStorage.setItem(key, JSON.stringify(list));
}

function ensureJournalExtras41() {
    const layout = document.querySelector("#journal .journal-layout");
    if (!layout) return;

    if (!$("journalExtrasStyles41")) {
        const style = document.createElement("style");
        style.id = "journalExtrasStyles41";
        style.textContent = `
.journal-extras41 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(270px, 1fr));
    gap: 18px;
    margin-top: 18px;
}
.journal-extras41 .panel { padding: 20px 22px 22px; }
.je-head41 {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 4px;
}
.je-head41 h2 { margin: 0; }
.je-count41 {
    color: var(--muted);
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: .6px;
    text-transform: uppercase;
}
.je-sub41 {
    margin: 0 0 12px;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.6;
}
.je-add41 {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
}
.je-add41 input {
    flex: 1 1 130px;
    min-width: 0;
    padding: 9px 11px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--surface-2);
    color: var(--ink);
    font: inherit;
    font-size: 12.5px;
}
.je-add41 input[type="date"] { flex: 0 1 140px; }
.je-add41 button {
    flex: 0 0 auto;
    padding: 9px 13px;
    border: 0;
    border-radius: 10px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-size: 12.5px;
    font-weight: 700;
    cursor: pointer;
}
.je-list41 { display: grid; gap: 8px; }
.je-empty41 {
    padding: 14px 12px;
    border: 1px dashed var(--line);
    border-radius: 12px;
    color: var(--muted);
    font-size: 11.5px;
    line-height: 1.6;
    text-align: center;
}
.je-item41 {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    padding: 9px 10px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--surface-2);
}
.je-item41 input[type="checkbox"] {
    width: 15px;
    height: 15px;
    margin-top: 2px;
    accent-color: var(--accent);
    flex: 0 0 auto;
    cursor: pointer;
}
.je-body41 { flex: 1 1 auto; min-width: 0; }
.je-title41 {
    display: block;
    color: var(--ink);
    font-size: 13px;
    font-weight: 600;
    line-height: 1.4;
    word-break: break-word;
}
.je-item41.done41 .je-title41 {
    color: var(--muted);
    text-decoration: line-through;
}
.je-meta41 {
    display: block;
    margin-top: 2px;
    color: var(--muted);
    font-size: 10.5px;
    letter-spacing: .3px;
}
.je-meta41.late41 { color: #b74e66; }
.je-del41 {
    flex: 0 0 auto;
    width: 24px;
    height: 24px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--muted);
    font-size: 15px;
    line-height: 1;
    cursor: pointer;
}
.je-del41:hover { background: var(--surface); color: #b74e66; }
.je-habit41 {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 10px;
    padding: 10px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--surface-2);
}
.je-week41 {
    display: flex;
    gap: 4px;
    flex: 0 0 auto;
}
.je-dot41 {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--line);
}
.je-dot41.on { background: var(--accent); }
.je-dot41.today { outline: 2px solid color-mix(in srgb, var(--accent) 35%, transparent); outline-offset: 1px; }
.je-today41 {
    flex: 0 0 auto;
    padding: 6px 10px;
    border: 1px solid var(--line);
    border-radius: 9px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
}
.je-today41.checked41 {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--ink);
}
`;
        document.head.appendChild(style);
    }

    if (!$("journalExtras41")) {
        const extras = document.createElement("div");
        extras.id = "journalExtras41";
        extras.className = "journal-extras41";
        extras.innerHTML = `
<div class="panel" id="goalPanel41">
    <div class="je-head41"><h2 id="goalTitle41"></h2><span class="je-count41" id="goalCount41"></span></div>
    <p class="je-sub41" id="goalSub41"></p>
    <div class="je-add41">
        <input id="goalInput41" maxlength="80" autocomplete="off">
        <input id="goalDate41" type="date">
        <button type="button" id="goalAdd41">+</button>
    </div>
    <div class="je-list41" id="goalList41"></div>
</div>
<div class="panel" id="habitPanel41">
    <div class="je-head41"><h2 id="habitTitle41"></h2><span class="je-count41" id="habitCount41"></span></div>
    <p class="je-sub41" id="habitSub41"></p>
    <div class="je-add41">
        <input id="habitInput41" maxlength="60" autocomplete="off">
        <button type="button" id="habitAdd41">+</button>
    </div>
    <div class="je-list41" id="habitList41"></div>
</div>`;
        layout.insertAdjacentElement("afterend", extras);

        $("goalAdd41").addEventListener("click", addGoal41);
        $("goalInput41").addEventListener("keydown", event => {
            if (event.key === "Enter") { event.preventDefault(); addGoal41(); }
        });
        $("habitAdd41").addEventListener("click", addHabit41);
        $("habitInput41").addEventListener("keydown", event => {
            if (event.key === "Enter") { event.preventDefault(); addHabit41(); }
        });
        $("goalList41").addEventListener("click", handleGoalList41);
        $("habitList41").addEventListener("click", handleHabitList41);
    }

    renderJournalExtras41();
}

function renderJournalExtras41() {
    if (!$("goalPanel41") || !currentUser) return;

    $("goalTitle41").textContent = pick4("Target", "Goals", "Metas", "目標");
    $("goalSub41").textContent = pick4(
        "Tulis target kecil, lalu centang saat selesai.",
        "Write a small goal, then tick it when done.",
        "Escribe una meta pequeña y márcala al terminarla.",
        "小さな目標を書いて、できたらチェックしてね。"
    );
    $("goalInput41").placeholder = pick4("Contoh: jalan pagi 10 menit", "Example: 10-minute morning walk", "Ejemplo: caminar 10 minutos", "例：朝10分さんぽ");
    $("goalAdd41").textContent = pick4("Tambah", "Add", "Añadir", "追加");

    $("habitTitle41").textContent = pick4("Kebiasaan", "Habits", "Hábitos", "習慣");
    $("habitSub41").textContent = pick4(
        "Kebiasaan baik dicatat per hari. Klik tombol untuk hari ini.",
        "Track a good habit day by day. Tap the button for today.",
        "Sigue un buen hábito día a día. Pulsa el botón de hoy.",
        "良い習慣を毎日記録。今日のボタンを押してね。"
    );
    $("habitInput41").placeholder = pick4("Contoh: minum air 8 gelas", "Example: drink 8 glasses of water", "Ejemplo: beber 8 vasos de agua", "例：水を8杯飲む");
    $("habitAdd41").textContent = pick4("Tambah", "Add", "Añadir", "追加");

    const goals = readJournalList41(goalsKey41());
    const open = goals.filter(goal => !goal.done).length;
    $("goalCount41").textContent = goals.length
        ? pick4(open + " aktif", open + " active", open + " activas", open + " 件")
        : "";

    const todayKey = dateKey(new Date());
    const sorted = goals.slice().sort((a, b) => {
        if (!!a.done !== !!b.done) return a.done ? 1 : -1;
        const da = a.date || "9999-12-31";
        const db = b.date || "9999-12-31";
        return da.localeCompare(db);
    });

    $("goalList41").innerHTML = sorted.length
        ? sorted.map(goal => {
            const late = !goal.done && goal.date && goal.date < todayKey;
            const meta = goal.done
                ? pick4("Selesai", "Done", "Hecha", "達成")
                : goal.date
                    ? pick4("Target ", "Due ", "Para ", "期限 ") + formatDate(goal.date)
                    : pick4("Tanpa tanggal", "No date", "Sin fecha", "日付なし");
            return '<div class="je-item41' + (goal.done ? " done41" : "") + '">'
                + '<input type="checkbox" data-goal-id="' + escapeHTML(String(goal.id)) + '"' + (goal.done ? " checked" : "") + ' aria-label="' + escapeHTML(goal.title) + '">'
                + '<span class="je-body41"><span class="je-title41">' + escapeHTML(goal.title) + "</span>"
                + '<span class="je-meta41' + (late ? " late41" : "") + '">' + escapeHTML(meta) + "</span></span>"
                + '<button type="button" class="je-del41" data-goal-del="' + escapeHTML(String(goal.id)) + '" aria-label="Hapus">×</button>'
                + "</div>";
        }).join("")
        : '<div class="je-empty41">' + escapeHTML(pick4("Belum ada target. Tambahkan satu yang kecil saja.", "No goals yet. Add one small one.", "Aún no hay metas. Añade una pequeña.", "まだ目標がないよ。小さく一つ足してみて。")) + "</div>";

    const habits = readJournalList41(habitsKey41());
    $("habitCount41").textContent = habits.length
        ? pick4(habits.length + " kebiasaan", habits.length + " habits", habits.length + " hábitos", habits.length + " 個")
        : "";

    const week = [];
    for (let offset = 6; offset >= 0; offset--) {
        const day = new Date();
        day.setHours(0, 0, 0, 0);
        day.setDate(day.getDate() - offset);
        week.push({
            key: dateKey(day),
            label: day.toLocaleDateString(locale(), { weekday: "narrow" }),
            today: offset === 0
        });
    }

    $("habitList41").innerHTML = habits.length
        ? habits.map(habit => {
            const checks = habit.checks || {};
            const dots = week.map(day => '<span class="je-dot41'
                + (checks[day.key] ? " on" : "")
                + (day.today ? " today" : "")
                + '" title="' + escapeHTML(day.label) + '"></span>').join("");
            const doneToday = !!checks[todayKey];
            return '<div class="je-habit41">'
                + '<span class="je-body41"><span class="je-title41">' + escapeHTML(habit.title) + "</span></span>"
                + '<span class="je-week41" aria-hidden="true">' + dots + "</span>"
                + '<button type="button" class="je-today41' + (doneToday ? " checked41" : "") + '" data-habit-id="' + escapeHTML(String(habit.id)) + '">'
                + escapeHTML(doneToday ? pick4("Hari ini ✓", "Today ✓", "Hoy ✓", "今日 ✓") : pick4("Hari ini", "Today", "Hoy", "今日"))
                + "</button>"
                + '<button type="button" class="je-del41" data-habit-del="' + escapeHTML(String(habit.id)) + '" aria-label="Hapus">×</button>'
                + "</div>";
        }).join("")
        : '<div class="je-empty41">' + escapeHTML(pick4("Belum ada kebiasaan. Mulai satu, pelan-pelan.", "No habits yet. Start with one, gently.", "Aún no hay hábitos. Empieza con uno, con calma.", "まだ習慣がないよ。一つ、ゆっくり始めよう。")) + "</div>";
}

function addGoal41() {
    if (!currentUser) return;
    const input = $("goalInput41");
    const dateInput = $("goalDate41");
    const title = (input.value || "").trim();
    if (!title) { input.focus(); return; }

    const goals = readJournalList41(goalsKey41());
    goals.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        title,
        date: (dateInput && dateInput.value) || "",
        done: false,
        createdAt: new Date().toISOString()
    });
    writeJournalList41(goalsKey41(), goals);

    input.value = "";
    if (dateInput) dateInput.value = "";
    renderJournalExtras41();
    input.focus();
}

function handleGoalList41(event) {
    const del = event.target.closest("[data-goal-del]");
    if (del) {
        const id = String(del.dataset.goalDel);
        writeJournalList41(goalsKey41(), readJournalList41(goalsKey41()).filter(goal => String(goal.id) !== id));
        renderJournalExtras41();
        return;
    }

    const check = event.target.closest("input[data-goal-id]");
    if (!check) return;

    const id = String(check.dataset.goalId);
    const goals = readJournalList41(goalsKey41());
    const goal = goals.find(item => String(item.id) === id);
    if (!goal) return;

    goal.done = !!check.checked;
    goal.doneAt = goal.done ? new Date().toISOString() : "";
    writeJournalList41(goalsKey41(), goals);
    renderJournalExtras41();

    if (goal.done) {
        const companion = $("companion");
        if (companion && !companion.classList.contains("hidden")) {
            companionExpr41("proud", 2800);
        }
    }
}

function addHabit41() {
    if (!currentUser) return;
    const input = $("habitInput41");
    const title = (input.value || "").trim();
    if (!title) { input.focus(); return; }

    const habits = readJournalList41(habitsKey41());
    habits.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        title,
        checks: {},
        createdAt: new Date().toISOString()
    });
    writeJournalList41(habitsKey41(), habits);

    input.value = "";
    renderJournalExtras41();
    input.focus();
}

function handleHabitList41(event) {
    const del = event.target.closest("[data-habit-del]");
    if (del) {
        const id = String(del.dataset.habitDel);
        writeJournalList41(habitsKey41(), readJournalList41(habitsKey41()).filter(habit => String(habit.id) !== id));
        renderJournalExtras41();
        return;
    }

    const toggle = event.target.closest("[data-habit-id]");
    if (!toggle) return;

    const id = String(toggle.dataset.habitId);
    const habits = readJournalList41(habitsKey41());
    const habit = habits.find(item => String(item.id) === id);
    if (!habit) return;

    habit.checks = habit.checks && typeof habit.checks === "object" ? habit.checks : {};
    const today = dateKey(new Date());
    if (habit.checks[today]) delete habit.checks[today];
    else habit.checks[today] = true;

    writeJournalList41(habitsKey41(), habits);
    renderJournalExtras41();
}

const baseChangeLanguageJournal41 = changeLanguage;
changeLanguage = function (code) {
    const result = baseChangeLanguageJournal41(code);
    setTimeout(() => {
        try { renderJournalExtras41(); } catch (error) {}
        try { syncRadioLabels41(); } catch (error) {}
    }, 60);
    return result;
};

/* ---------- MUSIK DI DALAM APLIKASI ---------- */

const RADIO_STATIONS41 = [
    { id: "groove", name: "Groove Salad", desc: "Chill & downtempo", url: "https://ice4.somafm.com/groovesalad-128-mp3" },
    { id: "deep", name: "Deep Space One", desc: "Ambient & space", url: "https://ice4.somafm.com/deepspaceone-128-mp3" },
    { id: "drone", name: "Drone Zone", desc: "Atmospheric", url: "https://ice4.somafm.com/dronezone-128-mp3" },
    { id: "lush", name: "Lush", desc: "Vocal chill", url: "https://ice4.somafm.com/lush-128-mp3" },
    { id: "indie", name: "Indie Pop Rocks", desc: "Indie pop", url: "https://ice4.somafm.com/indiepop-128-mp3" },
    { id: "lofi", name: "Lofi Hip Hop", desc: "Beats to relax", url: "https://live.hunter.fm/lofi_high" },
    { id: "chillout", name: "Chillout", desc: "Relaxing vibes", url: "https://stream.zeno.fm/f3wvbbqmdg8uv" }
];

let radioAudio41 = null;
let radioStation41 = "";

function radioLabel41(id, en, es, ja) {
    return pick4(id, en, es, ja);
}

function ensureRadio41() {
    const banner = document.querySelector("#music .music-banner");
    if (!banner || $("radioPanel41")) return;

    if (!$("radioStyles41")) {
        const style = document.createElement("style");
        style.id = "radioStyles41";
        style.textContent = `
.radio41 {
    margin-bottom: 18px;
    padding: 20px 22px 18px;
    background:
        radial-gradient(120% 140% at 0% 0%, color-mix(in srgb, var(--accent) 10%, transparent), transparent 55%),
        var(--surface);
}
.radio-head41 {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px 14px;
}
.radio-head41 h2 { margin: 0; }
.radio-state41 {
    color: var(--muted);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: .3px;
}
.radio-state41.playing41 { color: var(--accent); }
.radio-sub41 {
    margin: 4px 0 12px;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.6;
}
.radio-chips41 {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    margin-bottom: 13px;
}
.radio-chip41 {
    padding: 7px 12px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--ink);
    font: inherit;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    transition: border-color .18s, background .18s;
}
.radio-chip41 small {
    display: block;
    color: var(--muted);
    font-size: 9.5px;
    font-weight: 500;
    letter-spacing: .2px;
}
.radio-chip41:hover { border-color: var(--accent); }
.radio-chip41.active41 {
    border-color: var(--accent);
    background: var(--accent-soft);
}
.radio-file-btn41 {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 10px 16px;
    border: 1px dashed var(--line);
    border-radius: 12px;
    background: var(--surface-2);
    color: var(--ink);
    font: inherit;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    transition: border-color .18s, background .18s, transform .18s;
}
.radio-file-btn41:hover {
    border-color: var(--accent);
    background: var(--surface);
    transform: translateY(-1px);
}
.radio-controls41 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
}
.radio-controls41 .primary-button {
    flex: 0 0 auto;
    width: auto;
    padding: 10px 26px;
}
.radio-controls41 input[type="range"] {
    flex: 0 1 150px;
    accent-color: var(--accent);
}
.radio-err41 {
    min-height: 14px;
    margin: 8px 0 0;
    color: #b74e66;
    font-size: 11.5px;
}
`;
        document.head.appendChild(style);
    }

    const panel = document.createElement("div");
    panel.id = "radioPanel41";
    panel.className = "panel radio41";
    panel.innerHTML = `
<div class="radio-head41">
    <h2 id="radioTitle41"></h2>
    <span class="radio-state41" id="radioState41"></span>
</div>
<p class="radio-sub41" id="radioSub41"></p>
<div class="radio-chips41" id="radioChips41"></div>
<div class="radio-controls41">
    <button type="button" class="primary-button" id="radioPlay41"></button>
    <label class="radio-file-btn41" id="radioFileLabel41" title="Pilih file musik dari File Explorer Anda">
        📂 <span id="radioFileText41">Pilih File Musik</span>
        <input type="file" id="radioFileInput41" accept="audio/*" multiple style="display:none">
    </label>
    <input type="range" id="radioVolume41" min="0" max="100" step="1" aria-label="Volume">
</div>
<p class="radio-err41" id="radioErr41"></p>`;
    banner.insertAdjacentElement("afterend", panel);

    $("radioChips41").innerHTML = RADIO_STATIONS41.map(station => (
        '<button type="button" class="radio-chip41" data-radio="' + station.id + '">'
        + escapeHTML(station.name) + "<small>" + escapeHTML(station.desc) + "</small></button>"
    )).join("");

    $("radioChips41").addEventListener("click", event => {
        const chip = event.target.closest("[data-radio]");
        if (!chip) return;
        const station = RADIO_STATIONS41.find(item => item.id === chip.dataset.radio);
        if (!station) return;
        playRadio41(station);
    });

    $("radioPlay41").addEventListener("click", toggleRadio41);
    
    $("radioFileInput41").addEventListener("change", event => {
        const files = event.target.files;
        if (!files || files.length === 0) return;
        const file = files[0];
        playLocalAudio41(file);
    });

    $("radioVolume41").addEventListener("input", event => {
        const value = Number(event.target.value) || 0;
        if (radioAudio41) radioAudio41.volume = value / 100;
        try { localStorage.setItem("elipsRadioVolume41", String(value)); } catch (error) {}
    });

    let storedVolume = 70;
    try { storedVolume = Number(localStorage.getItem("elipsRadioVolume41")); } catch (error) {}
    if (!Number.isFinite(storedVolume)) storedVolume = 70;
    $("radioVolume41").value = String(storedVolume);

    syncRadioLabels41();
}
function playLocalAudio41(file) {
    if (!file) return;

    if (!radioAudio41) {
        radioAudio41 = new Audio();
        radioAudio41.preload = "auto";
        radioAudio41.addEventListener("playing", () => {
            $("radioState41classListAdd41")?.(); // safety
            $("radioState41").classList.add("playing41");
            $("radioErr41").textContent = "";
            updateRadioButton41();
        });
        radioAudio41.addEventListener("pause", () => {
            $("radioState41").classList.remove("playing41");
            if (radioStation41) $("radioState41").textContent = radioLabel41("Berhenti", "Paused", "En pausa", "一時停止");
            updateRadioButton41();
        });
        radioAudio41.addEventListener("error", () => {
            $("radioState41").classList.remove("playing41");
            $("radioErr41").textContent = radioLabel41(
                "Gagal memutar file audio tersebut.",
                "Failed to play this audio file.",
                "No se pudo reproducir este archivo de audio.",
                "このオーディオファイルを再生できませんでした。"
            );
            updateRadioButton41();
        });
    }

    radioStation41 = "file_" + file.name;
    document.querySelectorAll("#radioChips41 [data-radio]").forEach(chip => {
        chip.classList.remove("active41");
    });

    const fileTextEl = $("radioFileText41");
    if (fileTextEl) {
        fileTextEl.textContent = file.name.length > 20 ? file.name.slice(0, 18) + "..." : file.name;
    }

    const fileURL = URL.createObjectURL(file);
    radioAudio41.src = fileURL;
    $("radioState41").textContent = radioLabel41("Memutar · ", "Playing · ", "Sonando · ", "再生中 · ") + file.name;
    $("radioState41").classList.add("playing41");
    $("radioErr41").textContent = "";

    const volumeInput = $("radioVolume41");
    radioAudio41.volume = volumeInput ? (Number(volumeInput.value) || 70) / 100 : 0.7;

    const playPromise = radioAudio41.play();
    if (playPromise && playPromise.catch) {
        playPromise.catch(() => {
            $("radioState41").classList.remove("playing41");
            $("radioErr41").textContent = radioLabel41(
                "Ketuk tombol putar sekali lagi untuk mulai.",
                "Tap play once more to start.",
                "Pulsa reproducir una vez más.",
                "もう一度再生ボタンを押してね。"
            );
            updateRadioButton41();
        });
    }
    updateRadioButton41();
}



function syncRadioLabels41() {
    if (!$("radioPanel41")) return;

    $("radioTitle41").textContent = radioLabel41("Putar di sini", "Play right here", "Escuchar aquí", "ここで再生");
    $("radioSub41").textContent = radioLabel41(
        "Radio santai langsung di aplikasi. Tidak perlu buka tab lain.",
        "Gentle radio inside the app. No extra tabs needed.",
        "Radio tranquila dentro de la app. Sin pestañas extra.",
        "アプリの中でそのまま流せるラジオだよ。"
    );
    if (!radioStation41) $("radioState41").textContent = radioLabel41("Siap diputar", "Ready", "Listo", "再生できます");
    updateRadioButton41();
}

function playRadio41(station) {
    if (!station) return;

    if (!radioAudio41) {
        radioAudio41 = new Audio();
        radioAudio41.preload = "none";
        radioAudio41.addEventListener("playing", () => {
            const current = RADIO_STATIONS41.find(item => item.id === radioStation41);
            $("radioState41").textContent = radioLabel41("Memutar · ", "Playing · ", "Sonando · ", "再生中 · ") + (current ? current.name : "");
            $("radioState41").classList.add("playing41");
            $("radioErr41").textContent = "";
            updateRadioButton41();
        });
        radioAudio41.addEventListener("pause", () => {
            $("radioState41").classList.remove("playing41");
            if (radioStation41) $("radioState41").textContent = radioLabel41("Berhenti", "Paused", "En pausa", "一時停止");
            updateRadioButton41();
        });
        radioAudio41.addEventListener("error", () => {
            $("radioState41").classList.remove("playing41");
            $("radioErr41").textContent = radioLabel41(
                "Stasiun ini sedang tidak bisa dihubungi. Coba stasiun lain, ya.",
                "This station can't be reached right now. Try another one.",
                "Esta emisora no está disponible ahora. Prueba otra.",
                "この局に今は繋がらないみたい。別の局を試してね。"
            );
            updateRadioButton41();
        });
    }

    const wasSame = radioStation41 === station.id && !radioAudio41.paused;
    radioStation41 = station.id;

    document.querySelectorAll("#radioChips41 [data-radio]").forEach(chip => {
        chip.classList.toggle("active41", chip.dataset.radio === station.id);
    });

    if (wasSame) {
        radioAudio41.pause();
        return;
    }

    const volumeInput = $("radioVolume41");
    radioAudio41.volume = volumeInput ? (Number(volumeInput.value) || 70) / 100 : 0.7;
    radioAudio41.src = station.url;
    $("radioErr41").textContent = "";

    const playPromise = radioAudio41.play();
    if (playPromise && playPromise.catch) {
        playPromise.catch(() => {
            $("radioState41").classList.remove("playing41");
            $("radioErr41").textContent = radioLabel41(
                "Ketuk tombol putar sekali lagi untuk mulai.",
                "Tap play once more to start.",
                "Pulsa reproducir una vez más.",
                "もう一度再生ボタンを押してね。"
            );
            updateRadioButton41();
        });
    }
    updateRadioButton41();
}

function toggleRadio41() {
    if (!radioAudio41 || !radioStation41) {
        if (RADIO_STATIONS41[0]) playRadio41(RADIO_STATIONS41[0]);
        return;
    }

    if (radioAudio41.paused) {
        radioAudio41.play().catch(() => {});
    } else {
        radioAudio41.pause();
    }
    updateRadioButton41();
}

function updateRadioButton41() {
    const button = $("radioPlay41");
    if (!button) return;

    const playing = radioAudio41 && !radioAudio41.paused;
    button.textContent = playing
        ? radioLabel41("Jeda", "Pause", "Pausa", "一時停止")
        : radioLabel41("Putar", "Play", "Reproducir", "再生");
}

/* ---------- PEMILIH APLIKASI MUSIK ---------- */

const MUSIC_APPS41 = [
    { label: "Spotify App", icon: "🟢", build: q => "spotify:search:" + encodeURIComponent(q) },
    { label: "YouTube Music", icon: "🎧", build: q => "https://music.youtube.com/search?q=" + encodeURIComponent(q) },
    { label: "YouTube", icon: "📺", build: q => "https://www.youtube.com/results?search_query=" + encodeURIComponent(q) },
    { label: "Microsoft Edge", icon: "🌊", build: q => "microsoft-edge:https://music.youtube.com/search?q=" + encodeURIComponent(q) },
    { label: "Brave", icon: "🦁", build: q => "https://search.brave.com/search?q=" + encodeURIComponent(q) + "%20playlist" },
    { label: "Spotify Web", icon: "💚", build: q => "https://open.spotify.com/search/" + encodeURIComponent(q) },
    { label: "Apple Music", icon: "🍎", build: q => "https://music.apple.com/search?term=" + encodeURIComponent(q) }
];

function closeMusicChooser41() {
    const modal = $("musicChooser41");
    if (modal) modal.classList.remove("show41");
}

function openMusicChooser41(query, title) {
    const q = String(query || "").trim() || "lofi chill";
    let modal = $("musicChooser41");

    if (!modal) {
        modal = document.createElement("div");
        modal.id = "musicChooser41";
        modal.className = "music-chooser41";
        modal.innerHTML = ''
            + '<div class="music-chooser-card41" role="dialog" aria-modal="true">'
            + '  <div class="music-chooser-head41">'
            + '    <div><span class="eyebrow" id="musicChooserEyebrow41"></span><h3 id="musicChooserTitle41"></h3></div>'
            + '    <button type="button" class="music-chooser-close41" aria-label="Tutup">×</button>'
            + '  </div>'
            + '  <div class="music-chooser-grid41" id="musicChooserGrid41"></div>'
            + '</div>';
        document.body.appendChild(modal);

        modal.addEventListener("click", event => {
            if (event.target === modal || event.target.closest(".music-chooser-close41")) {
                closeMusicChooser41();
            }
        });
        $("musicChooserGrid41").addEventListener("click", event => {
            const button = event.target.closest("[data-music-app]");
            if (!button) return;
            const app = MUSIC_APPS41[Number(button.dataset.musicApp)];
            const currentQuery = modal.dataset.query41 || "";
            closeMusicChooser41();
            if (app) openApp(app.build(currentQuery));
        });
        document.addEventListener("keydown", event => {
            if (event.key === "Escape") closeMusicChooser41();
        });
    }

    modal.dataset.query41 = q;
    $("musicChooserEyebrow41").textContent = pick4("BUKA DENGAN", "OPEN WITH", "ABRIR CON", "ひらく");
    $("musicChooserTitle41").textContent = title
        ? title + " · " + pick4("pilih aplikasi", "choose an app", "elige una app", "アプリを選ぶ")
        : pick4("Pilih aplikasi", "Choose an app", "Elige una app", "アプリを選ぶ");
    $("musicChooserGrid41").innerHTML = MUSIC_APPS41.map((app, index) => (
        '<button type="button" class="music-chooser-app41" data-music-app="' + index + '">'
        + '<span aria-hidden="true">' + app.icon + "</span>" + escapeHTML(app.label) + "</button>"
    )).join("");

    modal.classList.add("show41");
}

function setupMusicChooser41() {
    const grid = document.querySelector("#music .music-grid");
    if (!grid || grid.dataset.chooser41) return;
    grid.dataset.chooser41 = "1";
    grid.addEventListener("click", event => {
        const card = event.target.closest("[data-music-query]");
        if (!card) return;
        event.preventDefault();
        openMusicChooser41(card.dataset.musicQuery, card.dataset.musicTitle);
    });
}

/* ---------- MINI PLAYER MELAYANG ---------- */

const MMP_PRESETS41 = ["lofi", "lush", "deep", "drone"];
let mmpIndex41 = 0;

function mmpStation41(index) {
    const total = RADIO_STATIONS41.length;
    const safe = ((index % total) + total) % total;
    return RADIO_STATIONS41[safe];
}

function stopRadioForMini41() {
    if (radioAudio41 && !radioAudio41.paused) {
        radioAudio41.pause();
        try { updateRadioButton41(); } catch (error) {}
    }
}

function stopMusicMini41() {
    const audio = $("mmpAudio");
    if (audio && !audio.paused) audio.pause();
}

function mmpSync41() {
    const audio = $("mmpAudio");
    const station = mmpStation41(mmpIndex41);
    const name = $("mmpTrackName");
    const button = $("mmpPlayPauseBtn");
    const panel = $("musicMiniPanel");

    if (name && station) name.textContent = station.name + " · " + station.desc;

    const playing = !!(audio && !audio.paused);
    if (button) button.textContent = playing ? "❚❚" : "▶";
    if (panel) panel.classList.toggle("playing41", playing);
}

function playMusicMiniStation41(index) {
    const audio = $("mmpAudio");
    const station = mmpStation41(index);
    if (!audio || !station) return;

    mmpIndex41 = RADIO_STATIONS41.indexOf(station);
    stopRadioForMini41();
    audio.src = station.url;
    audio.volume = 0.7;
    const promise = audio.play();
    if (promise && promise.catch) promise.catch(() => {});
    mmpSync41();
}

function mmpPlayPreset(index) {
    const id = MMP_PRESETS41[Number(index)] || MMP_PRESETS41[0];
    const found = RADIO_STATIONS41.findIndex(station => station.id === id);
    playMusicMiniStation41(found < 0 ? mmpIndex41 : found);
}

function mmpTogglePlay() {
    const audio = $("mmpAudio");
    if (!audio) return;

    if (!audio.src) {
        playMusicMiniStation41(mmpIndex41);
        return;
    }

    if (audio.paused) {
        stopRadioForMini41();
        const promise = audio.play();
        if (promise && promise.catch) promise.catch(() => {});
    } else {
        audio.pause();
    }
    mmpSync41();
}

function mmpNextTrack() {
    playMusicMiniStation41(mmpIndex41 + 1);
}

function mmpPrevTrack() {
    playMusicMiniStation41(mmpIndex41 - 1);
}

function ensureMusicMini41() {
    const widget = $("musicMiniPlayerWidget");
    const audio = $("mmpAudio");
    if (!widget || !audio || widget.dataset.wired41) return;
    widget.dataset.wired41 = "1";
    audio.volume = 0.7;
    audio.addEventListener("playing", mmpSync41);
    audio.addEventListener("pause", mmpSync41);
    audio.addEventListener("error", mmpSync41);
}

function openMusicMiniPlayer() {
    ensureMusicMini41();
    const widget = $("musicMiniPlayerWidget");
    const panel = $("musicMiniPanel");
    if (!widget || !panel) return;
    widget.classList.remove("hidden", "mmp-min41");
    widget.classList.add("mmp-open41");
    panel.classList.remove("hidden");
    mmpSync41();
}

function minimizeMusicMiniPlayer() {
    const widget = $("musicMiniPlayerWidget");
    const panel = $("musicMiniPanel");
    if (!widget || !panel) return;
    panel.classList.add("hidden");
    widget.classList.remove("mmp-open41");
    widget.classList.add("mmp-min41");
}

function toggleMusicMiniPlayer() {
    const panel = $("musicMiniPanel");
    if (!panel) return;
    if (panel.classList.contains("hidden")) openMusicMiniPlayer();
    else minimizeMusicMiniPlayer();
}

function closeMusicMiniPlayerCompletely() {
    stopMusicMini41();
    const widget = $("musicMiniPlayerWidget");
    const panel = $("musicMiniPanel");
    if (panel) panel.classList.add("hidden");
    if (widget) {
        widget.classList.remove("mmp-open41", "mmp-min41");
        widget.classList.add("hidden");
    }
}

const basePlayRadio41Mini = playRadio41;
playRadio41 = function (station) {
    stopMusicMini41();
    return basePlayRadio41Mini(station);
};

const basePlayLocalAudio41Mini = playLocalAudio41;
playLocalAudio41 = function (file) {
    stopMusicMini41();
    return basePlayLocalAudio41Mini(file);
};

setupMusicChooser41();
ensureMusicMini41();

/* ---------- NOTIFIKASI & SAPAAN PENYAMBUNG ---------- */

function notifyRoutine41(text, tag) {
    try {
        if (!("Notification" in window) || Notification.permission !== "granted") return;

        const body = String(text || "").replace(/[✨💛🌙🍚🍽️☀️💧🌷🎉📌⏰]/g, "").trim();
        if (!body) return;

        const notification = new Notification(companionName41(), {
            body,
            tag: tag || "elips-reminder"
        });
        notification.onclick = () => {
            try { window.focus(); notification.close(); } catch (error) {}
        };
    } catch (error) {}
}

function syncNotifyLabels41() {
    if (!$("notifyCard41")) return;

    $("notifyTitle41").textContent = pick4("Notifikasi pengingat", "Reminder notifications", "Notificaciones de recordatorio", "リマインダー通知");

    const supported = "Notification" in window;
    const permission = supported ? Notification.permission : "unsupported";
    const status = $("notifyStatus41");
    const button = $("notifyBtn41");

    button.disabled = permission === "granted" || permission === "denied" || permission === "unsupported";

    if (!supported) {
        status.textContent = pick4(
            "Browser ini tidak mendukung notifikasi. Pengingat tetap muncul di dalam aplikasi.",
            "This browser doesn't support notifications. Reminders still appear inside the app.",
            "Este navegador no admite notificaciones. Los recordatorios siguen apareciendo en la app.",
            "このブラウザは通知に対応していないよ。リマインダーはアプリ内に表示されるよ。"
        );
        button.textContent = pick4("Tidak didukung", "Not supported", "No compatible", "非対応");
        return;
    }

    if (permission === "granted") {
        status.textContent = pick4(
            "Aktif. Saat tab ElipS sedang di belakang, pengingat muncul sebagai notifikasi.",
            "Active. When the ElipS tab is in the background, reminders arrive as notifications.",
            "Activo. Cuando la pestaña de ElipS está en segundo plano, los recordatorios llegan como notificaciones.",
            "オンだよ。ElipSのタブが裏にあっても、リマインダーが通知で届くよ。"
        );
        button.textContent = pick4("Sudah aktif ✓", "Active ✓", "Activo ✓", "オン ✓");
    } else if (permission === "denied") {
        status.textContent = pick4(
            "Diblokir. Buka pengaturan situs di browser, izinkan notifikasi untuk ElipS, lalu muat ulang.",
            "Blocked. Open the site settings in your browser, allow notifications for ElipS, then reload.",
            "Bloqueado. Abre los ajustes del sitio, permite notificaciones para ElipS y recarga.",
            "ブロックされてるよ。ブラウザのサイト設定で通知を許可してから再読み込みしてね。"
        );
        button.textContent = pick4("Diblokir", "Blocked", "Bloqueado", "ブロック中");
    } else {
        status.textContent = pick4(
            "Belum aktif. Izinkan notifikasi supaya pengingat tetap sampai saat tab sedang di belakang.",
            "Not active yet. Allow notifications so reminders still arrive while the tab is in the background.",
            "Aún no está activo. Permite notificaciones para que los recordatorios lleguen con la pestaña en segundo plano.",
            "まだオフだよ。タブが裏でもリマインダーが届くように通知を許可してね。"
        );
        button.textContent = pick4("Aktifkan notifikasi", "Enable notifications", "Activar notificaciones", "通知をオンにする");
    }
}

function ensureNotifySettings41() {
    const panel = document.querySelector("#settings .settings-panel");
    if (!panel || $("notifyCard41")) return;

    const card = document.createElement("div");
    card.id = "notifyCard41";
    card.className = "recovery-card41";
    card.innerHTML = '<h2 id="notifyTitle41"></h2>'
        + '<p class="recovery-note41" id="notifyStatus41"></p>'
        + '<button type="button" class="primary-button" id="notifyBtn41"></button>';
    panel.appendChild(card);

    $("notifyBtn41").addEventListener("click", () => {
        if (!("Notification" in window)) return syncNotifyLabels41();
        try {
            Notification.requestPermission().then(syncNotifyLabels41).catch(syncNotifyLabels41);
        } catch (error) {
            syncNotifyLabels41();
        }
    });

    syncNotifyLabels41();
}

function touchLastSeen41() {
    try { localStorage.setItem("elipsLastSeen41", String(Date.now())); } catch (error) {}
}

let catchUpDone41 = false;

function catchUpLove41() {
    if (catchUpDone41 || !currentUser) return;

    if (document.hidden || document.body.classList.contains("privacy-locked41")) {
        setTimeout(catchUpLove41, 8000);
        return;
    }

    catchUpDone41 = true;

    let last = 0;
    try { last = Number(localStorage.getItem("elipsLastSeen41")) || 0; } catch (error) {}

    if (last && Date.now() - last > 3 * 3600 * 1000) {
        allowCompanionVoice41(10000);
        companionSay(pick4(
            "Sudah lama tidak bertemu. Aku di sini, kok. Jangan lupa makan, minum, dan istirahat, ya. 💛",
            "It's been a while. I'm still here. Don't forget to eat, drink, and rest, okay? 💛",
            "Ha pasado un rato. Sigo aquí. No olvides comer, beber y descansar. 💛",
            "しばらくぶりだね。ちゃんとここにいるよ。ごはんと水分と休憩、忘れないでね。💛"
        ), 8000);
    }

    touchLastSeen41();
}

document.addEventListener("visibilitychange", () => {
    if (document.hidden) touchLastSeen41();
    else catchUpLove41();
});
setInterval(() => {
    if (!document.hidden) touchLastSeen41();
}, 60000);

/* ---------- PASSWORD: SINKRON SERVER, KODE PEMULIHAN ---------- */

const baseChangePasswordServer41 = changePassword;
changePassword = async function () {
    const password = $("newPassword") ? $("newPassword").value : "";
    const confirm = $("confirmNewPassword") ? $("confirmNewPassword").value : "";

    if (currentUser && password.length >= 6 && password === confirm) {
        try {
            const result = await api41("/api/password", {
                method: "PUT",
                body: { password }
            });

            if (result.ok) return baseChangePasswordServer41();

            if (result.status !== 401) {
                return toast((result.data && result.data.message) || pick4(
                    "Password belum bisa diganti. Coba lagi.",
                    "Password could not be changed. Try again.",
                    "No se pudo cambiar la contraseña. Inténtalo de nuevo.",
                    "パスワードを変更できなかったよ。もう一度試してね。"
                ));
            }
        } catch (error) {}
    }

    return baseChangePasswordServer41();
};

function recoveryText41(id, en, es, ja) {
    return pick4(id, en, es, ja);
}

function ensureRecovery41() {
    if ($("recoverOverlay41")) return;

    const style = document.createElement("style");
    style.id = "recoverStyles41";
    style.textContent = `
.recover-overlay41 {
    position: fixed;
    inset: 0;
    z-index: 9000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    background: rgba(24, 18, 40, .46);
    backdrop-filter: blur(3px);
}
.recover-overlay41.hidden { display: none; }
.recover-card41 {
    position: relative;
    width: min(420px, 100%);
    max-height: calc(100vh - 40px);
    overflow: auto;
    padding: 26px 26px 22px;
    border: 1px solid var(--line);
    border-radius: 20px;
    background: var(--surface);
    color: var(--ink);
    box-shadow: 0 30px 70px -30px rgba(24, 18, 40, .55);
}
.recover-card41 h2 {
    margin: 0 0 6px;
    font-family: var(--serif);
    font-size: 21px;
}
.recover-card41 p {
    margin: 0 0 14px;
    color: var(--muted);
    font-size: 12.5px;
    line-height: 1.6;
}
.recover-close41 {
    position: absolute;
    top: 10px;
    right: 12px;
    border: 0;
    background: transparent;
    color: var(--muted);
    font-size: 22px;
    line-height: 1;
    cursor: pointer;
}
.recover-code41 {
    display: block;
    margin: 14px 0;
    padding: 14px 12px;
    border: 1px dashed var(--accent);
    border-radius: 12px;
    background: var(--accent-soft);
    color: var(--ink);
    font-size: 19px;
    font-weight: 700;
    letter-spacing: 2px;
    text-align: center;
    user-select: all;
}
.recover-card41 input {
    width: 100%;
    margin: 0 0 10px;
    padding: 11px 13px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--surface-2);
    color: var(--ink);
    font: inherit;
    font-size: 13px;
}
.recover-card41 .recover-actions41 {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 6px;
}
.recover-card41 .recover-error41 {
    min-height: 16px;
    margin: 4px 0 8px;
    color: #b74e66;
    font-size: 12px;
}
.forgot-line41 {
    margin: 10px 0 0;
    text-align: center;
}
.forgot-line41 button {
    border: 0;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-size: 12px;
    text-decoration: underline;
    cursor: pointer;
}
.recovery-card41 {
    margin-top: 18px;
    padding-top: 16px;
    border-top: 1px dashed var(--line);
}
.recovery-card41 .recovery-note41 {
    margin: 4px 0 10px;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.6;
}
`;
    document.head.appendChild(style);

    const overlay = document.createElement("div");
    overlay.id = "recoverOverlay41";
    overlay.className = "recover-overlay41 hidden";
    overlay.innerHTML = '<div class="recover-card41" role="dialog" aria-modal="true">'
        + '<button type="button" class="recover-close41" aria-label="Tutup">×</button>'
        + '<div id="recoverBody41"></div></div>';
    document.body.appendChild(overlay);

    overlay.querySelector(".recover-close41").addEventListener("click", closeRecovery41);
    overlay.addEventListener("click", event => {
        if (event.target === overlay) closeRecovery41();
    });

    const loginFields = $("loginFields");
    if (loginFields && !$("forgotPassword41")) {
        const line = document.createElement("p");
        line.className = "forgot-line41";
        line.innerHTML = '<button type="button" id="forgotPassword41">'
            + escapeHTML(recoveryText41("Lupa password?", "Forgot password?", "¿Olvidaste tu contraseña?", "パスワードを忘れた？"))
            + "</button>";
        loginFields.appendChild(line);
        line.querySelector("button").addEventListener("click", openRecoveryForm41);
    }

    const panel = document.querySelector("#settings .settings-panel");
    if (panel && !$("recoveryCard41")) {
        const card = document.createElement("div");
        card.id = "recoveryCard41";
        card.className = "recovery-card41";
        card.innerHTML = "<h2>" + escapeHTML(recoveryText41("Kode Pemulihan", "Recovery Code", "Código de recuperación", "回復コード"))
            + '</h2><p class="recovery-note41" id="recoveryStatus41"></p>'
            + '<button type="button" class="primary-button" id="makeRecovery41">'
            + escapeHTML(recoveryText41("Buat kode baru", "Create a new code", "Crear un código nuevo", "新しいコードを作る"))
            + "</button>";
        panel.appendChild(card);
        card.querySelector("button").addEventListener("click", makeRecoveryCode41);
    }
}

function openRecovery41(html) {
    ensureRecovery41();
    const overlay = $("recoverOverlay41");
    const body = $("recoverBody41");
    if (!overlay || !body) return;
    body.innerHTML = html;
    overlay.classList.remove("hidden");
}

function closeRecovery41() {
    const overlay = $("recoverOverlay41");
    if (overlay) overlay.classList.add("hidden");
}

function showRecoveryCode41(code, fresh) {
    const note = fresh
        ? recoveryText41(
            "Simpan kode ini di tempat aman (catatan HP atau kertas). Kode hanya ditampilkan sekali dan dipakai kalau kamu lupa password.",
            "Keep this code somewhere safe (notes app or paper). It is shown only once and is used if you forget your password.",
            "Guarda este código en un lugar seguro (notas o papel). Solo se muestra una vez y sirve si olvidas tu contraseña.",
            "このコードを安全な場所に保存してね（メモや紙）。表示は一度だけ、パスワードを忘れたときに使うよ。"
        )
        : recoveryText41(
            "Kode lama sudah tidak berlaku. Simpan kode baru ini, ya.",
            "The old code no longer works. Please save this new one.",
            "El código anterior ya no sirve. Guarda este nuevo.",
            "古いコードは使えなくなったよ。新しいコードを保存してね。"
        );

    openRecovery41(
        "<h2>" + escapeHTML(recoveryText41("Kode Pemulihan", "Recovery Code", "Código de recuperación", "回復コード")) + "</h2>"
        + "<p>" + escapeHTML(note) + "</p>"
        + '<code class="recover-code41" id="recoverCodeText41">' + escapeHTML(code) + "</code>"
        + '<div class="recover-actions41">'
        + '<button type="button" class="primary-button" id="copyRecovery41">' + escapeHTML(recoveryText41("Salin kode", "Copy code", "Copiar código", "コードをコピー")) + "</button>"
        + '<button type="button" class="primary-button" id="doneRecovery41">' + escapeHTML(recoveryText41("Sudah kusimpan", "I saved it", "Ya lo guardé", "保存した")) + "</button>"
        + "</div>"
    );

    const copy = $("copyRecovery41");
    if (copy) {
        copy.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(code);
                copy.textContent = recoveryText41("Tersalin ✓", "Copied ✓", "Copiado ✓", "コピーした ✓");
            } catch (error) {
                const node = $("recoverCodeText41");
                if (node && window.getSelection) {
                    const range = document.createRange();
                    range.selectNodeContents(node);
                    const selection = window.getSelection();
                    selection.removeAllRanges();
                    selection.addRange(range);
                }
            }
        });
    }
    const done = $("doneRecovery41");
    if (done) done.addEventListener("click", closeRecovery41);
}

function openRecoveryForm41() {
    const nameInput = $("loginName");
    const name = (nameInput && nameInput.value.trim()) || currentUser || "";

    openRecovery41(
        "<h2>" + escapeHTML(recoveryText41("Lupa password", "Forgot password", "Olvidé mi contraseña", "パスワードを忘れた")) + "</h2>"
        + "<p>" + escapeHTML(recoveryText41(
            "Masukkan nama akun, kode pemulihan yang kamu simpan, lalu password baru.",
            "Enter your account name, the recovery code you saved, then a new password.",
            "Escribe tu nombre, el código de recuperación que guardaste y una contraseña nueva.",
            "アカウント名と保存した回復コード、新しいパスワードを入れてね。"
        )) + "</p>"
        + '<input id="recoverName41" placeholder="' + escapeHTML(recoveryText41("Nama akun", "Account name", "Nombre de cuenta", "アカウント名")) + '" value="' + escapeHTML(name) + '" autocomplete="username">'
        + '<input id="recoverCode41" placeholder="XXXX-XXXX-XXXX" autocomplete="one-time-code">'
        + '<input id="recoverPassword41" type="password" placeholder="' + escapeHTML(recoveryText41("Password baru", "New password", "Contraseña nueva", "新しいパスワード")) + '" autocomplete="new-password">'
        + '<input id="recoverPassword2" type="password" placeholder="' + escapeHTML(recoveryText41("Ulangi password baru", "Repeat new password", "Repite la contraseña", "新しいパスワードをもう一度")) + '" autocomplete="new-password">'
        + '<p class="recover-error41" id="recoverError41"></p>'
        + '<div class="recover-actions41">'
        + '<button type="button" class="primary-button" id="submitRecover41">' + escapeHTML(recoveryText41("Ganti password", "Reset password", "Cambiar contraseña", "パスワードを変更")) + "</button>"
        + "</div>"
    );

    const submit = $("submitRecover41");
    if (submit) submit.addEventListener("click", submitRecovery41);
}

async function submitRecovery41() {
    const error = $("recoverError41");
    const name = ($("recoverName41").value || "").trim().toLowerCase();
    const code = ($("recoverCode41").value || "").trim();
    const password = $("recoverPassword41").value || "";
    const confirm = $("recoverPassword2").value || "";

    const fail = message => { if (error) error.textContent = message; };

    if (!name || !code) {
        return fail(recoveryText41("Isi nama akun dan kode pemulihan.", "Fill in your account name and recovery code.", "Completa el nombre y el código.", "名前と回復コードを入れてね。"));
    }
    if (password.length < 6) {
        return fail(recoveryText41("Password baru minimal 6 karakter.", "New password must be at least 6 characters.", "La contraseña nueva necesita al menos 6 caracteres.", "新しいパスワードは6文字以上だよ。"));
    }
    if (password !== confirm) {
        return fail(recoveryText41("Ulangi password belum sama.", "The repeated password doesn't match.", "La contraseña repetida no coincide.", "パスワードが一致していないよ。"));
    }

    if (error) error.textContent = "";
    const button = $("submitRecover41");
    if (button) button.disabled = true;

    let result = null;
    try {
        result = await api41("/api/recover", {
            method: "POST",
            body: { username: name, code, newPassword: password }
        });
    } catch (error2) {}

    if (button) button.disabled = false;

    if (!result) {
        return fail(recoveryText41("Server tidak bisa dihubungi. Coba lagi nanti.", "The server is unreachable. Try again later.", "No se puede contactar el servidor. Inténtalo más tarde.", "サーバーに繋がらないよ。あとでもう一度試してね。"));
    }

    if (!result.ok) {
        return fail((result.data && result.data.message) || recoveryText41("Kode pemulihan salah.", "Wrong recovery code.", "Código incorrecto.", "回復コードが違うよ。"));
    }

    try {
        const stored = JSON.parse(localStorage.getItem("elipsAccount_" + name) || "null");
        if (stored) {
            stored.passwordHash = await hashPassword(password);
            localStorage.setItem("elipsAccount_" + name, JSON.stringify(stored));
        }
    } catch (error2) {}

    const loginName = $("loginName");
    const loginPassword = $("loginPassword");
    if (loginName) loginName.value = name;
    if (loginPassword) loginPassword.value = "";

    if (result.data && result.data.recoveryCode) {
        showRecoveryCode41(result.data.recoveryCode, false);
    } else {
        closeRecovery41();
    }

    toast(recoveryText41(
        "Password berhasil diganti. Silakan masuk dengan password baru.",
        "Password changed. Please sign in with the new one.",
        "Contraseña cambiada. Inicia sesión con la nueva.",
        "パスワードを変更したよ。新しいのでログインしてね。"
    ));
}

async function makeRecoveryCode41() {
    const status = $("recoveryStatus41");

    let result = null;
    try {
        result = await api41("/api/recovery-code", { method: "POST" });
    } catch (error) {}

    if (!result) {
        return toast(recoveryText41("Server tidak bisa dihubungi.", "The server is unreachable.", "No se puede contactar el servidor.", "サーバーに繋がらないよ。"));
    }

    if (result.status === 401) {
        return toast(recoveryText41(
            "Kode pemulihan butuh akun server. Masuk lewat server dulu, ya.",
            "Recovery codes need a server account. Sign in through the server first.",
            "Los códigos necesitan una cuenta del servidor. Inicia sesión allí primero.",
            "回復コードはサーバーアカウントが必要だよ。先にサーバーでログインしてね。"
        ));
    }

    if (!result.ok || !result.data || !result.data.recoveryCode) {
        return toast(recoveryText41("Kode belum bisa dibuat. Coba lagi.", "Could not create a code. Try again.", "No se pudo crear el código.", "コードを作れなかったよ。もう一度試してね。"));
    }

    if (status) status.textContent = "";
    showRecoveryCode41(result.data.recoveryCode, true);
}

async function refreshRecoveryStatus41() {
    const status = $("recoveryStatus41");
    if (!status) return;

    if (!currentUser) {
        status.textContent = "";
        return;
    }

    let result = null;
    try {
        result = await api41("/api/me");
    } catch (error) {}

    if (!result || !result.ok) {
        status.textContent = recoveryText41(
            "Akun ini tersimpan di perangkat saja, jadi belum bisa pakai kode pemulihan.",
            "This account lives only on this device, so recovery codes are not available.",
            "Esta cuenta solo existe en este dispositivo; no hay códigos de recuperación.",
            "このアカウントは端末内だけの保存だから、回復コードは使えないよ。"
        );
        return;
    }

    status.textContent = result.data && result.data.hasRecovery
        ? recoveryText41(
            "Kode pemulihan sudah aktif. Kalau kode lama hilang, buat kode baru di sini.",
            "Recovery code is active. If you lost the old one, create a new code here.",
            "El código de recuperación está activo. Si perdiste el anterior, crea uno nuevo aquí.",
            "回復コードは有効だよ。古いのをなくしたら、ここで新しく作ってね。"
        )
        : recoveryText41(
            "Belum ada kode pemulihan. Buat sekarang supaya ceritamu aman.",
            "No recovery code yet. Create one now to keep your stories safe.",
            "Aún no hay código de recuperación. Crea uno para proteger tus historias.",
            "まだ回復コードがないよ。物語を守るために作っておいてね。"
        );
}

const baseNavigateRecovery41 = navigate;
navigate = function (page) {
    baseNavigateRecovery41(page);
    if (page === "settings") setTimeout(refreshRecoveryStatus41, 250);
    if (page === "journal") setTimeout(() => {
        try { ensureJournalExtras41(); } catch (error) {}
    }, 60);
    if (page === "recap") {
        replayRecapArrival41();
        ensureRecapReplay41();
        if (isSunday41() && !hasRecapShown41()) {
            setTimeout(() => {
                try { startRecapShow41(); } catch (error) {}
            }, 620);
        }
    }
};

/* ---------- FOTO DI SERVER ---------- */

let serverPhotos41 = {};

async function uploadPhotoToServer41(kind, dataUrl) {
    if (!currentUser || typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) return "";

    try {
        const result = await api41("/api/photos/" + kind, {
            method: "POST",
            body: { data: dataUrl }
        });

        if (result.ok && result.data && result.data.url) {
            serverPhotos41[kind] = result.data.url;
            return result.data.url;
        }
    } catch (error) {}

    return "";
}

function accountPhotoKey41() {
    return "elipsAccount_" + currentUser;
}

function replaceAccountPhoto41(kind, dataUrl, url) {
    if (!url || !currentUser) return;

    const account = getAccount();
    if (!account || account[kind] !== dataUrl) return;

    account[kind] = url;
    try { localStorage.setItem(accountPhotoKey41(), JSON.stringify(account)); } catch (error) {}
    try { loadProfile(); } catch (error) {}
    try { syncAvatarCheck41(); } catch (error) {}
}

function queueLegacyPhotoUpload41(key, value) {
    if (!currentUser || typeof value !== "string" || value.indexOf("data:image/") < 0) return;
    if (key !== "elipsPhoto_" + currentUser + "_diary") return;

    let state = null;
    try { state = JSON.parse(value); } catch (error) { return; }

    const src = state && state.src;
    if (typeof src !== "string" || !src.startsWith("data:image/")) return;

    uploadPhotoToServer41("diary", src).then(url => {
        if (!url) return;

        let current = null;
        try { current = JSON.parse(localStorage.getItem(key) || "null"); } catch (error) { return; }
        if (!current || current.src !== src) return;

        current.src = url;
        try { localStorage.setItem(key, JSON.stringify(current)); } catch (error) {}
        try { applyPaperPhoto(); } catch (error) {}
    });
}

async function syncPhotosFromServer41() {
    if (!currentUser) return;

    let photos = null;
    try {
        const result = await api41("/api/photos");
        if (result.ok && result.data && result.data.photos) photos = result.data.photos;
    } catch (error) {}

    if (photos) serverPhotos41 = photos;

    const account = getAccount();
    if (account) {
        let changed = false;

        ["avatar", "cover"].forEach(kind => {
            const remote = photos && photos[kind];
            const local = account[kind];

            if (remote && remote !== local) {
                account[kind] = remote;
                changed = true;
                return;
            }

            if (!remote && typeof local === "string" && local.startsWith("data:image/")) {
                uploadPhotoToServer41(kind, local)
                    .then(url => replaceAccountPhoto41(kind, local, url));
            }
        });

        if (changed) {
            try { localStorage.setItem(accountPhotoKey41(), JSON.stringify(account)); } catch (error) {}
            try { loadProfile(); } catch (error) {}
        }
    }

    const state = typeof photoState === "function" ? photoState() : null;
    const diaryRemote = photos && photos.diary;

    if (state && typeof state.src === "string" && state.src.startsWith("data:image/")) {
        uploadPhotoToServer41("diary", state.src).then(url => {
            if (!url) return;

            const current = photoState();
            if (!current || current.src !== state.src) return;

            current.src = url;
            try { localStorage.setItem(photoKey(), JSON.stringify(current)); } catch (error) {}
            try { applyPaperPhoto(); } catch (error) {}
        });
    } else if (diaryRemote && (!state || !state.src)) {
        try {
            localStorage.setItem(photoKey(), JSON.stringify({ src: diaryRemote, x: 16, y: 16, w: 160 }));
            applyPaperPhoto();
        } catch (error) {}
    }
}

const baseApplyCropPhoto41 = applyCrop;
applyCrop = function () {
    const mode = (typeof cropState !== "undefined" && cropState.mode === "cover") ? "cover" : "avatar";
    const result = baseApplyCropPhoto41();

    const account = getAccount();
    const data = account && account[mode];

    if (typeof data === "string" && data.startsWith("data:image/")) {
        uploadPhotoToServer41(mode, data)
            .then(url => replaceAccountPhoto41(mode, data, url));
    }

    return result;
};

const baseRemovePaperPhoto41 = removePaperPhoto;
removePaperPhoto = function () {
    baseRemovePaperPhoto41();
    if (!currentUser) return;

    delete serverPhotos41.diary;
    try { api41("/api/photos/diary", { method: "DELETE" }).catch(() => {}); } catch (error) {}
};

const baseRemoveAvatar41 = removeAvatar;
removeAvatar = function () {
    baseRemoveAvatar41();
    if (!currentUser) return;

    delete serverPhotos41.avatar;
    try { api41("/api/photos/avatar", { method: "DELETE" }).catch(() => {}); } catch (error) {}
};

const baseRemoveCover41 = removeCover;
removeCover = function () {
    baseRemoveCover41();
    if (!currentUser) return;

    delete serverPhotos41.cover;
    try { api41("/api/photos/cover", { method: "DELETE" }).catch(() => {}); } catch (error) {}
};

const rawSetItem41 = Storage.prototype.setItem;
const rawRemoveItem41 = Storage.prototype.removeItem;
const rawClear41 = Storage.prototype.clear;

Storage.prototype.setItem = function (key, value) {
    rawSetItem41.call(this, key, value);

    if (this === window.localStorage) {
        if (isServerStateKey41(String(key))) {
            noteSyncTime41(String(key));
            queueServerSync41();
        }
        queueLegacyPhotoUpload41(String(key), value);
    }
};

Storage.prototype.removeItem = function (key) {
    rawRemoveItem41.call(this, key);
    if (this === window.localStorage && isServerStateKey41(String(key))) {
        noteSyncTime41(String(key));
        queueServerSync41();
    }
};

Storage.prototype.clear = function () {
    const wasLocal = this === window.localStorage;
    if (wasLocal && currentUser) {
        const times = readSyncTimes41(currentUser);
        const stamp = Date.now();
        Object.keys(localStorage).forEach(key => {
            if (isServerStateKey41(key)) times[key] = stamp;
        });
        writeSyncTimes41(currentUser, times);
    }
    rawClear41.call(this);
    if (wasLocal && currentUser) queueServerSync41();
};

const baseInitializeServer41 = initializeApp;
initializeApp = function () {
    baseInitializeServer41();
    setTimeout(syncOnStart41, 1500);
    setTimeout(syncPhotosFromServer41, 2600);
};

/* ---------- SUARA TEMAN HANYA SAAT CERITA DISIMPAN ---------- */

let companionVoiceUntil41 = 0;

function allowCompanionVoice41(ms) {
    const value = Number(ms);
    companionVoiceUntil41 = Date.now() + (Number.isFinite(value) ? Math.max(0, value) : 6000);
}

const baseCompanionSayVoice41 = companionSay;
companionSay = function (message, duration, keepChat) {
    const text = String(message || "").trim();
    if (!text) return;
    if (Date.now() >= companionVoiceUntil41) return;
    return baseCompanionSayVoice41(text, duration, false);
};

/* ---------- PASANG SEMUA ---------- */

ensureCompanionShapes41();
ensureCompanionParts41();
setupCompanionExtras41();
ensureRecap41();
ensurePrivacyGate41();
ensureNavGuide41();
ensureRecovery41();
ensureJournalExtras41();
ensureRadio41();
ensureNotifySettings41();
fixMusicLauncher41();
polishProfile41();
setupClock41();
initTypingReactions41();

const baseLoginFresh41 = login;
login = async function () {
    const before = localStorage.getItem("elipsSession");
    const result = await baseLoginFresh41();
    const after = localStorage.getItem("elipsSession");
    if (after && after !== before) {
        try { sessionStorage.setItem("elipsAuthFresh41", "1"); } catch (error) {}
    }
    return result;
};

const baseInitializeAppFeel41 = initializeApp;
initializeApp = function () {
    baseInitializeAppFeel41();
    ensureCompanionShapes41();
    ensureCompanionParts41();
    setupCompanionExtras41();
    ensureRecap41();
    ensurePrivacyGate41();
    ensureNavGuide41();
    fixMusicLauncher41();
    polishProfile41();
    setupClock41();
    initTypingReactions41();
    syncCompanionExtras41();
    syncRecapLabels41();
    syncPrivacyLabels41();
    syncCompanionName41();
    setDiaryMicUI41();
    syncAvatarCheck41();
    ensureRecovery41();
    ensureJournalExtras41();
    ensureRadio41();
    ensureNotifySettings41();
    setupMusicChooser41();
    ensureMusicMini41();
    setTimeout(refreshRecoveryStatus41, 2200);
    setTimeout(catchUpLove41, 5000);

    let freshLogin = false;
    try {
        freshLogin = sessionStorage.getItem("elipsAuthFresh41") === "1";
        if (freshLogin) sessionStorage.removeItem("elipsAuthFresh41");
    } catch (error) {}

    if (!freshLogin) setTimeout(lockApp41, 300);
};

/* ============================================================
   RUANG CURHAT (TAHAP 1)
   vent mode / ruang lepas (bakar) / corat-coret (doodle) /
   insight emosi / hotline bantuan / companion empati
   ============================================================ */

const VENT_TABS41 = ["vent", "burn", "doodle", "insight"];

const DOODLE_COLORS41 = [
    "#2c2536", "#7a5cae", "#b74e66", "#4f8a68", "#e0a13c", "#3d7fb5",
    "#e8843c", "#d94f8a", "#34c4c4", "#7bd07b", "#f4d35e", "#ffffff"
];

const DOODLE_BRUSHES41 = [
    { key: "pen", label: "Pena", icon: "✏️" },
    { key: "marker", label: "Spidol", icon: "🖊️" },
    { key: "pencil", label: "Pensil", icon: "✎" },
    { key: "spray", label: "Semprot", icon: "✨" },
    { key: "neon", label: "Neon", icon: "💡" }
];

const DOODLE_BGS41 = ["#fffdf8", "#fff4d6", "#f3edff", "#eafaf1", "#eaf6ff", "#fff0f4", "#1f192b", "#0d1320"];

const VENT_EMPATHY41 = {
    sad: [
        "Itu berat banget, ya. Makasih udah cerita ke aku. 🫂",
        "Nggak apa-apa kalau sekarang terasa gelap. Pelan-pelan aja, aku temani. 🌙",
        "Aku dengerin semua yang kamu tulis. Kamu nggak sendirian. 🫶",
        "Perasaan itu nyata, dan layak banget buat didengerin. 🫂"
    ],
    happy: [
        "Aku ikut senang bacanya! Simpan rasa hangat ini, ya. 🌷",
        "Wah, ada cahaya di tulisanmu. Aku suka. ✨",
        "Bagus banget kamu bisa ngerasain ini. Nikmatin, ya. 🌞"
    ],
    calm: [
        "Aku baca pelan-pelan. Tetap di sini bareng kamu. 🌿",
        "Kepalamu mungkin penuh, tapi kamu udah mulai keluarin. Bagus. 🍃",
        "Lanjutin aja. Nggak ada yang buru-buru di sini. ☁️"
    ]
};

function ventLocked41() {
    return privacyLocked41 || document.body.classList.contains("privacy-locked41");
}

function syncVentLabels41() {
    const button = document.querySelector('.nav-item[data-page="vent"]');
    if (!button) return;
    const label = pick4("Ruang Curhat", "Safe Space", "Espacio seguro", "心の部屋");
    const span = button.querySelector("span");
    if (span) span.textContent = label;
    button.title = label;
    button.setAttribute("aria-label", label);
}

function switchVentTab41(name) {
    if (VENT_TABS41.indexOf(name) < 0) name = "vent";

    document.querySelectorAll("#vent .vent-tab41").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.ventTab === name);
    });
    document.querySelectorAll("#vent .vent-panel41").forEach(panel => {
        panel.classList.toggle("hidden", panel.dataset.ventPanel !== name);
    });

    if (name === "insight") renderVentInsight41();
    if (name === "doodle") initDoodle41();
}

function updateVentCount41(which) {
    const input = $(which === "burn" ? "burnInput" : "ventInput");
    const label = $(which === "burn" ? "burnCount41" : "ventCount41");
    if (!input || !label) return;
    const words = input.value.trim().split(/\s+/).filter(Boolean).length;
    label.textContent = words + " " + pick4("kata", "words", "palabras", "語");
}

/* ---------- companion empati ---------- */

let ventReactTimer41 = 0;
let ventLastReact41 = 0;
let ventReactedLen41 = 0;

function scheduleVentReact41(text) {
    clearTimeout(ventReactTimer41);
    const value = String(text || "").trim();
    if (value.length < 12) return;
    ventReactTimer41 = setTimeout(() => reactToVent41(value), 2400);
}

function reactToVent41(text) {
    if (ventLocked41()) return;
    if (Date.now() - ventLastReact41 < 14000) return;

    ventLastReact41 = Date.now();
    ventReactedLen41 = text.length;

    const mood = analyzeSentiment(text);
    const pool = VENT_EMPATHY41[mood] || VENT_EMPATHY41.calm;
    const line = pool[Math.floor(Math.random() * pool.length)];

    setCompanionMood(mood);
    companionSay(line, 6500, true);

    const empathy = $("ventEmpathy41");
    if (empathy) empathy.textContent = line;
}

/* ---------- vent mode ---------- */

async function saveVentAsDiary41() {
    const input = $("ventInput");
    if (!input) return;

    const content = input.value.trim();
    if (!content) return toast(pick4("Tulis sesuatu dulu, ya. 🌱", "Write something first. 🌱"));

    let title = content.trim().split(/\s+/).slice(0, 6).join(" ");
    if (title.length > 48) title = title.slice(0, 48) + "…";
    if (!title) title = pick4("Curhat", "Vent", "Desahogo", "つぶやき");

    try {
        const res = await fetch('/api/entries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                kind: 'diary',
                entry_date: dateKey(new Date()),
                title,
                content
            })
        });

        const result = await res.json().catch(() => ({}));
        if (!res.ok) {
            return toast(result.message || pick4("Gagal menyimpan. Coba lagi.", "Failed to save. Try again."));
        }
    } catch (error) {
        return toast(pick4("Koneksi bermasalah. Coba lagi.", "Connection problem. Try again."));
    }

    input.value = "";
    updateVentCount41("vent");
    ventReactedLen41 = 0;
    const empathy = $("ventEmpathy41");
    if (empathy) empathy.textContent = "";

    toast(pick4("Sudah disimpan ke Diari. 💜", "Saved to your Diary. 💜"));
    companionSay(pick4("Aku simpan ceritamu. Makasih sudah percaya sama aku. 💜", "I saved your story. Thank you for trusting me. 💜"), 6000, true);

    if (typeof renderDiaries === "function") {
        try { renderDiaries(); } catch (error) {}
    }
}

function discardVent41() {
    const input = $("ventInput");
    if (!input) return;
    if (!input.value.trim()) return;

    input.value = "";
    updateVentCount41("vent");
    ventReactedLen41 = 0;

    const empathy = $("ventEmpathy41");
    if (empathy) empathy.textContent = "";

    toast(pick4("Sudah dilepas. Tarik napas pelan. 🌿", "Let go. Take a slow breath. 🌿"));
    companionSay(pick4("Kamu sudah mengeluarkannya. Itu langkah yang berani. 🌿", "You let it out. That's a brave step. 🌿"), 5600, true);
}

/* ---------- ruang lepas (bakar) ---------- */

let burnMediaUrl41 = null;   // object URL media yang sedang dipratinjau
let burnMediaKind41 = null;  // "image" | "video"
let burnFireRaf41 = 0;       // frame animasi kanvas api

function loadBurnMedia41(input) {
    const wrap = $("burnMedia41");
    if (!input || !wrap) return;

    const file = input.files && input.files[0];
    if (!file) return;

    removeBurnMedia41();

    if (file.type.indexOf("video") === 0) burnMediaKind41 = "video";
    else if (file.type.indexOf("audio") === 0) burnMediaKind41 = "audio";
    else burnMediaKind41 = "image";
    burnMediaUrl41 = URL.createObjectURL(file);

    if (burnMediaKind41 === "audio") {
        showBurnAudio41(burnMediaUrl41);
        return;
    }

    const node = document.createElement(burnMediaKind41 === "video" ? "video" : "img");
    node.src = burnMediaUrl41;
    if (burnMediaKind41 === "video") {
        node.controls = true;
        node.muted = true;
        node.playsInline = true;
    } else {
        node.alt = pick4("Media yang ingin dilepas", "Media to release");
    }

    wrap.innerHTML = "";
    wrap.appendChild(node);
    wrap.classList.remove("hidden");

    const remove = $("burnRemoveMedia41");
    if (remove) remove.classList.remove("hidden");
}

function removeBurnMedia41() {
    if (burnMediaUrl41) {
        URL.revokeObjectURL(burnMediaUrl41);
        burnMediaUrl41 = null;
    }
    burnMediaKind41 = null;

    const wrap = $("burnMedia41");
    if (wrap) {
        wrap.innerHTML = "";
        wrap.classList.add("hidden");
    }

    const input = $("burnFile41");
    if (input) input.value = "";

    const remove = $("burnRemoveMedia41");
    if (remove) remove.classList.add("hidden");
}

function stopBurnFire41() {
    if (burnFireRaf41) {
        cancelAnimationFrame(burnFireRaf41);
        burnFireRaf41 = 0;
    }
    const canvas = $("burnFire41");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.style.opacity = "";
}

function startBurnFire41(duration) {
    const canvas = $("burnFire41");
    const stage = $("burnStage41");
    if (!canvas || !stage) return;

    stopBurnFire41();

    const rect = stage.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.opacity = "1";

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const total = duration || 2400;
    const start = performance.now();
    const particles = [];

    const spawn = () => {
        const count = Math.max(3, Math.round(width / 24));
        for (let i = 0; i < count; i++) {
            particles.push({
                x: Math.random() * width,
                y: height + 8,
                vy: 1.1 + Math.random() * 2.6,
                vx: (Math.random() - 0.5) * 0.9,
                r: 12 + Math.random() * 28,
                life: 0,
                maxLife: 26 + Math.random() * 34
            });
        }
    };

    const draw = (now) => {
        const elapsed = now - start;
        const fade = elapsed > total ? Math.max(0, 1 - (elapsed - total) / 500) : 1;

        ctx.clearRect(0, 0, width, height);
        ctx.globalCompositeOperation = "lighter";

        spawn();
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life += 1;
            if (p.life > p.maxLife) {
                particles.splice(i, 1);
                continue;
            }
            const t = p.life / p.maxLife;
            const x = p.x + p.vx * p.life;
            const y = p.y - p.vy * p.life;
            const radius = p.r * (1 - t * 0.35);
            const alpha = Math.max(0, (1 - t)) * fade;

            const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
            grad.addColorStop(0, "rgba(255, 236, 184, " + (alpha * 0.9) + ")");
            grad.addColorStop(0.42, "rgba(255, 150, 40, " + (alpha * 0.72) + ")");
            grad.addColorStop(1, "rgba(255, 70, 20, 0)");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.globalCompositeOperation = "source-over";

        if ((elapsed < total + 500 || particles.length) && elapsed < total + 900) {
            burnFireRaf41 = requestAnimationFrame(draw);
        } else {
            canvas.style.opacity = "0";
            burnFireRaf41 = 0;
        }
    };

    burnFireRaf41 = requestAnimationFrame(draw);
}

function ensureCompanionBurnFx41() {
    const companion = $("companion");
    if (!companion || companion.querySelector(".companion-burn-fx41")) return;

    const fx = document.createElement("div");
    fx.className = "companion-burn-fx41";
    fx.setAttribute("aria-hidden", "true");
    fx.innerHTML = "<span></span>".repeat(6);
    companion.appendChild(fx);
}

function burnVent41() {
    const input = $("burnInput");
    const stage = $("burnStage41");
    const companion = $("companion");
    if (!input || !stage) return;

    const hasText = !!input.value.trim();
    const hasMedia = !!burnMediaUrl41;
    if (!hasText && !hasMedia) {
        return toast(pick4("Tulis atau unggah sesuatu dulu untuk dilepas. 🔥", "Write or upload something to release first. 🔥"));
    }
    if (stage.classList.contains("burning41")) return;

    ensureCompanionBurnFx41();

    stage.classList.add("burning41");
    startBurnFire41(2400);

    if (companion) {
        companion.classList.remove("companion-reborn41");
        companion.classList.add("companion-burn41");
    }

    companionSay(pick4("Biar aku temani sampai apinya padam. 🕯️", "I'll stay until the flame fades. 🕯️"), 3600, true);

    setTimeout(() => {
        input.value = "";
        updateVentCount41("burn");
    }, 850);

    setTimeout(() => {
        stage.classList.remove("burning41");
        removeBurnMedia41();

        if (companion) {
            companion.classList.remove("companion-burn41");
            companion.classList.add("companion-reborn41");
            setTimeout(() => companion.classList.remove("companion-reborn41"), 800);
        }
        setCompanionMood("calm");

        toast(pick4("Sudah jadi debu. Kamu bebas melepasnya. 🫶", "It's ash now. You're free to let it go. 🫶"));
        companionSay(pick4("Lihat, sekarang lebih ringan kan? 🕊️", "See? Lighter now, right? 🕊️"), 5200, true);
    }, 2400);
}

/* ---------- corat-coret (doodle) ---------- */

let doodleColor41 = DOODLE_COLORS41[0];
let doodleSize41 = 6;
let doodleOpacity41 = 1;
let doodleBrush41 = "pen";
let doodleBg41 = "#fffdf8";
let doodleErase41 = false;
let doodleCtx41 = null;
let doodleDrawing41 = false;
let doodleDirty41 = false;
let doodleHistory41 = [];
let doodleHistoryIndex41 = -1;

function renderDoodleBrushes41() {
    const wrap = $("doodleBrushes41");
    if (!wrap || wrap.dataset.ready41) return;
    wrap.dataset.ready41 = "1";

    wrap.innerHTML = DOODLE_BRUSHES41.map((brush, index) =>
        '<button type="button" class="doodle-brush41' + (index === 0 ? " active" : "")
        + '" data-brush="' + brush.key + '" title="' + brush.label + '">'
        + '<span class="db-icon41">' + brush.icon + '</span><span>' + brush.label + '</span></button>'
    ).join("");

    wrap.addEventListener("click", event => {
        const btn = event.target.closest(".doodle-brush41");
        if (!btn) return;
        doodleBrush41 = btn.dataset.brush;
        doodleErase41 = false;
        const eraser = $("doodleEraser41");
        if (eraser) eraser.classList.remove("active");
        wrap.querySelectorAll(".doodle-brush41").forEach(b => b.classList.toggle("active", b === btn));
    });
}

function renderDoodleColors41() {
    const wrap = $("doodleColors41");
    if (!wrap || wrap.dataset.ready41) return;
    wrap.dataset.ready41 = "1";

    wrap.innerHTML = DOODLE_COLORS41.map((color, index) =>
        '<button type="button" class="doodle-swatch41' + (index === 0 ? " active" : "")
        + '" style="background:' + color + '" data-color="' + color + '" aria-label="' + color + '"></button>'
    ).join("");

    wrap.addEventListener("click", event => {
        const btn = event.target.closest(".doodle-swatch41");
        if (!btn) return;
        doodleColor41 = btn.dataset.color;
        doodleErase41 = false;
        const eraser = $("doodleEraser41");
        if (eraser) eraser.classList.remove("active");
        wrap.querySelectorAll(".doodle-swatch41").forEach(b => b.classList.toggle("active", b === btn));
    });
}

function renderDoodleBgs41() {
    const wrap = $("doodleBgs41");
    if (!wrap || wrap.dataset.ready41) return;
    wrap.dataset.ready41 = "1";

    wrap.innerHTML = DOODLE_BGS41.map((color, index) =>
        '<button type="button" class="doodle-bg-swatch41' + (index === 0 ? " active" : "")
        + '" style="background:' + color + '" data-bg="' + color + '" aria-label="' + color + '"></button>'
    ).join("");

    wrap.addEventListener("click", event => {
        const btn = event.target.closest(".doodle-bg-swatch41");
        if (!btn) return;
        doodleBg41 = btn.dataset.bg;
        wrap.querySelectorAll(".doodle-bg-swatch41").forEach(b => b.classList.toggle("active", b === btn));
        paintDoodleBg41();
        pushDoodleHistory41();
    });
}

function paintDoodleBg41() {
    const canvas = $("doodleCanvas41");
    if (!canvas || !doodleCtx41) return;
    doodleCtx41.save();
    doodleCtx41.globalAlpha = 1;
    doodleCtx41.fillStyle = doodleBg41;
    doodleCtx41.fillRect(0, 0, canvas.width, canvas.height);
    doodleCtx41.restore();
}

function drawDoodleLine41(from, to) {
    if (!doodleCtx41 || !from || !to) return;
    const ctx = doodleCtx41;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (doodleErase41) {
        ctx.globalAlpha = 1;
        ctx.lineWidth = doodleSize41 * 2.4;
        ctx.strokeStyle = doodleBg41;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        ctx.restore();
        return;
    }

    if (doodleBrush41 === "spray") {
        const density = Math.max(6, Math.round(doodleSize41));
        const dist = Math.hypot(to.x - from.x, to.y - from.y);
        const steps = Math.max(1, Math.floor(dist / 3));
        ctx.fillStyle = doodleColor41;
        for (let i = 0; i < steps; i++) {
            const t = steps > 1 ? i / (steps - 1) : 0;
            const cx = from.x + (to.x - from.x) * t;
            const cy = from.y + (to.y - from.y) * t;
            for (let d = 0; d < density; d++) {
                const angle = Math.random() * Math.PI * 2;
                const radius = Math.random() * doodleSize41 * 1.6;
                ctx.globalAlpha = doodleOpacity41 * (0.2 + Math.random() * 0.5);
                ctx.beginPath();
                ctx.arc(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, Math.random() * 1.6 + 0.4, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
        return;
    }

    if (doodleBrush41 === "neon") {
        ctx.shadowColor = doodleColor41;
        ctx.shadowBlur = doodleSize41 * 1.6;
        ctx.strokeStyle = doodleColor41;
        ctx.lineWidth = doodleSize41 * 0.7;
        ctx.globalAlpha = doodleOpacity41;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();

        ctx.shadowBlur = doodleSize41 * 0.6;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = Math.max(1, doodleSize41 * 0.32);
        ctx.globalAlpha = doodleOpacity41 * 0.9;
        ctx.stroke();
        ctx.restore();
        return;
    }

    const widths = { pen: doodleSize41, marker: doodleSize41 * 1.8, pencil: doodleSize41 * 0.55 };
    const alphas = { pen: 1, marker: 0.5, pencil: 0.82 };
    ctx.globalAlpha = doodleOpacity41 * (alphas[doodleBrush41] || 1);
    ctx.strokeStyle = doodleColor41;
    ctx.lineWidth = widths[doodleBrush41] || doodleSize41;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
}

function pushDoodleHistory41() {
    const canvas = $("doodleCanvas41");
    if (!canvas) return;
    doodleHistory41 = doodleHistory41.slice(0, doodleHistoryIndex41 + 1);
    doodleHistory41.push(canvas.toDataURL("image/png"));
    if (doodleHistory41.length > 25) doodleHistory41.shift();
    doodleHistoryIndex41 = doodleHistory41.length - 1;
    syncDoodleHistoryButtons41();
}

function loadDoodleSnapshot41(index) {
    const canvas = $("doodleCanvas41");
    const snapshot = doodleHistory41[index];
    if (!canvas || !snapshot) return;
    const ctx = canvas.getContext("2d");
    const image = new Image();
    image.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0);
    };
    image.src = snapshot;
    doodleHistoryIndex41 = index;
    syncDoodleHistoryButtons41();
}

function syncDoodleHistoryButtons41() {
    const undo = $("doodleUndo41");
    const redo = $("doodleRedo41");
    if (undo) undo.disabled = doodleHistoryIndex41 <= 0;
    if (redo) redo.disabled = doodleHistoryIndex41 >= doodleHistory41.length - 1;
}

function undoDoodle41() {
    if (doodleHistoryIndex41 <= 0) return;
    loadDoodleSnapshot41(doodleHistoryIndex41 - 1);
}

function redoDoodle41() {
    if (doodleHistoryIndex41 >= doodleHistory41.length - 1) return;
    loadDoodleSnapshot41(doodleHistoryIndex41 + 1);
}

function initDoodle41() {
    const canvas = $("doodleCanvas41");
    if (!canvas) return;

    renderDoodleBrushes41();
    renderDoodleColors41();
    renderDoodleBgs41();
    if (canvas.dataset.wired41) return;
    canvas.dataset.wired41 = "1";

    doodleCtx41 = canvas.getContext("2d");
    paintDoodleBg41();
    doodleHistory41 = [];
    doodleHistoryIndex41 = -1;
    pushDoodleHistory41();

    const size = $("doodleSize41");
    if (size) size.addEventListener("input", () => { doodleSize41 = Number(size.value) || 6; });

    const opacity = $("doodleOpacity41");
    if (opacity) opacity.addEventListener("input", () => { doodleOpacity41 = Math.max(0.1, (Number(opacity.value) || 100) / 100); });

    const point = event => {
        const rect = canvas.getBoundingClientRect();
        return {
            x: (event.clientX - rect.left) * (canvas.width / rect.width),
            y: (event.clientY - rect.top) * (canvas.height / rect.height)
        };
    };

    let last = null;

    canvas.addEventListener("pointerdown", event => {
        doodleDrawing41 = true;
        doodleDirty41 = true;
        last = point(event);
        drawDoodleLine41(last, last);
        try { canvas.setPointerCapture(event.pointerId); } catch (error) {}
        event.preventDefault();
    });

    canvas.addEventListener("pointermove", event => {
        if (!doodleDrawing41) return;
        const next = point(event);
        drawDoodleLine41(last, next);
        last = next;
        event.preventDefault();
    });

    const end = event => {
        if (!doodleDrawing41) return;
        doodleDrawing41 = false;
        last = null;
        if (doodleDirty41) {
            doodleDirty41 = false;
            pushDoodleHistory41();
        }
        try { canvas.releasePointerCapture(event.pointerId); } catch (error) {}
    };

    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
}

function toggleDoodleEraser41() {
    doodleErase41 = !doodleErase41;
    const button = $("doodleEraser41");
    if (button) button.classList.toggle("active", doodleErase41);
    if (doodleErase41) {
        doodleSize41 = Math.max(doodleSize41, 12);
        const wrap = $("doodleBrushes41");
        if (wrap) wrap.querySelectorAll(".doodle-brush41").forEach(b => b.classList.remove("active"));
    }
}

function clearDoodle41() {
    paintDoodleBg41();
    pushDoodleHistory41();
}

function downloadDoodle41() {
    const canvas = $("doodleCanvas41");
    if (!canvas) return;
    try {
        const link = document.createElement("a");
        link.download = "elips-corat-coret-" + dateKey(new Date()) + ".png";
        link.href = canvas.toDataURL("image/png");
        link.click();
    } catch (error) {
        toast(pick4("Gagal mengunduh gambar.", "Failed to download image."));
    }
}

/* ---------- insight emosi ---------- */

function ventInsightMsg41(dominant, total, moodCount) {
    if (!total && !moodCount) {
        return pick4(
            "Belum banyak data. Mulai tulis atau catat mood, nanti aku bantu lihat polanya. 🌱",
            "Not much data yet. Start writing or logging moods, and I'll help you see the pattern. 🌱"
        );
    }
    if (dominant === "sad") {
        return pick4(
            "Akhir-akhir ini banyak tulisanmu yang terasa berat. Kamu kuat menjalaninya, dan kamu nggak harus sendirian. Coba peluk dirimu, ya. 🫂",
            "Lately many of your writings feel heavy. You're strong for carrying it, and you don't have to be alone. Give yourself a hug. 🫂"
        );
    }
    if (dominant === "happy") {
        return pick4(
            "Aku lihat banyak kehangatan di tulisanmu akhir-akhir ini. Simpan rasa itu baik-baik, ya. 🌷",
            "I see a lot of warmth in your recent writings. Keep that feeling close. 🌷"
        );
    }
    return pick4(
        "Nada tulisanmu cukup tenang. Tetap perhatikan perasaanmu, sekecil apa pun. 🌿",
        "Your writing feels fairly calm. Keep noticing your feelings, however small. 🌿"
    );
}

async function renderVentInsight41() {
    const box = $("ventInsight41");
    if (!box) return;

    box.innerHTML = '<p>' + pick4("Membaca perasaanmu...", "Reading your feelings...", "Leyendo tus sentimientos...", "気持ちを読み取っています…") + '</p>';

    let entries = [];
    try {
        const res = await fetch('/api/entries', { credentials: 'include' });
        if (res.ok) entries = await res.json();
    } catch (error) {}

    const moods = getData("moods") || [];

    let happy = 0;
    let sad = 0;
    let calm = 0;
    entries.forEach(item => {
        const tone = analyzeSentiment((item.title || "") + " " + (item.content || ""));
        if (tone === "sad") sad++;
        else if (tone === "happy") happy++;
        else calm++;
    });

    const moodCounts = {};
    moods.forEach(item => {
        if (!item || !item.name) return;
        const key = String(item.name).toLowerCase();
        moodCounts[key] = (moodCounts[key] || 0) + 1;
    });

    let topMood = null;
    let topCount = 0;
    Object.keys(moodCounts).forEach(key => {
        if (moodCounts[key] > topCount) { topCount = moodCounts[key]; topMood = key; }
    });

    const days = new Set(moods.map(m => m && m.date).filter(Boolean));
    let streak = 0;
    let start = days.has(dateKey(new Date())) ? 0 : 1;
    for (let i = start; i < 400; i++) {
        const day = new Date();
        day.setDate(day.getDate() - i);
        if (days.has(dateKey(day))) streak++;
        else break;
    }

    const total = entries.length;
    const sentTotal = happy + sad + calm;
    const dominant = sentTotal
        ? (sad > happy && sad > calm ? "sad" : (happy > sad && happy > calm ? "happy" : "calm"))
        : null;
    const pct = n => sentTotal ? Math.round((n / sentTotal) * 100) : 0;

    box.innerHTML = `
        <div class="vi-grid41">
            <div class="vi-card41"><span>${pick4("Cerita tersimpan", "Saved stories", "Historias", "保存した物語")}</span><strong>${total}</strong></div>
            <div class="vi-card41"><span>${pick4("Suasana dominan", "Dominant mood", "Ánimo dominante", "多い気分")}</span><strong>${topMood ? escapeHTML(moodLabel(topMood)) : "—"}</strong></div>
            <div class="vi-card41"><span>${pick4("Hari beruntun", "Day streak", "Racha de días", "連続日数")}</span><strong>${streak}</strong></div>
        </div>
        <div class="vi-card41">
            <span>${pick4("NADA TULISANMU", "YOUR WRITING TONE", "TONO DE TU ESCRITURA", "文章のトーン")}</span>
            <div class="vi-sentiment41" style="margin-top:12px">
                <div class="vi-row41"><span>${pick4("Hangat", "Warm", "Cálido", "あたたかい")}</span><div class="vi-track41"><div class="vi-fill41" style="width:${pct(happy)}%;background:#e0a13c"></div></div><span>${pct(happy)}%</span></div>
                <div class="vi-row41"><span>${pick4("Tenang", "Calm", "Tranquilo", "落ち着き")}</span><div class="vi-track41"><div class="vi-fill41" style="width:${pct(calm)}%;background:#4f8a68"></div></div><span>${pct(calm)}%</span></div>
                <div class="vi-row41"><span>${pick4("Berat", "Heavy", "Pesado", "重い")}</span><div class="vi-track41"><div class="vi-fill41" style="width:${pct(sad)}%;background:#b74e66"></div></div><span>${pct(sad)}%</span></div>
            </div>
        </div>
        <div class="vi-msg41">${ventInsightMsg41(dominant, total, moods.length)}</div>
    `;
}

/* ---------- hotline bantuan ---------- */

function renderHotline41() {
    const list = $("hotlineList41");
    if (!list) return;

    const items = [
        { name: "SEJIWA — Kemenkes", desc: "Layanan kesehatan jiwa 24 jam, gratis (tekan angka 8).", label: "119 ext. 8", href: "tel:119" },
        { name: "SAPA 129 — Kemen PPPA", desc: "Pengaduan kekerasan terhadap perempuan & anak.", label: "129", href: "tel:129" },
        { name: "Komnas Perempuan", desc: "Pendampingan kekerasan berbasis gender.", label: "021-3903963", href: "tel:0213903963" },
        { name: "Yayasan Pulih", desc: "Layanan konseling psikologis.", label: "(021) 788-42580", href: "tel:02178842580" },
        { name: "Into The Light Indonesia", desc: "Pencegahan & informasi kesehatan mental.", label: "Buka situs", href: "https://www.into-the-light.org", external: true },
        { name: "Darurat Nasional", desc: "Untuk keadaan darurat langsung.", label: "112", href: "tel:112" }
    ];

    list.innerHTML = items.map(item => `
        <div class="hotline-item41">
            <div>
                <strong>${escapeHTML(item.name)}</strong>
                <small>${escapeHTML(item.desc)}</small>
            </div>
            <a href="${item.href}"${item.external ? ' target="_blank" rel="noopener"' : ''}>${escapeHTML(item.label)}</a>
        </div>
    `).join("");
}

/* ---------- pasang ---------- */

function ensureCurhat41() {
    const page = $("vent");
    if (!page) return;

    syncVentLabels41();

    page.querySelectorAll(".vent-tab41").forEach(button => {
        if (button.dataset.wired41) return;
        button.dataset.wired41 = "1";
        button.addEventListener("click", () => switchVentTab41(button.dataset.ventTab));
    });

    const ventInput = $("ventInput");
    if (ventInput && !ventInput.dataset.wired41) {
        ventInput.dataset.wired41 = "1";
        ventInput.addEventListener("input", () => {
            updateVentCount41("vent");
            scheduleVentReact41(ventInput.value);
        });
    }

    const burnInput = $("burnInput");
    if (burnInput && !burnInput.dataset.wired41) {
        burnInput.dataset.wired41 = "1";
        burnInput.addEventListener("input", () => updateVentCount41("burn"));
    }

    renderHotline41();
    initDoodle41();
}

window.switchVentTab41 = switchVentTab41;
window.saveVentAsDiary41 = saveVentAsDiary41;
window.discardVent41 = discardVent41;
window.burnVent41 = burnVent41;
window.loadBurnMedia41 = loadBurnMedia41;
window.removeBurnMedia41 = removeBurnMedia41;
window.toggleDoodleEraser41 = toggleDoodleEraser41;
window.clearDoodle41 = clearDoodle41;
window.downloadDoodle41 = downloadDoodle41;
window.undoDoodle41 = undoDoodle41;
window.redoDoodle41 = redoDoodle41;

const baseNavigateCurhat41 = navigate;
navigate = function (page) {
    baseNavigateCurhat41(page);
    if (page === "vent") {
        ensureCurhat41();
        const active = document.querySelector("#vent .vent-tab41.active");
        if (active && active.dataset.ventTab === "insight") renderVentInsight41();
    }
};

const baseInitializeAppCurhat41 = initializeApp;
initializeApp = function () {
    baseInitializeAppCurhat41();
    ensureCurhat41();
};

ensureCurhat41();

const langSelectCurhat41 = $("langSelect");
if (langSelectCurhat41) langSelectCurhat41.addEventListener("change", () => setTimeout(syncVentLabels41, 40));

/* ============================================================
   BERANDA LEBIH HIDUP
   - kartu untuk semua fitur
   - ringkasan hari ini (tulisan, mood, tugas, pikiran cepat)
   ============================================================ */

const HOME_EXTRA_CARDS41 = [
    {
        page: "calendar", icon: "▦",
        eyebrow: ["ATUR WAKTUMU", "PLAN YOUR DAYS"],
        title: ["Kalender", "Calendar"],
        sub: ["Lihat jejak hari-harimu di satu tempat.", "See your days gathered in one place."]
    },
    {
        page: "vent", icon: "♡",
        eyebrow: ["RUANG AMAN", "SAFE SPACE"],
        title: ["Ruang Curhat", "Safe Space"],
        sub: ["Tulis, bakar, atau corat-coret perasaanmu.", "Write, burn, or doodle what you feel."]
    },
    {
        page: "recap", icon: "✧",
        eyebrow: ["LIHAT KEMBALI", "LOOK BACK"],
        title: ["Rekap Mingguan", "Weekly Recap"],
        sub: ["Cerita kecil tentang mingguanmu.", "A little story about your week."]
    },
    {
        page: "profile", icon: "♙",
        eyebrow: ["TENTANG KAMU", "ABOUT YOU"],
        title: ["Profil", "Profile"],
        sub: ["Rapikan ruang personalmu.", "Tidy up your personal space."]
    }
];

function renderHomeExtra41() {
    const grid = document.querySelector("#home .home-grid");
    if (!grid) return;

    HOME_EXTRA_CARDS41.forEach(card => {
        if (grid.querySelector('.feature-card[data-home41="' + card.page + '"]')) return;

        const el = document.createElement("article");
        el.className = "feature-card feature-card41";
        el.dataset.home41 = card.page;
        el.setAttribute("role", "button");
        el.setAttribute("tabindex", "0");
        el.innerHTML = '<span class="feature-icon"></span>'
            + '<span class="eyebrow"></span>'
            + '<h2></h2>'
            + '<p></p>'
            + '<span class="card-arrow">↗</span>';
        el.querySelector(".feature-icon").textContent = card.icon;
        el.addEventListener("click", () => navigate(card.page));
        el.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                navigate(card.page);
            }
        });
        grid.appendChild(el);
    });

    syncHomeExtra41();
}

function syncHomeExtra41() {
    HOME_EXTRA_CARDS41.forEach(card => {
        const el = document.querySelector('.feature-card[data-home41="' + card.page + '"]');
        if (!el) return;
        el.querySelector(".eyebrow").textContent = pick4(card.eyebrow[0], card.eyebrow[1]);
        el.querySelector("h2").textContent = pick4(card.title[0], card.title[1]);
        el.querySelector("p").textContent = pick4(card.sub[0], card.sub[1]);
    });
}

function renderHomeStats41() {
    const home = $("home");
    if (!home) return;

    let strip = $("homeStats41");
    if (!strip) {
        strip = document.createElement("div");
        strip.id = "homeStats41";
        strip.className = "home-stats41";
        const welcome = home.querySelector(".welcome");
        if (welcome && welcome.nextSibling) home.insertBefore(strip, welcome.nextSibling);
        else home.appendChild(strip);
    }

    const diaries = getData("diaries") || [];
    const moods = getData("moods") || [];
    const thoughts = getData("thoughts") || [];
    const today = dateKey(new Date());
    const tasks = (getData("tasks") || []).filter(task => task.date === today);
    const done = tasks.filter(task => task.done).length;
    const moodToday = moods.filter(mood => mood.date === today).slice(-1)[0];

    const moodValue = moodToday
        ? ((moodToday.emoji ? moodToday.emoji + " " : "") + moodLabel(moodToday.name))
        : "—";

    const items = [
        { icon: "✎", value: String(diaries.length), label: pick4("Total tulisan", "Total entries") },
        { icon: "☻", value: moodValue, label: pick4("Mood hari ini", "Today's mood") },
        { icon: "◷", value: done + "/" + tasks.length, label: pick4("Tugas hari ini", "Today's tasks") },
        { icon: "❋", value: String(thoughts.length), label: pick4("Pikiran cepat", "Quick thoughts") }
    ];

    strip.innerHTML = items.map(item =>
        '<div class="home-stat41">'
        + '<span class="hs-icon41">' + item.icon + '</span>'
        + '<span class="hs-val41">' + escapeHTML(item.value) + '</span>'
        + '<span class="hs-label41">' + escapeHTML(item.label) + '</span>'
        + '</div>'
    ).join("");
}

function ensureHome41() {
    renderHomeExtra41();
    renderHomeStats41();
}

const baseNavigateHome41 = navigate;
navigate = function (page) {
    baseNavigateHome41(page);
    if (page === "home") ensureHome41();
};

const baseInitializeAppHome41 = initializeApp;
initializeApp = function () {
    baseInitializeAppHome41();
    ensureHome41();
};

ensureHome41();

const langSelectHome41 = $("langSelect");
if (langSelectHome41) {
    langSelectHome41.addEventListener("change", () => setTimeout(() => {
        syncHomeExtra41();
        renderHomeStats41();
    }, 60));
}
window.renderHomeStats41 = renderHomeStats41;

/* ============================================================
   PENGINGAT JADWAL → NOTIFIKASI HP / LAPTOP
   - memantau "Jadwal hari ini" di halaman jurnal
   - begitu waktunya tiba, teman elips mengingatkan
   - kalau tab/aplikasi sedang di belakang, pengingat muncul
     sebagai notifikasi (HP maupun laptop) supaya tidak terlewat
   ============================================================ */

function scheduleNotifiedMap41() {
    try { return JSON.parse(localStorage.getItem("elipsScheduleNotified41")) || {}; }
    catch (error) { return {}; }
}

function storeScheduleNotified41(map) {
    try { localStorage.setItem("elipsScheduleNotified41", JSON.stringify(map)); }
    catch (error) {}
}

function scheduleReminderText41(name) {
    return pick4(
        "Sekarang jadwalnya: " + name + ". Ayo jalan pelan-pelan, ya. ⏰",
        "It's time for: " + name + ". Take it easy and go. ⏰",
        "Ya es la hora de: " + name + ". Ve con calma. ⏰",
        "そろそろ「" + name + "」の時間だよ。ゆっくりいこう。⏰"
    );
}

function checkScheduleNotif41() {
    if (!currentUser) return;

    const auth = $("authScreen");
    if (auth && !auth.classList.contains("hidden")) return;
    if (document.body.classList.contains("privacy-locked41")) return;

    const today = dateKey(new Date());
    const tasks = (typeof getData === "function" ? getData("tasks") : []).filter(task =>
        task && task.date === today && !task.done && task.time
    );
    if (!tasks.length) return;

    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const map = scheduleNotifiedMap41();
    let changed = false;

    tasks.forEach(task => {
        const parts = String(task.time).split(":");
        const hh = parseInt(parts[0], 10);
        if (isNaN(hh)) return;
        const mm = parseInt(parts[1], 10);
        const at = hh * 60 + (isNaN(mm) ? 0 : mm);
        const key = today + "|" + task.id;

        if (map[key]) return;
        if (nowMinutes < at) return;

        /* kalau sudah lewat lebih dari 3 jam (mis. aplikasi lama ditutup),
           tandai saja supaya tidak menumpuk saat dibuka */
        if (nowMinutes - at > 180) {
            map[key] = -1;
            changed = true;
            return;
        }

        map[key] = now.getTime();
        changed = true;

        const text = scheduleReminderText41(task.name);
        const el = $("companion");
        const companionOn = el && !el.classList.contains("hidden");

        if (document.hidden || !companionOn) {
            notifyRoutine41(text, "elips-schedule-" + task.id);
            if (companionOn && !document.hidden) companionSay(text, 7200);
        } else {
            allowCompanionVoice41(9000);
            companionSay(text, 7200);
        }
    });

    if (changed) storeScheduleNotified41(map);
}

let scheduleNotifInterval41 = null;

function startScheduleNotif41() {
    if (scheduleNotifInterval41) return;
    setTimeout(checkScheduleNotif41, 9000);
    scheduleNotifInterval41 = setInterval(checkScheduleNotif41, 60000);
}

document.addEventListener("visibilitychange", () => {
    if (!document.hidden) setTimeout(checkScheduleNotif41, 1500);
});

/* ============================================================
   KEUNIKAN GERAK MASING-MASING TEMAN ELIPS
   - Elpy  : memantul setiap kali dilempar
   - Momo  : melompat setiap berpindah posisi
   - Peachy: menggembur kenyal saat dilempar / berpindah
   - Sora  : terbang (mengepakkan sayap) saat berpindah posisi
   - Lulu  : berputar saat dilempar
   - Nova  : berkilau (blink) saat berpindah posisi
   ============================================================ */

const COMPANION_UNIQUE41 = {
    elips: "bounce",
    mint: "leap",
    peach: "jelly",
    sky: "fly",
    rose: "spin",
    gold: "blink"
};

const COMPANION_UNIQUE_TRIGGER41 = {
    bounce: ["throw"],
    spin: ["throw"],
    jelly: ["throw", "wander"],
    fly: ["wander"],
    leap: ["wander"],
    blink: ["wander"]
};

function companionUniqueKind41() {
    const el = $("companion");
    if (!el) return null;
    return COMPANION_UNIQUE41[el.dataset.type] || null;
}

const companionAbilityTimers41 = {};

function triggerCompanionAbility41(kind) {
    if (!kind) return;
    const el = $("companion");
    if (!el || el.classList.contains("hidden")) return;
    if (el.classList.contains("orbit41")) return;

    const cls = "cb-" + kind + "41";
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);

    clearTimeout(companionAbilityTimers41[kind]);
    companionAbilityTimers41[kind] = setTimeout(() => {
        const live = $("companion");
        if (live) live.classList.remove(cls);
    }, 1600);
}

function ensureCompanionAbilityCSS41() {
    if ($("companionAbility41")) return;
    const style = document.createElement("style");
    style.id = "companionAbility41";
    style.textContent = `
/* gerak khas menggantikan goyangan umum */
#companion.cb-bounce41 .cb-blob,
#companion.cb-leap41 .cb-blob,
#companion.cb-jelly41 .cb-blob,
#companion.cb-fly41 .cb-blob,
#companion.cb-spin41 .cb-blob,
#companion.cb-blink41 .cb-blob { animation: none; }

/* Elpy — memantul */
#companion.cb-bounce41 .companion-body {
    animation: cbBounce41 .95s cubic-bezier(.3, .7, .4, 1);
}
@keyframes cbBounce41 {
    0%   { transform: translateY(0) scale(1.16, .8); }
    28%  { transform: translateY(-26px) scale(.93, 1.1); }
    52%  { transform: translateY(0) scale(1.1, .88); }
    72%  { transform: translateY(-12px) scale(.98, 1.03); }
    88%  { transform: translateY(0) scale(1.05, .95); }
    100% { transform: translateY(0) scale(1); }
}

/* Momo — melompat */
#companion.cb-leap41 .companion-body {
    animation: cbLeap41 1.1s ease;
}
@keyframes cbLeap41 {
    0%   { transform: translateY(0) scale(1); }
    16%  { transform: translateY(3px) scale(1.1, .88); }
    46%  { transform: translateY(-32px) scale(.93, 1.12); }
    74%  { transform: translateY(0) scale(1.1, .9); }
    100% { transform: translateY(0) scale(1); }
}

/* Peachy — kenyal */
#companion.cb-jelly41 .companion-body {
    animation: cbJelly41 1.2s ease-in-out;
}
@keyframes cbJelly41 {
    0%, 100% { transform: scale(1); }
    20% { transform: scale(1.16, .84) rotate(-3deg); }
    42% { transform: scale(.9, 1.14) rotate(3deg); }
    63% { transform: scale(1.07, .93) rotate(-2deg); }
    82% { transform: scale(.97, 1.03) rotate(1deg); }
}

/* Sora — terbang */
#companion.cb-fly41 .companion-body {
    animation: cbFly41 1.4s ease-in-out;
}
#companion.cb-fly41 .cb-wing-l { animation: cbWingFlapL41 .28s ease-in-out infinite; }
#companion.cb-fly41 .cb-wing-r { animation: cbWingFlapR41 .28s ease-in-out infinite; }
@keyframes cbFly41 {
    0%   { transform: translateY(6px) rotate(0deg); }
    32%  { transform: translateY(-18px) rotate(-7deg); }
    62%  { transform: translateY(-10px) rotate(6deg); }
    100% { transform: translateY(0) rotate(0deg); }
}

/* Lulu — berputar */
#companion.cb-spin41 .companion-body {
    animation: cbSpin41 .9s ease-in-out;
}
@keyframes cbSpin41 {
    0%   { transform: rotate(0deg) scale(1); }
    50%  { transform: rotate(200deg) scale(1.06); }
    100% { transform: rotate(360deg) scale(1); }
}

/* Nova — berkilau */
#companion.cb-blink41 .companion-body {
    animation: cbBlink41 1.4s ease-in-out;
}
@keyframes cbBlink41 {
    0%   { opacity: 1; transform: scale(1); }
    34%  { opacity: 0; transform: scale(.45); }
    54%  { opacity: 0; transform: scale(.45); }
    100% { opacity: 1; transform: scale(1); }
}
`;
    document.head.appendChild(style);
}

function wireCompanionAbilityDrag41() {
    const el = $("companion");
    if (!el || el.dataset.ability41) return;
    el.dataset.ability41 = "1";

    let press = null;

    el.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        press = { x: event.clientX, y: event.clientY, moved: false };
    });

    el.addEventListener("pointermove", event => {
        if (!press) return;
        if (Math.abs(event.clientX - press.x) > 6 || Math.abs(event.clientY - press.y) > 6) press.moved = true;
    });

    const release = () => {
        if (!press) return;
        const moved = press.moved;
        press = null;
        if (!moved) return;

        const kind = companionUniqueKind41();
        if (!kind) return;
        const triggers = COMPANION_UNIQUE_TRIGGER41[kind] || [];
        if (triggers.indexOf("throw") >= 0) triggerCompanionAbility41(kind);
    };

    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", () => { press = null; });
}

/* saat berpindah posisi sendiri tiap 15 detik */
const baseWanderAbility41 = wanderCompanionTo41;
wanderCompanionTo41 = function () {
    baseWanderAbility41();
    const kind = companionUniqueKind41();
    if (!kind) return;
    const triggers = COMPANION_UNIQUE_TRIGGER41[kind] || [];
    if (triggers.indexOf("wander") >= 0) triggerCompanionAbility41(kind);
};

/* pratinjau keunikan begitu teman diganti */
const baseChangeCompanionAbility41 = changeCompanion;
changeCompanion = function (type) {
    baseChangeCompanionAbility41(type);
    setTimeout(() => {
        const kind = companionUniqueKind41();
        if (kind) triggerCompanionAbility41(kind);
    }, 220);
};

ensureCompanionAbilityCSS41();
wireCompanionAbilityDrag41();

const baseInitializeAppNotif41 = initializeApp;
initializeApp = function () {
    baseInitializeAppNotif41();
    startRoutine41();
    startScheduleNotif41();
    ensureCompanionAbilityCSS41();
    wireCompanionAbilityDrag41();
};

/* ============================================================
   FULLSCREEN DI SELURUH HALAMAN ELIPS
   ============================================================ */

function elipsFsActive41() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
}

function elipsFsRequest41(target) {
    const el = target || document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) return;
    try {
        const result = req.call(el);
        if (result && result.catch) result.catch(() => {});
    } catch (error) {}
}

function elipsFsExit41() {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (!exit) return;
    try {
        const result = exit.call(document);
        if (result && result.catch) result.catch(() => {});
    } catch (error) {}
}

function toggleElipsFullscreen41() {
    if (elipsFsActive41()) elipsFsExit41();
    else elipsFsRequest41(document.documentElement);
}

function syncFullscreenBtn41() {
    const btn = $("elipsFsBtn41");
    if (!btn) return;
    const on = elipsFsActive41();
    btn.classList.toggle("is-full41", on);
    const icon = btn.querySelector(".elips-fs-icon41");
    if (icon) icon.textContent = on ? "🗗" : "⛶";
    btn.title = on ? pick4("Keluar layar penuh", "Exit fullscreen") : pick4("Layar penuh", "Fullscreen");
    const auth = $("authScreen");
    btn.classList.toggle("hidden", !!(auth && !auth.classList.contains("hidden")));
}

function ensureFullscreenBtn41() {
    if (!$("elipsFsBtn41")) {
        const btn = document.createElement("button");
        btn.id = "elipsFsBtn41";
        btn.type = "button";
        btn.className = "elips-fs-btn41";
        btn.setAttribute("aria-label", "Fullscreen");
        btn.innerHTML = '<span class="elips-fs-icon41">⛶</span>';
        btn.addEventListener("click", toggleElipsFullscreen41);
        document.body.appendChild(btn);

        const auth = $("authScreen");
        if (auth && window.MutationObserver) {
            new MutationObserver(syncFullscreenBtn41).observe(auth, { attributes: true, attributeFilter: ["class"] });
        }
    }
    syncFullscreenBtn41();
}

document.addEventListener("fullscreenchange", syncFullscreenBtn41);
document.addEventListener("webkitfullscreenchange", syncFullscreenBtn41);

/* ============================================================
   MODE BUKU DIARI
   - tampil seperti buku diary sungguhan
   - klik sisi kanan untuk lanjut, sisi kiri untuk kembali
   - tampil layar penuh
   ============================================================ */

let diaryBookEntries41 = [];
let diaryBookIndex41 = 0;      // indeks hamparan (tiap hamparan = 2 catatan)
let diaryBookFocus41 = 0;      // indeks catatan yang disorot di pemilih lompat
let diaryBookMoodMap41 = {};   // "YYYY-MM-DD" -> { name, emoji }

function diaryBookButton41() {
    const heading = document.querySelector("#diary .page-heading");
    if (!heading || $("diaryBookOpen41")) return;

    const bar = document.createElement("div");
    bar.className = "diary-book-bar41";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "diaryBookOpen41";
    btn.className = "primary-button diary-book-open41";
    btn.innerHTML = '<span class="db41-emoji">📖</span> ' + pick4("Mode Buku", "Book Mode", "Modo libro", "ブックモード");
    btn.addEventListener("click", openDiaryBook41);
    bar.appendChild(btn);
    heading.appendChild(bar);
}

function diaryBookClose41Target(event) {
    if (!event || !event.target || !event.target.closest) return false;
    return !!event.target.closest("button, a, audio, video, input");
}

function ensureDiaryBook41() {
    if ($("diaryBook41")) return;
    const overlay = document.createElement("div");
    overlay.id = "diaryBook41";
    overlay.className = "diary-book41 hidden";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Book mode");
    const rings = Array.from({ length: 6 }, () => '<span class="db41-ring"></span>').join("");
    overlay.innerHTML = ''
        + '<div class="db41-ambient" aria-hidden="true"></div>'
        + '<div class="db41-topbar">'
        + '<div class="db41-topbar-left">'
        + '<span class="db41-topbar-title">📖 ' + pick4("Buku Diari", "Diary Book", "Libro de diario", "日記ブック") + '</span>'
        + '<select class="db41-jump41" id="diaryBookJump41" aria-label="' + pick4("Lompat ke halaman", "Jump to page") + '"></select>'
        + '</div>'
        + '<div class="db41-topbar-right">'
        + '<span class="db41-counter" id="diaryBookCounter41">0 / 0</span>'
        + '<button type="button" class="db41-icon-btn db41-fs41" title="Fullscreen" aria-label="Fullscreen">⛶</button>'
        + '<button type="button" class="db41-icon-btn db41-close41" title="Tutup" aria-label="Close">×</button>'
        + '</div>'
        + '</div>'
        + '<div class="db41-stage" id="diaryBookStage41">'
        + '<div class="db41-book" id="diaryBookSpread41">'
        + '<div class="db41-page db41-page-left"><div class="db41-page-inner" id="diaryBookLeft41"></div></div>'
        + '<div class="db41-page db41-page-right"><div class="db41-page-inner" id="diaryBookRight41"></div></div>'
        + '<div class="db41-rings" aria-hidden="true">' + rings + '</div>'
        + '</div>'
        + '</div>'
        + '<button type="button" class="db41-nav db41-prev41" aria-label="Previous">‹</button>'
        + '<button type="button" class="db41-nav db41-next41" aria-label="Next">›</button>'
        + '<div class="db41-hint">' + pick4("Klik sisi kanan untuk lanjut, sisi kiri untuk kembali · Esc untuk keluar", "Click the right side to continue, left to go back · Esc to exit", "Haz clic a la derecha para continuar, a la izquierda para volver · Esc para salir", "右クリックで次へ、左クリックで前へ・Escで閉じる") + '</div>';
    document.body.appendChild(overlay);

    overlay.querySelector(".db41-close41").addEventListener("click", () => closeDiaryBook41());
    overlay.querySelector(".db41-fs41").addEventListener("click", () => {
        if (elipsFsActive41()) elipsFsExit41();
        else elipsFsRequest41(overlay);
    });
    overlay.querySelector(".db41-prev41").addEventListener("click", event => { event.stopPropagation(); prevDiaryBook41(); });
    overlay.querySelector(".db41-next41").addEventListener("click", event => { event.stopPropagation(); nextDiaryBook41(); });

    const jump = overlay.querySelector("#diaryBookJump41");
    if (jump) jump.addEventListener("change", event => diaryBookJumpTo41(Number(event.target.value)));

    const stage = overlay.querySelector("#diaryBookStage41");
    if (stage) {
        stage.addEventListener("click", event => {
            if (diaryBookClose41Target(event)) return;
            const rect = stage.getBoundingClientRect();
            if (event.clientX - rect.left < rect.width / 2) prevDiaryBook41();
            else nextDiaryBook41();
        });
    }

    document.addEventListener("keydown", diaryBookKey41);
}

function diaryBookKey41(event) {
    const overlay = $("diaryBook41");
    if (!overlay || overlay.classList.contains("hidden")) return;
    if (event.key === "ArrowRight" || event.key === "PageDown") {
        event.preventDefault();
        nextDiaryBook41();
    } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        prevDiaryBook41();
    } else if (event.key === "Escape") {
        event.preventDefault();
        closeDiaryBook41();
    }
}

function diaryBookDate41(entry) {
    const raw = entry && (entry.entry_date || entry.created_at) ? String(entry.entry_date || entry.created_at) : "";
    if (!raw) return "";
    try { return formatDate(raw); } catch (error) { return raw; }
}

function diaryBookDateKey41(entry) {
    const raw = entry ? String(entry.entry_date || entry.date || entry.created_at || "") : "";
    const match = raw.match(/^\d{4}-\d{2}-\d{2}/);
    return match ? match[0] : "";
}

function diaryBookMoodEmoji41(name) {
    const map = { happy: "☀️", calm: "🌿", okay: "☁️", sad: "🌧️", tired: "🌙" };
    return map[String(name || "").toLowerCase()] || "🫧";
}

function diaryBookMoodOf41(entry) {
    const key = diaryBookDateKey41(entry);
    return key ? (diaryBookMoodMap41[key] || null) : null;
}

function diaryBookPageHTML41(entry, position) {
    if (!entry) {
        return '<div class="db41-end-note"><span>❦</span><p>' + pick4("Sampai di sini dulu.", "That is all for now.", "Eso es todo por ahora.", "ここまでです。") + '</p></div>';
    }

    const dateText = diaryBookDate41(entry) || pick4("Tanpa tanggal", "No date");
    const title = entry.title || pick4("Tanpa judul", "Untitled");
    const body = String(entry.content || "");
    const mood = diaryBookMoodOf41(entry);
    const moodHtml = mood
        ? '<span class="db41-entry-mood">' + mood.emoji + ' ' + escapeHTML(moodLabel(mood.name)) + '</span>'
        : '';

    return ''
        + '<article class="db41-entry">'
        + '<header class="db41-entry-head">'
        + '<span class="db41-entry-date">' + escapeHTML(dateText) + '</span>'
        + moodHtml
        + '</header>'
        + '<h3 class="db41-entry-title">' + escapeHTML(title) + '</h3>'
        + '<div class="db41-entry-body">' + (body ? escapeHTML(body).replace(/\n/g, "<br>") : '<em>' + pick4("(tanpa isi)", "(no content)") + '</em>') + '</div>'
        + '<footer class="db41-entry-foot"><span>' + pick4("Hal.", "Page") + " " + (position + 1) + '</span></footer>'
        + '</article>';
}

function renderDiaryBookJump41() {
    const jump = $("diaryBookJump41");
    if (!jump) return;
    const entries = diaryBookEntries41;

    if (!entries.length) {
        jump.innerHTML = '<option value="0">' + pick4("Belum ada catatan", "No entries yet") + '</option>';
        jump.disabled = true;
        return;
    }

    jump.disabled = false;
    jump.innerHTML = entries.map((entry, index) => {
        const dateText = diaryBookDate41(entry) || pick4("Tanpa tanggal", "No date");
        const mood = diaryBookMoodOf41(entry);
        const moodText = mood ? mood.emoji + " " + moodLabel(mood.name) : "🫧";
        const title = entry.title ? " · " + String(entry.title).slice(0, 40) : "";
        return '<option value="' + index + '">📅 ' + escapeHTML(dateText) + " · " + escapeHTML(moodText) + escapeHTML(title) + '</option>';
    }).join("");
}

function renderDiaryBook41() {
    const overlay = $("diaryBook41");
    if (!overlay) return;

    const left = $("diaryBookLeft41");
    const right = $("diaryBookRight41");
    const counter = $("diaryBookCounter41");
    const jump = $("diaryBookJump41");
    const entries = diaryBookEntries41;
    const spreads = Math.max(1, Math.ceil(entries.length / 2));

    if (diaryBookIndex41 < 0) diaryBookIndex41 = 0;
    if (diaryBookIndex41 > spreads - 1) diaryBookIndex41 = spreads - 1;

    if (!entries.length) {
        if (left) left.innerHTML = '<div class="db41-empty"><span>📖</span><p>' + pick4("Buku diarimu masih kosong. Tulis cerita pertamamu, nanti muncul di sini.", "Your diary book is still empty. Write your first story and it will appear here.") + '</p></div>';
        if (right) right.innerHTML = "";
        if (counter) counter.textContent = "0 / 0";
    } else {
        const first = diaryBookIndex41 * 2;
        const leftEntry = entries[first] || null;
        const rightEntry = entries[first + 1] || null;

        if (left) left.innerHTML = diaryBookPageHTML41(leftEntry, first);
        if (right) right.innerHTML = diaryBookPageHTML41(rightEntry, first + 1);

        if (counter) {
            const from = first + 1;
            const to = Math.min(entries.length, first + 2);
            counter.textContent = pick4("Hal.", "Page") + " " + from + (to > from ? "–" + to : "") + " / " + entries.length;
        }
        if (jump && !jump.disabled) jump.value = String(diaryBookFocus41);
    }

    const prev = overlay.querySelector(".db41-prev41");
    const next = overlay.querySelector(".db41-next41");
    if (prev) prev.disabled = diaryBookIndex41 <= 0;
    if (next) next.disabled = diaryBookIndex41 >= spreads - 1;
}

function diaryBookPageInnerHTML41(side) {
    const el = $(side === "left" ? "diaryBookLeft41" : "diaryBookRight41");
    return el ? el.innerHTML : "";
}

function setDiaryBookPage41(side, html) {
    const el = $(side === "left" ? "diaryBookLeft41" : "diaryBookRight41");
    if (el) el.innerHTML = html;
}

/* Pindah hamparan dengan animasi balik kertas sungguhan.
   dir > 0 = lembar kanan dibalik ke kiri, dir < 0 = lembar kiri dibalik ke kanan. */
function diaryBookGoTo41(target, focus) {
    const from = diaryBookIndex41;
    if (target === from) {
        diaryBookFocus41 = focus;
        renderDiaryBook41();
        return;
    }

    const dir = target > from ? 1 : -1;
    const oldLeft = diaryBookPageInnerHTML41("left");
    const oldRight = diaryBookPageInnerHTML41("right");

    diaryBookIndex41 = target;
    diaryBookFocus41 = focus;
    renderDiaryBook41();

    const newLeft = diaryBookPageInnerHTML41("left");
    const newRight = diaryBookPageInnerHTML41("right");

    if (dir > 0) {
        // kiri tetap halaman lama sampai lembar mendarat menutupinya
        setDiaryBookPage41("left", oldLeft);
        flipDiaryBook41(1, oldRight, newLeft);
    } else {
        // kanan tetap halaman lama sampai lembar mendarat menutupinya
        setDiaryBookPage41("right", oldRight);
        flipDiaryBook41(-1, oldLeft, newRight);
    }
}

function nextDiaryBook41() {
    const spreads = Math.max(1, Math.ceil(diaryBookEntries41.length / 2));
    if (diaryBookIndex41 >= spreads - 1) return;
    diaryBookGoTo41(diaryBookIndex41 + 1, (diaryBookIndex41 + 1) * 2);
}

function prevDiaryBook41() {
    if (diaryBookIndex41 <= 0) return;
    diaryBookGoTo41(diaryBookIndex41 - 1, (diaryBookIndex41 - 1) * 2);
}

function diaryBookJumpTo41(entryIndex) {
    if (!Number.isFinite(entryIndex)) return;
    const spreads = Math.max(1, Math.ceil(diaryBookEntries41.length / 2));
    const target = Math.max(0, Math.min(spreads - 1, Math.floor(entryIndex / 2)));
    diaryBookGoTo41(target, entryIndex);
}

function flipDiaryBook41(dir, outgoingHTML, incomingHTML) {
    const overlay = $("diaryBook41");
    const stage = $("diaryBookStage41");
    if (!overlay || !stage || overlay.classList.contains("hidden")) return;
    if (stage.querySelector(".db41-leaf")) return;

    const hasMM = typeof window.matchMedia === "function";
    const reduce = hasMM && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const narrow = hasMM && window.matchMedia("(max-width: 720px)").matches;
    const goNext = dir > 0;

    const settle = () => {
        if (goNext) setDiaryBookPage41("left", incomingHTML);
        else setDiaryBookPage41("right", incomingHTML);
        const leaf = stage.querySelector(".db41-leaf");
        if (leaf) leaf.remove();
    };

    if (reduce) { settle(); return; }

    const leaf = document.createElement("div");
    leaf.className = "db41-leaf" + (narrow ? " db41-leaf-v" : "") + (goNext ? " db41-leaf-left-face" : " db41-leaf-right-face");

    const front = document.createElement("div");
    front.className = "db41-leaf-face db41-leaf-front";
    front.innerHTML = '<div class="db41-leaf-content">' + (outgoingHTML || "") + '</div>';

    const back = document.createElement("div");
    back.className = "db41-leaf-face db41-leaf-back";
    back.innerHTML = '<div class="db41-leaf-content">' + (incomingHTML || "") + '</div>';

    leaf.appendChild(front);
    leaf.appendChild(back);

    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const pad = narrow ? 10 : 14;

    if (!narrow) {
        const halfW = (W - pad * 2) / 2;
        leaf.style.top = pad + "px";
        leaf.style.width = halfW + "px";
        leaf.style.height = (H - pad * 2) + "px";
        if (goNext) {
            leaf.style.left = (W / 2) + "px";
            leaf.style.transformOrigin = "left center";
        } else {
            leaf.style.left = pad + "px";
            leaf.style.transformOrigin = "right center";
        }
    } else {
        const halfH = (H - pad * 2) / 2;
        leaf.style.left = pad + "px";
        leaf.style.width = (W - pad * 2) + "px";
        leaf.style.height = halfH + "px";
        if (goNext) {
            leaf.style.top = (H / 2) + "px";
            leaf.style.transformOrigin = "center top";
        } else {
            leaf.style.top = pad + "px";
            leaf.style.transformOrigin = "center bottom";
        }
    }

    stage.appendChild(leaf);

    const mainAxis = narrow ? "rotateX" : "rotateY";
    const bendAxis = narrow ? "rotateY" : "rotateX";
    const end = narrow ? (goNext ? 180 : -180) : (goNext ? -180 : 180);
    const bendSign = end >= 0 ? 1 : -1;
    const duration = 820;

    const tf = (mainDeg, bendDeg, tz) =>
        "translateZ(" + tz + "px) " + mainAxis + "(" + mainDeg + "deg) " + bendAxis + "(" + bendDeg + "deg)";

    const turn = leaf.animate([
        { transform: tf(0, 0, 0), boxShadow: "0 4px 10px rgba(0,0,0,.26)", offset: 0, easing: "cubic-bezier(.32,.72,.36,1)" },
        { transform: tf(end * 0.14, 5 * bendSign, 12), boxShadow: "0 16px 30px rgba(0,0,0,.34)", offset: 0.16, easing: "cubic-bezier(.4,.55,.5,1)" },
        { transform: tf(end * 0.5, 0, 26), boxShadow: "0 34px 58px rgba(0,0,0,.46)", offset: 0.5, easing: "cubic-bezier(.45,.5,.55,1)" },
        { transform: tf(end * 0.86, -5 * bendSign, 12), boxShadow: "0 16px 30px rgba(0,0,0,.34)", offset: 0.84, easing: "cubic-bezier(.4,.55,.4,1)" },
        { transform: tf(end, 0, 0), boxShadow: "0 3px 8px rgba(0,0,0,.2)", offset: 1 }
    ], { duration: duration, fill: "forwards" });

    front.animate([
        { filter: "brightness(1)", offset: 0 },
        { filter: "brightness(.68)", offset: 0.5 },
        { filter: "brightness(.5)", offset: 1 }
    ], { duration: duration, easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" });

    back.animate([
        { filter: "brightness(.5)", offset: 0 },
        { filter: "brightness(.72)", offset: 0.5 },
        { filter: "brightness(1)", offset: 1 }
    ], { duration: duration, easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" });

    let settled = false;
    const finish = () => {
        if (settled) return;
        settled = true;
        settle();
    };
    turn.onfinish = finish;
    setTimeout(finish, duration + 200);
}

async function openDiaryBook41() {
    ensureDiaryBook41();
    const overlay = $("diaryBook41");
    if (!overlay) return;

    diaryBookEntries41 = [];
    diaryBookIndex41 = 0;
    diaryBookFocus41 = 0;
    diaryBookMoodMap41 = {};
    overlay.classList.remove("hidden");
    document.body.classList.add("book-open41");

    const left = $("diaryBookLeft41");
    const right = $("diaryBookRight41");
    if (left) left.innerHTML = '<div class="db41-loading">📖</div>';
    if (right) right.innerHTML = '<div class="db41-loading">…</div>';
    const jump = $("diaryBookJump41");
    if (jump) jump.innerHTML = '<option>' + pick4("Memuat…", "Loading…") + '</option>';

    try {
        const res = await fetch("/api/entries", { credentials: "include" });
        if (res.ok) {
            const data = await res.json();
            diaryBookEntries41 = Array.isArray(data) ? data.slice() : [];
        }
    } catch (error) {}

    if (!diaryBookEntries41.length) {
        const local = (typeof getData === "function" ? getData("diaries") : []) || [];
        diaryBookEntries41 = local.map(item => ({
            title: item.title,
            content: item.content,
            entry_date: item.date || item.entry_date,
            created_at: item.createdAt
        }));
    }

    diaryBookEntries41.sort((a, b) => {
        const ka = diaryBookDateKey41(a);
        const kb = diaryBookDateKey41(b);
        if (ka && kb && ka !== kb) return ka < kb ? -1 : 1;
        return (Number(a.id) || 0) - (Number(b.id) || 0);
    });

    await loadDiaryBookMoods41();
    renderDiaryBookJump41();
    renderDiaryBook41();
    elipsFsRequest41(overlay);
}

async function loadDiaryBookMoods41() {
    const map = {};
    const put = record => {
        if (!record) return;
        const name = record.name || record.mood;
        const date = record.date || record.mood_date;
        if (!name || !date) return;
        const key = String(date).slice(0, 10);
        map[key] = { name: name, emoji: record.emoji || diaryBookMoodEmoji41(name) };
    };

    try {
        const res = await fetch("/api/moods", { credentials: "include" });
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) data.forEach(put);
        }
    } catch (error) {}

    if (!Object.keys(map).length) {
        ((typeof getData === "function" ? getData("moods") : []) || []).forEach(put);
    }

    diaryBookMoodMap41 = map;
}

function closeDiaryBook41() {
    const overlay = $("diaryBook41");
    if (!overlay || overlay.classList.contains("hidden")) return;
    overlay.classList.add("hidden");
    document.body.classList.remove("book-open41");
    if (elipsFsActive41()) elipsFsExit41();
}

/* ============================================================
   PLAYLIST DI MINI PLAYER
   ============================================================ */

const MMP_PLAYLIST_KEY41 = "elipsMmpPlaylist41";

function mmpCustomTracks41() {
    try {
        const raw = JSON.parse(localStorage.getItem(MMP_PLAYLIST_KEY41));
        return Array.isArray(raw) ? raw.filter(track => track && track.url) : [];
    } catch (error) { return []; }
}

function mmpSaveCustomTracks41(list) {
    try { localStorage.setItem(MMP_PLAYLIST_KEY41, JSON.stringify(list)); } catch (error) {}
}

function mmpTracks41() {
    return RADIO_STATIONS41.map(station => ({
        id: station.id, name: station.name, desc: station.desc, url: station.url, custom: false
    })).concat(mmpCustomTracks41().map(track => ({
        id: track.id, name: track.name, desc: track.desc || "", url: track.url, custom: true
    })));
}

const baseMmpStationPlaylist41 = mmpStation41;
mmpStation41 = function (index) {
    const tracks = mmpTracks41();
    const total = tracks.length;
    if (!total) return baseMmpStationPlaylist41(index);
    const safe = ((index % total) + total) % total;
    return tracks[safe];
};

const basePlayMusicMiniStationPlaylist41 = playMusicMiniStation41;
playMusicMiniStation41 = function (index) {
    const audio = $("mmpAudio");
    const tracks = mmpTracks41();
    const total = tracks.length;
    if (!audio || !total) return basePlayMusicMiniStationPlaylist41(index);

    const safe = ((index % total) + total) % total;
    const track = tracks[safe];

    mmpIndex41 = safe;
    stopRadioForMini41();
    audio.src = track.url;
    audio.volume = 0.7;
    const promise = audio.play();
    if (promise && promise.catch) promise.catch(() => {});
    mmpSync41();
    renderMmpPlaylist41();
};

function renderMmpPlaylist41() {
    const list = $("mmpPlList41");
    if (!list) return;

    const audio = $("mmpAudio");
    const playing = !!(audio && !audio.paused);
    const tracks = mmpTracks41();

    list.innerHTML = tracks.map((track, index) => {
        const active = index === mmpIndex41;
        const icon = active && playing ? "❚❚" : "▶";
        return '<div class="mmp-pl-item41' + (active ? " active41" : "") + '" data-index="' + index + '">'
            + '<button type="button" class="mmp-pl-play41" data-index="' + index + '" title="Putar">' + icon + '</button>'
            + '<span class="mmp-pl-meta41"><strong>' + escapeHTML(track.name) + '</strong>'
            + '<small>' + escapeHTML(track.desc || (track.custom ? "Playlist kamu" : "")) + '</small></span>'
            + (track.custom ? '<button type="button" class="mmp-pl-del41" data-del="' + index + '" title="Hapus">×</button>' : '')
            + '</div>';
    }).join("");
}

function mmpAddTrack41() {
    const nameInput = $("mmpPlName41");
    const urlInput = $("mmpPlUrl41");
    if (!nameInput || !urlInput) return;

    const name = nameInput.value.trim();
    const url = urlInput.value.trim();
    if (!name || !/^https?:\/\//i.test(url)) {
        return toast(pick4("Isi nama dan link stream yang benar (http/https).", "Enter a name and a valid stream link (http/https)."));
    }

    const list = mmpCustomTracks41();
    list.push({ id: "custom-" + Date.now(), name: name.slice(0, 60), desc: "Playlist kamu", url });
    mmpSaveCustomTracks41(list);

    nameInput.value = "";
    urlInput.value = "";
    renderMmpPlaylist41();
    toast(pick4("Ditambahkan ke playlist. 🎵", "Added to playlist. 🎵"));
}

function mmpRemoveTrack41(index) {
    const tracks = mmpTracks41();
    const track = tracks[index];
    if (!track || !track.custom) return;

    const list = mmpCustomTracks41().filter(item => item.id !== track.id);
    mmpSaveCustomTracks41(list);

    const total = mmpTracks41().length;
    if (mmpIndex41 > total - 1) mmpIndex41 = Math.max(0, total - 1);
    renderMmpPlaylist41();
}

function ensureMmpPlaylist41() {
    const panel = $("musicMiniPanel");
    if (!panel) return;

    if (!$("mmpPlaylist41")) {
        const box = document.createElement("div");
        box.className = "mmp-playlist41";
        box.id = "mmpPlaylist41";
        box.innerHTML = ''
            + '<div class="mmp-pl-head41"><strong>' + pick4("Playlist", "Playlist") + '</strong>'
            + '<button type="button" class="mmp-pl-add-toggle41" id="mmpPlAddToggle41">+ ' + pick4("Tambah", "Add") + '</button></div>'
            + '<div class="mmp-pl-add41 hidden" id="mmpPlAdd41">'
            + '<input type="text" id="mmpPlName41" maxlength="60" placeholder="' + pick4("Nama lagu / radio", "Track / radio name") + '">'
            + '<input type="text" id="mmpPlUrl41" placeholder="' + pick4("Link stream (mp3)", "Stream link (mp3)") + '">'
            + '<button type="button" class="primary-button" id="mmpPlSave41">' + pick4("Simpan", "Save") + '</button>'
            + '</div>'
            + '<div class="mmp-pl-list41" id="mmpPlList41"></div>';

        const preset = panel.querySelector(".mmp-preset-list");
        if (preset && preset.parentNode === panel) panel.insertBefore(box, preset.nextSibling);
        else panel.appendChild(box);

        box.querySelector("#mmpPlAddToggle41").addEventListener("click", () => {
            const add = $("mmpPlAdd41");
            if (add) add.classList.toggle("hidden");
        });
        box.querySelector("#mmpPlSave41").addEventListener("click", mmpAddTrack41);
        box.querySelector("#mmpPlList41").addEventListener("click", event => {
            const del = event.target.closest(".mmp-pl-del41");
            if (del) { mmpRemoveTrack41(Number(del.dataset.del)); return; }
            const play = event.target.closest(".mmp-pl-play41");
            if (play) { playMusicMiniStation41(Number(play.dataset.index)); return; }
        });
    }

    renderMmpPlaylist41();
}

/* ============================================================
   RUANG LEPAS LEBIH DAHSYAT + REKAM SUARA
   ============================================================ */

let burnRecorder41 = null;
let burnRecChunks41 = [];
let burnRecording41 = false;
let burnRecTimer41 = null;
let burnRecStart41 = 0;

function burnRecLabel41(ms) {
    const total = Math.max(0, Math.floor((ms || 0) / 1000));
    const m = String(Math.floor(total / 60)).padStart(2, "0");
    const s = String(total % 60).padStart(2, "0");
    return m + ":" + s;
}

function updateBurnRecLabel41() {
    const label = $("burnRecLabel41");
    if (label) label.textContent = burnRecording41
        ? burnRecLabel41(Date.now() - burnRecStart41)
        : pick4("Rekam suara", "Record voice");
}

function showBurnAudio41(url) {
    const wrap = $("burnMedia41");
    if (!wrap) return;
    burnMediaKind41 = "audio";
    const node = document.createElement("audio");
    node.src = url;
    node.controls = true;
    wrap.innerHTML = "";
    wrap.appendChild(node);
    wrap.classList.remove("hidden");

    const remove = $("burnRemoveMedia41");
    if (remove) remove.classList.remove("hidden");
}

async function toggleBurnRecorder41() {
    if (burnRecording41) { stopBurnRecorder41(); return; }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
        return toast(pick4("Perekam suara nggak didukung di perangkat ini.", "Voice recording isn't supported on this device."));
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        removeBurnMedia41();

        burnRecChunks41 = [];
        burnRecorder41 = new MediaRecorder(stream);
        burnRecorder41.ondataavailable = event => { if (event.data && event.data.size) burnRecChunks41.push(event.data); };
        burnRecorder41.onstop = () => {
            stream.getTracks().forEach(track => { try { track.stop(); } catch (error) {} });
            burnRecorder41 = null;
            if (!burnRecChunks41.length) return;
            const type = burnRecChunks41[0].type || "audio/webm";
            const blob = new Blob(burnRecChunks41, { type });
            burnRecChunks41 = [];
            showBurnAudio41(URL.createObjectURL(blob));
        };
        burnRecorder41.start();

        burnRecording41 = true;
        burnRecStart41 = Date.now();
        const btn = $("burnRecBtn41");
        if (btn) btn.classList.add("rec41");
        updateBurnRecLabel41();
        burnRecTimer41 = setInterval(updateBurnRecLabel41, 500);
    } catch (error) {
        toast(pick4("Nggak bisa akses mikrofon. Izinkan dulu, ya.", "Can't access the microphone. Please allow it first."));
    }
}

function stopBurnRecorder41() {
    if (burnRecTimer41) { clearInterval(burnRecTimer41); burnRecTimer41 = null; }
    const btn = $("burnRecBtn41");
    if (btn) btn.classList.remove("rec41");
    if (burnRecorder41 && burnRecording41) {
        try { burnRecorder41.stop(); } catch (error) {}
    }
    burnRecording41 = false;
    updateBurnRecLabel41();
}

function ensureBurnExtras41() {
    const fileInput = $("burnFile41");
    if (fileInput) fileInput.setAttribute("accept", "image/*,video/*,audio/*");

    const hint = document.querySelector("#vent .burn-panel-hint41");
    if (hint) hint.textContent = pick4("Tulis, unggah foto/video, atau rekam suaramu yang ingin dilepaskan. Setelah dibakar, semuanya hilang — nggak disimpan di mana pun.", "Write, upload a photo/video, or record your voice to release. Once burned, everything is gone — saved nowhere.");

    const tools = document.querySelector("#vent .burn-tools41");
    if (tools && !$("burnRecBtn41")) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.id = "burnRecBtn41";
        btn.className = "ghost-button burn-rec-btn41";
        btn.innerHTML = '<span class="burn-rec-dot41"></span><span id="burnRecLabel41">' + pick4("Rekam suara", "Record voice") + '</span>';
        btn.addEventListener("click", toggleBurnRecorder41);
        tools.appendChild(btn);
    }

    updateBurnRecLabel41();
}

/* api yang lebih dahsyat, mendukung level intensitas */
startBurnFire41 = function (duration, intensity) {
    const canvas = $("burnFire41");
    const stage = $("burnStage41");
    if (!canvas || !stage) return;

    if (burnFireRaf41) { cancelAnimationFrame(burnFireRaf41); burnFireRaf41 = 0; }

    const power = Math.max(1, Number(intensity) || 1);
    const rect = stage.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.opacity = "1";

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const total = duration || 2400;
    const start = performance.now();
    const particles = [];
    const sparks = [];
    let shock = 0;

    const spawn = () => {
        const count = Math.max(4, Math.round((width / 22) * power));
        for (let i = 0; i < count; i++) {
            particles.push({
                x: Math.random() * width,
                y: height + 10,
                vy: (1.1 + Math.random() * 2.6) * (0.85 + power * 0.35),
                vx: (Math.random() - 0.5) * 1.2,
                r: (14 + Math.random() * 30) * (0.85 + power * 0.32),
                life: 0,
                maxLife: (26 + Math.random() * 34) * power
            });
        }
        const sparkCount = Math.round(power * 3);
        for (let i = 0; i < sparkCount; i++) {
            sparks.push({
                x: Math.random() * width,
                y: height * (0.55 + Math.random() * 0.45),
                vx: (Math.random() - 0.5) * 4,
                vy: -(3 + Math.random() * 6),
                life: 0,
                maxLife: 24 + Math.random() * 30
            });
        }
    };

    const draw = (now) => {
        const elapsed = now - start;
        const fade = elapsed > total ? Math.max(0, 1 - (elapsed - total) / 600) : 1;

        ctx.clearRect(0, 0, width, height);
        ctx.globalCompositeOperation = "lighter";

        const glowR = Math.max(width, height) * (0.6 + power * 0.16);
        const glow = ctx.createRadialGradient(width / 2, height + 20, 0, width / 2, height + 20, glowR);
        glow.addColorStop(0, "rgba(255, 172, 62, " + (0.34 * power * fade) + ")");
        glow.addColorStop(0.45, "rgba(255, 92, 30, " + (0.16 * power * fade) + ")");
        glow.addColorStop(1, "rgba(255, 60, 20, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);

        if (shock < 1) {
            shock += 0.05;
            const radius = shock * Math.max(width, height) * 0.72;
            ctx.strokeStyle = "rgba(255, 214, 148, " + (0.5 * (1 - shock)) + ")";
            ctx.lineWidth = 3 * (1 - shock) + 1;
            ctx.beginPath();
            ctx.arc(width / 2, height * 0.72, radius, 0, Math.PI * 2);
            ctx.stroke();
        }

        spawn();

        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life += 1;
            if (p.life > p.maxLife) { particles.splice(i, 1); continue; }
            const t = p.life / p.maxLife;
            const x = p.x + p.vx * p.life;
            const y = p.y - p.vy * p.life;
            const radius = p.r * (1 - t * 0.35);
            const alpha = Math.max(0, 1 - t) * fade;

            const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
            grad.addColorStop(0, "rgba(255, 240, 200, " + (alpha * 0.92) + ")");
            grad.addColorStop(0.4, "rgba(255, 150, 40, " + (alpha * 0.75) + ")");
            grad.addColorStop(1, "rgba(255, 60, 18, 0)");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
        }

        for (let i = sparks.length - 1; i >= 0; i--) {
            const s = sparks[i];
            s.life += 1;
            if (s.life > s.maxLife) { sparks.splice(i, 1); continue; }
            s.vy += 0.06;
            const x = s.x + s.vx * s.life;
            const y = s.y + s.vy * s.life;
            const alpha = Math.max(0, 1 - s.life / s.maxLife) * fade;
            ctx.fillStyle = "rgba(255, 226, 150, " + alpha + ")";
            ctx.beginPath();
            ctx.arc(x, y, 1.6, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.globalCompositeOperation = "source-over";

        if ((elapsed < total + 600 || particles.length) && elapsed < total + 1100) {
            burnFireRaf41 = requestAnimationFrame(draw);
        } else {
            canvas.style.opacity = "0";
            burnFireRaf41 = 0;
        }
    };

    burnFireRaf41 = requestAnimationFrame(draw);
};

burnVent41 = function () {
    const input = $("burnInput");
    const stage = $("burnStage41");
    const companion = $("companion");
    if (!input || !stage) return;

    const hasText = !!input.value.trim();
    const hasMedia = !!burnMediaUrl41;
    if (!hasText && !hasMedia) {
        return toast(pick4("Tulis, unggah, atau rekam sesuatu dulu untuk dilepas. 🔥", "Write, upload, or record something to release first. 🔥"));
    }
    if (stage.classList.contains("burning41")) return;

    stopBurnRecorder41();
    ensureCompanionBurnFx41();

    const hasAudio = burnMediaKind41 === "audio";
    const intense = hasMedia;
    const duration = hasAudio ? 3600 : (hasMedia ? 3200 : 2600);

    stage.classList.add("burning41");
    if (intense) stage.classList.add("burn-intense41");
    stage.classList.add("burn-shake41");
    setTimeout(() => stage.classList.remove("burn-shake41"), 920);

    startBurnFire41(duration, intense ? 1.7 : 1);

    if (companion) {
        companion.classList.remove("companion-reborn41");
        companion.classList.add("companion-burn41");
        if (intense) companion.classList.add("companion-burn-hard41");
    }

    allowCompanionVoice41(4200);
    companionSay(intense
        ? pick4("Waduh, apinya besar! Aku ikut kebakar bareng kamu. 🔥", "Whoa, big flames! I'm burning with you. 🔥")
        : pick4("Biar aku temani sampai apinya padam. 🕯️", "I'll stay until the flame fades. 🕯️"), 3800, true);

    setTimeout(() => {
        input.value = "";
        updateVentCount41("burn");
    }, 850);

    setTimeout(() => {
        stage.classList.remove("burning41", "burn-intense41");
        removeBurnMedia41();

        if (companion) {
            companion.classList.remove("companion-burn41", "companion-burn-hard41");
            companion.classList.add("companion-reborn41");
            setTimeout(() => companion.classList.remove("companion-reborn41"), 800);
        }
        setCompanionMood("calm");

        allowCompanionVoice41(5000);
        toast(pick4("Sudah jadi debu. Kamu bebas melepasnya. 🫶", "It's ash now. You're free to let it go. 🫶"));
        companionSay(pick4("Lihat, sekarang lebih ringan kan? 🕊️", "See? Lighter now, right? 🕊️"), 5200, true);
    }, duration);
};

/* ============================================================
   SHAPE (BENTUK) DI CORAT-CORET (FIXED)
   ============================================================ */

const DOODLE_SHAPES41 = [
    { key: "free", label: "Bebas", icon: "✎" },
    { key: "line", label: "Garis", icon: "╱" },
    { key: "rect", label: "Kotak", icon: "▭" },
    { key: "ellipse", label: "Bulat", icon: "◯" },
    { key: "triangle", label: "Segitiga", icon: "△" },
    { key: "arrow", label: "Panah", icon: "➤" },
    { key: "star", label: "Bintang", icon: "★" }
];

let doodleShape41 = "free";
let doodleShapeDrawing41 = false;
let doodleShapeStart41 = null;
let doodleShapeSnap41 = null;

function renderDoodleShapes41() {
    const wrap = $("doodleShapes41");
    if (!wrap || wrap.dataset.ready41) return;
    wrap.dataset.ready41 = "1";

    wrap.innerHTML = DOODLE_SHAPES41.map((shape, index) =>
        '<button type="button" class="doodle-shape41' + (index === 0 ? " active" : "")
        + '" data-shape="' + shape.key + '" title="' + shape.label + '">'
        + '<span class="ds-icon41">' + shape.icon + '</span><span>' + shape.label + '</span></button>'
    ).join("");

    wrap.addEventListener("click", event => {
        const btn = event.target.closest(".doodle-shape41");
        if (!btn) return;
        doodleShape41 = btn.dataset.shape;
        doodleErase41 = false;
        const eraser = $("doodleEraser41");
        if (eraser) eraser.classList.remove("active");
        wrap.querySelectorAll(".doodle-shape41").forEach(b => b.classList.toggle("active", b === btn));
    });

    const brushWrap = $("doodleBrushes41");
    if (brushWrap && !brushWrap.dataset.shapeSync41) {
        brushWrap.dataset.shapeSync41 = "1";
        brushWrap.addEventListener("click", () => {
            if (doodleShape41 === "free") return;
            doodleShape41 = "free";
            const shapes = $("doodleShapes41");
            if (shapes) shapes.querySelectorAll(".doodle-shape41").forEach(b => b.classList.toggle("active", b.dataset.shape === "free"));
        });
    }
}

function drawShapePath41(from, to, shape) {
    const ctx = doodleCtx41;
    if (!ctx || !from || !to) return;

    const x1 = from.x, y1 = from.y, x2 = to.x, y2 = to.y;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha = doodleOpacity41;
    ctx.strokeStyle = doodleColor41;
    ctx.fillStyle = doodleColor41;
    ctx.lineWidth = Math.max(1, doodleSize41);
    if (doodleBrush41 === "neon") {
        ctx.shadowColor = doodleColor41;
        ctx.shadowBlur = doodleSize41 * 1.4;
    }

    ctx.beginPath();
    if (shape === "line") {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
    } else if (shape === "rect") {
        ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    } else if (shape === "ellipse") {
        const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
        ctx.ellipse(cx, cy, Math.max(1, Math.abs(x2 - x1) / 2), Math.max(1, Math.abs(y2 - y1) / 2), 0, 0, Math.PI * 2);
    } else if (shape === "triangle") {
        ctx.moveTo((x1 + x2) / 2, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x1, y2);
        ctx.closePath();
    } else if (shape === "arrow") {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const head = Math.max(10, doodleSize41 * 2.4);
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 7), y2 - head * Math.sin(angle - Math.PI / 7));
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 7), y2 - head * Math.sin(angle + Math.PI / 7));
    } else if (shape === "star") {
        const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
        const outer = Math.max(1, Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) / 2);
        const inner = outer * 0.45;
        for (let i = 0; i < 10; i++) {
            const r = i % 2 === 0 ? outer : inner;
            const angle = -Math.PI / 2 + (i * Math.PI) / 5;
            const px = cx + Math.cos(angle) * r;
            const py = cy + Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
    }
    ctx.stroke();
    ctx.restore();
}

function previewShape41(from, to) {
    const canvas = $("doodleCanvas41");
    if (!canvas || !doodleCtx41) return;
    if (doodleShapeSnap41) {
        doodleCtx41.putImageData(doodleShapeSnap41, 0, 0);
    }
    drawShapePath41(from, to, doodleShape41);
}

initDoodle41 = function () {
    const oldCanvas = $("doodleCanvas41");
    if (!oldCanvas) return;

    renderDoodleBrushes41();
    renderDoodleColors41();
    renderDoodleBgs41();
    renderDoodleShapes41();

    if (oldCanvas.dataset.shapeWired41) return;

    const canvas = oldCanvas.cloneNode(true);
    oldCanvas.parentNode.replaceChild(canvas, oldCanvas);
    canvas.dataset.wired41 = "1";
    canvas.dataset.shapeWired41 = "1";

    doodleCtx41 = canvas.getContext("2d", { willReadFrequently: true });
    paintDoodleBg41();
    doodleHistory41 = [];
    doodleHistoryIndex41 = -1;
    pushDoodleHistory41();

    const size = $("doodleSize41");
    if (size) size.addEventListener("input", () => { doodleSize41 = Number(size.value) || 6; });

    const opacity = $("doodleOpacity41");
    if (opacity) opacity.addEventListener("input", () => { doodleOpacity41 = Math.max(0.1, (Number(opacity.value) || 100) / 100); });

    const point = event => {
        const rect = canvas.getBoundingClientRect();
        return {
            x: (event.clientX - rect.left) * (canvas.width / rect.width),
            y: (event.clientY - rect.top) * (canvas.height / rect.height)
        };
    };

    let last = null;

    canvas.addEventListener("pointerdown", event => {
        if (doodleShape41 !== "free" && !doodleErase41) {
            doodleShapeDrawing41 = true;
            doodleShapeStart41 = point(event);
            try {
                doodleShapeSnap41 = doodleCtx41.getImageData(0, 0, canvas.width, canvas.height);
            } catch (error) { doodleShapeSnap41 = null; }
            try { canvas.setPointerCapture(event.pointerId); } catch (error) {}
            event.preventDefault();
            return;
        }

        doodleDrawing41 = true;
        doodleDirty41 = true;
        last = point(event);
        drawDoodleLine41(last, last);
        try { canvas.setPointerCapture(event.pointerId); } catch (error) {}
        event.preventDefault();
    });

    canvas.addEventListener("pointermove", event => {
        if (doodleShapeDrawing41) {
            previewShape41(doodleShapeStart41, point(event));
            event.preventDefault();
            return;
        }
        if (!doodleDrawing41) return;
        const next = point(event);
        drawDoodleLine41(last, next);
        last = next;
        event.preventDefault();
    });

    const end = event => {
        if (doodleShapeDrawing41) {
            doodleShapeDrawing41 = false;
            previewShape41(doodleShapeStart41, point(event));
            doodleShapeStart41 = null;
            doodleShapeSnap41 = null;
            pushDoodleHistory41();
            try { canvas.releasePointerCapture(event.pointerId); } catch (error) {}
            return;
        }
        if (!doodleDrawing41) return;
        doodleDrawing41 = false;
        last = null;
        if (doodleDirty41) {
            doodleDirty41 = false;
            pushDoodleHistory41();
        }
        try { canvas.releasePointerCapture(event.pointerId); } catch (error) {}
    };

    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
};

function ensureDoodleShapes41() {
    const tools = document.querySelector("#vent .doodle-tools41");
    if (!tools || $("doodleShapes41")) return;

    const row = document.createElement("div");
    row.className = "doodle-tool-row41 doodle-shape-row41";
    row.innerHTML = '<span class="doodle-bg-label41">' + pick4("Bentuk", "Shape", "Forma", "図形") + '</span>'
        + '<div class="doodle-shapes41" id="doodleShapes41"></div>';

    const brushes = tools.querySelector(".doodle-brushes41");
    if (brushes && brushes.nextSibling) tools.insertBefore(row, brushes.nextSibling);
    else tools.appendChild(row);
}

/* ============================================================
   PASANG SEMUA
   ============================================================ */

function ensureNewFeatures41() {
    ensureFullscreenBtn41();
    diaryBookButton41();
    ensureDiaryBook41();
    ensureMmpPlaylist41();
    ensureBurnExtras41();
    ensureDoodleShapes41();
    initDoodle41();
}

ensureNewFeatures41();

window.openDiaryBook41 = openDiaryBook41;
window.closeDiaryBook41 = closeDiaryBook41;
window.nextDiaryBook41 = nextDiaryBook41;
window.prevDiaryBook41 = prevDiaryBook41;
window.toggleElipsFullscreen41 = toggleElipsFullscreen41;
window.toggleBurnRecorder41 = toggleBurnRecorder41;
window.mmpAddTrack41 = mmpAddTrack41;
window.mmpRemoveTrack41 = mmpRemoveTrack41;

const baseInitializeAppFeatures41 = initializeApp;
initializeApp = function () {
    baseInitializeAppFeatures41();
    ensureNewFeatures41();
};

const baseNavigateFeatures41 = navigate;
navigate = function (page) {
    baseNavigateFeatures41(page);
    ensureNewFeatures41();
};



/* PEMBARUAN: EMAIL DAFTAR, PROFIL BERISI, & AGEN AI ELIPS */
(function () {
    const prevRegister = register;
    register = async function () {
        const emailEl = $("registerEmail");
        const email = emailEl ? emailEl.value.trim().toLowerCase() : "";
        if (emailEl && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return authError(pick4("Masukkan alamat email yang valid.", "Please enter a valid email address."));
        const name = ($("registerName").value || "").trim(), password = $("registerPassword").value || "", confirm = $("confirmPassword").value || "", username = name.toLowerCase();
        if (!name || !password || !confirm || password.length < 6 || password !== confirm) return prevRegister();
        try {
            const result = await api41("/api/register", { method: "POST", body: { username, email, password } });
            if (result && result.ok) {
                currentUser = username; await ensureLocalAccount41(username, password, name);
                const acc = getAccount() || {}; acc.email = email; localStorage.setItem("elipsAccount_" + username, JSON.stringify(acc));
                await pullServerState41(); localStorage.setItem("elipsSession", username);
                try { sessionStorage.setItem("elipsAuthFresh41", "1"); } catch (e) {}
                if (result.data && result.data.recoveryCode) showRecoveryCode41(result.data.recoveryCode, true);
                enterApp(); return;
            }
            if (result && result.status === 409) return authError(pick4("Nama atau email tersebut sudah digunakan.", "Name or email is already taken."));
        } catch (e) {}
        return prevRegister();
    };

    async function renderProfileShowcase41() {
        const panel = document.querySelector("#profile .profile-panel");
        if (!panel) return;
        let box = $("profileShowcase41");
        if (!box) { box = document.createElement("div"); box.id = "profileShowcase41"; box.className = "profile-showcase41"; panel.appendChild(box); }
        let entries = new Array();
        try { const r = await fetch("/api/entries", { credentials: "include" }); if (r.ok) entries = await r.json(); } catch (e) {}
        if (!entries.length) entries = getData("diaries") || new Array();
        const moods = getData("moods") || new Array(), tasks = (getData("tasks") || new Array()).filter(t => t.done);
        const words = entries.reduce((sum, item) => sum + String(item.content || "").trim().split(/\s+/).filter(Boolean).length, 0);
        const acc = getAccount() || {};
        box.innerHTML = "";
const h3 = document.createElement("h3"); h3.textContent = pick4("Jejak Perjalananmu", "Your Journey"); box.appendChild(h3);
if (acc.email) { const em = document.createElement("p"); em.style.cssText = "margin:-6px 0 12px;font-size:12.5px;color:var(--muted);"; em.textContent = "📧 " + acc.email; box.appendChild(em); }
const metrics = document.createElement("div"); metrics.className = "profile-metrics41";
[[pick4("Total Cerita", "Total Stories"), entries.length], [pick4("Kata Tertulis", "Words Written"), words], [pick4("Catatan Mood", "Mood Logs"), moods.length], [pick4("Rencana Selesai", "Tasks Done"), tasks.length]].forEach(([lbl, val]) => {
const c = document.createElement("div"); c.className = "pm-card41";
const s = document.createElement("span"); s.textContent = lbl; const b = document.createElement("b"); b.textContent = String(val);
c.append(s, b); metrics.appendChild(c);
});
box.appendChild(metrics);
const badgesWrap = document.createElement("div"); badgesWrap.className = "profile-badges41";
["🌱 " + pick4("Anggota Resmi ElipS", "Official ElipS Member"), entries.length >= 1 ? "✍️ " + pick4("Penulis Pertama", "First Storyteller") : null, entries.length >= 5 ? "📖 " + pick4("Pencatat Tekun", "Dedicated Writer") : null, moods.length >= 1 ? "💫 " + pick4("Peka Perasaan", "Mindful Soul") : null, tasks.length >= 3 ? "⚡ " + pick4("Produktif", "Productive") : null].filter(Boolean).forEach(txt => {
const sp = document.createElement("span"); sp.className = "p-badge41"; sp.textContent = txt; badgesWrap.appendChild(sp);
});
box.appendChild(badgesWrap);
}
const prevLoadProfile = loadProfile;
loadProfile = function () { prevLoadProfile(); renderProfileShowcase41(); };
let aiHistory41 = new Array();
function ensureAiPage41() {
const nav = document.querySelector(".sidebar nav"), guideBtn = $("navGuideBtn41");
if (nav && !$("navAiBtn41")) {
const btn = document.createElement("button"); btn.type = "button"; btn.id = "navAiBtn41"; btn.className = "nav-item"; btn.dataset.page = "aiagent"; btn.textContent = "✦ ElipS AI";
btn.addEventListener("click", () => navigate("aiagent")); nav.insertBefore(btn, guideBtn || null);
}
const main = document.querySelector(".main-content");
if (main && !$("aiagent")) {
const sec = document.createElement("section"); sec.id = "aiagent"; sec.className = "page";
const head = document.createElement("div"); head.className = "page-heading";
const eye = document.createElement("span"); eye.className = "eyebrow"; eye.textContent = "ASISTEN PRIBADIMU";
const h1 = document.createElement("h1"); h1.textContent = "ElipS AI.";
const sub = document.createElement("p"); sub.textContent = "Teman ngobrol cerdas yang siap mendengarkan curhat, memberi sudut pandang tenang, atau membantumu merangkai kata.";
head.append(eye, h1, sub);
const box = document.createElement("div"); box.className = "ai-agent-box41";
const list = document.createElement("div"); list.id = "aiMessages41"; list.className = "ai-messages41";
const welcomeMsg = document.createElement("div"); welcomeMsg.className = "ai-msg41 bot"; welcomeMsg.textContent = "Halo! Aku ElipS AI 🌙 Ceritakan apa pun yang sedang kamu rasakan atau pikirkan hari ini. Aku siap mendengarkan.";
list.appendChild(welcomeMsg);
const form = document.createElement("form"); form.id = "aiForm41"; form.className = "ai-form41";
const inp = document.createElement("input"); inp.id = "aiInput41"; inp.type = "text"; inp.placeholder = "Tulis pesan atau curhatanmu ke ElipS AI..."; inp.autocomplete = "off";
const sendBtn = document.createElement("button"); sendBtn.type = "submit"; sendBtn.className = "primary-button"; sendBtn.textContent = "Kirim ↗";
form.append(inp, sendBtn); box.append(list, form); sec.append(head, box);
main.insertBefore(sec, main.querySelector("footer") || null);
form.addEventListener("submit", async event => {
event.preventDefault(); const text = (inp.value || "").trim(); if (!text) return; inp.value = "";
const userDiv = document.createElement("div"); userDiv.className = "ai-msg41 user"; userDiv.textContent = text; list.appendChild(userDiv);
const botDiv = document.createElement("div"); botDiv.className = "ai-msg41 bot"; botDiv.textContent = "Sedang mengetik..."; list.appendChild(botDiv); list.scrollTop = list.scrollHeight;
try {
const res = await api41("/api/ai-chat", { method: "POST", body: { message: text, history: aiHistory41 } });
const reply = (res.data && (res.data.reply || res.data.message)) || "Maaf, aku sedang tidak bisa merespons.";
botDiv.textContent = reply; aiHistory41.push({ role: "user", content: text }, { role: "assistant", content: reply });
} catch (e) { botDiv.textContent = "Koneksi terputus. Coba kirim lagi ya."; }
list.scrollTop = list.scrollHeight;
});
}
const grid = document.querySelector("#home .home-grid");
if (grid && !grid.querySelector('[data-home41="aiagent"]')) {
const card = document.createElement("article"); card.className = "feature-card feature-card41"; card.dataset.home41 = "aiagent";
const ic = document.createElement("span"); ic.className = "feature-icon"; ic.textContent = "✦";
const ey = document.createElement("span"); ey.className = "eyebrow"; ey.textContent = "TEMAN NGOBROL";
const h2 = document.createElement("h2"); h2.textContent = "ElipS AI";
const p = document.createElement("p"); p.textContent = "Curhat & refleksi bersama asisten AI cerdas.";
const ar = document.createElement("span"); ar.className = "card-arrow"; ar.textContent = "↗";
card.append(ic, ey, h2, p, ar); card.addEventListener("click", () => navigate("aiagent"));
grid.insertBefore(card, grid.firstChild);
}
}
ensureAiPage41();
const prevInit = initializeApp;
initializeApp = function () { prevInit(); ensureAiPage41(); renderProfileShowcase41(); };
})();
/* TEMAN ELIPS = AGEN AI INTERAKTIF */
(function () {
    let mascotHistory41 = new Array();

    function ensureMascotAiBox41() {
        const bubble = $("companionBubble");
        if (!bubble || $("companionAiBox41")) return;

        const box = document.createElement("div");
        box.id = "companionAiBox41";
        box.className = "companion-ai-box41";

        const form = document.createElement("form");
        form.className = "companion-ai-form41";
        const inp = document.createElement("input");
        inp.id = "companionAiInput41";
        inp.type = "text";
        inp.placeholder = pick4("Ngobrol sama aku...", "Chat with me...");
        inp.autocomplete = "off";

        const btn = document.createElement("button");
        btn.type = "submit";
        btn.textContent = "↗";
        form.append(inp, btn);

        const sub = document.createElement("div");
        sub.className = "companion-ai-sub41";
        const tag = document.createElement("span");
        tag.textContent = "✦ AI";
        const emoteLink = document.createElement("button");
        emoteLink.type = "button";
        emoteLink.className = "companion-ai-emotes-link41";
        emoteLink.textContent = pick4("Pilih ekspresi 😊", "Emotes 😊");
        emoteLink.addEventListener("click", e => {
            e.stopPropagation();
            if (typeof toggleCompanionEmotes41 === "function") toggleCompanionEmotes41();
        });
        sub.append(tag, emoteLink);

        box.append(form, sub);
        bubble.appendChild(box);

        form.addEventListener("pointerdown", e => e.stopPropagation());
        form.addEventListener("submit", async e => {
            e.preventDefault();
            e.stopPropagation();
            const text = (inp.value || "").trim();
            if (!text) return;
            inp.value = "";

            const mood = typeof chatMood41 === "function" ? chatMood41(text) : "calm";
            if (typeof setCompanionMood === "function") setCompanionMood(mood);
            if (typeof showCompanionTyping === "function") showCompanionTyping();

            allowCompanionVoice41(35000);
            baseCompanionSayVoice41("...", 30000, true);

            try {
                const name = typeof companionName41 === "function" ? companionName41() : "Elpy";
                const promptMsg = "[Nama kamu adalah " + name + ", teman kecil berbentuk elips di aplikasi ElipS] " + text;
                const res = await api41("/api/ai-chat", {
                    method: "POST",
                    body: { message: promptMsg, history: mascotHistory41 }
                });
                if (typeof stopCompanionTyping === "function") stopCompanionTyping();
                const reply = (res.data && (res.data.reply || res.data.message)) || pick4("Aku di sini mendengarkanmu. 💜", "I am here listening to you. 💜");
                mascotHistory41.push({ role: "user", content: text }, { role: "assistant", content: reply });
                if (mascotHistory41.length > 10) mascotHistory41 = mascotHistory41.slice(-10);

                allowCompanionVoice41(35000);
                baseCompanionSayVoice41(reply, 30000, true);
                if (typeof companionExpr41 === "function") companionExpr41(mood === "sad" ? "sad" : "happy", 3500, mood);
            } catch (err) {
                if (typeof stopCompanionTyping === "function") stopCompanionTyping();
                allowCompanionVoice41(15000);
                baseCompanionSayVoice41(pick4("Sinyal lagi putus, coba kirim lagi ya. 🌙", "Connection lost, try again. 🌙"), 12000, true);
            }
            inp.focus();
        });
    }

    openCompanionChat = function () {
        const el = $("companion");
        const bubble = $("companionBubble");
        const text = $("companionText");
        if (!el || !bubble || !text || el.classList.contains("hidden")) return;
        if (document.body.classList.contains("privacy-locked41")) return;

        ensureMascotAiBox41();
        if (typeof closeCompanionEmotes41 === "function") closeCompanionEmotes41();

        el.dataset.below = el.getBoundingClientRect().top < 160 ? "1" : "";
        const name = typeof companionName41 === "function" ? companionName41() : "Elpy";
        if (!mascotHistory41.length) {
            text.textContent = pick4(
                "Hai! Aku " + name + " 🌙 Mau curhat atau ngobrol apa hari ini?",
                "Hi! I'm " + name + " 🌙 What would you like to talk about today?"
            );
        }
        bubble.classList.add("show");
        const inp = $("companionAiInput41");
        if (inp) setTimeout(() => inp.focus(), 80);
    };
})();
/* TEMAN ELIPS: AI BACA & KOMENTARI CERITA OTOMATIS JIKA DINYALAKAN */
(function () {
    function isMascotAiOn41() {
        const st = typeof companionState === "function" ? companionState() : {};
        return st.read !== false && localStorage.getItem("elipsMascotAi41") !== "off";
    }

    function setMascotAi41(on) {
        try { localStorage.setItem("elipsMascotAi41", on ? "on" : "off"); } catch (e) {}
        if (typeof setCompanionPermission === "function") setCompanionPermission(on);
        syncMascotAiBtn41();
    }

    function syncMascotAiBtn41() {
        const btn = $("companionAiToggle41");
        if (!btn) return;
        const on = isMascotAiOn41();
        btn.classList.toggle("on41", on);
        btn.innerHTML = '<span>✦ ' + pick4("Komentar AI", "AI Comments") + '</span><b>' + (on ? "ON" : "OFF") + '</b>';
    }

    const prevBuildEmotes = buildCompanionEmotes41;
    buildCompanionEmotes41 = function () {
        const menu = prevBuildEmotes();
        if (menu && !$("companionAiToggle41")) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.id = "companionAiToggle41";
            btn.className = "companion-ai-toggle41";
            btn.addEventListener("click", e => {
                e.preventDefault();
                e.stopPropagation();
                const next = !isMascotAiOn41();
                setMascotAi41(next);
                toast(next
                    ? pick4("✦ Komentar AI dinyalakan! Aku akan mengomentari ceritamu.", "✦ AI Comments ON! I will comment on your stories.")
                    : pick4("Komentar AI dimatikan. Aku akan diam menemani.", "AI Comments OFF. I will stay quiet."));
            });
            menu.appendChild(btn);
        }
        syncMascotAiBtn41();
        return menu;
    };

    // Kembalikan klik maskot agar membuka menu emote & saklar AI (tanpa kolom ketik)
    openCompanionChat = function () {
        const el = $("companion");
        if (!el || el.classList.contains("hidden")) return;
        if (document.body.classList.contains("privacy-locked41")) return;
        if (typeof tickleCompanion41 === "function") tickleCompanion41();
        if (typeof toggleCompanionEmotes41 === "function") toggleCompanionEmotes41();
    };

    async function commentOnStoryWithAi41(title, content) {
        if (!isMascotAiOn41()) return;
        const cleanTitle = String(title || "").trim();
        const cleanBody = String(content || "").trim();
        if (!cleanBody || cleanBody.length < 4) return;

        const el = $("companion");
        if (!el || el.classList.contains("hidden")) return;

        const name = typeof companionName41 === "function" ? companionName41() : "Elpy";
        const mood = typeof analyzeSentiment === "function" ? analyzeSentiment(cleanTitle + " " + cleanBody) : "calm";
        if (typeof setCompanionMood === "function") setCompanionMood(mood);

        allowCompanionVoice41(25000);
        if (typeof showCompanionTyping === "function") showCompanionTyping();

        try {
            const prompt = "Kamu adalah " + name + ", teman kecil berbentuk elips yang hangat dan empatik di aplikasi jurnal ElipS. Pengguna baru saja menulis cerita diari berjudul \"" + cleanTitle + "\" dengan isi:\n\"" + cleanBody.slice(0, 1500) + "\"\nBerikan 1-2 kalimat tanggapan atau komentar yang tulus, hangat, menenangkan, dan relevan dengan isi ceritanya dalam bahasa Indonesia (maksimal 35 kata, boleh tambah 1 emoji lembut).";
            const res = await api41("/api/ai-chat", {
                method: "POST",
                body: { message: prompt, history: new Array() }
            });
            if (typeof stopCompanionTyping === "function") stopCompanionTyping();
            const reply = res.data && (res.data.reply || res.data.message);
            if (reply) {
                allowCompanionVoice41(14000);
                baseCompanionSayVoice41(reply, 12000, false);
                if (typeof companionExpr41 === "function") companionExpr41(mood === "sad" ? "love" : "happy", 4500, mood);
            }
        } catch (e) {
            if (typeof stopCompanionTyping === "function") stopCompanionTyping();
        }
    }

    const prevSaveDiaryAi = saveDiary;
    saveDiary = async function () {
        const titleEl = $("diaryTitle");
        const contentEl = $("diaryContent");
        const titleVal = titleEl ? titleEl.value.trim() : "";
        const contentVal = contentEl ? (contentEl.innerText || contentEl.value || "").trim() : "";

        const res = await prevSaveDiaryAi();
        if (titleVal && contentVal) {
            commentOnStoryWithAi41(titleVal, contentVal);
        }
        return res;
    };
})();
/* PERBAIKAN SIMPAN CERITA DIARI & CHAT AGEN AI DI TAB LUAPKAN */
(function () {
    // 1. Pastikan tombol Simpan Cerita di Diari Saya 100% menyimpan ke server & muncul di riwayat
    saveDiary = async function () {
        if (typeof stopDiaryMic41 === "function") stopDiaryMic41(true);

        const titleEl = $("diaryTitle");
        const editor = $("diaryContent");
        const title = titleEl ? titleEl.value.trim() : "";
        const plain = editor ? (editor.innerText || editor.value || "").trim() : "";
        const html = (editor && typeof sanitizeDiaryHTML === "function") ? sanitizeDiaryHTML(editor.innerHTML) : "";

        if (!title || !plain) {
            return toast(pick4("Isi judul dan ceritamu terlebih dahulu.", "Fill in the title and your story first."));
        }

        const date = dateKey(new Date());
        let savedOk = false;

        try {
            const res = await fetch("/api/entries", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({
                    kind: "diary",
                    entry_date: date,
                    title: title,
                    content: plain
                })
            });
            if (res.ok) {
                savedOk = true;
            } else if (res.status === 401) {
                toast(pick4("Sesi berakhir, silakan Keluar lalu Masuk ulang agar tersimpan ke server.", "Session expired, please re-login to sync with server."));
            }
        } catch (err) {}

        // Simpan juga salinan terstruktur di state akun
        const diaries = getData("diaries") || new Array();
        diaries.unshift({
            id: Date.now(),
            title: title,
            content: plain,
            contentHtml: html,
            date: date,
            createdAt: new Date().toISOString()
        });
        setData("diaries", diaries);

        if (titleEl) titleEl.value = "";
        if (editor) editor.innerHTML = "";
        const wc = $("wordCount");
        if (wc) wc.textContent = pick4("0 kata", "0 words");

        if (typeof resetDraftFeel41 === "function") resetDraftFeel41(true);
        if (typeof renderDiaries === "function") await renderDiaries();
        if (typeof renderHomeStats41 === "function") renderHomeStats41();

        toast(savedOk
            ? pick4("Cerita berhasil disimpan ke server! ✨", "Story saved to server! ✨")
            : pick4("Cerita tersimpan.", "Story saved."));

        if (typeof commentOnStoryWithAi41 === "function") {
            commentOnStoryWithAi41(title, plain);
        }
    };

    // 2. Ubah Tab "Luapkan" di Ruang Curhat menjadi Ruang Ngobrol Panjang dengan Agen AI
    let ventAiHistory41 = new Array();

    function upgradeVentToAiChat41() {
        const ventPanel = document.querySelector('#vent .vent-panel41[data-vent-panel="vent"] .vent-panel-inner41');
        if (!ventPanel || $("ventAiChat41")) return;

        const oldInput = $("ventInput");
        const oldFoot = ventPanel.querySelector(".vent-foot41");
        const oldEmpathy = $("ventEmpathy41");
        if (oldInput) oldInput.classList.add("hidden");
        if (oldFoot) oldFoot.classList.add("hidden");
        if (oldEmpathy) oldEmpathy.classList.add("hidden");

        const desc = ventPanel.querySelector("p");
        if (desc) {
            desc.textContent = pick4(
                "Ceritakan apa pun panjang lebar di sini. Agen AI ElipS siap mendengarkan dan membalas dengan tenang.",
                "Share anything at length here. ElipS AI is ready to listen and reply gently."
            );
        }

        const chatBox = document.createElement("div");
        chatBox.id = "ventAiChat41";
        chatBox.className = "vent-ai-chat41";

        const firstMsg = document.createElement("div");
        firstMsg.className = "vent-ai-msg41 bot";
        firstMsg.textContent = pick4(
            "Halo, selamat datang di Ruang Curhat 🌙 Ceritakan apa saja yang sedang mengganjal atau kamu pikirkan hari ini. Nggak perlu buru-buru, aku di sini mendengarkanmu.",
            "Hi, welcome to Safe Space 🌙 Tell me whatever is weighing on you or on your mind today. No rush, I am here listening."
        );
        chatBox.appendChild(firstMsg);

        const bar = document.createElement("div");
        bar.className = "vent-ai-bar41";

        const textarea = document.createElement("textarea");
        textarea.id = "ventAiInput41";
        textarea.placeholder = pick4("Tulis curhatanmu di sini... (Enter untuk kirim, Shift+Enter baris baru)", "Write your thoughts here... (Enter to send)");

        const sendBtn = document.createElement("button");
        sendBtn.type = "button";
        sendBtn.className = "primary-button";
        sendBtn.textContent = pick4("Kirim ↗", "Send ↗");

        bar.append(textarea, sendBtn);

        const actions = document.createElement("div");
        actions.className = "vent-foot41";
        actions.style.marginTop = "12px";

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "primary-button";
        saveBtn.textContent = pick4("Simpan Obrolan ke Diari ↗", "Save Chat to Diary ↗");

        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "ghost-button";
        clearBtn.textContent = pick4("Mulai Sesi Baru", "New Session");

        const btnWrap = document.createElement("div");
        btnWrap.className = "vent-actions41";
        btnWrap.append(clearBtn, saveBtn);
        actions.appendChild(btnWrap);

        ventPanel.append(chatBox, bar, actions);

        async function sendVentAiMessage() {
            const text = (textarea.value || "").trim();
            if (!text) return;

            textarea.value = "";
            const userBubble = document.createElement("div");
            userBubble.className = "vent-ai-msg41 user";
            userBubble.textContent = text;
            chatBox.appendChild(userBubble);

            const botBubble = document.createElement("div");
            botBubble.className = "vent-ai-msg41 bot";
            botBubble.textContent = pick4("Sedang mendengarkan & mengetik...", "Listening & typing...");
            chatBox.appendChild(botBubble);
            chatBox.scrollTop = chatBox.scrollHeight;

            try {
                const res = await api41("/api/ai-chat", {
                    method: "POST",
                    body: { message: text, history: ventAiHistory41 }
                });
                const reply = (res.data && (res.data.reply || res.data.message)) || pick4("Aku di sini mendengarkanmu. Ceritakan lebih lanjut ya. 💜", "I am here listening. Tell me more. 💜");
                botBubble.textContent = reply;
                ventAiHistory41.push({ role: "user", content: text }, { role: "assistant", content: reply });
                if (ventAiHistory41.length > 16) ventAiHistory41 = ventAiHistory41.slice(-16);
            } catch (err) {
                botBubble.textContent = pick4("Koneksi terputus sebentar. Coba kirim lagi ya. 🌙", "Connection interrupted. Please try sending again. 🌙");
            }
            chatBox.scrollTop = chatBox.scrollHeight;
        }

        sendBtn.addEventListener("click", sendVentAiMessage);
        textarea.addEventListener("keydown", e => {
            if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendVentAiMessage();
            }
        });

        clearBtn.addEventListener("click", () => {
            ventAiHistory41 = new Array();
            chatBox.innerHTML = "";
            const resetMsg = document.createElement("div");
            resetMsg.className = "vent-ai-msg41 bot";
            resetMsg.textContent = pick4("Sesi baru dimulai. Ceritakan apa yang ada di pikiranmu sekarang. 🌿", "New session started. Share what is on your mind now. 🌿");
            chatBox.appendChild(resetMsg);
            toast(pick4("Obrolan dibersihkan.", "Chat cleared."));
        });

        saveBtn.addEventListener("click", async () => {
            if (!ventAiHistory41.length) {
                return toast(pick4("Belum ada obrolan untuk disimpan.", "No chat yet to save."));
            }
            const transcript = ventAiHistory41.map(m => (m.role === "user" ? "Aku: " : "ElipS AI: ") + m.content).join("\n\n");
const firstUser = ventAiHistory41.find(m => m.role === "user");
const title = "Curhat: " + (firstUser ? firstUser.content.slice(0, 42) : dateKey(new Date()));
try {
const res = await fetch("/api/entries", {
method: "POST",
headers: { "Content-Type": "application/json" },
credentials: "same-origin",
body: JSON.stringify({
kind: "diary",
entry_date: dateKey(new Date()),
title: title,
content: transcript
})
});
if (res.ok) {
toast(pick4("Obrolan curhat berhasil disimpan ke Diari! 💜", "Chat saved to your Diary! 💜"));
if (typeof renderDiaries === "function") renderDiaries();
} else {
toast(pick4("Gagal menyimpan obrolan. Pastikan sudah login.", "Failed to save chat."));
}
} catch (e) {
toast(pick4("Gagal terhubung ke server.", "Failed to connect to server."));
}
});
}
upgradeVentToAiChat41();
const prevNav = navigate;
navigate = function (page) {
prevNav(page);
if (page === "vent") upgradeVentToAiChat41();
};
})();
/* PILIHAN GAYA BUBBLE POP-UP DI RUANG CURHAT AI */
(function () {
    function injectBubblePicker41() {
        const chatBox = $("ventAiChat41");
        if (!chatBox || $("ventBubblePicker41")) return;

        const savedStyle = localStorage.getItem("elipsVentBubble41") || "glass";
        chatBox.classList.add("style-" + savedStyle);

        const picker = document.createElement("div");
        picker.id = "ventBubblePicker41";
        picker.className = "vent-bubble-picker41";

        const lbl = document.createElement("span");
        lbl.textContent = pick4("Gaya Pesan:", "Bubble Style:");
        picker.appendChild(lbl);

        const styles = [
            ["glass", pick4("✨ Glass Blur", "✨ Glass Blur")],
            ["neon", pick4("🌌 Neon Glow", "🌌 Neon Glow")],
            ["pill", pick4("☁️ Lembut", "☁️ Soft Pill")],
            ["minimal", pick4("◻️ Minimalis", "◻️ Minimal")]
        ];

        styles.forEach(([key, title]) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "vb-opt41" + (savedStyle === key ? " active" : "");
            btn.textContent = title;
            btn.addEventListener("click", () => {
                styles.forEach(([k]) => chatBox.classList.remove("style-" + k));
                chatBox.classList.add("style-" + key);
                picker.querySelectorAll(".vb-opt41").forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                try { localStorage.setItem("elipsVentBubble41", key); } catch (e) {}
            });
            picker.appendChild(btn);
        });

        chatBox.parentNode.insertBefore(picker, chatBox);
    }

    setInterval(injectBubblePicker41, 800);
})();
/* PERBAIKAN FINAL SIMPAN CERITA DIARI (LANGSUNG KE SERVER & ANTI-MACET) */
window.saveDiary = async function () {
    if (typeof stopDiaryMic41 === "function") {
        try { stopDiaryMic41(true); } catch (e) {}
    }

    const titleEl = document.getElementById("diaryTitle");
    const editor = document.getElementById("diaryContent");
    const title = titleEl ? titleEl.value.trim() : "";
    const plain = editor ? (editor.innerText || editor.textContent || editor.value || "").trim() : "";

    if (!title || !plain) {
        return toast(pick4("Isi judul dan ceritamu terlebih dahulu.", "Fill in the title and your story first."));
    }

    const date = dateKey(new Date());
    const saveBtn = document.querySelector("#diaryPaper .paper-footer button:last-child");
    if (saveBtn) saveBtn.disabled = true;

    try {
        const res = await fetch("/api/entries", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({
                kind: "diary",
                entry_date: date,
                title: title,
                content: plain
            })
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
            if (saveBtn) saveBtn.disabled = false;
            if (res.status === 401) {
                return toast(pick4("Sesi login habis. Klik Keluar di kiri bawah lalu Masuk lagi ya!", "Session expired. Please Log out and Log in again!"));
            }
            return toast(data.message || pick4("Gagal menyimpan cerita ke server.", "Failed to save story."));
        }

        // Berhasil tersimpan di server Turso!
        if (titleEl) titleEl.value = "";
        if (editor) editor.innerHTML = "";
        const wc = document.getElementById("wordCount");
        if (wc) wc.textContent = pick4("0 kata", "0 words");

        // Sinkronkan juga ke data lokal & buka kunci riwayat agar langsung terlihat
        const diaries = getData("diaries") || new Array();
        diaries.unshift({
            id: data.id || Date.now(),
            title: title,
            content: plain,
            date: date,
            createdAt: new Date().toISOString()
        });
        setData("diaries", diaries);

        if (typeof diaryUnlocked !== "undefined") diaryUnlocked = true;
        if (typeof renderDiaries === "function") await renderDiaries();
        if (typeof renderHomeStats41 === "function") renderHomeStats41();
        if (typeof commentOnStoryWithAi41 === "function") commentOnStoryWithAi41(title, plain);

        toast(pick4("Cerita berhasil disimpan ke server! ✨", "Story saved to server! ✨"));
    } catch (err) {
        toast(pick4("Gagal terhubung ke server: ", "Server error: ") + err.message);
    } finally {
        if (saveBtn) saveBtn.disabled = false;
    }
};