(function () {
    let historyUnlocked41 = false;

    function esc(s) {
        return String(s || "").replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c];
        });
    }

    function getActiveUser() {
        return (localStorage.getItem("elipsSession") || "").trim().toLowerCase();
    }

    function getLocalAccount(user) {
        if (!user) return null;
        try { return JSON.parse(localStorage.getItem("elipsAccount_" + user) || "null"); } catch (e) { return null; }
    }

    function getLocalDiaries(user) {
        if (!user) return [];
        try {
            const raw = JSON.parse(localStorage.getItem("elips_" + user + "_diaries") || "[]");
            return Array.isArray(raw) ? raw : [];
        } catch (e) {
            return [];
        }
    }

    async function askUnlockHistory() {
        const user = getActiveUser();
        if (!user) return;

        const pass = window.prompt("🔒 Masukkan password akunmu untuk membuka riwayat cerita:");
        if (!pass) return;

        let valid = false;
        // Cek ke server dulu
        try {
            const r = await fetch("/api/verify-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username: user, password: pass })
            });
            const d = await r.json().catch(() => ({}));
            if (d.ok) valid = true;
            else if (d.fallbackLocal) {
                const acc = getLocalAccount(user);
                if (acc && acc.passwordHash && typeof hashPassword === "function") {
                    const h = await hashPassword(pass);
                    if (h === acc.passwordHash) valid = true;
                }
            }
        } catch (e) {
            const acc = getLocalAccount(user);
            if (acc && acc.passwordHash && typeof hashPassword === "function") {
                const h = await hashPassword(pass);
                if (h === acc.passwordHash) valid = true;
            }
        }

        if (!valid) {
            if (typeof toast === "function") toast("Password salah! Riwayat tetap terkunci.");
            else alert("Password salah!");
            return;
        }

        historyUnlocked41 = true;
        if (typeof diaryUnlocked !== "undefined") diaryUnlocked = true;
        if (typeof toast === "function") toast("Riwayat cerita terbuka! 🔓");
        await window.renderDiaries();
    }

    function paintLockedHistory(count) {
        const box = document.getElementById("diaryHistory");
        if (!box) return;
        box.innerHTML =
            '<div class="history-locked" style="text-align:center;padding:24px;border:1px dashed var(--line);border-radius:16px;background:var(--surface-2);">' +
            '<div style="font-size:28px;margin-bottom:8px;">🔒</div>' +
            '<p style="margin:0 0 12px;color:var(--muted);font-size:13.5px;">Riwayat ceritamu terkunci' + (count ? ' (' + count + ' cerita tersimpan)' : '') + '. Masukkan password akun untuk melihatnya.</p>' +
            '<button type="button" id="unlockHistoryBtn41" class="primary-button" style="width:auto;padding:10px 20px;">Buka Riwayat dengan Password</button>' +
            '</div>';
        const btn = document.getElementById("unlockHistoryBtn41");
        if (btn) btn.addEventListener("click", askUnlockHistory);
    }

    function paintUnlockedHistory(list) {
        const box = document.getElementById("diaryHistory");
        if (!box) return;
        const lockHeader =
            '<div style="display:flex;justify-content:flex-end;margin-bottom:10px;">' +
            '<button type="button" id="relockHistoryBtn41" class="ghost-button" style="width:auto;padding:6px 14px;font-size:12px;">🔒 Kunci Kembali</button>' +
            '</div>';

        if (!list || !list.length) {
            box.innerHTML = lockHeader + "<p>Belum ada cerita. Mulai menulis hari ini.</p>";
        } else {
            box.innerHTML = lockHeader + list.map(function (item) {
                const t = item.title || "Tanpa judul";
                const d = item.entry_date || item.date || item.created_at || "";
                const c = String(item.content || "");
                return '<article class="history-item">' +
                    '<h3>' + esc(t) + '</h3>' +
                    '<small>' + esc(d) + '</small>' +
                    '<p>' + esc(c) + '</p>' +
                    '</article>';
            }).join("");
        }

        const relock = document.getElementById("relockHistoryBtn41");
        if (relock) {
            relock.addEventListener("click", function () {
                historyUnlocked41 = false;
                if (typeof diaryUnlocked !== "undefined") diaryUnlocked = false;
                window.renderDiaries();
            });
        }
    }

    window.renderDiaries = async function () {
        const user = getActiveUser();
        let list = getLocalDiaries(user);

        if (user) {
            try {
                const r = await fetch("/api/entries-direct?username=" + encodeURIComponent(user), { credentials: "same-origin" });
                if (r.ok) {
                    const remoteList = await r.json();
                    if (Array.isArray(remoteList) && remoteList.length > 0) {
                        list = remoteList;
                        try {
                            localStorage.setItem("elips_" + user + "_diaries", JSON.stringify(remoteList.map(function (it) {
return { id: it.id, title: it.title, content: it.content, date: it.entry_date, createdAt: it.created_at };
})));
} catch (e) {}
}
}
} catch (e) {}
}
if (!historyUnlocked41) {
paintLockedHistory(list.length);
} else {
paintUnlockedHistory(list);
}
};
window.saveDiary = async function (event) {
if (event && event.preventDefault) event.preventDefault();
if (typeof stopDiaryMic41 === "function") {
try { stopDiaryMic41(true); } catch (e) {}
}
const titleEl = document.getElementById("diaryTitle");
const editor = document.getElementById("diaryContent");
const title = titleEl ? titleEl.value.trim() : "";
const plain = editor ? (editor.innerText || editor.textContent || editor.value || "").trim() : "";
if (!title || !plain) {
if (typeof toast === "function") toast("Isi judul dan ceritamu terlebih dahulu.");
return;
}
const now = new Date();
const date = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
const user = getActiveUser();
const acc = getLocalAccount(user) || {};
// Bersihkan kertas seketika (0 detik)
if (titleEl) titleEl.value = "";
if (editor) editor.innerHTML = "";
const wc = document.getElementById("wordCount");
if (wc) wc.textContent = "0 kata";
const list = getLocalDiaries(user);
list.unshift({
id: Date.now(),
title: title,
content: plain,
date: date,
createdAt: now.toISOString()
});
if (user) {
try { localStorage.setItem("elips_" + user + "_diaries", JSON.stringify(list)); } catch (e) {}
}
await window.renderDiaries();
if (typeof renderHomeStats41 === "function") { try { renderHomeStats41(); } catch (e) {} }
// Kirim dan pastikan tersimpan ke server Turso!
try {
const res = await fetch("/api/entries-direct", {
method: "POST",
headers: { "Content-Type": "application/json" },
credentials: "same-origin",
body: JSON.stringify({
username: user,
email: acc.email || "",
entry_date: date,
title: title,
content: plain
})
});
const data = await res.json().catch(() => ({}));
if (res.ok && data.ok) {
if (typeof toast === "function") toast("Cerita tersimpan permanen di server! ✨");
} else {
if (typeof toast === "function") toast("Peringatan server: " + (data.message || res.status));
}
} catch (err) {
if (typeof toast === "function") toast("Gagal koneksi server saat menyimpan.");
}
// Komentar AI maskot jika dinyalakan
const aiOn = localStorage.getItem("elipsMascotAi41") !== "off";
if (aiOn && typeof baseCompanionSayVoice41 === "function") {
if (typeof allowCompanionVoice41 === "function") allowCompanionVoice41(25000);
if (typeof showCompanionTyping === "function") showCompanionTyping();
fetch("/api/ai-chat", {
method: "POST",
headers: { "Content-Type": "application/json" },
credentials: "same-origin",
body: JSON.stringify({
message: 'Pengguna menulis diari berjudul "' + title + '" dengan isi: "' + plain.slice(0, 1200) + '". Berikan 1-2 kalimat komentar hangat dalam bahasa Indonesia.'
})
}).then(function (r) { return r.json(); }).then(function (aiData) {
if (typeof stopCompanionTyping === "function") stopCompanionTyping();
if (aiData && aiData.reply) {
if (typeof allowCompanionVoice41 === "function") allowCompanionVoice41(14000);
baseCompanionSayVoice41(aiData.reply, 12000, false);
}
}).catch(function () { if (typeof stopCompanionTyping === "function") stopCompanionTyping(); });
}
};
function bindButtons() {
document.querySelectorAll('[onclick*="saveDiary"]').forEach(function (btn) {
if (!btn.dataset.lockedSaveBound) {
btn.dataset.lockedSaveBound = "1";
btn.onclick = window.saveDiary;
}
});
}
setInterval(bindButtons, 500);
setTimeout(window.renderDiaries, 800);
})();