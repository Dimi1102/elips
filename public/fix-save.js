(function () {
    function esc(s) {
        return String(s || "").replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c];
        });
    }

    function getActiveUser() {
        return (localStorage.getItem("elipsSession") || "").trim().toLowerCase();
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

    function paintHistory(list) {
        const box = document.getElementById("diaryHistory");
        if (!box) return;
        if (!list || !list.length) {
            box.innerHTML = "<p>Belum ada cerita. Mulai menulis hari ini.</p>";
            return;
        }
        box.innerHTML = list.map(function (item) {
            const t = item.title || "Tanpa judul";
            const d = item.entry_date || item.date || item.created_at || "";
            const c = String(item.content || "");
            return '<article class="history-item">' +
                '<h3>' + esc(t) + '</h3>' +
                '<small>' + esc(d) + '</small>' +
                '<p>' + esc(c.slice(0, 220)) + (c.length > 220 ? "..." : "") + '</p>' +
                '</article>';
        }).join("");
    }

    window.renderDiaries = async function () {
        const user = getActiveUser();
        const localList = getLocalDiaries(user);
        paintHistory(localList);

        if (!user) return;
        try {
            const r = await fetch("/api/entries-direct?username=" + encodeURIComponent(user), { credentials: "same-origin" });
            if (r.ok) {
                const remoteList = await r.json();
                if (Array.isArray(remoteList) && remoteList.length > 0) {
                    paintHistory(remoteList);
                    try {
                        localStorage.setItem("elips_" + user + "_diaries", JSON.stringify(remoteList.map(function (it) {
                            return { id: it.id, title: it.title, content: it.content, date: it.entry_date, createdAt: it.created_at };
                        })));
                    } catch (e) {}
                }
            }
        } catch (e) {}
    };

    window.saveDiary = function (event) {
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

        // 1. INSTAN 0 DETIK: Bersihkan form & langsung simpan ke riwayat layar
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

        if (typeof diaryUnlocked !== "undefined") diaryUnlocked = true;
        paintHistory(list);
        if (typeof renderHomeStats41 === "function") { try { renderHomeStats41(); } catch (e) {} }
        if (typeof toast === "function") toast("Cerita tersimpan! ✨");

        // 2. KIRIM KE SERVER TURSO DI LATAR BELAKANG (TANPA MENAHAN PENGGUNA)
        fetch("/api/entries-direct", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({
                username: user,
                entry_date: date,
                title: title,
                content: plain
            })
        }).catch(function () {});

        // 3. KOMENTAR AI MASKOT (JIKA DINYALAKAN)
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
            }).catch(function () {
                if (typeof stopCompanionTyping === "function") stopCompanionTyping();
            });
        }
    };

    // Pastikan semua tombol yang punya onclick="saveDiary()" ikut memakai versi instan ini
    function bindButtons() {
        document.querySelectorAll('[onclick*="saveDiary"]').forEach(function (btn) {
            if (!btn.dataset.instantBound) {
                btn.dataset.instantBound = "1";
                btn.onclick = window.saveDiary;
            }
        });
    }

    setInterval(bindButtons, 500);
    setTimeout(window.renderDiaries, 800);
})();