(function () {
    function esc(s) {
        return String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));
    }

    async function loadAndRenderHistoryDirect() {
        const box = document.getElementById("diaryHistory");
        if (!box) return;
        const user = (localStorage.getItem("elipsSession") || "").trim().toLowerCase();
        if (!user) return;

        try {
            const r = await fetch("/api/entries-direct?username=" + encodeURIComponent(user), { credentials: "same-origin" });
            if (r.ok) {
                const list = await r.json();
                if (Array.isArray(list) && list.length > 0) {
                    box.innerHTML = list.map(item =>
                        '<article class="history-item">' +
                        '<h3>' + esc(item.title || "Tanpa judul") + '</h3>' +
                        '<small>' + esc(item.entry_date || item.created_at || "") + '</small>' +
                        '<p>' + esc(String(item.content || "").slice(0, 220)) + '</p>' +
                        '</article>'
                    ).join("");
                    return;
                }
            }
        } catch (e) {}
    }

    async function handleSaveDiarySuper(event) {
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }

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
        const user = (localStorage.getItem("elipsSession") || "").trim().toLowerCase();
        const saveBtn = document.querySelector("#diaryPaper .paper-footer button:last-child");

        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = "Menyimpan...";
        }

        try {
            const res = await fetch("/api/entries-direct", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({
                    username: user,
                    entry_date: date,
                    title: title,
                    content: plain
                })
            });

            const data = await res.json().catch(() => ({}));

            if (!res.ok) {
                if (typeof toast === "function") toast(data.message || "Gagal menyimpan cerita.");
                return;
            }

            // Kosongkan form
            if (titleEl) titleEl.value = "";
            if (editor) editor.innerHTML = "";
            const wc = document.getElementById("wordCount");
            if (wc) wc.textContent = "0 kata";

            // Simpan ke localStorage juga
            if (user) {
                try {
                    const key = "elips_" + user + "_diaries";
                    const list = JSON.parse(localStorage.getItem(key) || "[]");
                    list.unshift({ id: data.id || Date.now(), title: title, content: plain, date: date, createdAt: new Date().toISOString() });
                    localStorage.setItem(key, JSON.stringify(list));
                } catch (e) {}
            }

            if (typeof diaryUnlocked !== "undefined") diaryUnlocked = true;
            await loadAndRenderHistoryDirect();
            if (typeof renderHomeStats41 === "function") { try { renderHomeStats41(); } catch (e) {} }
            if (typeof toast === "function") toast("Cerita berhasil disimpan ke server! ✨");

            // Komentar AI maskot jika aktif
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
                }).then(r => r.json()).then(aiData => {
                    if (typeof stopCompanionTyping === "function") stopCompanionTyping();
                    if (aiData && aiData.reply) {
                        if (typeof allowCompanionVoice41 === "function") allowCompanionVoice41(14000);
                        baseCompanionSayVoice41(aiData.reply, 12000, false);
                    }
                }).catch(() => { if (typeof stopCompanionTyping === "function") stopCompanionTyping(); });
            }
        } catch (err) {
            if (typeof toast === "function") toast("Gagal terhubung ke server.");
        } finally {
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.textContent = "Simpan Cerita ↗";
            }
        }
    }

    window.saveDiary = handleSaveDiarySuper;
    window.renderDiaries = loadAndRenderHistoryDirect;

    function wireAll() {
        const btn = document.querySelector("#diaryPaper .paper-footer button:last-child");
        if (btn && !btn.dataset.superSaveBound) {
            btn.dataset.superSaveBound = "1";
            btn.removeAttribute("onclick");
            btn.addEventListener("click", handleSaveDiarySuper);
        }
    }

    setInterval(wireAll, 700);
    setTimeout(loadAndRenderHistoryDirect, 1200);
})();