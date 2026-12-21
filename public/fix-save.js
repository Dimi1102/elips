(function () {
    async function handleSaveDiaryFast(event) {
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
        const saveBtn = document.querySelector("#diaryPaper .paper-footer button:last-child");
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = "Menyimpan...";
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);

        try {
            const res = await fetch("/api/entries", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                signal: controller.signal,
                body: JSON.stringify({
                    kind: "diary",
                    entry_date: date,
                    title: title,
                    content: plain
                })
            });
            clearTimeout(timer);

            const data = await res.json().catch(() => ({}));

            if (!res.ok) {
                if (res.status === 401) {
                    if (typeof toast === "function") toast("Sesi login habis! Klik Keluar di kiri bawah lalu Masuk lagi ya.");
                } else {
                    if (typeof toast === "function") toast(data.message || "Gagal menyimpan (" + res.status + ").");
                }
                return;
            }

            if (titleEl) titleEl.value = "";
            if (editor) editor.innerHTML = "";
            const wc = document.getElementById("wordCount");
            if (wc) wc.textContent = "0 kata";

            const user = localStorage.getItem("elipsSession") || "";
            if (user) {
                try {
                    const key = "elips_" + user + "_diaries";
                    const list = JSON.parse(localStorage.getItem(key) || "[]");
                    list.unshift({
                        id: data.id || Date.now(),
                        title: title,
                        content: plain,
                        date: date,
                        createdAt: new Date().toISOString()
                    });
                    localStorage.setItem(key, JSON.stringify(list));
                } catch (e) {}
            }

            if (typeof diaryUnlocked !== "undefined") diaryUnlocked = true;
            if (typeof renderDiaries === "function") {
                try { renderDiaries(); } catch (e) {}
            }
            if (typeof renderHomeStats41 === "function") {
                try { renderHomeStats41(); } catch (e) {}
            }

            if (typeof toast === "function") toast("Cerita berhasil disimpan ke server! ✨");

            // Komentar AI maskot (berjalan di latar belakang tanpa menahan tombol)
            const aiOn = localStorage.getItem("elipsMascotAi41") !== "off";
            if (aiOn && typeof baseCompanionSayVoice41 === "function") {
                if (typeof allowCompanionVoice41 === "function") allowCompanionVoice41(25000);
                if (typeof showCompanionTyping === "function") showCompanionTyping();
                fetch("/api/ai-chat", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify({
                        message: 'Pengguna baru saja menulis cerita diari berjudul "' + title + '" dengan isi: "' + plain.slice(0, 1200) + '". Berikan 1-2 kalimat komentar hangat dan empatik dalam bahasa Indonesia (maksimal 35 kata).'
                    })
                }).then(r => r.json()).then(aiData => {
                    if (typeof stopCompanionTyping === "function") stopCompanionTyping();
                    if (aiData && aiData.reply) {
                        if (typeof allowCompanionVoice41 === "function") allowCompanionVoice41(14000);
                        baseCompanionSayVoice41(aiData.reply, 12000, false);
                    }
                }).catch(() => {
                    if (typeof stopCompanionTyping === "function") stopCompanionTyping();
                });
            }
        } catch (err) {
            clearTimeout(timer);
            if (err && err.name === "AbortError") {
                if (typeof toast === "function") toast("Server lambat merespons. Coba klik Simpan lagi.");
            } else {
                if (typeof toast === "function") toast("Gagal terhubung ke server.");
            }
        } finally {
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.textContent = "Simpan Cerita ↗";
            }
        }
    }

    window.saveDiary = handleSaveDiaryFast;

    function attachSaveListener() {
        const btn = document.querySelector("#diaryPaper .paper-footer button:last-child");
        if (btn && !btn.dataset.fastSaveBound) {
            btn.dataset.fastSaveBound = "1";
            btn.removeAttribute("onclick");
            btn.addEventListener("click", handleSaveDiaryFast);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", attachSaveListener);
    } else {
        attachSaveListener();
    }
    setInterval(attachSaveListener, 800);
})();