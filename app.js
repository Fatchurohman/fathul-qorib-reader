let katalog = [];
let loadedKitabs = {}; // Menyimpan data kitab yang sudah diunduh agar tidak fetch ulang
let activeKitabId = null;
let activeFashlIndex = 0;

let showGandul = true;
let showTranslation = true;
let arabicFontSize = parseFloat(localStorage.getItem("fq_fontSize")) || 1.75;

document.addEventListener("DOMContentLoaded", async () => {
  const container = document.getElementById("reader-container");
  const chapterListEl = document.getElementById("chapter-list");
  const searchInput = document.getElementById("search-chapter");

  if (!container || !chapterListEl) return;

  applySavedPreferences();
  setupToolbar();

  try {
    const response = await fetch("katalog.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`Gagal memuat katalog.json (${response.status})`);

    katalog = await response.json();
    renderKatalogSidebar(katalog, chapterListEl);

    // Buka kitab & fasal terakhir yang dibaca (atau yang pertama)
    const savedKitab = localStorage.getItem("fq_lastKitab") || katalog[0]?.id;
    const savedFashl = parseInt(localStorage.getItem("fq_lastFashl")) || 0;

    const targetKitab = katalog.find((k) => k.id === savedKitab) || katalog[0];
    if (targetKitab) {
      await openKitabAccordion(targetKitab.id, true, savedFashl);
    }

    // Pencarian kitab & fasal di sidebar
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        const keyword = e.target.value.toLowerCase();
        document.querySelectorAll(".fashl-sublist li").forEach((li) => {
          const match = li.textContent.toLowerCase().includes(keyword);
          li.style.display = match ? "block" : "none";
        });
      });
    }
  } catch (error) {
    console.error("Error:", error);
    container.innerHTML = `<p class="error-msg">Gagal memuat katalog kitab: ${escapeHTML(error.message)}</p>`;
  }
});

function applySavedPreferences() {
  document.documentElement.style.setProperty("--arabic-size", `${arabicFontSize}rem`);
  const savedTheme = localStorage.getItem("fq_theme");
  const btnTheme = document.getElementById("btn-theme");
  if (savedTheme === "kuning") {
    document.body.classList.add("theme-kuning");
    if (btnTheme) btnTheme.textContent = "🌙 Tema Luxury Dark";
  }
}

function setupToolbar() {
  const btnTheme = document.getElementById("btn-theme");
  const btnGandul = document.getElementById("btn-toggle-gandul");
  const btnTrans = document.getElementById("btn-toggle-trans");
  const btnFontDec = document.getElementById("btn-font-dec");
  const btnFontInc = document.getElementById("btn-font-inc");

  btnTheme?.addEventListener("click", () => {
    const isKuning = document.body.classList.toggle("theme-kuning");
    btnTheme.textContent = isKuning ? "🌙 Tema Luxury Dark" : "📜 Tema Kitab Kuning";
    localStorage.setItem("fq_theme", isKuning ? "kuning" : "dark");
  });

  btnGandul?.addEventListener("click", () => {
    showGandul = !showGandul;
    btnGandul.classList.toggle("active", showGandul);
    document.querySelectorAll(".makna-gandul").forEach((el) => el.classList.toggle("hidden", !showGandul));
  });

  btnTrans?.addEventListener("click", () => {
    showTranslation = !showTranslation;
    btnTrans.classList.toggle("active", showTranslation);
    document.querySelectorAll(".translation").forEach((el) => el.classList.toggle("hidden", !showTranslation));
  });

  btnFontInc?.addEventListener("click", () => {
    if (arabicFontSize < 2.8) {
      arabicFontSize = +(arabicFontSize + 0.15).toFixed(2);
      document.documentElement.style.setProperty("--arabic-size", `${arabicFontSize}rem`);
      localStorage.setItem("fq_fontSize", arabicFontSize);
    }
  });

  btnFontDec?.addEventListener("click", () => {
    if (arabicFontSize > 1.2) {
      arabicFontSize = +(arabicFontSize - 0.15).toFixed(2);
      document.documentElement.style.setProperty("--arabic-size", `${arabicFontSize}rem`);
      localStorage.setItem("fq_fontSize", arabicFontSize);
    }
  });

  // Modal Panduan Makna Gandul
  const btnGuide = document.getElementById("btn-guide");
  const guideModal = document.getElementById("guide-modal");
  const btnCloseGuide = document.getElementById("btn-close-guide");
  const closeModal = () => guideModal?.classList.add("hidden");

  btnGuide?.addEventListener("click", () => guideModal?.classList.remove("hidden"));
  btnCloseGuide?.addEventListener("click", closeModal);
  guideModal?.addEventListener("click", (e) => {
    if (e.target === guideModal) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && guideModal && !guideModal.classList.contains("hidden")) closeModal();
  });
}

function renderKatalogSidebar(katalogList, listEl) {
  listEl.innerHTML = "";
  katalogList.forEach((kitab) => {
    const li = document.createElement("li");
    li.className = "kitab-accordion";
    li.id = `accordion-${kitab.id}`;

    li.innerHTML = `
      <button class="kitab-header-btn" onclick="openKitabAccordion('${kitab.id}', false)">
        <span>📚 ${escapeHTML(kitab.kitab_title)}</span>
        <span class="kitab-arrow">▶</span>
      </button>
      <ul class="fashl-sublist hidden" id="sublist-${kitab.id}"></ul>
    `;
    listEl.appendChild(li);
  });
}

async function openKitabAccordion(kitabId, autoSelectFashl = false, fashlIndexToOpen = 0) {
  const accEl = document.getElementById(`accordion-${kitabId}`);
  const sublistEl = document.getElementById(`sublist-${kitabId}`);
  const kitabInfo = katalog.find((k) => k.id === kitabId);
  if (!accEl || !sublistEl || !kitabInfo) return;

  const isAlreadyOpen = accEl.classList.contains("open");
  if (isAlreadyOpen && !autoSelectFashl) {
    accEl.classList.remove("open");
    sublistEl.classList.add("hidden");
    return;
  }

  accEl.classList.add("open");
  sublistEl.classList.remove("hidden");

  // Lazy load file JSON kitab jika belum pernah dimuat
  if (!loadedKitabs[kitabId]) {
    sublistEl.innerHTML = `<div class="sublist-loading">Memuat daftar fasal...</div>`;
    try {
      const res = await fetch(kitabInfo.file, { cache: "no-store" });
      if (!res.ok) throw new Error(`File ${kitabInfo.file} tidak ditemukan`);
      const chapters = await res.json();
      loadedKitabs[kitabId] = Array.isArray(chapters) ? chapters : [chapters];
      renderFashlSublist(kitabId, loadedKitabs[kitabId], sublistEl);
    } catch (err) {
      sublistEl.innerHTML = `<div class="sublist-loading" style="color:#ff7b72;">Gagal: ${escapeHTML(err.message)}</div>`;
      return;
    }
  }

  if (autoSelectFashl) {
    const chapters = loadedKitabs[kitabId];
    const safeIndex = fashlIndexToOpen < chapters.length ? fashlIndexToOpen : 0;
    selectFashl(kitabId, safeIndex);
  }
}

function renderFashlSublist(kitabId, chapters, sublistEl) {
  sublistEl.innerHTML = "";
  chapters.forEach((chap, idx) => {
    const li = document.createElement("li");
    li.textContent = `${idx + 1}. ${chap.fashl_title ?? `Fashl ${idx + 1}`}`;
    li.dataset.kitab = kitabId;
    li.dataset.index = idx;
    li.addEventListener("click", () => selectFashl(kitabId, idx));
    sublistEl.appendChild(li);
  });
}

function selectFashl(kitabId, fashlIndex) {
  const chapters = loadedKitabs[kitabId];
  if (!chapters || !chapters[fashlIndex]) return;

  activeKitabId = kitabId;
  activeFashlIndex = fashlIndex;
  localStorage.setItem("fq_lastKitab", kitabId);
  localStorage.setItem("fq_lastFashl", fashlIndex);

  document.querySelectorAll(".fashl-sublist li").forEach((el) => {
    const isActive = el.dataset.kitab === kitabId && parseInt(el.dataset.index) === fashlIndex;
    el.classList.toggle("active", isActive);
  });

  const container = document.getElementById("reader-container");
  renderFathulQorib(chapters[fashlIndex], container);
  renderChapterNav();

  container.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderFathulQorib(chapterData, container) {
  if (!chapterData || !Array.isArray(chapterData.content_items)) {
    container.innerHTML = "<p class='error-msg'>Format data bab ora valid.</p>";
    return;
  }

  let htmlContent = `<h2 class="chapter-title">${escapeHTML(chapterData.fashl_title ?? "Bab Utama")}</h2>`;

  chapterData.content_items.forEach((item, idx) => {
    const arabic = formatMatan(item.arabic ?? "");
    const makna = escapeHTML(item.makna_gandul ?? "");
    const translation = escapeHTML(item.translation ?? "");
    const gandulClass = showGandul ? "" : "hidden";
    const transClass = showTranslation ? "" : "hidden";

    const faidahHTML = item.faidah
      ? `
        <div class="faidah-wrapper">
          <button class="faidah-toggle-btn" onclick="toggleFaidah(this)">💡 Faidah Hasyiyah <span>▼</span></button>
          <div class="faidah-box hidden">
            <strong>Intisari Tausyih / Al-Bajuri:</strong> ${escapeHTML(item.faidah)}
          </div>
        </div>
      `
      : "";

    htmlContent += `
      <div class="kitab-card">
        <div class="card-header-meta">
          <span class="item-badge">Pasal #${item.id ?? idx + 1}</span>
          <button class="copy-btn" onclick="copyCardText(${idx}, this)">📋 Salin</button>
        </div>
        <p class="arabic-text" dir="rtl">${arabic}</p>
        <p class="makna-gandul ${gandulClass}"><strong>Makna Gandul:</strong> ${makna}</p>
        <p class="translation ${transClass}"><strong>Terjemahan:</strong> ${translation}</p>
        ${faidahHTML}
      </div>
    `;
  });

  container.innerHTML = htmlContent;
}

function toggleFaidah(btnEl) {
  const box = btnEl.nextElementSibling;
  const arrow = btnEl.querySelector("span");
  if (!box) return;
  const isHidden = box.classList.toggle("hidden");
  if (arrow) arrow.textContent = isHidden ? "▼" : "▲";
}

function renderChapterNav() {
  const navEl = document.getElementById("chapter-nav");
  const chapters = loadedKitabs[activeKitabId] || [];
  if (!navEl) return;

  const prevDisabled = activeFashlIndex === 0 ? "disabled" : "";
  const nextDisabled = activeFashlIndex >= chapters.length - 1 ? "disabled" : "";

  navEl.innerHTML = `
    <button class="nav-btn" ${prevDisabled} onclick="selectFashl('${activeKitabId}', ${activeFashlIndex - 1})">⬅️ Fashl Sebelumnya</button>
    <button class="nav-btn" ${nextDisabled} onclick="selectFashl('${activeKitabId}', ${activeFashlIndex + 1})">Fashl Selanjutnya ➡️</button>
  `;
}

function formatMatan(text) {
  const safeText = escapeHTML(text);
  return safeText.replace(/\(([^)]+)\)/g, '<span class="matan-highlight">($1)</span>');
}

function copyCardText(itemIndex, btnEl) {
  const item = loadedKitabs[activeKitabId]?.[activeFashlIndex]?.content_items[itemIndex];
  if (!item) return;

  const textToCopy = `${item.arabic}\n\nMakna Gandul:\n${item.makna_gandul}\n\nTerjemahan:\n${item.translation}\n\n— Fathul Qorib Reader`;
  navigator.clipboard.writeText(textToCopy).then(() => {
    const oldText = btnEl.textContent;
    btnEl.textContent = "✅ Tersalin";
    setTimeout(() => (btnEl.textContent = oldText), 1500);
  });
}

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
