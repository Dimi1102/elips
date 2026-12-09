
const $ = id => document.getElementById(id);

let currentUser = localStorage.getItem("elipsSession") || "";
let lang = localStorage.getItem("elipsLang") || "id";
let selectedMood = null;

const LOCALES = { id: "id-ID", en: "en-US", es: "es-ES", ja: "ja-JP" };

function locale() {
    return LOCALES[lang] || "en-US";
}

function pick4(id, en, es, ja) {
    const value = { id: id, en: en, es: es || en, ja: ja || en }[lang];
    return value || en;
}

let calendarDate = new Date();
let selectedCalendarDate = dateKey(new Date());

function dateKey(date) {
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function storageKey(type) {
    return `elips_${currentUser}_${type}`;
}

function getData(type) {
    try {
        return JSON.parse(localStorage.getItem(storageKey(type))) || [];
    } catch {
        return [];
    }
}

function setData(type, data) {
    localStorage.setItem(storageKey(type), JSON.stringify(data));
}

function toast(message) {
    const el = $("toast");
    if (!el) return;

    el.textContent = message;
    el.classList.add("show");

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
}

function getAccount() {
    return JSON.parse(localStorage.getItem("elipsAccount_" + currentUser));
}

async function hashPassword(password) {
    if (window.crypto && crypto.subtle) {
        const data = new TextEncoder().encode(password);
        const hash = await crypto.subtle.digest("SHA-256", data);
        return Array.from(new Uint8Array(hash))
            .map(b => b.toString(16).padStart(2,"0"))
            .join("");
    }

    let hash = 2166136261;

    for (let i = 0; i < password.length; i++) {
        hash ^= password.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }

    return "fnv1a_" + (hash >>> 0).toString(16);
}

// AUTH

function showRegister() {
    $("loginFields").classList.add("hidden");
    $("registerFields").classList.remove("hidden");
    $("authMessage").textContent = "";
}

function showLogin() {
    $("registerFields").classList.add("hidden");
    $("loginFields").classList.remove("hidden");
    $("authMessage").textContent = "";
}

async function register() {
    const name = $("registerName").value.trim();
    const password = $("registerPassword").value;
    const confirm = $("confirmPassword").value;

    if (!name || !password || !confirm) {
        return authError(lang === "id" ? "Lengkapi semua data." : "Please fill in all fields.");
    }

    if (password.length < 6) {
        return authError(lang === "id" ? "Password minimal 6 karakter." : "Password must be at least 6 characters.");
    }

    if (password !== confirm) {
        return authError(lang === "id" ? "Konfirmasi password tidak cocok." : "Password confirmation doesn't match.");
    }

    const username = name.toLowerCase();
    const key = "elipsAccount_" + username;

    if (localStorage.getItem(key)) {
        return authError(lang === "id" ? "Nama tersebut sudah digunakan." : "That name is already taken.");
    }

    const passwordHash = await hashPassword(password);

    localStorage.setItem(key, JSON.stringify({
        name,
        passwordHash,
        birthday: "",
        createdAt: new Date().toISOString()
    }));

    $("loginName").value = username;
    $("loginPassword").value = "";
    showLogin();
    authError(lang === "id" ? "Akun berhasil dibuat. Silakan masuk." : "Account created. Please sign in.", true);
}

async function login() {
    const username = $("loginName").value.trim().toLowerCase();
    const password = $("loginPassword").value;

    if (!username || !password) {
        return authError(lang === "id" ? "Masukkan nama dan password." : "Enter your name and password.");
    }

    const account = localStorage.getItem("elipsAccount_" + username);

    if (!account) {
        return authError(lang === "id" ? "Akun tidak ditemukan." : "Account not found.");
    }

    const data = JSON.parse(account);
    const passwordHash = await hashPassword(password);

    if (passwordHash !== data.passwordHash) {
        return authError(lang === "id" ? "Password salah." : "Incorrect password.");
    }

    currentUser = username;
    localStorage.setItem("elipsSession", username);
    enterApp();
}

function authError(message, success = false) {
    $("authMessage").textContent = message;
    $("authMessage").style.color = success ? "#548b70" : "#b74e66";
}

function logout() {
    localStorage.removeItem("elipsSession");
    currentUser = "";
    location.reload();
}

// INTRO

function enterApp() {
    $("authScreen").classList.add("hidden");
    $("introScreen").classList.remove("hidden");

    const clock = $("introClock");

    function updateClock() {
        const now = new Date();
        clock.textContent = now.toLocaleTimeString(locale(), {
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    updateClock();

    const interval = setInterval(updateClock, 1000);

    setTimeout(() => {
        clearInterval(interval);
        $("introScreen").classList.add("hidden");
        $("app").classList.remove("hidden");
        initializeApp();
    }, 2000);
}

// NAVIGATION

function navigate(page) {
    document.querySelectorAll(".page").forEach(p => {
        p.classList.remove("active-page");
    });

    document.querySelectorAll(".nav-item").forEach(b => {
        b.classList.toggle("active", b.dataset.page === page);
    });

    $(page).classList.add("active-page");

    if (page === "diary") renderDiaries();
    if (page === "journal") renderTasks();
    if (page === "calendar") renderCalendar();
    if (page === "mood") renderMoods();
    if (page === "recap") renderRecap();
    if (page === "profile") loadProfile();
}

document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => navigate(button.dataset.page));
});

// INITIALIZATION

function initializeApp() {
    const account = getAccount();

    if (!account) {
        logout();
        return;
    }

    $("welcomeName").textContent = account.name;
    $("sidebarName").textContent = account.name;
    $("sidebarAvatar").textContent = account.name.charAt(0).toUpperCase();

    updateDates();
    renderTasks();
    renderDiaries();
    renderCalendar();
    renderMoods();
    renderRecap();
    loadProfile();
    loadTheme();
    dailyQuote();

    initCompanion();

    setTimeout(() => {
        const name = account.name.split(" ")[0];
        companionSay(pick4(
            `Halo, ${name}! Aku temanmu di ElipS.`,
            `Hi, ${name}! I'm your companion in ElipS.`,
            `¡Hola, ${name}! Soy tu compañero en ElipS.`,
            `こんにちは、${name}！ElipSの相棒だよ。`
        ));
    }, 1200);
}

function updateDates() {
    const now = new Date();

    const formatted = now.toLocaleDateString(locale(), {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });

    $("todayDate").textContent = formatted;
    $("diaryDate").textContent = formatted;
    $("journalDate").textContent = formatted;
}

// QUOTES

function dailyQuote() {
    const quotes = lang === "id" ? [
        "Kamu tidak harus menyelesaikan semuanya hari ini.",
        "Kemajuan kecil tetap kemajuan.",
        "Beri dirimu izin untuk beristirahat.",
        "Perasaanmu layak didengar.",
        "Tidak apa-apa melakukannya perlahan.",
        "Setiap hari baru adalah awal lagi.",
        "Kamu boleh tumbuh dengan caramu sendiri."
    ] : [
        "You don't have to figure everything out today.",
        "Small progress is still progress.",
        "Give yourself permission to rest.",
        "Your feelings deserve to be heard.",
        "It's okay to take things slowly.",
        "Every new day is another beginning.",
        "You are allowed to grow at your own pace."
    ];

    const index = Math.floor(Date.now() / 86400000) % quotes.length;
    $("dailyQuote").textContent = quotes[index];
}

// DIARY

$("diaryContent").addEventListener("input", () => {
    const words = $("diaryContent").value.trim()
        .split(/\s+/).filter(Boolean).length;

    $("wordCount").textContent = words + (lang === "id" ? " kata" : " words");
});

async function saveDiary() {
    const title = $("diaryTitle").value.trim();
    const content = $("diaryContent").value.trim();

    if (!title || !content) {
        return toast(lang === "id" ? "Isi judul dan ceritamu terlebih dahulu." : "Fill in the title and your story first.");
    }

    const date = dateKey(new Date());
    if (!validDate(date)) {
        return toast(lang === "id" ? "Tanggal tidak valid." : "Invalid date.");
    }

    const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
            kind: 'diary',
            entry_date: date,
            title,
            content
        })
    });

    const result = await res.json();

    if (!res.ok) {
        return toast(result.message || (lang === "id" ? "Gagal menyimpan cerita." : "Failed to save story."));
    }

    $("diaryTitle").value = "";
    $("diaryContent").value = "";
    $("wordCount").textContent = lang === "id" ? "0 kata" : "0 words";

    // Refresh diaries list from server
    await renderDiaries();
    toast(lang === "id" ? "Cerita berhasil disimpan." : "Story saved.");
    companionSay(lang === "id" ? "Cerita tersimpan. Makasih sudah jujur sama perasaanmu. 💜" : "Story saved. Thank you for being honest. 💜");
}

async function renderDiaries() {
    const res = await fetch('/api/entries', { credentials: 'include' });
    if (!res.ok) {
        $("diaryHistory").innerHTML = `<p>${lang === "id" ? "Gagal memuat cerita." : "Failed to load stories."}</p>`;
        return;
    }
    const diaries = await res.json();

    $("diaryHistory").innerHTML = diaries.map(item => {
        const content = String(item.content || "");

        return `
        <article class="history-item">
            <h3>${escapeHTML(item.title || (lang === "id" ? "Tanpa judul" : "Untitled"))}</h3>
            <small>${formatDate(item.entry_date || item.created_at)}</small>
            <p>${escapeHTML(content.slice(0,150))}${content.length > 150 ? "..." : ""}</p>
        </article>
    `;
    }).join("") || `<p>${lang === "id" ? "Belum ada cerita. Mulai menulis hari ini." : "No stories yet. Start writing today."}</p>`;
}

// TASKS / REMINDERS

function addTask() {
    const name = $("taskName").value.trim();
    const time = $("taskTime").value;
    const priority = $("taskPriority").value;

    if (!name) return toast(lang === "id" ? "Masukkan aktivitas terlebih dahulu." : "Enter an activity first.");

    const tasks = getData("tasks");

    tasks.push({
        id: Date.now(),
        name,
        time,
        priority,
        done: false,
        date: dateKey(new Date())
    });

    setData("tasks", tasks);

    $("taskName").value = "";
    $("taskTime").value = "";

    renderTasks();
    companionSay(lang === "id" ? "Satu rencana ditambahkan. Pelan-pelan saja, yang penting jalan." : "One plan added. Take it slow, what matters is progress.");
}

function toggleTask(id) {
    const tasks = getData("tasks");
    const task = tasks.find(t => t.id === id);

    if (task) task.done = !task.done;

    setData("tasks", tasks);
    renderTasks();
}

function deleteTask(id) {
    setData("tasks", getData("tasks").filter(t => t.id !== id));
    renderTasks();
}

function renderTasks() {
    const today = dateKey(new Date());

    const tasks = getData("tasks")
        .filter(t => t.date === today)
        .sort((a,b) => (a.time || "").localeCompare(b.time || ""));

    $("taskList").innerHTML = tasks.map(t => `
        <div class="task-item ${t.done ? "done" : ""}">
            <input type="checkbox" ${t.done ? "checked" : ""}
                onchange="toggleTask(${t.id})" style="width:auto;margin:0">
            <span>${escapeHTML(t.name)}<br><small>${escapeHTML(lang === "id" ? (t.priority === "Important" ? "Penting" : "Normal") : t.priority)}</small></span>
            <small>${escapeHTML(t.time || (lang === "id" ? "Tanpa waktu" : "No time"))}</small>
            <button onclick="deleteTask(${t.id})">×</button>
        </div>
    `).join("") || `<p>${lang === "id" ? "Belum ada jadwal untuk hari ini." : "No schedule for today."}</p>`;
}

// CALENDAR

function changeMonth(amount) {
    calendarDate.setMonth(calendarDate.getMonth() + amount);
    renderCalendar();
}

function renderCalendar() {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    $("calendarMonth").textContent =
        calendarDate.toLocaleDateString(locale(), {
            month: "long",
            year: "numeric"
        });

    const firstDay = new Date(year, month, 1).getDay();
    const days = new Date(year, month + 1, 0).getDate();

    const diaries = getData("diaries");
    let html = (lang === "id" ? ["Min","Sen","Sel","Rab","Kam","Jum","Sab"] : ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"])
        .map(d => `<div class="calendar-cell day-name">${d}</div>`)
        .join("");

    for (let i = 0; i < firstDay; i++) {
        html += `<div></div>`;
    }

    for (let day = 1; day <= days; day++) {
        const key = dateKey(new Date(year, month, day));
        const hasEntry = diaries.some(d => d.date === key);

        html += `
            <button class="calendar-cell ${key === selectedCalendarDate ? "selected" : ""} ${hasEntry ? "has-entry" : ""}"
                onclick="selectCalendarDate('${key}')">${day}</button>
        `;
    }

    $("calendarGrid").innerHTML = html;
}

function selectCalendarDate(key) {
    selectedCalendarDate = key;
    renderCalendar();

    const diaries = getData("diaries").filter(d => d.date === key);

    $("calendarDetail").innerHTML = `
        <h2>${formatDate(key)}</h2>
        ${diaries.map(d => `
            <div class="history-item">
                <h3>${escapeHTML(d.title || "Untitled")}</h3>
                <p>${escapeHTML(d.content || "")}</p>
            </div>
        `).join("") || "<p>Belum ada cerita di tanggal ini.</p>"}
    `;
}

// MOOD TRACKER

function selectMood(name, emoji, button) {
    selectedMood = { name, emoji };

    document.querySelectorAll(".mood-options button").forEach(b => {
        b.classList.remove("selected");
    });

    if (button) button.classList.add("selected");
}

function saveMood() {
    if (!selectedMood) return toast(lang === "id" ? "Pilih mood terlebih dahulu." : "Pick a mood first.");

    const moods = getData("moods");
    const today = dateKey(new Date());

    const record = {
        ...selectedMood,
        note: $("moodNote").value.trim(),
        date: today
    };

    const index = moods.findIndex(m => m.date === today);

    if (index >= 0) moods[index] = record;
    else moods.unshift(record);

    setData("moods", moods);

    $("moodNote").value = "";
    selectedMood = null;

    document.querySelectorAll(".mood-options button").forEach(b => {
        b.classList.remove("selected");
    });

    renderMoods();
    toast(lang === "id" ? "Mood berhasil disimpan." : "Mood saved.");
    companionSay(lang === "id" ? "Mood hari ini sudah dicatat. Aku temani, ya." : "Today's mood is recorded. I'm with you.");
}

function renderMoods() {
    const moods = getData("moods");

    $("moodHistory").innerHTML = moods.map(m => `
        <div class="history-item">
            <h3>${m.emoji} ${escapeHTML(moodLabel(m.name))}</h3>
            <small>${formatDate(m.date)}</small>
            <p>${escapeHTML(m.note || (lang === "id" ? "Tidak ada catatan." : "No note."))}</p>
        </div>
    `).join("") || `<p>${lang === "id" ? "Belum ada catatan mood." : "No mood records yet."}</p>`;
}

// WEEKLY RECAP

function renderRecap() {
    const weekAgo = Date.now() - 7 * 86400000;
    const weekAgoKey = dateKey(new Date(weekAgo));

    const diaries = getData("diaries").filter(d =>
        new Date(d.createdAt).getTime() >= weekAgo
    );

    const tasks = getData("tasks").filter(t =>
        t.done && t.date >= weekAgoKey
    );

    const words = diaries.reduce((sum,d) =>
        sum + d.content.trim().split(/\s+/).filter(Boolean).length, 0
    );

    $("recapEntries").textContent = diaries.length;
    $("recapWords").textContent = words;
    $("recapTasks").textContent = tasks.length;

    $("recapContent").innerHTML = diaries.map(d => `
        <div class="history-item">
            <h3>${escapeHTML(d.title)}</h3>
            <p>${escapeHTML(d.content.slice(0,180))}</p>
        </div>
    `).join("") || `<p>${lang === "id" ? "Mulai menulis untuk membuat refleksi mingguanmu." : "Start writing to build your weekly reflection."}</p>`;
}

// PROFILE

function loadProfile() {
    const account = getAccount();
    if (!account) return;

    $("profileDisplayName").textContent = account.name;
    $("profileName").value = account.name;
    $("profileBirthday").value = account.birthday || "";

    renderAvatar();
    renderProfileCover();
}

function renderAvatar() {
    const account = getAccount();
    const src = account && account.avatar ? `url("${account.avatar}")` : "";
    const initial = (account && account.name ? account.name : currentUser || "E").charAt(0).toUpperCase();

    ["profileAvatar", "sidebarAvatar"].forEach(id => {
        const el = $(id);
        if (!el) return;
        el.style.backgroundImage = src;
        el.classList.toggle("has-image", Boolean(src));
        el.textContent = src ? "" : initial;
    });

    const removeBtn = $("avatarRemove");
    if (removeBtn) removeBtn.classList.toggle("hidden", !src);
}

function uploadAvatar(input) {
    const file = input.files && input.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
        input.value = "";
        return toast(pick4(
            "Pilih file gambar ya.",
            "Please choose an image file.",
            "Elige un archivo de imagen, por favor.",
            "画像ファイルを選んでね。"
        ));
    }

    const reader = new FileReader();

    reader.onload = () => {
        const image = new Image();

        image.onload = () => {
            const size = Math.min(image.width, image.height);
            const sx = (image.width - size) / 2;
            const sy = (image.height - size) / 2;

            const canvas = document.createElement("canvas");
            canvas.width = 320;
            canvas.height = 320;
            canvas.getContext("2d").drawImage(image, sx, sy, size, size, 0, 0, 320, 320);

            const account = getAccount();
            if (!account) return;

            try {
                account.avatar = canvas.toDataURL("image/jpeg", 0.85);
                localStorage.setItem("elipsAccount_" + currentUser, JSON.stringify(account));
            } catch {
                input.value = "";
                return toast(pick4(
                    "Foto terlalu besar untuk disimpan.",
                    "The photo is too large to save.",
                    "La foto es demasiado grande para guardarla.",
                    "画像が大きすぎて保存できません。"
                ));
            }

            input.value = "";
            loadProfile();
            toast(pick4("Foto profil diperbarui.", "Profile photo updated.", "Foto de perfil actualizada.", "プロフィール写真を更新したよ。"));
            companionSay(pick4(
                "Foto profil barunya bagus! Kamu makin terlihat seperti dirimu. ✨",
                "Love the new profile photo! It feels so you. ✨",
                "¡Me encanta tu nueva foto! Se parece mucho a ti. ✨",
                "新しい写真、いいね！すごく君らしいよ。✨"
            ));
        };

        image.onerror = () => {
            input.value = "";
            toast(pick4("Gagal membaca gambar.", "Failed to read the image.", "No se pudo leer la imagen.", "画像を読み込めませんでした。"));
        };

        image.src = reader.result;
    };

    reader.readAsDataURL(file);
}

function removeAvatar() {
    const account = getAccount();
    if (!account || !account.avatar) return;

    delete account.avatar;
    localStorage.setItem("elipsAccount_" + currentUser, JSON.stringify(account));

    loadProfile();
    toast(pick4("Foto profil dihapus.", "Profile photo removed.", "Foto de perfil eliminada.", "プロフィール写真を削除したよ。"));
}

function renderProfileCover() {
    const cover = $("profileCover");
    if (!cover) return;

    const account = getAccount();
    const hasCover = Boolean(account && account.cover);

    cover.classList.toggle("has-image", hasCover);
    cover.style.backgroundImage = hasCover ? `url("${account.cover}")` : "";

    const removeBtn = $("coverRemove");
    if (removeBtn) removeBtn.classList.toggle("hidden", !hasCover);
}

function uploadCover(input) {
    const file = input.files && input.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
        input.value = "";
        return toast(lang === "id" ? "Pilih file gambar ya." : "Please choose an image file.");
    }

    const reader = new FileReader();

    reader.onload = () => {
        const image = new Image();

        image.onload = () => {
            const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(image.width * scale));
            canvas.height = Math.max(1, Math.round(image.height * scale));

            canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);

            const account = getAccount();
            account.cover = canvas.toDataURL("image/jpeg", 0.82);

            try {
                localStorage.setItem("elipsAccount_" + currentUser, JSON.stringify(account));
            } catch {
                input.value = "";
                return toast(lang === "id" ? "Foto terlalu besar untuk disimpan." : "The photo is too large to save.");
            }

            input.value = "";
            loadProfile();
            toast(lang === "id" ? "Background profil diperbarui." : "Profile background updated.");
            companionSay(lang === "id" ? "Background barunya keren! Profilmu makin personal. ✨" : "Love the new background! Your profile feels more personal. ✨");
        };

        image.onerror = () => {
            input.value = "";
            toast(lang === "id" ? "Gagal membaca gambar." : "Failed to read the image.");
        };

        image.src = reader.result;
    };

    reader.readAsDataURL(file);
}

function removeCover() {
    const account = getAccount();
    if (!account || !account.cover) return;

    delete account.cover;
    localStorage.setItem("elipsAccount_" + currentUser, JSON.stringify(account));

    loadProfile();
    toast(lang === "id" ? "Background profil dihapus." : "Profile background removed.");
}

function saveProfile() {
    const account = getAccount();
    const name = $("profileName").value.trim();

    if (!name) return toast(lang === "id" ? "Nama tidak boleh kosong." : "Name can't be empty.");

    account.name = name;
    account.birthday = $("profileBirthday").value;

    localStorage.setItem("elipsAccount_" + currentUser,
        JSON.stringify(account));

    $("welcomeName").textContent = name;
    $("sidebarName").textContent = name;
    $("sidebarAvatar").textContent = name.charAt(0).toUpperCase();

    loadProfile();
    toast(lang === "id" ? "Profil berhasil diperbarui." : "Profile updated.");
    companionSay(lang === "id" ? "Profilmu makin mencerminkan kamu. ✨" : "Your profile reflects you more and more. ✨");
}

// PASSWORD

async function changePassword() {
    const password = $("newPassword").value;
    const confirm = $("confirmNewPassword").value;

    if (password.length < 6) {
        return toast(lang === "id" ? "Password minimal 6 karakter." : "Password must be at least 6 characters.");
    }

    if (password !== confirm) {
        return toast(lang === "id" ? "Konfirmasi password tidak cocok." : "Password confirmation doesn't match.");
    }

    const account = getAccount();
    account.passwordHash = await hashPassword(password);

    localStorage.setItem("elipsAccount_" + currentUser,
        JSON.stringify(account));

    $("newPassword").value = "";
    $("confirmNewPassword").value = "";

    toast(lang === "id" ? "Password berhasil diperbarui." : "Password updated.");
}

// THEMES

const THEMES = [
    "light", "dark", "lavender", "cream",
    "ocean", "forest", "sunset", "rose", "midnight",
    "noir", "plum", "nebula", "oceanic", "ember", "forest-night"
];

function changeTheme(theme) {
    const value = THEMES.includes(theme) ? theme : "light";

    THEMES.forEach(name => document.body.classList.remove("theme-" + name));

    if (value !== "light") {
        document.body.classList.add("theme-" + value);
    }

    localStorage.setItem("elipsTheme", value);

    const select = $("themeSelect");
    if (select) select.value = value;
}

function loadTheme() {
    const stored = localStorage.getItem("elipsTheme") || "light";
    const theme = THEMES.includes(stored) ? stored : "light";
    const select = $("themeSelect");
    if (select) select.value = theme;
    changeTheme(theme);
}

// COMPANION

const COMPANIONS = {
    elips: { label: "Elpy", main: "#c4b5fd", deep: "#7c5cff", glow: "#a78bfa" },
    mint: { label: "Momo", main: "#a7f3d0", deep: "#10b981", glow: "#34d399" },
    peach: { label: "Peachy", main: "#fed7aa", deep: "#f97316", glow: "#fdba74" },
    sky: { label: "Sora", main: "#bae6fd", deep: "#0284c7", glow: "#38bdf8" },
    rose: { label: "Lulu", main: "#fecdd3", deep: "#e11d48", glow: "#fb7185" },
    gold: { label: "Nova", main: "#fef08a", deep: "#ca8a04", glow: "#facc15" }
};

const LEGACY_COMPANIONS = {
    robot: "elips",
    cat: "mint",
    bunny: "rose",
    fox: "peach",
    panda: "sky"
};

const companionLines = [
    "Halo! Aku di sini menemani harimu. 🌙",
    "Jangan lupa tarik napas sebentar, ya.",
    "Kamu sudah melakukan yang terbaik hari ini.",
    "Mau cerita? Diary-nya menunggu, lho.",
    "Minum air putih dulu, yuk. 💧",
    "Perasaanmu valid, apa pun itu.",
    "Kalau capek, istirahat itu boleh.",
    "Aku suka caramu terus mencoba. ✨"
];

const IDLE_LINES = {
    id: companionLines,
    en: [
        "Hi! I'm here to keep you company today. 🌙",
        "Don't forget to take a little breath.",
        "You've done your best today.",
        "Want to talk? Your diary is waiting.",
        "Let's grab some water first. 💧",
        "Your feelings are valid, whatever they are.",
        "If you're tired, resting is okay.",
        "I love how you keep trying. ✨"
    ],
    es: [
        "¡Hola! Estoy aquí para acompañarte hoy. 🌙",
        "No olvides respirar un momento.",
        "Hoy has dado lo mejor de ti.",
        "¿Quieres hablar? Tu diario te espera.",
        "Primero tomemos un poco de agua. 💧",
        "Tus sentimientos son válidos, sean cuales sean.",
        "Si estás cansado, descansar está bien.",
        "Me gusta cómo sigues intentándolo. ✨"
    ],
    ja: [
        "こんにちは！今日もそばにいるよ。🌙",
        "少し深呼吸するのを忘れないでね。",
        "今日もよく頑張ったね。",
        "話したい？日記が待ってるよ。",
        "まずお水を飲もう。💧",
        "どんな気持ちも大切だよ。",
        "疲れたら休んでいいんだよ。",
        "頑張り続ける君が好きだよ。✨"
    ]
};

function idleLines() {
    return IDLE_LINES[lang] || IDLE_LINES.en;
}

function companionState() {
    try {
        return JSON.parse(localStorage.getItem("elipsCompanion_" + currentUser)) || {};
    } catch {
        return {};
    }
}

function storeCompanion(state) {
    localStorage.setItem("elipsCompanion_" + currentUser, JSON.stringify(state));
}

function setCompanionPosition(x, y) {
    const el = $("companion");
    if (!el) return;

    const maxX = window.innerWidth - el.offsetWidth - 6;
    const maxY = window.innerHeight - el.offsetHeight - 6;

    if (maxX > 0 && maxY > 0) {
        x = Math.max(6, Math.min(maxX, x));
        y = Math.max(6, Math.min(maxY, y));
    }

    el.style.left = x + "px";
    el.style.top = y + "px";
    el.style.right = "auto";
    el.style.bottom = "auto";
    el.dataset.left = x + el.offsetWidth / 2 < window.innerWidth / 2 ? "1" : "";
}

function applyCompanion() {
    const el = $("companion");
    if (!el) return;

    const state = companionState();
    let type = state.type || "elips";

    if (LEGACY_COMPANIONS[type]) type = LEGACY_COMPANIONS[type];
    if (!COMPANIONS[type] && type !== "off") type = "elips";

    const select = $("companionSelect");
    if (select) select.value = type;

    if (type === "off") {
        el.classList.add("hidden");
        return;
    }

    el.classList.remove("hidden");

    const look = COMPANIONS[type] || COMPANIONS.elips;
    el.dataset.type = type;
    el.style.setProperty("--cb-main", look.main);
    el.style.setProperty("--cb-deep", look.deep);
    el.style.setProperty("--cb-glow", look.glow);

    if (typeof state.x === "number" && typeof state.y === "number") {
        setCompanionPosition(state.x, state.y);
    }
}

function companionSay(message, duration = 4200) {
    const el = $("companion");
    const bubble = $("companionBubble");
    if (!el || !bubble || el.classList.contains("hidden")) return;

    el.dataset.below = el.getBoundingClientRect().top < 130 ? "1" : "";

    bubble.textContent = message;
    bubble.classList.add("show");

    el.classList.remove("waving");
    void el.offsetWidth;
    el.classList.add("waving");

    clearTimeout(companionSay.timer);
    companionSay.timer = setTimeout(() => {
        bubble.classList.remove("show");
    }, duration);
}

function changeCompanion(type) {
    const state = companionState();
    state.type = LEGACY_COMPANIONS[type] || type;
    storeCompanion(state);
    applyCompanion();

    if (type !== "off") {
        const label = (COMPANIONS[type] || COMPANIONS.elips).label;
        companionSay(pick4(
            `Halo! Aku ${label}, teman barumu. Mau ke mana kita hari ini?`,
            `Hi! I'm ${label}, your new friend. Where are we going today?`,
            `¡Hola! Soy ${label}, tu nuevo amigo. ¿Adónde vamos hoy?`,
            `こんにちは！${label}だよ、新しい友だち。今日はどこへ行く？`
        ));
        setCompanionMood("happy");
    }
}

function initCompanion() {
    const el = $("companion");
    if (!el) return;

    applyCompanion();

    let drag = null;

    el.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;

        const rect = el.getBoundingClientRect();

        drag = {
            startX: event.clientX,
            startY: event.clientY,
            originX: rect.left,
            originY: rect.top,
            moved: false
        };

        el.classList.add("dragging");
        try { el.setPointerCapture(event.pointerId); } catch {}
        event.preventDefault();
    });

    el.addEventListener("pointermove", event => {
        if (!drag) return;

        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;

        if (!drag.moved && Math.abs(dx) < 5 && Math.abs(dy) < 5) return;

        drag.moved = true;
        setCompanionPosition(drag.originX + dx, drag.originY + dy);
    });

    function endDrag(event) {
        if (!drag) return;

        const moved = drag.moved;
        drag = null;

        el.classList.remove("dragging");
        try { el.releasePointerCapture(event.pointerId); } catch {}

        if (moved) {
            const rect = el.getBoundingClientRect();
            const state = companionState();
            state.x = Math.round(rect.left);
            state.y = Math.round(rect.top);
            storeCompanion(state);
        } else {
            const line = companionLines[Math.floor(Math.random() * companionLines.length)];
            companionSay(line);
        }
    }

    el.addEventListener("pointerup", endDrag);
    el.addEventListener("pointercancel", endDrag);

    window.addEventListener("resize", () => {
        const state = companionState();
        if (typeof state.x === "number" && typeof state.y === "number") {
            setCompanionPosition(state.x, state.y);
        }
    });

    setInterval(() => {
        const bubble = $("companionBubble");
        if (el.classList.contains("hidden")) return;
        if (bubble && bubble.classList.contains("show")) return;

        const lines = idleLines();
        companionSay(lines[Math.floor(Math.random() * lines.length)], 3600);
    }, 50000);
}

// UTILITIES

function formatDate(value) {
    if (!value) return lang === "id" ? "Tanpa tanggal" : "No date";

    const raw = String(value).trim();
    let date;

    if (/^\d+$/.test(raw)) {
        date = new Date(Number(raw));
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        date = new Date(raw + "T00:00:00");
    } else {
        date = new Date(raw);
    }

    if (Number.isNaN(date.getTime())) return lang === "id" ? "Tanpa tanggal" : "No date";

    return date.toLocaleDateString(locale(), {
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

// WORD COUNT

// WEEKLY RECAP + SUMMARY

function accountStart() {
    const account = getAccount();
    if (account && account.createdAt) {
        const created = new Date(account.createdAt);
        if (!Number.isNaN(created.getTime())) return created;
    }

    const diaries = getData("diaries");
    for (let i = diaries.length - 1; i >= 0; i--) {
        const date = new Date(diaries[i].createdAt || diaries[i].date);
        if (!Number.isNaN(date.getTime())) return date;
    }

    return new Date();
}

function weekInfo() {
    const start = accountStart();
    const now = new Date();
    const weekNo = Math.max(1, Math.floor((now - start) / 604800000) + 1);
    const monthNo = Math.max(1, (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth()) + 1);
    return { weekNo, monthNo };
}

const HAPPY_WORDS = [
    "senang", "bahagia", "syukur", "bangga", "lega", "ceria", "semangat",
    "berhasil", "cinta", "tertawa", "happy", "grateful", "proud", "excited",
    "joy", "love", "great", "good"
];

const SAD_WORDS = [
    "sedih", "capek", "lelah", "marah", "kecewa", "takut", "cemas", "stress",
    "nangis", "sakit", "kesepian", "hancur", "sendiri", "sad", "tired", "angry",
    "anxious", "cry", "alone", "hurt", "lonely"
];

function analyzeSentiment(text) {
    const value = String(text || "").toLowerCase();
    let happy = 0;
    let sad = 0;

    HAPPY_WORDS.forEach(word => {
        if (value.includes(word)) happy++;
    });
    SAD_WORDS.forEach(word => {
        if (value.includes(word)) sad++;
    });

    if (sad > happy) return "sad";
    if (happy > sad) return "happy";
    return "calm";
}

function moodLabel(name) {
    const raw = String(name || "");
    const id = { happy: "Senang", calm: "Tenang", okay: "Biasa", sad: "Sedih", tired: "Lelah" };
    const en = { happy: "Happy", calm: "Calm", okay: "Okay", sad: "Sad", tired: "Tired" };
    return (lang === "id" ? id : en)[raw.toLowerCase()] || raw;
}

function buildWeekSummary() {
    const weekAgo = Date.now() - 7 * 86400000;
    const weekAgoKey = dateKey(new Date(weekAgo));

    const diaries = getData("diaries").filter(item => {
        const time = new Date(item.createdAt || item.date).getTime();
        return !Number.isNaN(time) && time >= weekAgo;
    });
    const tasks = getData("tasks").filter(item => item.done && item.date >= weekAgoKey);
    const moods = getData("moods").filter(item => item.date >= weekAgoKey);

    const words = diaries.reduce((total, item) => {
        return total + String(item.content || "").trim().split(/\s+/).filter(Boolean).length;
    }, 0);

    const counts = {};
    moods.forEach(item => {
        if (item.name) counts[item.name] = (counts[item.name] || 0) + 1;
    });

    let topMood = "";
    Object.keys(counts).sort((a, b) => counts[b] - counts[a]).forEach(name => {
        if (!topMood) topMood = name;
    });

    const sentimentText = diaries.map(item => (item.title || "") + " " + (item.content || "")).join(" ");
    const sentiment = diaries.length
        ? analyzeSentiment(sentimentText)
        : analyzeSentiment(moods[0] ? moods[0].name : "");
    const info = weekInfo();

    let summary;
    if (!diaries.length) {
        summary = lang === "id"
            ? "Belum ada cerita minggu ini. Yuk mulai satu hari ini, pelan-pelan saja."
            : "No stories this week yet. Let's start one today, gently.";
    } else if (lang === "id") {
        summary = `Minggu ini kamu menulis ${diaries.length} cerita (${words} kata) dan menyelesaikan ${tasks.length} rencana.`;
        if (topMood) summary += ` Mood yang paling sering muncul: ${moodLabel(topMood)}.`;
        summary += sentiment === "happy"
            ? " Pertahankan hal baik ini."
            : sentiment === "sad"
                ? " Tidak apa-apa. Kamu sudah bertahan sejauh ini."
                : " Terus jalani dengan pelan.";
    } else {
        summary = `This week you wrote ${diaries.length} stories (${words} words) and completed ${tasks.length} plans.`;
        if (topMood) summary += ` Your most frequent mood: ${moodLabel(topMood)}.`;
        summary += sentiment === "happy"
            ? " Keep up the good things."
            : sentiment === "sad"
                ? " It's okay. You've made it this far."
                : " Keep going gently.";
    }

    return {
        weekNo: info.weekNo,
        monthNo: info.monthNo,
        entries: diaries.length,
        words,
        tasks: tasks.length,
        sentiment,
        summary
    };
}

function weekLabelText(data) {
    return lang === "id"
        ? `Minggu ke-${data.weekNo} · Bulan ke-${data.monthNo}`
        : `Week ${data.weekNo} · Month ${data.monthNo}`;
}

const baseRenderRecap = renderRecap;
renderRecap = function () {
    baseRenderRecap();

    const data = buildWeekSummary();
    const title = $("weeklySummaryTitle");
    const text = $("weeklySummaryText");

    if (title) title.textContent = weekLabelText(data);
    if (text) text.textContent = data.summary;
};

let weekIntroData = null;
let weekIntroTimer = null;

function showWeekIntro() {
    const data = buildWeekSummary();
    weekIntroData = data;

    $("weekLabel").textContent = weekLabelText(data);
    $("weekSummary").textContent = data.summary;
    $("weekEntries").textContent = String(data.entries);
    $("weekWords").textContent = String(data.words);
    $("weekTasks").textContent = String(data.tasks);
    $("weekIntro").classList.remove("hidden");

    clearTimeout(weekIntroTimer);
    weekIntroTimer = setTimeout(closeWeekIntro, 10000);
}

function closeWeekIntro() {
    const overlay = $("weekIntro");
    if (!overlay || overlay.classList.contains("hidden")) return;

    clearTimeout(weekIntroTimer);
    overlay.classList.add("hidden");

    const account = getAccount();
    if (weekIntroData && weekIntroData.entries > 0) {
        setTimeout(() => {
            companionSay(lang === "id"
                ? `Minggu ini kamu punya ${weekIntroData.entries} cerita. Aku ikut membacanya, kok.`
                : `You have ${weekIntroData.entries} stories this week. I've been reading along.`);
        }, 400);
    } else if (account) {
        setTimeout(() => {
            companionSay(lang === "id"
                ? `Halo, ${account.name.split(" ")[0]}! Aku temanmu di ElipS.`
                : `Hi, ${account.name.split(" ")[0]}! I'm your companion in ElipS.`);
        }, 400);
    }
}

// QUICK THOUGHTS

function renderThoughts() {
    const list = $("thoughtHistory");
    if (!list) return;

    const thoughts = currentUser ? getData("thoughts") : [];

    if (!thoughts.length) {
        list.innerHTML = `<p class="thought-item small">${lang === "id" ? "Belum ada catatan kilat. Simpan satu pikiran di atas." : "No quick thoughts yet. Save one above."}</p>`;
        return;
    }

    list.innerHTML = thoughts.map(item => `
        <div class="thought-item">
            <p>${escapeHTML(item.text || "")}</p>
            <small>${escapeHTML(formatDate(item.date))}${item.time ? " · " + escapeHTML(item.time) : ""}</small>
            <button class="thought-del" type="button" onclick="deleteThought('${String(item.id)}')">×</button>
        </div>
    `).join("");
}

function saveThought() {
    const input = $("thoughtInput");
    if (!input) return;

    const text = input.value.trim();
    if (!text) {
        toast(lang === "id" ? "Tulis dulu sesuatu." : "Write something first.");
        return;
    }
    if (!currentUser) return;

    const thoughts = getData("thoughts");
    const now = new Date();

    thoughts.unshift({
        id: Date.now(),
        text: text.slice(0, 280),
        date: dateKey(now),
        time: now.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })
    });

    setData("thoughts", thoughts.slice(0, 100));
    input.value = "";
    updateThoughtCount();
    renderThoughts();
    toast(lang === "id" ? "Catatan kilat tersimpan." : "Quick thought saved.");
}

function deleteThought(id) {
    if (!currentUser) return;
    const thoughts = getData("thoughts").filter(item => String(item.id) !== String(id));
    setData("thoughts", thoughts);
    renderThoughts();
}

let qtView = "write";

function renderThoughtView() {
    const write = $("qtWriteView");
    const history = $("qtHistoryView");

    if (write) write.classList.toggle("hidden", qtView !== "write");
    if (history) history.classList.toggle("hidden", qtView !== "history");

    document.querySelectorAll(".qt-tab").forEach(tab => {
        tab.classList.toggle("active", tab.dataset.qtTab === qtView);
    });

    if (qtView === "history") renderThoughts();
}

function switchThoughtTab(view) {
    qtView = view === "history" ? "history" : "write";
    renderThoughtView();

    if (qtView === "write") {
        const input = $("thoughtInput");
        if (input) setTimeout(() => input.focus(), 40);
    }
}

function toggleQuickThoughts() {
    const panel = $("qtPanel");
    const fab = $("qtFab");
    if (!panel) return;

    if (panel.classList.contains("hidden")) {
        panel.classList.remove("hidden");
        if (fab) fab.classList.add("active");
        renderThoughtView();

        if (qtView === "write") {
            const input = $("thoughtInput");
            if (input) setTimeout(() => input.focus(), 120);
        }
    } else if (qtView === "write") {
        switchThoughtTab("history");
    } else {
        closeQuickThoughts();
    }
}

function closeQuickThoughts() {
    const panel = $("qtPanel");
    const fab = $("qtFab");
    if (panel) panel.classList.add("hidden");
    if (fab) fab.classList.remove("active");
}

document.addEventListener("pointerdown", event => {
    const widget = document.querySelector(".qt-widget");
    if (!widget || widget.contains(event.target)) return;

    const panel = $("qtPanel");
    if (panel && !panel.classList.contains("hidden")) closeQuickThoughts();
});

function updateThoughtCount() {
    const input = $("thoughtInput");
    const count = $("thoughtCount");
    if (!input || !count) return;
    count.textContent = input.value.length + "/280";
}

// PAPER STYLES

const PAPER_STYLES = ["plain", "grid", "lined", "dots", "cream"];

function paperState() {
    if (!currentUser) return {};
    try {
        return JSON.parse(localStorage.getItem("elipsPaper_" + currentUser)) || {};
    } catch (error) {
        return {};
    }
}

function storePaper(state) {
    if (!currentUser) return;
    try {
        localStorage.setItem("elipsPaper_" + currentUser, JSON.stringify(state));
    } catch (error) {
        toast(lang === "id" ? "Pengaturan halaman gagal disimpan." : "Failed to save page settings.");
    }
}

function applyPaper(page) {
    const target = page === "diary" ? $("diaryPaper") : $("journal");
    if (!target) return;

    const state = paperState()[page] || {};
    const style = state.style || "lined";
    const bg = state.bg || "#fffdf8";
    const line = state.line || "#e6ddd1";

    PAPER_STYLES.forEach(item => target.classList.remove("paper-style-" + item));
    target.classList.add("paper-style-" + style);

    target.style.setProperty("--paper-bg", bg);
    target.style.setProperty("--paper-line", line);

    if (page === "diary") {
        target.style.backgroundColor = bg;
    }

    const styleSelect = $(page + "PaperStyle");
    if (styleSelect) styleSelect.value = style;

    const bgInput = $(page + "PaperBg");
    if (bgInput) bgInput.value = bg;

    const lineInput = $(page + "PaperLine");
    if (lineInput) lineInput.value = line;
}

function changePaperStyle(page, value) {
    const all = paperState();
    const current = all[page] || {};

    current.style = value;
    if (value === "cream") current.bg = "#fff4d6";
    all[page] = current;

    storePaper(all);
    applyPaper(page);
}

function changePaperColor(page, field, value) {
    const all = paperState();
    const current = all[page] || {};

    current[field] = value;
    all[page] = current;

    storePaper(all);
    applyPaper(page);
}

// PAPER PHOTO

function photoKey() {
    return "elipsPhoto_" + currentUser + "_diary";
}

function photoState() {
    if (!currentUser) return {};
    try {
        return JSON.parse(localStorage.getItem(photoKey())) || {};
    } catch (error) {
        return {};
    }
}

function storePhotoState(state) {
    if (!currentUser) return;
    try {
        localStorage.setItem(photoKey(), JSON.stringify(state));
    } catch (error) {
        toast(lang === "id" ? "Foto terlalu besar untuk disimpan." : "The photo is too large to save.");
    }
}

function applyPaperPhoto() {
    const wrap = $("paperPhoto");
    const img = $("paperPhotoImg");
    if (!wrap || !img) return;

    const state = photoState();
    if (!state.src) {
        wrap.classList.add("hidden");
        return;
    }

    const width = state.w || 160;
    img.src = state.src;
    wrap.classList.remove("hidden");
    wrap.style.width = width + "px";
    wrap.style.left = (state.x || 0) + "px";
    wrap.style.top = (state.y || 0) + "px";

    const slider = $("photoSize");
    if (slider) slider.value = String(width);
}

function uploadPaperPhoto(input) {
    const file = input.files && input.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
        toast(lang === "id" ? "Pilih file gambar." : "Choose an image file.");
        input.value = "";
        return;
    }

    const reader = new FileReader();
    reader.onload = () => {
        const img = new Image();
        img.onload = () => {
            const max = 900;
            const scale = Math.min(1, max / Math.max(img.width, img.height));
            const width = Math.round(img.width * scale);
            const height = Math.round(img.height * scale);
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            canvas.getContext("2d").drawImage(img, 0, 0, width, height);

            let src;
            try {
                src = canvas.toDataURL("image/jpeg", 0.82);
            } catch (error) {
                toast(lang === "id" ? "Foto gagal diproses." : "Failed to process the photo.");
                return;
            }

            try {
                localStorage.setItem(photoKey(), JSON.stringify({ src: src, x: 16, y: 16, w: 160 }));
            } catch (error) {
                toast(lang === "id" ? "Foto terlalu besar untuk disimpan." : "The photo is too large to save.");
                input.value = "";
                return;
            }

            applyPaperPhoto();
            toast(lang === "id" ? "Foto ditambahkan. Geser untuk mengatur." : "Photo added. Drag to arrange it.");
            input.value = "";
        };
        img.onerror = () => toast(lang === "id" ? "Gagal membaca gambar." : "Failed to read the image.");
        img.src = reader.result;
    };
    reader.readAsDataURL(file);
}

function resizePaperPhoto(value) {
    const wrap = $("paperPhoto");
    if (!wrap) return;

    const width = Math.max(90, Math.min(320, Number(value) || 160));
    wrap.style.width = width + "px";

    const state = photoState();
    if (!state.src) return;
    state.w = width;
    storePhotoState(state);
}

function removePaperPhoto() {
    if (!currentUser) return;
    try {
        localStorage.removeItem(photoKey());
    } catch (error) {}
    applyPaperPhoto();
    toast(lang === "id" ? "Foto dihapus." : "Photo removed.");
}

function initPaperPhoto() {
    const photo = $("paperPhoto");
    const paper = $("diaryPaper");
    if (!photo || !paper || photo.dataset.ready) return;
    photo.dataset.ready = "1";

    let drag = null;

    photo.addEventListener("pointerdown", event => {
        if (event.target.tagName === "BUTTON") return;

        const paperRect = paper.getBoundingClientRect();
        const photoRect = photo.getBoundingClientRect();

        drag = {
            startX: event.clientX,
            startY: event.clientY,
            offsetX: photoRect.left - paperRect.left,
            offsetY: photoRect.top - paperRect.top
        };

        photo.classList.add("dragging");
        try { photo.setPointerCapture(event.pointerId); } catch (error) {}
        event.preventDefault();
    });

    photo.addEventListener("pointermove", event => {
        if (!drag) return;

        const rect = paper.getBoundingClientRect();
        let x = drag.offsetX + event.clientX - drag.startX;
        let y = drag.offsetY + event.clientY - drag.startY;

        x = Math.max(0, Math.min(rect.width - photo.offsetWidth, x));
        y = Math.max(0, Math.min(rect.height - photo.offsetHeight, y));

        photo.style.left = x + "px";
        photo.style.top = y + "px";
    });

    const endDrag = () => {
        if (!drag) return;
        drag = null;
        photo.classList.remove("dragging");

        const state = photoState();
        if (!state.src) return;
        state.x = parseFloat(photo.style.left) || 0;
        state.y = parseFloat(photo.style.top) || 0;
        state.w = photo.offsetWidth;
        storePhotoState(state);
    };

    photo.addEventListener("pointerup", endDrag);
    photo.addEventListener("pointercancel", endDrag);
}

// SIDEBAR RESIZE

function applySidebarWidth(width) {
    const value = Math.max(200, Math.min(380, Number(width) || 250));
    document.documentElement.style.setProperty("--sidebar-w", value + "px");
    return value;
}

function initSidebarResizer() {
    const handle = $("sidebarResizer");
    const saved = Number(localStorage.getItem("elipsSidebarWidth"));
    if (saved >= 200 && saved <= 380) applySidebarWidth(saved);

    if (!handle || handle.dataset.ready) return;
    handle.dataset.ready = "1";

    let startX = 0;
    let startWidth = 0;
    let dragging = false;

    handle.addEventListener("pointerdown", event => {
        const sidebar = $("sidebar");
        dragging = true;
        startX = event.clientX;
        startWidth = sidebar ? sidebar.offsetWidth : 250;
        try { handle.setPointerCapture(event.pointerId); } catch (error) {}
        event.preventDefault();
    });

    handle.addEventListener("pointermove", event => {
        if (!dragging) return;
        applySidebarWidth(startWidth + event.clientX - startX);
    });

    const finish = () => {
        if (!dragging) return;
        dragging = false;
        const sidebar = $("sidebar");
        const width = Math.round(sidebar ? sidebar.offsetWidth : 250);
        localStorage.setItem("elipsSidebarWidth", String(width));
    };

    handle.addEventListener("pointerup", finish);
    handle.addEventListener("pointercancel", finish);
}

// INIT NEW FEATURES

initSidebarResizer();
applyPaper("diary");
applyPaper("journal");
applyPaperPhoto();
updateThoughtCount();

const thoughtInput = $("thoughtInput");
if (thoughtInput) {
    thoughtInput.addEventListener("input", updateThoughtCount);
}
if (currentUser) renderThoughts();

const baseInitializeApp = initializeApp;
initializeApp = function () {
    baseInitializeApp();
    applyPaper("diary");
    applyPaper("journal");
    applyPaperPhoto();
    renderThoughts();
    updateThoughtCount();
    initPaperPhoto();
    setTimeout(showWeekIntro, 500);
};

// COMPANION 3D + EMOTION + CHAT

applyCompanion = function () {
    const el = $("companion");
    if (!el) return;

    const state = companionState();
    let type = state.type || "elips";

    if (LEGACY_COMPANIONS[type]) type = LEGACY_COMPANIONS[type];
    if (!COMPANIONS[type] && type !== "off") type = "elips";

    if (state.type !== type) {
        state.type = type;
        storeCompanion(state);
    }

    const select = $("companionSelect");
    const permission = $("companionPerm");

    if (select) select.value = type;
    if (permission) permission.checked = state.read !== false;

    if (type === "off") {
        el.classList.add("hidden");
        return;
    }

    el.classList.remove("hidden");

    const look = COMPANIONS[type] || COMPANIONS.elips;
    el.dataset.type = type;
    el.style.setProperty("--cb-main", look.main);
    el.style.setProperty("--cb-deep", look.deep);
    el.style.setProperty("--cb-glow", look.glow);

    if (typeof state.x === "number" && typeof state.y === "number") {
        setCompanionPosition(state.x, state.y);
    }
};

function setCompanionMood(mood) {
    const el = $("companion");
    if (!el) return;

    el.dataset.mood = mood === "happy" || mood === "sad" ? mood : "calm";
    el.classList.remove("thinking");
}

function showCompanionTyping() {
    const el = $("companion");
    const bubble = $("companionBubble");
    const text = $("companionText");
    if (!el || !bubble || !text || el.classList.contains("hidden")) return;

    el.dataset.below = el.getBoundingClientRect().top < 130 ? "1" : "";
    text.textContent = "•  •  •";
    bubble.classList.add("show");
    el.classList.remove("waving");
    el.classList.add("thinking");
    clearTimeout(companionSay.timer);
}

function stopCompanionTyping() {
    const el = $("companion");
    if (el) el.classList.remove("thinking");
}

companionSay = function (message, duration = 4200, keepChat = false) {
    const el = $("companion");
    const bubble = $("companionBubble");
    const text = $("companionText");
    if (!el || !bubble || !text || el.classList.contains("hidden")) return;

    el.dataset.below = el.getBoundingClientRect().top < 130 ? "1" : "";
    text.textContent = message;

    if (!keepChat) {
        const chat = $("companionChat");
        if (chat) chat.classList.add("hidden");
    }

    bubble.classList.add("show");

    el.classList.remove("waving");
    void el.offsetWidth;
    el.classList.add("waving");

    clearTimeout(companionSay.timer);
    companionSay.timer = setTimeout(() => {
        bubble.classList.remove("show");
    }, duration);
};

function buildCompanionReply(message) {
    const raw = String(message || "").trim();
    const low = raw.toLowerCase();
    const has = words => words.some(word => low.includes(word));
    const mood = analyzeSentiment(raw);

    if (has(["halo", "hai", "hello", "hi", "hey", "pagi", "siang", "malam", "hola", "buenos", "ohayo", "konnichiwa", "こんにちは", "おはよう"])) {
        return {
            mood: "happy",
            text: pick4(
                "Hai! Aku senang kamu mampir. Gimana harimu sejauh ini?",
                "Hi! I'm glad you stopped by. How's your day going so far?",
                "¡Hola! Me alegra que estés aquí. ¿Cómo va tu día?",
                "こんにちは！来てくれてうれしいよ。今日はどんな感じ？"
            )
        };
    }

    if (has(["apa kabar", "how are you", "cómo estás", "como estas", "genki", "元気"])) {
        return {
            mood: "happy",
            text: pick4(
                "Aku selalu senang kalau kamu datang. Kamu sendiri gimana?",
                "I'm always happy when you show up. How about you?",
                "Siempre soy feliz cuando apareces. ¿Y tú?",
                "君が来てくれると、いつもうれしいよ。君はどう？"
            )
        };
    }

    if (has(["siapa kamu", "who are you", "namamu", "your name", "quién eres", "quien eres", "dare", "だれ", "名前"])) {
        return {
            mood: "happy",
            text: pick4(
                "Aku teman kecilmu di ElipS — bentuknya elips, hatinya besar buat kamu.",
                "I'm your little companion in ElipS — an ellipse with a big heart for you.",
                "Soy tu pequeño compañero en ElipS: una elipse con un gran corazón para ti.",
                "ElipSの小さな相棒だよ。楕円の形で、君への気持ちは大きいんだ。"
            )
        };
    }

    if (has(["makasih", "terima kasih", "thanks", "thank you", "gracias", "arigato", "ありがとう"])) {
        return {
            mood: "happy",
            text: pick4(
                "Sama-sama! Aku senang bisa menemani harimu. 💙",
                "You're welcome! I'm glad I can keep you company. 💙",
                "¡De nada! Me alegra acompañarte. 💙",
                "どういたしまして！そばにいられてうれしいよ。💙"
            )
        };
    }

    if (has(["bye", "sampai jumpa", "dadah", "goodbye", "adiós", "adios", "ja ne", "じゃあね", "またね"])) {
        return {
            mood: "calm",
            text: pick4(
                "Sampai jumpa lagi! Aku tetap di sini kalau kamu kembali.",
                "See you again! I'll stay right here until you're back.",
                "¡Hasta pronto! Me quedo aquí hasta que vuelvas.",
                "またね！戻ってくるまでここにいるよ。"
            )
        };
    }

    if (has(["sayang", "cinta", "love you", "aku suka kamu", "te quiero", "suki", "好き"])) {
        return {
            mood: "happy",
            text: pick4(
                "Aku juga sayang kamu, dengan caraku sendiri. 💙",
                "I care about you too, in my own little way. 💙",
                "Yo también te quiero, a mi manera. 💙",
                "僕も君のことが好きだよ、僕なりの形で。💙"
            )
        };
    }

    if (has(["marah", "kesal", "benci", "angry", "mad", "enojado", "okotte", "怒"])) {
        return {
            mood: "sad",
            text: pick4(
                "Wajar kok merasa marah. Tarik napas dulu, aku temani.",
                "It's okay to feel angry. Take a breath first, I'm with you.",
                "Está bien sentir enojo. Respira primero, estoy contigo.",
                "怒るのは自然なことだよ。まず深呼吸しよう、そばにいるから。"
            )
        };
    }

    if (has(["takut", "cemas", "khawatir", "anxious", "nervous", "worried", "miedo", "ansiedad", "shinpai", "不安"])) {
        return {
            mood: "sad",
            text: pick4(
                "Cemas itu berat, ya. Kita tarik napas pelan-pelan. Aku di sini.",
                "Anxiety is heavy. Let's breathe slowly together. I'm here.",
                "La ansiedad pesa. Respiremos despacio juntos. Estoy aquí.",
                "不安は重いよね。ゆっくり一緒に深呼吸しよう。ここにいるよ。"
            )
        };
    }

    if (has(["capek", "lelah", "ngantuk", "tired", "exhausted", "sleepy", "cansado", "tsukareta", "疲れ"])) {
        return {
            mood: "sad",
            text: pick4(
                "Istirahat dulu, ya. Tubuhmu juga butuh kamu.",
                "Rest first, okay? Your body needs you too.",
                "Descansa primero. Tu cuerpo también te necesita.",
                "まず休もうね。体も君を必要としてるよ。"
            )
        };
    }

    if (mood === "sad") {
        return {
            mood: "sad",
            text: pick4(
                "Aku dengar. Pelan-pelan saja, ya. Aku di sini.",
                "I hear you. Take it slowly, okay? I'm here.",
                "Te escucho. Ve despacio, ¿vale? Estoy aquí.",
                "聞いてるよ。ゆっくりでいいからね。ここにいるよ。"
            )
        };
    }

    if (mood === "happy") {
        return {
            mood: "happy",
            text: pick4(
                "Asik! Ikut senang mendengarnya. Ceritakan lagi?",
                "That's great! I'm happy for you. Tell me more?",
                "¡Qué bien! Me alegro por ti. ¿Cuéntame más?",
                "いいね！うれしいよ。もっと聞かせて？"
            )
        };
    }

    if (raw.endsWith("?")) {
        return {
            mood: "calm",
            text: pick4(
                "Hmm, pertanyaan bagus. Menurutmu sendiri bagaimana?",
                "Hmm, good question. What do you think yourself?",
                "Mmm, buena pregunta. ¿Tú qué piensas?",
                "うーん、いい質問だね。君はどう思う？"
            )
        };
    }

    return {
        mood: "calm",
        text: pick4(
            "Aku di sini. Mau cerita lagi?",
            "I'm here. Want to tell me more?",
            "Estoy aquí. ¿Quieres contarme más?",
            "ここにいるよ。もっと聞かせて？"
        )
    };
}

function openCompanionChat() {
    const el = $("companion");
    const bubble = $("companionBubble");
    const chat = $("companionChat");
    const text = $("companionText");
    if (!el || !bubble || !chat || !text || el.classList.contains("hidden")) return;

    el.dataset.below = el.getBoundingClientRect().top < 130 ? "1" : "";
    text.textContent = pick4(
        "Ada apa hari ini...? Ceritakan ke aku.",
        "What's up today...? Tell me.",
        "¿Qué pasa hoy...? Cuéntamelo.",
        "今日はどうしたの…？話して聞かせて。"
    );
    chat.classList.remove("hidden");
    bubble.classList.add("show");

    clearTimeout(companionSay.timer);
    companionSay.timer = setTimeout(() => {
        if (!bubble.contains(document.activeElement)) bubble.classList.remove("show");
    }, 15000);

    const input = $("companionInput");
    if (input) setTimeout(() => input.focus(), 60);
}

function sendCompanionChat(event) {
    if (event) event.preventDefault();

    const input = $("companionInput");
    if (!input) return;

    const message = input.value.trim();
    if (!message) return;
    input.value = "";

    const reply = buildCompanionReply(message);
    setCompanionMood(reply.mood);
    showCompanionTyping();

    clearTimeout(sendCompanionChat.timer);
    sendCompanionChat.timer = setTimeout(() => {
        stopCompanionTyping();
        setCompanionMood(reply.mood);
        companionSay(reply.text, 20000, true);

        const next = $("companionInput");
        if (next) next.focus();
    }, 650 + Math.min(800, message.length * 10));
}

function companionQuick(kind) {
    const input = $("companionInput");
    if (!input) return;

    const phrase = {
        sad: pick4("Aku sedang sedih hari ini.", "I'm feeling sad today.", "Hoy me siento triste.", "今日は悲しい気分です。"),
        tired: pick4("Aku capek banget hari ini.", "I'm really tired today.", "Estoy muy cansado hoy.", "今日はすごく疲れた。"),
        happy: pick4("Aku senang hari ini!", "I'm happy today!", "¡Hoy estoy feliz!", "今日はうれしい！")
    }[kind] || "";

    if (!phrase) return;

    input.value = phrase;
    sendCompanionChat();
}

function setCompanionPermission(value) {
    const state = companionState();
    state.read = !!value;
    storeCompanion(state);
    toast(value
        ? pick4(
            "Maskot boleh membaca tulisanku.",
            "The mascot may read my writing.",
            "La mascota puede leer lo que escribo.",
            "マスコットが僕の文章を読んでいいよ。"
        )
        : pick4(
            "Maskot tidak akan membaca tulisanmu.",
            "The mascot won't read your writing.",
            "La mascota no leerá lo que escribes.",
            "マスコットは君の文章を読まないよ。"
        ));
}

function wanderCompanionTo41() {
    const el = $("companion");
    if (!el || el.classList.contains("hidden")) return;
    if (el.classList.contains("dragging") || el.classList.contains("orbit41")) return;
    if (el.classList.contains("watch41") || el.classList.contains("tickled41")) return;
    if (document.body.classList.contains("privacy-locked41")) return;
    if (document.hidden) return;

    const menu = $("companionEmotes41");
    if (menu && menu.classList.contains("show")) return;
    const bubble = $("companionBubble");
    if (bubble && bubble.classList.contains("show")) return;
    const chat = $("companionChat");
    if (chat && !chat.classList.contains("hidden")) return;

    const w = el.offsetWidth || 100;
    const h = el.offsetHeight || 100;
    const pad = 12;
    const minY = 84;
    const maxX = window.innerWidth - w - pad;
    const maxY = window.innerHeight - h - pad;
    if (maxX <= pad || maxY <= minY) return;

    const rect = el.getBoundingClientRect();

    /* kalau posisi masih default (kanan-bawah), kunci dulu ke koordinat nyata */
    const computed = window.getComputedStyle(el);
    if (computed.left === "auto" || computed.top === "auto") {
        el.style.left = rect.left + "px";
        el.style.top = rect.top + "px";
        el.style.right = "auto";
        el.style.bottom = "auto";
        void el.offsetWidth;
    }

    /* pilih titik acak yang cukup jauh biar kelihatan jalan */
    let targetX = rect.left;
    let targetY = rect.top;
    for (let attempt = 0; attempt < 8; attempt++) {
        targetX = pad + Math.random() * (maxX - pad);
        targetY = minY + Math.random() * (maxY - minY);
        if (Math.hypot(targetX - rect.left, targetY - rect.top) > 150) break;
    }

    el.classList.add("strolling41");
    setCompanionPosition(targetX, targetY);

    const state = companionState();
    state.x = Math.round(targetX);
    state.y = Math.round(targetY);
    storeCompanion(state);

    clearTimeout(wanderCompanionTo41.timer);
    wanderCompanionTo41.timer = setTimeout(() => {
        const live = $("companion");
        if (live) live.classList.remove("strolling41");
    }, 1700);
}

initCompanion = function () {
    const el = $("companion");
    if (!el) return;

    applyCompanion();
    setCompanionMood("calm");

    if (el.dataset.ready) return;
    el.dataset.ready = "1";

    let drag = null;

    el.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        clearTimeout(wanderCompanionTo41.timer);
        el.classList.remove("strolling41");
        const rect = el.getBoundingClientRect();

        drag = {
            startX: event.clientX,
            startY: event.clientY,
            originX: rect.left,
            originY: rect.top,
            moved: false
        };

        el.classList.add("dragging");
        try { el.setPointerCapture(event.pointerId); } catch (error) {}
        event.preventDefault();
    });

    el.addEventListener("pointermove", event => {
        if (!drag) return;

        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!drag.moved && Math.abs(dx) < 5 && Math.abs(dy) < 5) return;

        drag.moved = true;
        setCompanionPosition(drag.originX + dx, drag.originY + dy);
    });

    function endDrag(event) {
        if (!drag) return;

        const moved = drag.moved;
        drag = null;

        el.classList.remove("dragging");
        try { el.releasePointerCapture(event.pointerId); } catch (error) {}

        if (moved) {
            const rect = el.getBoundingClientRect();
            const state = companionState();
            state.x = Math.round(rect.left);
            state.y = Math.round(rect.top);
            storeCompanion(state);
        } else {
            openCompanionChat();
        }
    }

    el.addEventListener("pointerup", endDrag);
    el.addEventListener("pointercancel", endDrag);

    window.addEventListener("resize", () => {
        const state = companionState();
        if (typeof state.x === "number" && typeof state.y === "number") {
            setCompanionPosition(state.x, state.y);
        }
    });

    setInterval(() => {
        const bubble = $("companionBubble");
        if (el.classList.contains("hidden")) return;
        if (bubble && bubble.classList.contains("show")) return;
        const lines = idleLines();
        companionSay(lines[Math.floor(Math.random() * lines.length)], 3600);
    }, 50000);

    setInterval(wanderCompanionTo41, 15000);
};

const baseSaveDiary = saveDiary;
saveDiary = function () {
    const title = $("diaryTitle").value.trim();
    const content = $("diaryContent").value.trim();

    baseSaveDiary();

    if (!title || !content) return;

    const sentiment = analyzeSentiment(title + " " + content);
    setCompanionMood(sentiment);

    const allowed = companionState().read !== false;
    if (!allowed) {
        companionSay(lang === "id"
            ? "Cerita tersimpan. Aku tidak membacanya, tapi aku tetap di sini."
            : "Story saved. I didn't read it, but I'm still here.", 4200);
        return;
    }

    const line = sentiment === "sad"
        ? (lang === "id" ? "Aku ikut sedih membacanya. Kamu tidak sendiri, ya. 💙" : "I feel sad reading that too. You're not alone. 💙")
        : sentiment === "happy"
            ? (lang === "id" ? "Aku ikut senang! Pertahankan energi baik ini. ✨" : "I'm happy too! Keep this good energy. ✨")
            : (lang === "id" ? "Cerita tersimpan. Makasih sudah jujur sama perasaanmu. 💜" : "Story saved. Thank you for being honest. 💜");

    companionSay(line, 5200);
};

const baseSaveMood = saveMood;
saveMood = function () {
    const picked = selectedMood;
    baseSaveMood();

    if (!picked) return;

    const mood = picked.name === "Happy"
        ? "happy"
        : (picked.name === "Sad" || picked.name === "Tired")
            ? "sad"
            : "calm";

    setCompanionMood(mood);
    companionSay(
        mood === "happy"
            ? (lang === "id" ? "Senang melihatmu senang. 😊" : "Glad to see you happy. 😊")
            : mood === "sad"
                ? (lang === "id" ? "Peluk jauh untukmu. Tidak apa-apa. 💙" : "A long-distance hug. It's okay. 💙")
                : (lang === "id" ? "Tenang itu juga kemajuan. 🌿" : "Calm is progress too. 🌿"),
        4600
    );
};

const baseSelectMood = selectMood;
selectMood = function (name, emoji, button) {
    baseSelectMood(name, emoji, button);
    setCompanionMood(name === "Happy" ? "happy" : (name === "Sad" || name === "Tired") ? "sad" : "calm");
};

// LANGUAGE

const I18N = {
    id: {
        "auth.subtitle": "Ruang kecil untuk memahami dirimu.",
        "auth.name": "Nama kamu",
        "auth.newPass": "Buat password",
        "auth.confirm": "Konfirmasi password",
        "auth.pass": "Password",
        "auth.create": "Buat Akun",
        "auth.login": "Masuk",
        "intro.tagline": "Ambil napas. Kamu di sini.",
        "nav.home": "Beranda",
        "nav.diary": "Diari Saya",
        "nav.journal": "Jurnal Harian",
        "nav.calendar": "Kalender",
        "nav.mood": "Mood Tracker",
        "nav.music": "Musik",
        "nav.recap": "Rekap Mingguan",
        "nav.profile": "Profil Saya",
        "nav.settings": "Pengaturan",
        "sidebar.caption": "RUANG PRIBADIMU",
        "sidebar.private": "Ruang pribadimu",
        "sidebar.logout": "Keluar ↗",
        "home.eyebrow": "HARI BARU, HALAMAN BARU",
        "home.welcome": "Selamat datang kembali,",
        "home.sub": "Apa pun yang terjadi hari ini, kamu punya ruang untuk melepasnya.",
        "home.diaryEyebrow": "UNGKAPKAN DIRIMU",
        "home.diaryTitle": "Diari Saya",
        "home.diarySub": "Biarkan pikiranmu menemukan katanya sendiri.",
        "home.journalEyebrow": "BUAT HARI INI BERARTI",
        "home.journalTitle": "Jurnal Harian",
        "home.journalSub": "Susun harimu, satu langkah kecil demi satu.",
        "home.moodEyebrow": "CEK PERASAANMU",
        "home.moodTitle": "Mood Tracker",
        "home.moodSub": "Bagaimana perasaanmu hari ini?",
        "home.musicEyebrow": "TEMUKAN MOMENMU",
        "home.musicTitle": "Musik",
        "home.musicSub": "Sedikit musik untuk harimu.",
        "home.reminderEyebrow": "PENGINGAT KECIL",
        "home.reminderSub": "Jalani satu hari dalam satu waktu.",
        "qt.eyebrow": "CATATAN KILAT",
        "qt.title": "Apa yang ada di kepalamu?",
        "qt.history": "Riwayat",
        "qt.save": "Simpan",
        "qt.ph": "Tulis satu pikiran singkat...",
        "qt.write": "Tulis",
        "diary.eyebrow": "SUDUT PRIBADIMU",
        "diary.title": "Diari Saya",
        "diary.sub": "Tempat kamu bisa sepenuhnya jadi dirimu.",
        "diary.dear": "Untuk Diari,",
        "diary.titlePh": "Beri judul untuk ceritamu...",
        "diary.writePh": "Mulai tulis apa pun yang ada di pikiranmu...",
        "diary.save": "Simpan Cerita ↗",
        "diary.prev": "Cerita Sebelumnya",
        "journal.eyebrow": "SUSUN LANGKAH KECILMU",
        "journal.title": "Jurnal Harian",
        "journal.sub": "Rencana kecil bisa membuat hari berarti.",
        "journal.today": "TANGGAL HARI INI",
        "journal.addTitle": "Tambah pengingat",
        "journal.addSub": "Apa yang ingin kamu selesaikan?",
        "journal.ph": "Tulis aktivitasmu...",
        "journal.add": "Tambah Pengingat +",
        "journal.schedule": "Jadwal Hari Ini",
        "calendar.eyebrow": "KENANGAN KECILMU",
        "calendar.title": "Kalender",
        "calendar.sub": "Setiap hari menyimpan cerita.",
        "mood.eyebrow": "SEBENARNYA, BAGAIMANA PERASAANMU?",
        "mood.title": "Mood Tracker",
        "mood.sub": "Semua perasaan layak diperhatikan.",
        "mood.question": "Bagaimana perasaanmu hari ini?",
        "mood.notePh": "Mau bilang sesuatu pada dirimu?",
        "mood.save": "Simpan Mood Hari Ini",
        "mood.history": "Riwayat Mood Kamu",
        "music.eyebrow": "MUSIK UNTUK MOMENMU",
        "music.title": "Musik",
        "music.sub": "Biarkan musik menemani pikiranmu.",
        "music.breathe": "TARIK NAPAS",
        "music.bannerTitle": "Temukan ritmemu.",
        "music.bannerSub": "Pilih playlist yang cocok dengan momenmu.",
        "recap.eyebrow": "MENENGOK KE BELAKANG DENGAN LEMBUT",
        "recap.title": "Rekap Mingguan",
        "recap.sub": "Refleksi kecil dari kata-kata yang kamu tulis.",
        "recap.week": "MINGGU INI",
        "recap.summaryTitle": "Ringkasan ceritamu",
        "recap.entries": "Cerita",
        "recap.words": "Kata ditulis",
        "recap.tasks": "Rencana selesai",
        "recap.recent": "Refleksi terbarumu",
        "profile.eyebrow": "KENALI DIRIMU",
        "profile.title": "Profil Saya",
        "profile.sub": "Ruangmu, identitasmu.",
        "profile.cover": "Background profil",
        "profile.change": "Ganti foto",
        "profile.remove": "Hapus",
        "profile.member": "Anggota ElipS",
        "profile.name": "Nama Tampilan",
        "profile.birthday": "Ulang Tahun",
        "profile.save": "Simpan Profil",
        "settings.eyebrow": "BUAT JADI MILIKMU",
        "settings.title": "Pengaturan",
        "settings.sub": "Sesuaikan ruang pribadimu.",
        "settings.appearance": "Tampilan",
        "settings.theme": "Pilih tema",
        "settings.language": "Bahasa",
        "settings.langLabel": "Bahasa tampilan",
        "settings.companion": "Teman ElipS",
        "settings.character": "Karakter pendamping",
        "settings.permission": "Izinkan maskot membaca dan merespons tulisanku",
        "settings.security": "Keamanan Akun",
        "settings.updatePass": "Perbarui Password",
        "theme.light": "Terang",
        "theme.dark": "Gelap",
        "theme.lavender": "Lavender",
        "theme.cream": "Krem",
        "theme.ocean": "Samudra",
        "theme.forest": "Hutan",
        "theme.sunset": "Senja",
        "theme.rose": "Mawar",
        "theme.midnight": "Tengah Malam",
        "theme.noir": "Hitam Pekat",
        "theme.plum": "Prem",
        "theme.nebula": "Nebula",
        "theme.oceanic": "Samudra Gelap",
        "theme.ember": "Bara",
        "theme.forest-night": "Hutan Malam",
        "companion.robot": "Robot 🤖",
        "companion.cat": "Kucing 🐱",
        "companion.bunny": "Kelinci 🐰",
        "companion.fox": "Rubah 🦊",
        "companion.panda": "Panda 🐼",
        "companion.elips": "Elpy · Lavender",
        "companion.mint": "Momo · Mint",
        "companion.peach": "Peachy · Peach",
        "companion.sky": "Sora · Sky",
        "companion.rose": "Lulu · Rose",
        "companion.gold": "Nova · Gold",
        "companion.chatPh": "Tulis balasan...",
        "companion.off": "Sembunyikan",
        "week.title": "Cerita minggu ini",
        "week.entries": "cerita",
        "week.words": "kata",
        "week.tasks": "rencana",
        "week.start": "Mulai",
        "paper.style": "Gaya",
        "paper.journalStyle": "Gaya halaman",
        "paper.color": "Warna",
        "paper.line": "Garis",
        "paper.photo": "Foto",
        "paper.size": "Ukuran",
        "paper.plain": "Putih polos",
        "paper.grid": "Kotak-kotak",
        "paper.lined": "Bergaris",
        "paper.dots": "Titik-titik",
        "paper.cream": "Krem",
        "settings.newPassPh": "Password baru",
        "settings.confirmPassPh": "Konfirmasi password baru",
        "footer.made": "Dibuat dengan hati."
    },
    en: {
        "auth.subtitle": "A little space to understand yourself.",
        "auth.name": "Your name",
        "auth.newPass": "Create password",
        "auth.confirm": "Confirm password",
        "auth.pass": "Password",
        "auth.create": "Create Account",
        "auth.login": "Log in",
        "intro.tagline": "Take a moment. You're here.",
        "nav.home": "Home",
        "nav.diary": "My Diary",
        "nav.journal": "Daily Journal",
        "nav.calendar": "Calendar",
        "nav.mood": "Mood Tracker",
        "nav.music": "Music",
        "nav.recap": "Weekly Recap",
        "nav.profile": "My Profile",
        "nav.settings": "Settings",
        "sidebar.caption": "YOUR PERSONAL SPACE",
        "sidebar.private": "Your private space",
        "sidebar.logout": "Log out ↗",
        "home.eyebrow": "A NEW DAY, A NEW PAGE",
        "home.welcome": "Welcome back,",
        "home.sub": "Whatever today brings, you have a space to let it out.",
        "home.diaryEyebrow": "EXPRESS YOURSELF",
        "home.diaryTitle": "My Diary",
        "home.diarySub": "Let your thoughts find their own words.",
        "home.journalEyebrow": "MAKE IT COUNT",
        "home.journalTitle": "Daily Journal",
        "home.journalSub": "Organize your day, one little step at a time.",
        "home.moodEyebrow": "CHECK IN WITH YOURSELF",
        "home.moodTitle": "Mood Tracker",
        "home.moodSub": "How are you feeling today?",
        "home.musicEyebrow": "FIND YOUR MOMENT",
        "home.musicTitle": "Music",
        "home.musicSub": "A little soundtrack for your day.",
        "home.reminderEyebrow": "A LITTLE REMINDER",
        "home.reminderSub": "Take it one day at a time.",
        "qt.eyebrow": "QUICK THOUGHTS",
        "qt.title": "What's on your mind?",
        "qt.history": "History",
        "qt.save": "Save",
        "qt.ph": "Write a quick thought...",
        "qt.write": "Write",
        "diary.eyebrow": "YOUR PRIVATE CORNER",
        "diary.title": "My Diary",
        "diary.sub": "A place where you can be completely yourself.",
        "diary.dear": "Dear Diary,",
        "diary.titlePh": "Give your story a title...",
        "diary.writePh": "Start writing whatever is on your mind...",
        "diary.save": "Save Entry ↗",
        "diary.prev": "Previous Stories",
        "journal.eyebrow": "PLAN YOUR LITTLE STEPS",
        "journal.title": "Daily Journal",
        "journal.sub": "Small plans can make a meaningful day.",
        "journal.today": "TODAY'S DATE",
        "journal.addTitle": "Add a reminder",
        "journal.addSub": "What would you like to get done?",
        "journal.ph": "Write your activity...",
        "journal.add": "Add Reminder +",
        "journal.schedule": "Today's Schedule",
        "calendar.eyebrow": "YOUR LITTLE MEMORIES",
        "calendar.title": "Calendar",
        "calendar.sub": "Every day holds a story.",
        "mood.eyebrow": "HOW ARE YOU, REALLY?",
        "mood.title": "Mood Tracker",
        "mood.sub": "All feelings deserve a little attention.",
        "mood.question": "How are you feeling today?",
        "mood.notePh": "Would you like to tell yourself something?",
        "mood.save": "Save Today's Mood",
        "mood.history": "Your Mood History",
        "music.eyebrow": "SOUNDTRACK OF YOUR MOMENT",
        "music.title": "Music",
        "music.sub": "Let the music accompany your thoughts.",
        "music.breathe": "TAKE A BREATH",
        "music.bannerTitle": "Find your own rhythm.",
        "music.bannerSub": "Choose a playlist that matches your moment.",
        "recap.eyebrow": "LOOK BACK, GENTLY",
        "recap.title": "Weekly Recap",
        "recap.sub": "A little reflection on the words you've written.",
        "recap.week": "THIS WEEK",
        "recap.summaryTitle": "Your story summary",
        "recap.entries": "Diary entries",
        "recap.words": "Words written",
        "recap.tasks": "Tasks completed",
        "recap.recent": "Your recent reflections",
        "profile.eyebrow": "GET TO KNOW YOURSELF",
        "profile.title": "My Profile",
        "profile.sub": "Your space, your identity.",
        "profile.cover": "Profile background",
        "profile.change": "Change photo",
        "profile.remove": "Remove",
        "profile.member": "ElipS Member",
        "profile.name": "Display Name",
        "profile.birthday": "Birthday",
        "profile.save": "Save Profile",
        "settings.eyebrow": "MAKE IT YOURS",
        "settings.title": "Settings",
        "settings.sub": "Adjust your personal space.",
        "settings.appearance": "Appearance",
        "settings.theme": "Choose your theme",
        "settings.language": "Language",
        "settings.langLabel": "Display language",
        "settings.companion": "ElipS Companion",
        "settings.character": "Companion character",
        "settings.permission": "Let the mascot read and respond to my writing",
        "settings.security": "Account Security",
        "settings.updatePass": "Update Password",
        "theme.light": "Light",
        "theme.dark": "Dark",
        "theme.lavender": "Lavender",
        "theme.cream": "Cream",
        "theme.ocean": "Ocean",
        "theme.forest": "Forest",
        "theme.sunset": "Sunset",
        "theme.rose": "Rose",
        "theme.midnight": "Midnight",
        "theme.noir": "Noir",
        "theme.plum": "Plum",
        "theme.nebula": "Nebula",
        "theme.oceanic": "Oceanic",
        "theme.ember": "Ember",
        "theme.forest-night": "Forest Night",
        "companion.robot": "Robot 🤖",
        "companion.cat": "Cat 🐱",
        "companion.bunny": "Bunny 🐰",
        "companion.fox": "Fox 🦊",
        "companion.panda": "Panda 🐼",
        "companion.elips": "Elpy · Lavender",
        "companion.mint": "Momo · Mint",
        "companion.peach": "Peachy · Peach",
        "companion.sky": "Sora · Sky",
        "companion.rose": "Lulu · Rose",
        "companion.gold": "Nova · Gold",
        "companion.chatPh": "Type a reply...",
        "companion.off": "Hide",
        "week.title": "This week's story",
        "week.entries": "stories",
        "week.words": "words",
        "week.tasks": "plans",
        "week.start": "Start",
        "paper.style": "Style",
        "paper.journalStyle": "Page style",
        "paper.color": "Color",
        "paper.line": "Lines",
        "paper.photo": "Photo",
        "paper.size": "Size",
        "paper.plain": "Plain white",
        "paper.grid": "Grid",
        "paper.lined": "Lined",
        "paper.dots": "Dotted",
        "paper.cream": "Cream",
        "settings.newPassPh": "New password",
        "settings.confirmPassPh": "Confirm new password",
        "footer.made": "Made with care."
    },
    es: {
        "auth.subtitle": "Un pequeño espacio para entenderte.",
        "auth.name": "Tu nombre",
        "auth.newPass": "Crea una contraseña",
        "auth.confirm": "Confirma la contraseña",
        "auth.pass": "Contraseña",
        "auth.create": "Crear cuenta",
        "auth.login": "Entrar",
        "intro.tagline": "Respira. Estás aquí.",
        "nav.home": "Inicio",
        "nav.diary": "Mi diario",
        "nav.journal": "Diario del día",
        "nav.calendar": "Calendario",
        "nav.mood": "Estado de ánimo",
        "nav.music": "Música",
        "nav.recap": "Resumen semanal",
        "nav.profile": "Mi perfil",
        "nav.settings": "Ajustes",
        "sidebar.caption": "TU ESPACIO PERSONAL",
        "sidebar.private": "Tu espacio privado",
        "sidebar.logout": "Salir ↗",
        "home.eyebrow": "UN NUEVO DÍA, UNA NUEVA PÁGINA",
        "home.welcome": "Bienvenido de nuevo,",
        "home.sub": "Pase lo que pase hoy, tienes un espacio para soltarlo.",
        "home.diaryEyebrow": "EXPRÉSATE",
        "home.diaryTitle": "Mi diario",
        "home.diarySub": "Deja que tus pensamientos encuentren sus propias palabras.",
        "home.journalEyebrow": "HAZ QUE CUENTE",
        "home.journalTitle": "Diario del día",
        "home.journalSub": "Organiza tu día, un pequeño paso a la vez.",
        "home.moodEyebrow": "CONECTA CONTIGO",
        "home.moodTitle": "Estado de ánimo",
        "home.moodSub": "¿Cómo te sientes hoy?",
        "home.musicEyebrow": "ENCUENTRA TU MOMENTO",
        "home.musicTitle": "Música",
        "home.musicSub": "Una pequeña banda sonora para tu día.",
        "home.reminderEyebrow": "UN PEQUEÑO RECORDATORIO",
        "home.reminderSub": "Un día a la vez.",
        "qt.eyebrow": "PENSAMIENTOS RÁPIDOS",
        "qt.title": "¿Qué tienes en mente?",
        "qt.history": "Historial",
        "qt.save": "Guardar",
        "qt.ph": "Escribe un pensamiento rápido...",
        "qt.write": "Escribir",
        "diary.eyebrow": "TU RINCÓN PRIVADO",
        "diary.title": "Mi diario",
        "diary.sub": "Un lugar donde puedes ser completamente tú.",
        "diary.dear": "Querido diario,",
        "diary.titlePh": "Dale un título a tu historia...",
        "diary.writePh": "Empieza a escribir lo que tengas en mente...",
        "diary.save": "Guardar entrada ↗",
        "diary.prev": "Historias anteriores",
        "journal.eyebrow": "PLANIFICA TUS PEQUEÑOS PASOS",
        "journal.title": "Diario del día",
        "journal.sub": "Los pequeños planes pueden hacer un día significativo.",
        "journal.today": "FECHA DE HOY",
        "journal.addTitle": "Añadir un recordatorio",
        "journal.addSub": "¿Qué te gustaría terminar?",
        "journal.ph": "Escribe tu actividad...",
        "journal.add": "Añadir recordatorio +",
        "journal.schedule": "Agenda de hoy",
        "calendar.eyebrow": "TUS PEQUEÑOS RECUERDOS",
        "calendar.title": "Calendario",
        "calendar.sub": "Cada día guarda una historia.",
        "mood.eyebrow": "¿CÓMO ESTÁS, DE VERDAD?",
        "mood.title": "Estado de ánimo",
        "mood.sub": "Todos los sentimientos merecen atención.",
        "mood.question": "¿Cómo te sientes hoy?",
        "mood.notePh": "¿Quieres decirte algo a ti mismo?",
        "mood.save": "Guardar el ánimo de hoy",
        "mood.history": "Tu historial de ánimo",
        "music.eyebrow": "BANDA SONORA DE TU MOMENTO",
        "music.title": "Música",
        "music.sub": "Deja que la música acompañe tus pensamientos.",
        "music.breathe": "RESPIRA",
        "music.bannerTitle": "Encuentra tu ritmo.",
        "music.bannerSub": "Elige una lista que vaya con tu momento.",
        "recap.eyebrow": "MIRA ATRÁS, CON CALMA",
        "recap.title": "Resumen semanal",
        "recap.sub": "Una pequeña reflexión sobre las palabras que escribiste.",
        "recap.week": "ESTA SEMANA",
        "recap.summaryTitle": "Resumen de tu historia",
        "recap.entries": "Entradas",
        "recap.words": "Palabras escritas",
        "recap.tasks": "Tareas completadas",
        "recap.recent": "Tus reflexiones recientes",
        "profile.eyebrow": "CONÓCETE",
        "profile.title": "Mi perfil",
        "profile.sub": "Tu espacio, tu identidad.",
        "profile.cover": "Fondo del perfil",
        "profile.change": "Cambiar foto",
        "profile.remove": "Quitar",
        "profile.member": "Miembro de ElipS",
        "profile.name": "Nombre visible",
        "profile.birthday": "Cumpleaños",
        "profile.save": "Guardar perfil",
        "settings.eyebrow": "HAZLO TUYO",
        "settings.title": "Ajustes",
        "settings.sub": "Ajusta tu espacio personal.",
        "settings.appearance": "Apariencia",
        "settings.theme": "Elige tu tema",
        "settings.language": "Idioma",
        "settings.langLabel": "Idioma de la interfaz",
        "settings.companion": "Compañero ElipS",
        "settings.character": "Personaje compañero",
        "settings.permission": "Permitir que la mascota lea y responda a lo que escribo",
        "settings.security": "Seguridad de la cuenta",
        "settings.updatePass": "Actualizar contraseña",
        "theme.light": "Claro",
        "theme.dark": "Oscuro",
        "theme.lavender": "Lavanda",
        "theme.cream": "Crema",
        "theme.ocean": "Océano",
        "theme.forest": "Bosque",
        "theme.sunset": "Atardecer",
        "theme.rose": "Rosa",
        "theme.midnight": "Medianoche",
        "theme.noir": "Negro",
        "theme.plum": "Ciruela",
        "theme.nebula": "Nebulosa",
        "theme.oceanic": "Oceánico",
        "theme.ember": "Brasa",
        "theme.forest-night": "Bosque nocturno",
        "companion.elips": "Elpy · Lavanda",
        "companion.mint": "Momo · Menta",
        "companion.peach": "Peachy · Melocotón",
        "companion.sky": "Sora · Cielo",
        "companion.rose": "Lulu · Rosa",
        "companion.gold": "Nova · Oro",
        "companion.chatPh": "Escribe una respuesta...",
        "companion.off": "Ocultar",
        "week.title": "La historia de esta semana",
        "week.entries": "historias",
        "week.words": "palabras",
        "week.tasks": "planes",
        "week.start": "Empezar",
        "paper.style": "Estilo",
        "paper.journalStyle": "Estilo de página",
        "paper.color": "Color",
        "paper.line": "Líneas",
        "paper.photo": "Foto",
        "paper.size": "Tamaño",
        "paper.plain": "Blanco liso",
        "paper.grid": "Cuadrícula",
        "paper.lined": "Rayado",
        "paper.dots": "Punteado",
        "paper.cream": "Crema",
        "settings.newPassPh": "Nueva contraseña",
        "settings.confirmPassPh": "Confirma la nueva contraseña",
        "footer.made": "Hecho con cariño."
    },
    ja: {
        "auth.subtitle": "自分を理解するための小さな場所。",
        "auth.name": "あなたの名前",
        "auth.newPass": "パスワードを作成",
        "auth.confirm": "パスワードを確認",
        "auth.pass": "パスワード",
        "auth.create": "アカウント作成",
        "auth.login": "ログイン",
        "intro.tagline": "深呼吸して。ここにいるよ。",
        "nav.home": "ホーム",
        "nav.diary": "マイ日記",
        "nav.journal": "デイリージャーナル",
        "nav.calendar": "カレンダー",
        "nav.mood": "気分トラッカー",
        "nav.music": "音楽",
        "nav.recap": "週間まとめ",
        "nav.profile": "マイプロフィール",
        "nav.settings": "設定",
        "sidebar.caption": "あなたのプライベート空間",
        "sidebar.private": "プライベートな場所",
        "sidebar.logout": "ログアウト ↗",
        "home.eyebrow": "新しい日、新しいページ",
        "home.welcome": "おかえりなさい、",
        "home.sub": "今日がどんな日でも、気持ちを置ける場所があるよ。",
        "home.diaryEyebrow": "自分を表現しよう",
        "home.diaryTitle": "マイ日記",
        "home.diarySub": "考えが自分の言葉を見つけるまで。",
        "home.journalEyebrow": "今日を意味ある日に",
        "home.journalTitle": "デイリージャーナル",
        "home.journalSub": "小さな一歩ずつ、一日を整えよう。",
        "home.moodEyebrow": "気持ちをチェック",
        "home.moodTitle": "気分トラッカー",
        "home.moodSub": "今日の気分はどう？",
        "home.musicEyebrow": "あなたの瞬間を見つけて",
        "home.musicTitle": "音楽",
        "home.musicSub": "今日のための小さな音楽。",
        "home.reminderEyebrow": "小さなリマインダー",
        "home.reminderSub": "一日ずつ進もう。",
        "qt.eyebrow": "クイックメモ",
        "qt.title": "今、頭の中にあることは？",
        "qt.history": "履歴",
        "qt.save": "保存",
        "qt.ph": "短い考えを書いてみよう...",
        "qt.write": "書く",
        "diary.eyebrow": "あなたのプライベートコーナー",
        "diary.title": "マイ日記",
        "diary.sub": "完全に自分でいられる場所。",
        "diary.dear": "日記へ、",
        "diary.titlePh": "物語にタイトルをつけて...",
        "diary.writePh": "思いついたことを書き始めよう...",
        "diary.save": "記録を保存 ↗",
        "diary.prev": "これまでの物語",
        "journal.eyebrow": "小さな一歩を計画しよう",
        "journal.title": "デイリージャーナル",
        "journal.sub": "小さな計画が意味のある一日を作るよ。",
        "journal.today": "今日の日付",
        "journal.addTitle": "リマインダーを追加",
        "journal.addSub": "何を終わらせたい？",
        "journal.ph": "活動を書いてみよう...",
        "journal.add": "リマインダーを追加 +",
        "journal.schedule": "今日の予定",
        "calendar.eyebrow": "小さな思い出",
        "calendar.title": "カレンダー",
        "calendar.sub": "毎日が物語を抱いているよ。",
        "mood.eyebrow": "本当は、どんな気持ち？",
        "mood.title": "気分トラッカー",
        "mood.sub": "どんな気持ちにも注目が必要だよ。",
        "mood.question": "今日の気分はどう？",
        "mood.notePh": "自分に何か伝えたい？",
        "mood.save": "今日の気分を保存",
        "mood.history": "気分の履歴",
        "music.eyebrow": "瞬間のサウンドトラック",
        "music.title": "音楽",
        "music.sub": "音楽に考えを寄り添わせよう。",
        "music.breathe": "深呼吸",
        "music.bannerTitle": "自分のリズムを見つけよう。",
        "music.bannerSub": "今の気分に合うプレイリストを選んでね。",
        "recap.eyebrow": "やさしく振り返ろう",
        "recap.title": "週間まとめ",
        "recap.sub": "書いた言葉の小さな振り返り。",
        "recap.week": "今週",
        "recap.summaryTitle": "あなたの物語のまとめ",
        "recap.entries": "日記",
        "recap.words": "書いた言葉",
        "recap.tasks": "完了した予定",
        "recap.recent": "最近の振り返り",
        "profile.eyebrow": "自分を知ろう",
        "profile.title": "マイプロフィール",
        "profile.sub": "あなたの場所、あなたのアイデンティティ。",
        "profile.cover": "プロフィール背景",
        "profile.change": "写真を変更",
        "profile.remove": "削除",
        "profile.member": "ElipSメンバー",
        "profile.name": "表示名",
        "profile.birthday": "誕生日",
        "profile.save": "プロフィールを保存",
        "settings.eyebrow": "自分らしく",
        "settings.title": "設定",
        "settings.sub": "プライベート空間を調整しよう。",
        "settings.appearance": "外観",
        "settings.theme": "テーマを選ぶ",
        "settings.language": "言語",
        "settings.langLabel": "表示言語",
        "settings.companion": "ElipSの相棒",
        "settings.character": "相棒キャラクター",
        "settings.permission": "マスコットが僕の文章を読んで反応してよい",
        "settings.security": "アカウントの安全",
        "settings.updatePass": "パスワードを更新",
        "theme.light": "ライト",
        "theme.dark": "ダーク",
        "theme.lavender": "ラベンダー",
        "theme.cream": "クリーム",
        "theme.ocean": "オーシャン",
        "theme.forest": "フォレスト",
        "theme.sunset": "サンセット",
        "theme.rose": "ローズ",
        "theme.midnight": "ミッドナイト",
        "theme.noir": "ノワール",
        "theme.plum": "プラム",
        "theme.nebula": "ネビュラ",
        "theme.oceanic": "オセアニック",
        "theme.ember": "エンバー",
        "theme.forest-night": "夜の森",
        "companion.elips": "エルピー · ラベンダー",
        "companion.mint": "モモ · ミント",
        "companion.peach": "ピーチー · ピーチ",
        "companion.sky": "ソラ · スカイ",
        "companion.rose": "ルル · ローズ",
        "companion.gold": "ノヴァ · ゴールド",
        "companion.chatPh": "返事を書いてね...",
        "companion.off": "隠す",
        "week.title": "今週の物語",
        "week.entries": "物語",
        "week.words": "言葉",
        "week.tasks": "予定",
        "week.start": "はじめる",
        "paper.style": "スタイル",
        "paper.journalStyle": "ページスタイル",
        "paper.color": "色",
        "paper.line": "ライン",
        "paper.photo": "写真",
        "paper.size": "サイズ",
        "paper.plain": "白紙",
        "paper.grid": "方眼",
        "paper.lined": "罫線",
        "paper.dots": "ドット",
        "paper.cream": "クリーム",
        "settings.newPassPh": "新しいパスワード",
        "settings.confirmPassPh": "新しいパスワードを確認",
        "footer.made": "心を込めて。"
    }
};

function t(key) {
    const dict = I18N[lang] || I18N.id;
    if (dict[key] !== undefined) return dict[key];
    if (I18N.en[key] !== undefined) return I18N.en[key];
    if (I18N.id[key] !== undefined) return I18N.id[key];
    return key;
}

function changeLanguage(value) {
    lang = I18N[value] ? value : "id";
    localStorage.setItem("elipsLang", lang);
    applyLanguage();
    toast(pick4(
        "Bahasa diubah ke Indonesia.",
        "Language switched to English.",
        "Idioma cambiado a español.",
        "日本語に切り替えたよ。"
    ));
}

const LANGUAGE_MAP = [
    [".auth-card .subtitle", "auth.subtitle"],
    ["#registerName", "auth.name", "ph"],
    ["#registerPassword", "auth.newPass", "ph"],
    ["#confirmPassword", "auth.confirm", "ph"],
    ["#registerFields > button", "auth.create"],
    ["#loginName", "auth.name", "ph"],
    ["#loginPassword", "auth.pass", "ph"],
    ["#loginFields > button", "auth.login"],
    [".intro-content p", "intro.tagline"],
    [".nav-item[data-page='home'] span", "nav.home"],
    [".nav-item[data-page='diary'] span", "nav.diary"],
    [".nav-item[data-page='journal'] span", "nav.journal"],
    [".nav-item[data-page='calendar'] span", "nav.calendar"],
    [".nav-item[data-page='mood'] span", "nav.mood"],
    [".nav-item[data-page='music'] span", "nav.music"],
    [".nav-item[data-page='recap'] span", "nav.recap"],
    [".nav-item[data-page='profile'] span", "nav.profile"],
    [".nav-item[data-page='settings'] span", "nav.settings"],
    [".side-caption", "sidebar.caption"],
    [".user-mini small", "sidebar.private"],
    [".logout", "sidebar.logout"],
    [".welcome .eyebrow", "home.eyebrow"],
    [".welcome h1", "home.welcome", "first"],
    [".welcome > p", "home.sub"],
    [".diary-card .eyebrow", "home.diaryEyebrow"],
    [".diary-card h2", "home.diaryTitle"],
    [".diary-card p", "home.diarySub"],
    [".journal-card .eyebrow", "home.journalEyebrow"],
    [".journal-card h2", "home.journalTitle"],
    [".journal-card p", "home.journalSub"],
    [".mood-card .eyebrow", "home.moodEyebrow"],
    [".mood-card h2", "home.moodTitle"],
    [".mood-card p", "home.moodSub"],
    [".music-card .eyebrow", "home.musicEyebrow"],
    [".music-card h2", "home.musicTitle"],
    [".music-card p", "home.musicSub"],
    [".quote-card .eyebrow", "home.reminderEyebrow"],
    [".quote-card p", "home.reminderSub"],
    [".qt-tab[data-qt-tab='write']", "qt.write"],
    [".qt-tab[data-qt-tab='history']", "qt.history"],
    ["#thoughtInput", "qt.ph", "ph"],
    [".qt-foot .primary-button", "qt.save"],
    ["#diary .page-heading .eyebrow", "diary.eyebrow"],
    ["#diary .page-heading h1", "diary.title", "first"],
    ["#diary .page-heading p", "diary.sub"],
    [".paper-header span:last-child", "diary.dear"],
    ["#diaryTitle", "diary.titlePh", "ph"],
    ["#diaryContent", "diary.writePh", "ph"],
    [".paper-footer button", "diary.save", "first"],
    ["#diary .section-title h2", "diary.prev"],
    ["#journal .page-heading .eyebrow", "journal.eyebrow"],
    ["#journal .page-heading h1", "journal.title", "first"],
    ["#journal .page-heading p", "journal.sub"],
    [".journal-date-card .eyebrow", "journal.today"],
    [".journal-layout .panel:first-child h2", "journal.addTitle"],
    [".journal-layout .panel:first-child > p", "journal.addSub"],
    ["#taskName", "journal.ph", "ph"],
    [".journal-layout .panel:first-child .primary-button", "journal.add"],
    [".journal-layout .panel:last-child h2", "journal.schedule"],
    ["#calendar .page-heading .eyebrow", "calendar.eyebrow"],
    ["#calendar .page-heading h1", "calendar.title", "first"],
    ["#calendar .page-heading p", "calendar.sub"],
    ["#mood .page-heading .eyebrow", "mood.eyebrow"],
    ["#mood .page-heading h1", "mood.title", "first"],
    ["#mood .page-heading p", "mood.sub"],
    [".mood-panel h2", "mood.question"],
    ["#moodNote", "mood.notePh", "ph"],
    [".mood-panel .primary-button", "mood.save"],
    ["#mood .section-title h2", "mood.history"],
    ["#music .page-heading .eyebrow", "music.eyebrow"],
    ["#music .page-heading h1", "music.title", "first"],
    ["#music .page-heading p", "music.sub"],
    [".music-banner .eyebrow", "music.breathe"],
    [".music-banner h2", "music.bannerTitle"],
    [".music-banner p", "music.bannerSub"],
    ["#recap .page-heading .eyebrow", "recap.eyebrow"],
    ["#recap .page-heading h1", "recap.title", "first"],
    ["#recap .page-heading p", "recap.sub"],
    [".weekly-summary .eyebrow", "recap.week"],
    [".weekly-summary h2", "recap.summaryTitle"],
    [".recap-stats .panel:nth-child(1) span", "recap.entries"],
    [".recap-stats .panel:nth-child(2) span", "recap.words"],
    [".recap-stats .panel:nth-child(3) span", "recap.tasks"],
    ["#recentPanel h2", "recap.recent"],
    ["#profile .page-heading .eyebrow", "profile.eyebrow"],
    ["#profile .page-heading h1", "profile.title", "first"],
    ["#profile .page-heading p", "profile.sub"],
    [".profile-cover-hint", "profile.cover"],
    [".profile-cover-btn", "profile.change", "first"],
    ["#coverRemove", "profile.remove"],
    [".profile-panel > p", "profile.member"],
    [".profile-panel > label:nth-of-type(1)", "profile.name"],
    [".profile-panel > label:nth-of-type(2)", "profile.birthday"],
    [".profile-panel > .primary-button", "profile.save"],
    ["#settings .page-heading .eyebrow", "settings.eyebrow"],
    ["#settings .page-heading h1", "settings.title", "first"],
    ["#settings .page-heading p", "settings.sub"],
    [".settings-panel h2:nth-of-type(1)", "settings.appearance"],
    [".settings-panel > label:nth-of-type(1)", "settings.theme"],
    [".settings-panel h2:nth-of-type(2)", "settings.language"],
    [".settings-panel > label:nth-of-type(2)", "settings.langLabel"],
    [".settings-panel h2:nth-of-type(3)", "settings.companion"],
    [".settings-panel > label:nth-of-type(3)", "settings.character"],
    [".toggle-row span", "settings.permission"],
    [".settings-panel h2:nth-of-type(4)", "settings.security"],
    ["#newPassword", "settings.newPassPh", "ph"],
    ["#confirmNewPassword", "settings.confirmPassPh", "ph"],
    ["#settings .settings-panel > .primary-button", "settings.updatePass"],
    ["#themeSelect option[value='light']", "theme.light"],
    ["#themeSelect option[value='dark']", "theme.dark"],
    ["#themeSelect option[value='lavender']", "theme.lavender"],
    ["#themeSelect option[value='cream']", "theme.cream"],
    ["#themeSelect option[value='ocean']", "theme.ocean"],
    ["#themeSelect option[value='forest']", "theme.forest"],
    ["#themeSelect option[value='sunset']", "theme.sunset"],
    ["#themeSelect option[value='rose']", "theme.rose"],
    ["#themeSelect option[value='midnight']", "theme.midnight"],
    ["#themeSelect option[value='noir']", "theme.noir"],
    ["#themeSelect option[value='plum']", "theme.plum"],
    ["#themeSelect option[value='nebula']", "theme.nebula"],
    ["#themeSelect option[value='oceanic']", "theme.oceanic"],
    ["#themeSelect option[value='ember']", "theme.ember"],
    ["#themeSelect option[value='forest-night']", "theme.forest-night"],
    ["#companionSelect option[value='elips']", "companion.elips"],
    ["#companionSelect option[value='mint']", "companion.mint"],
    ["#companionSelect option[value='peach']", "companion.peach"],
    ["#companionSelect option[value='sky']", "companion.sky"],
    ["#companionSelect option[value='rose']", "companion.rose"],
    ["#companionSelect option[value='gold']", "companion.gold"],
    ["#companionSelect option[value='off']", "companion.off"],
    ["#companionInput", "companion.chatPh", "ph"],
    ["#diary .pt-label", "paper.style"],
    ["#journal .pt-label", "paper.journalStyle"],
    [".paper-toolbar .pt-color", "paper.color", "first"],
    [".paper-toolbar .pt-upload", "paper.photo", "first"],
    [".paper-toolbar .pt-size", "paper.size", "first"],
    ["select[id$='PaperStyle'] option[value='plain']", "paper.plain"],
    ["select[id$='PaperStyle'] option[value='grid']", "paper.grid"],
    ["select[id$='PaperStyle'] option[value='lined']", "paper.lined"],
    ["select[id$='PaperStyle'] option[value='dots']", "paper.dots"],
    ["select[id$='PaperStyle'] option[value='cream']", "paper.cream"],
    [".week-card h1", "week.title"],
    [".week-stats div:nth-child(1) span", "week.entries"],
    [".week-stats div:nth-child(2) span", "week.words"],
    [".week-stats div:nth-child(3) span", "week.tasks"],
    [".week-card .primary-button", "week.start"],
    ["footer", "footer.made", "first"]
];

function applyLanguage() {
    const titles = {
        id: "ElipS — Ruang Pribadimu",
        en: "ElipS — Your Personal Space",
        es: "ElipS — Tu espacio personal",
        ja: "ElipS — あなたのプライベート空間"
    };

    document.documentElement.lang = lang;
    document.title = titles[lang] || titles.en;

    LANGUAGE_MAP.forEach(entry => {
        const selector = entry[0];
        const key = entry[1];
        const mode = entry[2] || "text";

        document.querySelectorAll(selector).forEach(el => {
            if (mode === "ph") {
                el.placeholder = t(key);
            } else if (mode === "first" && el.firstChild) {
                el.firstChild.nodeValue = t(key);
            } else {
                el.textContent = t(key);
            }
        });
    });

    const select = $("langSelect");
    if (select) select.value = lang;

    updateDates();
    dailyQuote();

    if (currentUser && getAccount()) {
        renderThoughts();
        renderCalendar();
        renderRecap();
    }
}

applyLanguage();

// =========================================
// ELIPS 4.0 — jam dinding intro, quote art,
// preset warna, kunci riwayat, crop foto,
// app launcher, ekspresi + peluk + chat
// berkelanjutan
// =========================================

const companionChatLog = {
    mood: "calm",
    turns: 0,
    sadStreak: 0,
    lastReply: ""
};

/* ---------- JAM DINDING INTRO ---------- */

function startIntroWallClock() {
    const wall = $("introWall");
    const hourHand = $("iwHour");
    const minuteHand = $("iwMinute");
    const secondHand = $("iwSecond");
    if (!wall || !hourHand || !minuteHand || !secondHand) return;

    wall.classList.remove("zoom");
    const started = performance.now();

    const tick = now => {
        const time = new Date();
        const seconds = time.getSeconds() + time.getMilliseconds() / 1000;
        const minutes = time.getMinutes() + seconds / 60;
        const hours = (time.getHours() % 12) + minutes / 60;

        secondHand.style.transform = "rotate(" + (seconds * 6) + "deg)";
        minuteHand.style.transform = "rotate(" + (minutes * 6) + "deg)";
        hourHand.style.transform = "rotate(" + (hours * 30) + "deg)";

        if (now - started < 1850) requestAnimationFrame(tick);
    };

    tick(started);
    setTimeout(() => wall.classList.add("zoom"), 1050);
}

const baseEnterApp40 = enterApp;
enterApp = function () {
    baseEnterApp40();
    startIntroWallClock();
};

/* ---------- QUOTE + GAMBAR HARIAN ---------- */

function quoteArt(index) {
    const arts = [
        "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 460 340'><defs><linearGradient id='qa1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#f9dcc8'/><stop offset='.55' stop-color='#f2c9dc'/><stop offset='1' stop-color='#cdb6f7'/></linearGradient></defs><rect width='460' height='340' fill='url(#qa1)'/><circle cx='230' cy='208' r='86' fill='#ffe9c2' opacity='.35'/><circle cx='230' cy='208' r='56' fill='#ffe6b0'/><path d='M0 248 Q110 208 226 246 T460 236 V340 H0Z' fill='#8a76b8' opacity='.55'/><path d='M0 282 Q132 244 258 284 T460 272 V340 H0Z' fill='#59478a'/><path d='M330 120 q10 -14 20 0 q10 -14 20 0' fill='none' stroke='#8a76b8' stroke-width='3' stroke-linecap='round'/><path d='M282 146 q8 -11 16 0 q8 -11 16 0' fill='none' stroke='#8a76b8' stroke-width='2.5' stroke-linecap='round'/></svg>",
        "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 460 340'><defs><linearGradient id='qa2' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#eef8e8'/><stop offset='1' stop-color='#a9dcc4'/></linearGradient></defs><rect width='460' height='340' fill='url(#qa2)'/><circle cx='352' cy='96' r='42' fill='#ffe9a8' opacity='.85'/><path d='M60 300 H150 V252 H230 V204 H310 V156 H390 V108' fill='none' stroke='#4e8a6d' stroke-width='18' stroke-linecap='round' stroke-linejoin='round' opacity='.3'/><path d='M60 300 H150 V252 H230 V204 H310 V156 H390 V108' fill='none' stroke='#3f7a5e' stroke-width='9' stroke-linecap='round' stroke-linejoin='round'/><circle cx='390' cy='84' r='15' fill='#3f7a5e'/><path d='M390 68 q-4 -18 10 -26 q4 16 -10 26Z' fill='#5ca57f'/></svg>",
        "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 460 340'><defs><linearGradient id='qa3' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#2b2244'/><stop offset='1' stop-color='#5c4a85'/></linearGradient></defs><rect width='460' height='340' fill='url(#qa3)'/><circle cx='300' cy='108' r='52' fill='#ffe9b8'/><circle cx='280' cy='96' r='48' fill='#2b2244'/><circle cx='120' cy='80' r='3' fill='#ffe9b8'/><circle cx='164' cy='140' r='2.5' fill='#ffe9b8'/><circle cx='212' cy='70' r='2' fill='#ffe9b8'/><circle cx='86' cy='156' r='2' fill='#ffe9b8'/><path d='M0 292 q90 -34 180 -6 t280 -2 V340 H0Z' fill='#3a2d5c'/><path d='M290 238 q60 -28 122 0 q-16 34 -61 34 q-45 0 -61 -34Z' fill='#463a6b' opacity='.85'/></svg>",
        "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 460 340'><defs><linearGradient id='qa4' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#ffe6ee'/><stop offset='1' stop-color='#f3bfd8'/></linearGradient></defs><rect width='460' height='340' fill='url(#qa4)'/><rect x='72' y='96' width='190' height='118' rx='26' fill='#fff8fb'/><path d='M110 212 v36 l36 -36Z' fill='#fff8fb'/><circle cx='132' cy='155' r='9' fill='#e58bb2'/><circle cx='167' cy='155' r='9' fill='#e58bb2'/><circle cx='202' cy='155' r='9' fill='#e58bb2'/><rect x='250' y='150' width='150' height='96' rx='24' fill='#e58bb2'/><path d='M368 244 v31 l-29 -31Z' fill='#e58bb2'/><path d='M308 198 c-14 -22 16 -34 22 -14 c6 -20 36 -8 22 14 c-8 14 -22 22 -22 22 c0 0 -14 -8 -22 -22Z' fill='#fff8fb'/></svg>",
        "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 460 340'><defs><linearGradient id='qa5' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#f2ecff'/><stop offset='1' stop-color='#cbbcf2'/></linearGradient></defs><rect width='460' height='340' fill='url(#qa5)'/><path d='M0 300 C 90 250, 130 330, 210 280 S 350 210, 460 250 V340 H0Z' fill='#b5a3e4' opacity='.5'/><path d='M40 328 C 120 288, 150 320, 210 292 S 330 236, 430 264' fill='none' stroke='#7f6fb5' stroke-width='7' stroke-dasharray='2 16' stroke-linecap='round'/><circle cx='210' cy='286' r='12' fill='#59478a'/><rect x='203' y='298' width='14' height='18' rx='7' fill='#59478a'/><circle cx='355' cy='120' r='34' fill='#ffe9c2' opacity='.85'/></svg>",
        "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 460 340'><defs><linearGradient id='qa6' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#fff2dd'/><stop offset='1' stop-color='#ffcfa6'/></linearGradient></defs><rect width='460' height='340' fill='url(#qa6)'/><circle cx='230' cy='236' r='92' fill='#ffd88f'/><g stroke='#f2b56f' stroke-width='5' stroke-linecap='round' opacity='.8'><path d='M230 92 v30'/><path d='M132 128 l20 22'/><path d='M328 128 l-20 22'/><path d='M96 210 h30'/><path d='M334 210 h30'/></g><path d='M0 250 H460 V340 H0Z' fill='#e59a63' opacity='.3'/><path d='M0 284 H460 V340 H0Z' fill='#b46f46' opacity='.5'/></svg>",
        "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 460 340'><defs><linearGradient id='qa7' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#eaf8ec'/><stop offset='1' stop-color='#bfe6cd'/></linearGradient></defs><rect width='460' height='340' fill='url(#qa7)'/><path d='M140 300 h180 l-22 -84 h-136Z' fill='#c98a63'/><rect x='126' y='214' width='208' height='22' rx='11' fill='#b3744f'/><path d='M230 220 V128' stroke='#4e8a6d' stroke-width='9' stroke-linecap='round'/><path d='M230 170 q-52 -8 -62 -52 q54 6 62 52Z' fill='#5ca57f'/><path d='M232 196 q52 -10 60 -54 q-54 8 -60 54Z' fill='#78bf95'/><path d='M230 152 q-6 -44 26 -70 q18 40 -26 70Z' fill='#4e8a6d'/><circle cx='350' cy='92' r='26' fill='#ffe9a8' opacity='.8'/></svg>"
    ];

    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(arts[index % arts.length]);
}

dailyQuote = function () {
    const quotes = lang === "id" ? [
        "Kamu tidak harus menyelesaikan semuanya hari ini.",
        "Kemajuan kecil tetap kemajuan.",
        "Beri dirimu izin untuk beristirahat.",
        "Perasaanmu layak didengar.",
        "Tidak apa-apa melakukannya perlahan.",
        "Setiap hari baru adalah awal lagi.",
        "Kamu boleh tumbuh dengan caramu sendiri."
    ] : [
        "You don't have to figure everything out today.",
        "Small progress is still progress.",
        "Give yourself permission to rest.",
        "Your feelings deserve to be heard.",
        "It's okay to take things slowly.",
        "Every new day is another beginning.",
        "You are allowed to grow at your own pace."
    ];

    const index = Math.floor(Date.now() / 86400000) % quotes.length;
    const quoteEl = $("dailyQuote");
    if (quoteEl) quoteEl.textContent = quotes[index];

    const image = $("quoteImage");
    if (image) {
        image.src = quoteArt(index);
        image.alt = quotes[index];
    }
};

/* ---------- PRESET WARNA KERTAS ---------- */

function applyPaperPreset(page, bg, line) {
    const all = paperState();
    const current = all[page] || {};
    current.bg = bg;
    current.line = line;
    all[page] = current;
    storePaper(all);
    applyPaper(page);
}

/* ---------- KUNCI RIWAYAT DIARI ---------- */

let diaryUnlocked = false;

function openDiaryLock() {
    if (diaryUnlocked) {
        diaryUnlocked = false;
        renderDiaries();
        return;
    }

    const overlay = $("diaryLock");
    const input = $("diaryPassword");
    const error = $("diaryLockError");
    if (!overlay) return;

    if (input) input.value = "";
    if (error) error.classList.add("hidden");
    overlay.classList.remove("hidden");
    if (input) setTimeout(() => input.focus(), 80);
}

function closeDiaryLock() {
    const overlay = $("diaryLock");
    if (overlay) overlay.classList.add("hidden");
}

async function verifyDiaryPassword() {
    const account = getAccount();
    const input = $("diaryPassword");
    const error = $("diaryLockError");

    if (!account) {
        location.reload();
        return;
    }

    const value = input ? input.value : "";
    if (!value) {
        if (error) error.classList.remove("hidden");
        return;
    }

    const hash = await hashPassword(value);
    if (hash !== account.passwordHash) {
        if (error) error.classList.remove("hidden");
        if (input) {
            input.value = "";
            input.focus();
        }
        return;
    }

    diaryUnlocked = true;
    closeDiaryLock();
    renderDiaries();
    toast(pick4(
        "Riwayat cerita terbuka.",
        "Story history unlocked.",
        "Historial de historias desbloqueado.",
        "物語の履歴を開いたよ。"
    ));
}

const baseRenderDiaries40 = renderDiaries;
renderDiaries = function () {
    const box = $("diaryHistory");
    const button = $("diaryLockBtn");

    if (!diaryUnlocked) {
        if (button) {
            button.textContent = pick4("🔒 Buka Riwayat", "🔒 Unlock history", "🔒 Abrir historial", "🔒 履歴を開く");
        }
        if (box) {
            box.innerHTML = '<div class="history-locked">' +
                '<span class="lock-icon">🔒</span>' +
                '<p>' + pick4(
                    "Riwayat ceritamu terkunci. Masukkan password akun untuk membukanya.",
                    "Your story history is locked. Enter your account password to open it.",
                    "Tu historial está bloqueado. Escribe la contraseña de tu cuenta para abrirlo.",
                    "物語の履歴はロックされているよ。アカウントのパスワードを入れて開いてね。"
                ) + "</p>" +
                '<button type="button" onclick="openDiaryLock()">' + pick4(
                    "Buka Riwayat",
                    "Unlock history",
                    "Abrir historial",
                    "履歴を開く"
                ) + "</button>" +
                "</div>";
        }
        return;
    }

    if (button) {
        button.textContent = pick4("🔓 Riwayat Terbuka", "🔓 History unlocked", "🔓 Historial abierto", "🔓 履歴は開いてるよ");
    }
    baseRenderDiaries40();
};

/* ---------- CROP FOTO PROFIL & BACKGROUND ---------- */

const cropState = {
    image: null,
    mode: "avatar",
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    baseScale: 1
};

function openCrop(file, mode) {
    const canvas = $("cropCanvas");
    const overlay = $("cropOverlay");
    if (!canvas || !overlay) return;

    const reader = new FileReader();
    reader.onload = () => {
        const image = new Image();
        image.onload = () => {
            cropState.image = image;
            cropState.mode = mode === "cover" ? "cover" : "avatar";
            cropState.zoom = 1;
            cropState.offsetX = 0;
            cropState.offsetY = 0;

            canvas.width = cropState.mode === "avatar" ? 400 : 600;
            canvas.height = cropState.mode === "avatar" ? 400 : 200;
            cropState.baseScale = Math.max(canvas.width / image.width, canvas.height / image.height);

            const zoom = $("cropZoom");
            if (zoom) zoom.value = "1";

            const title = $("cropTitle");
            if (title) {
                title.textContent = cropState.mode === "avatar"
                    ? pick4("Atur foto profil", "Adjust profile photo", "Ajusta tu foto de perfil", "プロフィール写真を調整")
                    : pick4("Atur background profil", "Adjust profile background", "Ajusta el fondo del perfil", "プロフィール背景を調整");
            }

            drawCrop();
            overlay.classList.remove("hidden");
        };
        image.onerror = () => toast(pick4(
            "Gagal membaca gambar.",
            "Failed to read the image.",
            "No se pudo leer la imagen.",
            "画像を読み込めませんでした。"
        ));
        image.src = reader.result;
    };
    reader.readAsDataURL(file);
}

function drawCrop() {
    const canvas = $("cropCanvas");
    if (!canvas || !cropState.image) return;

    const ctx = canvas.getContext("2d");
    const image = cropState.image;
    const scale = cropState.baseScale * cropState.zoom;
    const width = image.width * scale;
    const height = image.height * scale;

    let left = (canvas.width - width) / 2 + cropState.offsetX;
    let top = (canvas.height - height) / 2 + cropState.offsetY;

    if (width <= canvas.width) {
        left = (canvas.width - width) / 2;
        cropState.offsetX = 0;
    } else {
        left = Math.min(0, Math.max(canvas.width - width, left));
        cropState.offsetX = left - (canvas.width - width) / 2;
    }

    if (height <= canvas.height) {
        top = (canvas.height - height) / 2;
        cropState.offsetY = 0;
    } else {
        top = Math.min(0, Math.max(canvas.height - height, top));
        cropState.offsetY = top - (canvas.height - height) / 2;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#14101f";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, left, top, width, height);

    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
}

function closeCrop() {
    const overlay = $("cropOverlay");
    if (overlay) overlay.classList.add("hidden");
    cropState.image = null;
}

function applyCrop() {
    const canvas = $("cropCanvas");
    if (!canvas || !cropState.image) return;

    const isAvatar = cropState.mode === "avatar";
    const output = document.createElement("canvas");
    output.width = isAvatar ? 320 : 1200;
    output.height = isAvatar ? 320 : 400;

    let data;
    try {
        output.getContext("2d").drawImage(canvas, 0, 0, output.width, output.height);
        data = output.toDataURL("image/jpeg", isAvatar ? 0.85 : 0.82);
    } catch (error) {
        toast(pick4(
            "Foto terlalu besar untuk disimpan.",
            "The photo is too large to save.",
            "La foto es demasiado grande para guardarla.",
            "画像が大きすぎて保存できません。"
        ));
        return;
    }

    const account = getAccount();
    if (!account) return;

    if (isAvatar) account.avatar = data;
    else account.cover = data;

    try {
        localStorage.setItem("elipsAccount_" + currentUser, JSON.stringify(account));
    } catch (error) {
        toast(pick4(
            "Penyimpanan penuh. Coba foto lain.",
            "Storage is full. Try another photo.",
            "El almacenamiento está lleno. Prueba otra foto.",
            "保存容量がいっぱいだよ。別の写真を試してね。"
        ));
        return;
    }

    closeCrop();
    loadProfile();
    toast(isAvatar
        ? pick4("Foto profil diperbarui.", "Profile photo updated.", "Foto de perfil actualizada.", "プロフィール写真を更新したよ。")
        : pick4("Background profil diperbarui.", "Profile background updated.", "Fondo del perfil actualizado.", "プロフィール背景を更新したよ。"));

    companionSay(pick4(
        "Keren! Profilmu makin terasa seperti kamu. ✨",
        "Love it! Your profile feels more like you. ✨",
        "¡Me encanta! Tu perfil se siente más tú. ✨",
        "いいね！もっと君らしくなったよ。✨"
    ));
}

function initCropEvents() {
    const canvas = $("cropCanvas");
    if (!canvas || canvas.dataset.cropReady) return;
    canvas.dataset.cropReady = "1";

    const zoom = $("cropZoom");
    if (zoom) {
        zoom.addEventListener("input", () => {
            cropState.zoom = Number(zoom.value) || 1;
            drawCrop();
        });
    }

    let drag = null;

    canvas.addEventListener("pointerdown", event => {
        if (!cropState.image) return;
        drag = {
            x: event.clientX,
            y: event.clientY,
            ox: cropState.offsetX,
            oy: cropState.offsetY
        };
        try { canvas.setPointerCapture(event.pointerId); } catch (error) {}
        event.preventDefault();
    });

    canvas.addEventListener("pointermove", event => {
        if (!drag) return;
        const rect = canvas.getBoundingClientRect();
        const ratio = rect.width ? canvas.width / rect.width : 1;
        cropState.offsetX = drag.ox + (event.clientX - drag.x) * ratio;
        cropState.offsetY = drag.oy + (event.clientY - drag.y) * ratio;
        drawCrop();
    });

    const end = () => { drag = null; };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);

    const diaryLock = $("diaryLock");
    if (diaryLock) {
        diaryLock.addEventListener("click", event => {
            if (event.target === diaryLock) closeDiaryLock();
        });
    }

    const cropOverlay = $("cropOverlay");
    if (cropOverlay) {
        cropOverlay.addEventListener("click", event => {
            if (event.target === cropOverlay) closeCrop();
        });
    }
}

uploadAvatar = function (input) {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
        toast(pick4("Pilih file gambar ya.", "Please choose an image file.", "Elige un archivo de imagen, por favor.", "画像ファイルを選んでね。"));
        return;
    }
    openCrop(file, "avatar");
};

uploadCover = function (input) {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
        toast(pick4("Pilih file gambar ya.", "Please choose an image file.", "Elige un archivo de imagen, por favor.", "画像ファイルを選んでね。"));
        return;
    }
    openCrop(file, "cover");
};

/* ---------- BUKA APLIKASI EKSTERNAL ---------- */

function openApp(target) {
    if (!target) return;

    if (/^https?:/i.test(target)) {
        const win = window.open(target, "_blank", "noopener");
        if (!win) {
            toast(pick4(
                "Izinkan pop-up untuk membuka aplikasi.",
                "Allow pop-ups to open the app.",
                "Permite ventanas emergentes para abrir la app.",
                "アプリを開くにはポップアップを許可してね。"
            ));
        }
        return;
    }

    try {
        const frame = document.createElement("iframe");
        frame.style.display = "none";
        frame.src = target;
        document.body.appendChild(frame);
        setTimeout(() => frame.remove(), 1500);
        toast(pick4(
            "Mencoba membuka aplikasi…",
            "Trying to open the app…",
            "Intentando abrir la app…",
            "アプリを開いてみるね…"
        ));
    } catch (error) {
        toast(pick4(
            "Aplikasi tidak bisa dibuka dari browser. Coba buka manual.",
            "The app can't be opened from the browser. Open it manually.",
            "La app no se puede abrir desde el navegador. Ábrela manualmente.",
            "ブラウザからは開けません。手動で開いてね。"
        ));
    }
}

/* ---------- EKSPRESI TEMAN ELIPS ---------- */

setCompanionMood = function (mood) {
    const el = $("companion");
    if (!el) return;

    const value = mood === "happy" || mood === "sad" ? mood : "calm";

    el.dataset.mood = value;
    el.classList.remove("thinking");
    el.classList.remove("fx-happy", "fx-sad", "fx-calm");
    el.classList.add("fx-" + value);
    companionChatLog.mood = value;
};

function pokeCompanion() {
    const el = $("companion");
    if (!el) return;

    el.classList.remove("poked");
    void el.offsetWidth;
    el.classList.add("poked");

    clearTimeout(pokeCompanion.timer);
    pokeCompanion.timer = setTimeout(() => el.classList.remove("poked"), 620);
}

function companionHug(text) {
    const el = $("companion");
    if (!el) return;

    el.classList.add("hugging");
    setCompanionMood("happy");
    companionSay(text || pick4(
        "Sini, aku peluk. Kamu nggak sendirian. 🫂",
        "Come here, a hug for you. You're not alone. 🫂",
        "Ven, te abrazo. No estás solo. 🫂",
        "ほら、ハグだよ。ひとりじゃないよ。🫂"
    ), 5200, true);

    clearTimeout(companionHug.timer);
    companionHug.timer = setTimeout(() => el.classList.remove("hugging"), 4500);
}

function initCompanionFeel() {
    const el = $("companion");
    if (!el || el.dataset.feelReady) return;
    el.dataset.feelReady = "1";

    el.addEventListener("pointerdown", event => {
        if (event.target.closest(".companion-bubble")) event.stopPropagation();
    }, true);

    el.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        if (event.target.closest(".companion-bubble")) return;
        pokeCompanion();
    });
}

/* ---------- CHAT YANG BERKELANJUTAN ---------- */

buildCompanionReply = function (message) {
    const raw = String(message || "").trim();
    const low = raw.toLowerCase();
    const tokens = low.split(/[\s,.!?;:()"'\[\]{}]+/).filter(Boolean);
    const has = words => words.some(word => low.includes(word));
    const hasToken = words => words.some(word => tokens.includes(word));
    const sentiment = analyzeSentiment(raw);
    const account = getAccount();
    const name = account && account.name ? String(account.name).split(" ")[0] : "";

    if (sentiment === "sad") companionChatLog.sadStreak += 1;
    else if (sentiment === "happy") companionChatLog.sadStreak = 0;

    const done = (mood, text) => {
        let value = text;
        if (value === companionChatLog.lastReply) {
            value += " " + pick4(
                "Aku masih di sini, kok.",
                "I'm still right here.",
                "Sigo aquí.",
                "まだここにいるよ。"
            );
        }
        return { mood, text: value };
    };

    if (has(["peluk", "hug", "abraz", "ハグ", "抱"])) {
        return {
            mood: "happy",
            hug: true,
            text: pick4(
                "Sini" + (name ? ", " + name : "") + ", aku peluk erat. Kamu nggak sendirian. 🫂",
                "Come here" + (name ? ", " + name : "") + " — a big hug. You're not alone. 🫂",
                "Ven" + (name ? ", " + name : "") + " — un abrazo fuerte. No estás solo. 🫂",
                "ほら" + (name ? "、" + name : "") + "。ぎゅっ。ひとりじゃないよ。🫂"
            )
        };
    }

    if (has([
        "selamat pagi", "selamat siang", "selamat malam",
        "halo", "hola", "ohayo", "konnichiwa", "こんにちは", "おはよう"
    ]) || hasToken(["hi", "hey", "hai", "hello"])) {
        const variants = [
            pick4(
                "Hai" + (name ? ", " + name : "") + "! Aku senang kamu mampir. Gimana harimu sejauh ini?",
                "Hi" + (name ? ", " + name : "") + "! I'm glad you stopped by. How's your day going so far?",
                "¡Hola" + (name ? ", " + name : "") + "! Me alegra que estés aquí. ¿Cómo va tu día?",
                "こんにちは" + (name ? "、" + name : "") + "！来てくれてうれしいよ。今日はどんな感じ？"
            ),
            pick4(
                "Hai lagi! Aku masih di sini, kok.",
                "Hi again! I'm still right here.",
                "¡Hola de nuevo! Sigo aquí.",
                "また会えたね！まだここにいるよ。"
            )
        ];
        return done("happy", variants[(companionChatLog.turns - 1) % 2]);
    }

    if (has(["apa kabar", "how are you", "cómo estás", "como estas", "genki", "元気"])) {
        return done("happy", pick4(
            "Aku selalu senang kalau kamu datang. Kamu sendiri gimana?",
            "I'm always happy when you show up. How about you?",
            "Siempre soy feliz cuando apareces. ¿Y tú?",
            "君が来てくれると、いつもうれしいよ。君はどう？"
        ));
    }

    if (has(["siapa kamu", "who are you", "namamu", "your name", "quién eres", "quien eres", "dare", "だれ", "名前"])) {
        return done("happy", pick4(
            "Aku teman kecilmu di ElipS — bentuknya elips, hatinya besar buat kamu.",
            "I'm your little companion in ElipS — an ellipse with a big heart for you.",
            "Soy tu pequeño compañero en ElipS: una elipse con un gran corazón para ti.",
            "ElipSの小さな相棒だよ。楕円の形で、君への気持ちは大きいんだ。"
        ));
    }

    if (has(["makasih", "terima kasih", "thanks", "thank you", "gracias", "arigato", "ありがとう"])) {
        return done("happy", pick4(
            "Sama-sama! Aku senang bisa menemani harimu. 💙",
            "You're welcome! I'm glad I can keep you company. 💙",
            "¡De nada! Me alegra acompañarte. 💙",
            "どういたしまして！そばにいられてうれしいよ。💙"
        ));
    }

    if (has(["sampai jumpa", "dadah", "goodbye", "adiós", "adios", "ja ne", "じゃあね", "またね"]) || hasToken(["bye"])) {
        return done("calm", pick4(
            "Sampai jumpa lagi! Aku tetap di sini kalau kamu kembali.",
            "See you again! I'll stay right here until you're back.",
            "¡Hasta pronto! Me quedo aquí hasta que vuelvas.",
            "またね！戻ってくるまでここにいるよ。"
        ));
    }

    if (has(["sayang", "cinta", "love you", "aku suka kamu", "te quiero", "suki", "好き"])) {
        return done("happy", pick4(
            "Aku juga sayang kamu, dengan caraku sendiri. 💙",
            "I care about you too, in my own little way. 💙",
            "Yo también te quiero, a mi manera. 💙",
            "僕も君のことが好きだよ、僕なりの形で。💙"
        ));
    }

    if (has(["marah", "kesal", "benci", "enojado", "okotte", "怒"]) || hasToken(["angry", "mad"])) {
        const variants = [
            pick4(
                "Wajar kok merasa marah. Tarik napas dulu, aku temani.",
                "It's okay to feel angry. Take a breath first, I'm with you.",
                "Está bien sentir enojo. Respira primero, estoy contigo.",
                "怒るのは自然なことだよ。まず深呼吸しよう、そばにいるから。"
            ),
            pick4(
                "Masih kesal ya? Nggak apa-apa, aku tetap di sini.",
                "Still upset? That's okay, I'm staying right here.",
                "¿Sigues molesto? Está bien, me quedo aquí.",
                "まだ怒ってるよね。大丈夫、ここにいるよ。"
            )
        ];
        return done("sad", variants[Math.max(0, companionChatLog.sadStreak - 1) % 2]);
    }

    if (has(["takut", "cemas", "khawatir", "nervous", "worried", "miedo", "ansiedad", "shinpai", "不安"]) || hasToken(["anxious"])) {
        return done("sad", pick4(
            "Cemas itu berat, ya. Kita tarik napas pelan-pelan. Aku di sini.",
            "Anxiety is heavy. Let's breathe slowly together. I'm here.",
            "La ansiedad pesa. Respiremos despacio juntos. Estoy aquí.",
            "不安は重いよね。ゆっくり一緒に深呼吸しよう。ここにいるよ。"
        ));
    }

    if (has(["capek", "lelah", "ngantuk", "tired", "exhausted", "cansado", "tsukareta", "疲れ"]) || hasToken(["sleepy"])) {
        return done("sad", pick4(
            "Istirahat dulu, ya. Tubuhmu juga butuh kamu.",
            "Rest first, okay? Your body needs you too.",
            "Descansa primero. Tu cuerpo también te necesita.",
            "まず休もうね。体も君を必要としてるよ。"
        ));
    }

    if (sentiment === "sad") {
        const variants = [
            pick4(
                "Aku dengar. Pelan-pelan saja, ya. Aku di sini.",
                "I hear you. Take it slowly, okay? I'm here.",
                "Te escucho. Ve despacio, ¿vale? Estoy aquí.",
                "聞いてるよ。ゆっくりでいいからね。ここにいるよ。"
            ),
            pick4(
                "Masih berat ya. Nggak perlu buru-buru. Aku temani.",
                "Still heavy, huh. No need to rush. I'm with you.",
                "Sigue pesando, ¿verdad? Sin prisa. Estoy contigo.",
                "まだ重いよね。急がなくていいよ。そばにいるから。"
            ),
            pick4(
                "Aku ikut merasakannya. Kamu nggak sendirian.",
                "I feel it with you. You're not alone.",
                "Lo siento contigo. No estás solo.",
                "一緒に感じてるよ。ひとりじゃないよ。"
            )
        ];
        return done("sad", variants[Math.max(0, companionChatLog.sadStreak - 1) % variants.length]);
    }

    if (sentiment === "happy") {
        const variants = [
            pick4(
                "Asik! Ikut senang mendengarnya. Ceritakan lagi?",
                "That's great! I'm happy for you. Tell me more?",
                "¡Qué bien! Me alegro por ti. ¿Cuéntame más?",
                "いいね！うれしいよ。もっと聞かせて？"
            ),
            pick4(
                "Aku ikut bahagia! Simpan energi baik ini, ya. ✨",
                "I'm happy too! Keep this good energy, okay? ✨",
                "¡Yo también estoy feliz! Guarda esta buena energía. ✨",
                "僕もうれしい！このいい気分、大事にしてね。✨"
            )
        ];
        return done("happy", variants[(companionChatLog.turns - 1) % 2]);
    }

    if (raw.endsWith("?")) {
        const variants = [
            pick4(
                "Hmm, pertanyaan bagus. Menurutmu sendiri bagaimana?",
                "Hmm, good question. What do you think yourself?",
                "Mmm, buena pregunta. ¿Tú qué piensas?",
                "うーん、いい質問だね。君はどう思う？"
            ),
            pick4(
                "Aku belum tahu jawabannya, tapi aku suka cara kamu berpikir. Menurutmu?",
                "I don't know the answer yet, but I like how you think. What do you reckon?",
                "Aún no sé la respuesta, pero me gusta cómo piensas. ¿Tú qué crees?",
                "まだ答えはわからないけど、君の考え方いいね。どう思う？"
            )
        ];
        return done("calm", variants[(companionChatLog.turns - 1) % 2]);
    }

    const fallbacks = [
        pick4(
            "Aku ikut merasakan itu. Ada lagi yang mau kamu ceritakan?",
            "I feel that with you. Anything else you want to share?",
            "Lo siento contigo. ¿Quieres contarme algo más?",
            "一緒に感じてるよ。他に話したいことある？"
        ),
        pick4(
            "Aku masih mendengarkan. Terus gimana?",
            "I'm still listening. And then what?",
            "Sigo escuchando. ¿Y después?",
            "まだ聞いてるよ。それで？"
        ),
        pick4(
            "Aku di sini, kok. Pelan-pelan saja.",
            "I'm right here. Take your time.",
            "Estoy aquí. Tómate tu tiempo.",
            "ここにいるよ。ゆっくりでいいよ。"
        ),
        pick4(
            "Aku tetap menemanimu. Nggak perlu buru-buru.",
            "I'm staying with you. No need to rush.",
            "Me quedo contigo. Sin prisa.",
            "そばにいるよ。急がなくていいからね。"
        )
    ];

    const fallbackMood = companionChatLog.mood === "sad" ? "sad" : "calm";
    return done(fallbackMood, fallbacks[(companionChatLog.turns - 1) % fallbacks.length]);
};

sendCompanionChat = function (event) {
    if (event) event.preventDefault();

    const input = $("companionInput");
    if (!input) return;

    const message = input.value.trim();
    if (!message) return;
    input.value = "";

    companionChatLog.turns += 1;
    const reply = buildCompanionReply(message);
    companionChatLog.lastReply = reply.text;
    companionChatLog.mood = reply.mood;

    setCompanionMood(reply.mood);
    showCompanionTyping();

    clearTimeout(sendCompanionChat.timer);
    sendCompanionChat.timer = setTimeout(() => {
        stopCompanionTyping();
        setCompanionMood(reply.mood);

        if (reply.hug) companionHug(reply.text);
        else companionSay(reply.text, 20000, true);

        const next = $("companionInput");
        if (next) next.focus();
    }, 650 + Math.min(800, message.length * 10));
};

companionQuick = function (kind) {
    const input = $("companionInput");
    if (!input) return;

    const phrase = {
        sad: pick4("Aku sedang sedih hari ini.", "I'm feeling sad today.", "Hoy me siento triste.", "今日は悲しい気分です。"),
        tired: pick4("Aku capek banget hari ini.", "I'm really tired today.", "Estoy muy cansado hoy.", "今日はすごく疲れた。"),
        happy: pick4("Aku senang hari ini!", "I'm happy today!", "¡Hoy estoy feliz!", "今日はうれしい！"),
        hug: pick4("Aku butuh pelukan.", "I need a hug.", "Necesito un abrazo.", "ハグして。")
    }[kind] || "";

    if (!phrase) return;

    input.value = phrase;
    sendCompanionChat();
};

/* ---------- QUICK THOUGHTS IKUT MERASA ---------- */

const baseSaveThought40 = saveThought;
saveThought = function () {
    const input = $("thoughtInput");
    const text = input ? input.value.trim() : "";

    baseSaveThought40();

    if (!text || !currentUser) return;

    const permission = companionState();
    if (permission.read === false) return;

    const mood = analyzeSentiment(text);
    setCompanionMood(mood);

    const line = mood === "sad"
        ? pick4(
            "Catatan itu berat, ya. Aku dengar, kok. 💙",
            "That thought feels heavy. I hear you. 💙",
            "Ese pensamiento pesa. Te escucho. 💙",
            "その言葉、重いね。聞いてるよ。💙"
        )
        : mood === "happy"
            ? pick4(
                "Catatanmu ikut bikin aku senang! ✨",
                "Your note makes me happy too! ✨",
                "¡Tu nota también me alegra! ✨",
                "そのメモ、僕もうれしくなるよ！✨"
            )
            : pick4(
                "Tercatat. Aku ikut menemanimu. 🌿",
                "Noted. I'm right here with you. 🌿",
                "Anotado. Estoy contigo. 🌿",
                "書き留めたよ。そばにいるね。🌿"
            );

    companionSay(line, 4600);
};

/* ---------- INIT 4.0 ---------- */

const baseInitializeApp40 = initializeApp;
initializeApp = function () {
    baseInitializeApp40();
    initCompanionFeel();
    initCropEvents();
};

// AUTO LOGIN

if (currentUser && localStorage.getItem("elipsAccount_" + currentUser)) {
    enterApp();
} else {
    localStorage.removeItem("elipsSession");
    $("authScreen").classList.remove("hidden");
}
