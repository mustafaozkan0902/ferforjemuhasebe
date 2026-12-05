// CariPro Ana Uygulama Kontrolcüsü: Router, Auth, Grafikler, Olay Yönetimi

import { store } from "./store.js";
import { isFirebaseConfigured, getActiveFirebaseConfig } from "./firebase-config.js";
import {
  TX_TYPES,
  ACCOUNT_TYPES,
  formatMoney,
  formatNumber,
  convertAmount,
  formatDateTR,
  daysDiffFromToday,
  computeAccountSummary,
  computeVaultBalance,
  exportToExcel,
  printStatementPDF,
  fetchLiveExchangeRates,
  todayISO
} from "./utils.js";
import {
  openAccountModal,
  openTransactionModal,
  openSettleDueModal,
  openVaultModal,
  openVirmanModal,
  openFirebaseConfigModal
} from "./modals.js";
import {
  getDueItems,
  renderDashboardView,
  renderAccountsView,
  renderAccountDetailView,
  renderTransactionsView,
  renderDuesView,
  renderVaultsView,
  renderReportsView,
  renderSettingsView
} from "./views.js";

const VIEW_META = {
  dashboard: { title: "Genel Bakış", sub: "Cari bakiyeler, nakit akışı ve vade durumu" },
  accounts: { title: "Cari Hesaplar", sub: "Müşteri ve tedarikçi kartları, borç-alacak özeti" },
  account_detail: { title: "Cari Detay & Ekstre", sub: "Yürüyen bakiyeli hareket dökümü ve PDF/Excel ekstre" },
  transactions: { title: "Fatura & Hareketler", sub: "Satış, alış faturaları, tahsilatlar, ödemeler ve virmanlar" },
  dues: { title: "Vade Takibi", sub: "Gecikmiş alacak/borç uyarıları ve hızlı vade kapama" },
  vaults: { title: "Kasa & Bankalar", sub: "Çoklu para birimli nakit/banka hesapları ve virman" },
  reports: { title: "Raporlar & Ekstre", sub: "Alacak yaşlandırma analizi ve konsolide mizan" },
  settings: { title: "Ayarlar & Bulut", sub: "Firma bilgileri, döviz kurları, Firebase ve yedekleme" }
};

const ui = {
  view: "dashboard",
  selectedAccountId: null,
  dueTab: "overdue_rec",
  registerMode: false,
  accFilters: { search: "", type: "all", balance: "all", currency: "all" },
  txFilters: { search: "", type: "all", currency: "all", dateFrom: "", dateTo: "" },
  detailFilters: { dateFrom: "", dateTo: "" },
  charts: []
};

// --- Toast Bildirimleri ---
function showToast(message, type = "success") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.25s ease";
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

// --- Tema (Açık / Koyu) ---
function initTheme() {
  const saved = localStorage.getItem("cari_pro_theme") || "light";
  document.documentElement.setAttribute("data-theme", saved);
  updateThemeIcon(saved);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "light";
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("cari_pro_theme", next);
  updateThemeIcon(next);
  renderCurrentView();
}

function updateThemeIcon(theme) {
  const icon = document.getElementById("theme-icon");
  if (!icon) return;
  icon.innerHTML =
    theme === "dark"
      ? `<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>`
      : `<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>`;
}

// --- Auth Ekranı Kontrolü ---
function setAuthFeedback(msg, isError = true) {
  const box = document.getElementById("auth-feedback");
  if (!box) return;
  if (!msg) {
    box.className = "hidden";
    box.textContent = "";
    return;
  }
  box.className = isError ? "auth-error" : "auth-success";
  box.textContent = msg;
}

function refreshAuthConfigBadge() {
  const txt = document.getElementById("fb-config-status-text");
  if (!txt) return;
  const cfg = getActiveFirebaseConfig();
  if (cfg) {
    txt.innerHTML = `Bağlı Proje: <strong>${cfg.projectId}</strong>`;
  } else {
    txt.textContent = "Firebase bağlantısı henüz tanımlanmadı";
  }
}

function switchAuthTab(tab) {
  document.querySelectorAll("[data-auth-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.authTab === tab);
  });
  document.getElementById("auth-cloud-pane").classList.toggle("hidden", tab !== "cloud");
  document.getElementById("auth-local-pane").classList.toggle("hidden", tab !== "local");
  setAuthFeedback("");
}

function setupAuthScreen() {
  refreshAuthConfigBadge();
  // Firebase henüz yapılandırılmadıysa doğrudan hızlı test için Yerel Demo sekmesini öne al
  switchAuthTab(isFirebaseConfigured() ? "cloud" : "local");

  document.querySelectorAll("[data-auth-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchAuthTab(btn.dataset.authTab));
  });

  document.getElementById("btn-open-fb-modal-login").addEventListener("click", () => {
    openFirebaseConfigModal((msg) => {
      refreshAuthConfigBadge();
      setAuthFeedback(msg, false);
      if (isFirebaseConfigured()) switchAuthTab("cloud");
    });
  });

  document.getElementById("btn-toggle-register-mode").addEventListener("click", (e) => {
    ui.registerMode = !ui.registerMode;
    document.getElementById("btn-cloud-submit").textContent = ui.registerMode
      ? "Yeni Yönetici Hesabı Oluştur"
      : "Bulut Hesabına Giriş Yap";
    e.target.textContent = ui.registerMode
      ? "Zaten Hesabım Var (Giriş Yap)"
      : "İlk Yönetici Hesabı Oluştur";
    setAuthFeedback("");
  });

  document.getElementById("btn-forgot-password").addEventListener("click", async () => {
    const email = document.getElementById("cloud-email").value.trim();
    if (!email) {
      setAuthFeedback("Şifre sıfırlama bağlantısı için önce e-posta adresinizi girin.");
      return;
    }
    try {
      await store.resetCloudPassword(email);
      setAuthFeedback("Şifre sıfırlama e-postası gönderildi.", false);
    } catch (err) {
      setAuthFeedback(err.message);
    }
  });

  document.getElementById("cloud-login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setAuthFeedback("");
    const email = document.getElementById("cloud-email").value;
    const password = document.getElementById("cloud-password").value;
    const btn = document.getElementById("btn-cloud-submit");
    btn.disabled = true;
    try {
      if (ui.registerMode) {
        await store.registerCloudAdmin(email, password);
        showToast("Bulut yönetici hesabı oluşturuldu ve oturum açıldı.");
      } else {
        await store.loginCloud(email, password);
        showToast("Firebase bulut hesabına giriş yapıldı.");
      }
    } catch (err) {
      setAuthFeedback(translateFirebaseError(err));
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("local-login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setAuthFeedback("");
    const pass = document.getElementById("local-password").value;
    try {
      await store.loginLocal(pass);
      showAppShell();
      showToast("Yönetici paneline giriş yapıldı (Yerel Demo Modu).");
    } catch (err) {
      setAuthFeedback(err.message);
    }
  });
}

function translateFirebaseError(err) {
  const code = err?.code || "";
  if (code.includes("invalid-credential") || code.includes("wrong-password")) {
    return "E-posta veya şifre hatalı.";
  }
  if (code.includes("user-not-found")) {
    return "Bu e-posta ile kayıtlı yönetici bulunamadı.";
  }
  if (code.includes("email-already-in-use")) {
    return "Bu e-posta adresi zaten kayıtlı. Giriş yapmayı deneyin.";
  }
  if (code.includes("weak-password")) {
    return "Şifre en az 6 karakter olmalıdır.";
  }
  if (code.includes("operation-not-allowed")) {
    return "Firebase Console'da Authentication > Sign-in method bölümünden Email/Password sağlayıcısını etkinleştirin.";
  }
  return err?.message || "Giriş sırasında bir hata oluştu.";
}

// --- Görünüm Geçişleri ---
function showAuthScreen() {
  document.getElementById("auth-screen").classList.remove("hidden");
  document.getElementById("app-shell").classList.add("hidden");
  refreshAuthConfigBadge();
}

function showAppShell() {
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("app-shell").classList.remove("hidden");
  updateChrome();
  renderCurrentView();
}

function navigateTo(view, accountId = null) {
  ui.view = view;
  if (view === "account_detail" && accountId) {
    ui.selectedAccountId = accountId;
    ui.detailFilters = { dateFrom: "", dateTo: "" };
  }
  document.querySelectorAll(".nav-item").forEach((el) => {
    const activeTarget = view === "account_detail" ? "accounts" : view;
    el.classList.toggle("active", el.dataset.view === activeTarget);
  });
  closeMobileSidebar();
  renderCurrentView();
}

function updateChrome() {
  const s = store.state.settings;
  const meta = VIEW_META[ui.view] || VIEW_META.dashboard;
  document.getElementById("topbar-title").textContent = meta.title;
  document.getElementById("topbar-subtitle").textContent = meta.sub;
  document.getElementById("sidebar-company-name").textContent =
    s.companyName || "Finans Yönetimi";

  const rates = s.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };
  document.getElementById("ticker-usd").textContent = formatNumber(rates.USD, 2);
  document.getElementById("ticker-eur").textContent = formatNumber(rates.EUR, 2);

  const curSel = document.getElementById("base-currency-select");
  if (curSel) curSel.value = s.baseCurrency || "TRY";

  const syncDot = document.getElementById("sync-dot");
  const syncLabel = document.getElementById("sync-status-label");
  if (syncDot && syncLabel) {
    syncDot.classList.toggle("local", store.mode !== "cloud");
    syncLabel.textContent = store.state.syncStatus || (store.mode === "cloud" ? "Firebase Canlı" : "Yerel Demo");
  }

  const emailEl = document.getElementById("current-user-email");
  if (emailEl && store.user) {
    emailEl.textContent = store.user.email || "Yönetici";
  }

  // Gecikmiş vade sayısı rozeti
  const overdueCount = getDueItems(store.state).filter((d) => d.isOverdue).length;
  const badge = document.getElementById("nav-overdue-badge");
  if (badge) {
    badge.textContent = String(overdueCount);
    badge.classList.toggle("hidden", overdueCount === 0);
  }
}

// --- Chart.js Yönetimi ---
function destroyCharts() {
  ui.charts.forEach((c) => {
    try {
      c.destroy();
    } catch (_) {}
  });
  ui.charts = [];
}

function getChartColors() {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  return {
    text: isDark ? "#94a3b8" : "#64748b",
    grid: isDark ? "rgba(148,163,184,0.12)" : "rgba(15,23,42,0.07)"
  };
}

function mountDashboardCharts() {
  if (!window.Chart) return;
  const state = store.state;
  const base = state.settings.baseCurrency || "TRY";
  const rates = state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };
  const colors = getChartColors();

  // Son 6 Ay Nakit Akışı
  const cashCanvas = document.getElementById("chart-cashflow");
  if (cashCanvas) {
    const months = [];
    const now = new Date();
    const trMonths = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      months.push({ key, label: `${trMonths[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, inVal: 0, outVal: 0, salesVal: 0 });
    }
    const mMap = new Map(months.map((m) => [m.key, m]));
    for (const tx of state.transactions) {
      const mk = String(tx.date || "").slice(0, 7);
      const bucket = mMap.get(mk);
      if (!bucket) continue;
      const val = convertAmount(tx.amount, tx.currency, base, rates);
      if (tx.type === "tahsilat") bucket.inVal += val;
      else if (tx.type === "odeme") bucket.outVal += val;
      else if (tx.type === "satis_faturasi") bucket.salesVal += val;
    }

    ui.charts.push(
      new window.Chart(cashCanvas, {
        type: "bar",
        data: {
          labels: months.map((m) => m.label),
          datasets: [
            {
              label: "Tahsilat",
              data: months.map((m) => Number(m.inVal.toFixed(2))),
              backgroundColor: "rgba(16, 185, 129, 0.85)",
              borderRadius: 6
            },
            {
              label: "Ödeme",
              data: months.map((m) => Number(m.outVal.toFixed(2))),
              backgroundColor: "rgba(244, 63, 94, 0.82)",
              borderRadius: 6
            },
            {
              label: "Satış Faturası",
              data: months.map((m) => Number(m.salesVal.toFixed(2))),
              type: "line",
              borderColor: "#6366f1",
              backgroundColor: "rgba(99, 102, 241, 0.15)",
              tension: 0.35,
              fill: false,
              pointRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: colors.text, usePointStyle: true } }
          },
          scales: {
            x: { ticks: { color: colors.text }, grid: { display: false } },
            y: { ticks: { color: colors.text }, grid: { color: colors.grid } }
          }
        }
      })
    );
  }

  // Kasa & Banka Para Birimi Dağılımı
  const liqCanvas = document.getElementById("chart-liquidity");
  if (liqCanvas) {
    const byCur = { TRY: 0, USD: 0, EUR: 0 };
    for (const v of state.vaults) {
      const bal = Math.max(0, computeVaultBalance(v, state.transactions));
      byCur[v.currency] = (byCur[v.currency] || 0) + convertAmount(bal, v.currency, base, rates);
    }
    ui.charts.push(
      new window.Chart(liqCanvas, {
        type: "doughnut",
        data: {
          labels: ["TRY Hesapları", "USD Hesapları", "EUR Hesapları"],
          datasets: [
            {
              data: [
                Number(byCur.TRY.toFixed(2)),
                Number(byCur.USD.toFixed(2)),
                Number(byCur.EUR.toFixed(2))
              ],
              backgroundColor: ["#4f46e5", "#10b981", "#f59e0b"],
              borderWidth: 0
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "66%",
          plugins: {
            legend: { position: "bottom", labels: { color: colors.text, padding: 16, usePointStyle: true } }
          }
        }
      })
    );
  }
}

function mountReportCharts() {
  if (!window.Chart) return;
  const agingCanvas = document.getElementById("chart-aging");
  if (!agingCanvas) return;

  const state = store.state;
  const base = state.settings.baseCurrency || "TRY";
  const rates = state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };
  const colors = getChartColors();

  const buckets = { current: 0, d30: 0, d60: 0, d90: 0 };
  const dueItems = getDueItems(state).filter((d) => d.tx.status !== "odendi" && d.isReceivable);
  for (const d of dueItems) {
    const val = convertAmount(d.tx.amount, d.tx.currency, base, rates);
    const overdueDays = d.diff < 0 ? Math.abs(d.diff) : 0;
    if (overdueDays === 0) buckets.current += val;
    else if (overdueDays <= 30) buckets.d30 += val;
    else if (overdueDays <= 60) buckets.d60 += val;
    else buckets.d90 += val;
  }

  ui.charts.push(
    new window.Chart(agingCanvas, {
      type: "bar",
      data: {
        labels: ["Vadesi Gelmemiş", "1-30 Gün Gecikmiş", "31-60 Gün Gecikmiş", "60+ Gün Kritik"],
        datasets: [
          {
            label: `Açık Alacak Tutarı (${base})`,
            data: [
              Number(buckets.current.toFixed(2)),
              Number(buckets.d30.toFixed(2)),
              Number(buckets.d60.toFixed(2)),
              Number(buckets.d90.toFixed(2))
            ],
            backgroundColor: ["#10b981", "#f59e0b", "#f97316", "#e11d48"],
            borderRadius: 8
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: colors.text }, grid: { display: false } },
          y: { ticks: { color: colors.text }, grid: { color: colors.grid } }
        }
      }
    })
  );
}

// --- Ana Render Döngüsü ---
function renderCurrentView(preserveFocusId = null, caretPos = null) {
  if (!store.user) return;
  destroyCharts();
  updateChrome();

  const root = document.getElementById("view-root");
  const state = store.state;

  if (ui.view === "dashboard") {
    root.innerHTML = renderDashboardView(state);
    mountDashboardCharts();
  } else if (ui.view === "accounts") {
    root.innerHTML = renderAccountsView(state, ui.accFilters);
  } else if (ui.view === "account_detail") {
    root.innerHTML = renderAccountDetailView(state, ui.selectedAccountId, ui.detailFilters);
  } else if (ui.view === "transactions") {
    root.innerHTML = renderTransactionsView(state, ui.txFilters);
  } else if (ui.view === "dues") {
    root.innerHTML = renderDuesView(state, ui.dueTab);
  } else if (ui.view === "vaults") {
    root.innerHTML = renderVaultsView(state);
  } else if (ui.view === "reports") {
    root.innerHTML = renderReportsView(state);
    mountReportCharts();
  } else if (ui.view === "settings") {
    root.innerHTML = renderSettingsView(state, store.mode);
  }

  bindViewHandlers();

  if (preserveFocusId) {
    const el = document.getElementById(preserveFocusId);
    if (el) {
      el.focus();
      if (typeof caretPos === "number" && el.setSelectionRange) {
        el.setSelectionRange(caretPos, caretPos);
      }
    }
  }
}

// --- Dinamik Görünüm Event Bağlantıları ---
function bindViewHandlers() {
  const root = document.getElementById("view-root");

  // Navigasyon kısayolları
  root.querySelectorAll("[data-goto-view]").forEach((btn) => {
    btn.addEventListener("click", () => navigateTo(btn.dataset.gotoView));
  });

  // Cari detay açma
  root.querySelectorAll("[data-open-account]").forEach((el) => {
    el.addEventListener("click", () => navigateTo("account_detail", el.dataset.openAccount));
  });

  // Cari düzenle / sil
  root.querySelectorAll("[data-edit-account]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const acc = store.state.accounts.find((a) => a.id === btn.dataset.editAccount);
      if (acc) openAccountModal(acc, (_, msg) => showToast(msg));
    });
  });

  root.querySelectorAll("[data-delete-account]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const acc = store.state.accounts.find((a) => a.id === btn.dataset.deleteAccount);
      if (!acc) return;
      if (!confirm(`"${acc.name}" cari kartını silmek istediğinize emin misiniz?`)) return;
      try {
        await store.deleteAccount(acc.id);
        showToast("Cari kartı silindi.");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  // İşlem düzenle / sil
  root.querySelectorAll("[data-edit-tx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tx = store.state.transactions.find((t) => t.id === btn.dataset.editTx);
      if (tx) openTransactionModal(tx, (msg) => showToast(msg));
    });
  });

  root.querySelectorAll("[data-delete-tx]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Bu işlem kaydını silmek istediğinize emin misiniz?")) return;
      try {
        await store.deleteTransaction(btn.dataset.deleteTx);
        showToast("İşlem silindi.");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  // Cari detaydan hızlı işlem
  root.querySelectorAll("[data-quick-account-tx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const acc = store.state.accounts.find((a) => a.id === btn.dataset.accId);
      const rates = store.state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };
      const cur = acc?.currency || "TRY";
      openTransactionModal(
        {
          type: btn.dataset.quickAccountTx,
          accountId: btn.dataset.accId,
          currency: cur,
          exchangeRate: rates[cur] || 1
        },
        (msg) => showToast(msg)
      );
    });
  });

  // Cari Listesi Filtre & Butonlar
  const accSearch = document.getElementById("acc-search");
  if (accSearch) {
    accSearch.addEventListener("input", (e) => {
      ui.accFilters.search = e.target.value;
      renderCurrentView("acc-search", e.target.selectionStart);
    });
  }
  const accType = document.getElementById("acc-filter-type");
  if (accType) accType.addEventListener("change", (e) => { ui.accFilters.type = e.target.value; renderCurrentView(); });
  const accBal = document.getElementById("acc-filter-balance");
  if (accBal) accBal.addEventListener("change", (e) => { ui.accFilters.balance = e.target.value; renderCurrentView(); });
  const accCur = document.getElementById("acc-filter-currency");
  if (accCur) accCur.addEventListener("change", (e) => { ui.accFilters.currency = e.target.value; renderCurrentView(); });

  const btnNewAcc = document.getElementById("btn-new-account");
  if (btnNewAcc) btnNewAcc.addEventListener("click", () => openAccountModal(null, (_, msg) => showToast(msg)));

  const btnExpAcc = document.getElementById("btn-export-accounts-xlsx");
  if (btnExpAcc) btnExpAcc.addEventListener("click", exportBalancesExcel);

  // Cari Detay Ekstre Filtre & Dışa Aktarım
  const detFrom = document.getElementById("detail-date-from");
  if (detFrom) detFrom.addEventListener("change", (e) => { ui.detailFilters.dateFrom = e.target.value; renderCurrentView(); });
  const detTo = document.getElementById("detail-date-to");
  if (detTo) detTo.addEventListener("change", (e) => { ui.detailFilters.dateTo = e.target.value; renderCurrentView(); });

  const btnPrintPdf = document.getElementById("btn-print-statement-pdf");
  if (btnPrintPdf) btnPrintPdf.addEventListener("click", () => handleAccountStatementExport("pdf"));
  const btnExpStXlsx = document.getElementById("btn-export-statement-xlsx");
  if (btnExpStXlsx) btnExpStXlsx.addEventListener("click", () => handleAccountStatementExport("excel"));

  // İşlemler Filtre & Butonlar
  const txSearch = document.getElementById("tx-search");
  if (txSearch) {
    txSearch.addEventListener("input", (e) => {
      ui.txFilters.search = e.target.value;
      renderCurrentView("tx-search", e.target.selectionStart);
    });
  }
  const txType = document.getElementById("tx-filter-type");
  if (txType) txType.addEventListener("change", (e) => { ui.txFilters.type = e.target.value; renderCurrentView(); });
  const txCur = document.getElementById("tx-filter-currency");
  if (txCur) txCur.addEventListener("change", (e) => { ui.txFilters.currency = e.target.value; renderCurrentView(); });
  const txFrom = document.getElementById("tx-date-from");
  if (txFrom) txFrom.addEventListener("change", (e) => { ui.txFilters.dateFrom = e.target.value; renderCurrentView(); });
  const txTo = document.getElementById("tx-date-to");
  if (txTo) txTo.addEventListener("change", (e) => { ui.txFilters.dateTo = e.target.value; renderCurrentView(); });

  const btnNewTx = document.getElementById("btn-new-tx");
  if (btnNewTx) btnNewTx.addEventListener("click", () => openTransactionModal({}, (msg) => showToast(msg)));
  const btnExpTx = document.getElementById("btn-export-tx-xlsx");
  if (btnExpTx) btnExpTx.addEventListener("click", exportTransactionsExcel);

  // Vade Takibi Sekmeleri & Hızlı Kapama
  root.querySelectorAll("[data-due-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.dueTab = btn.dataset.dueTab;
      renderCurrentView();
    });
  });

  root.querySelectorAll("[data-settle-tx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tx = store.state.transactions.find((t) => t.id === btn.dataset.settleTx);
      const acc = store.state.accounts.find((a) => a.id === tx?.accountId);
      if (tx) openSettleDueModal(tx, acc?.name || "Cari", (msg) => showToast(msg));
    });
  });

  const btnExpDues = document.getElementById("btn-export-dues-xlsx");
  if (btnExpDues) btnExpDues.addEventListener("click", exportDuesExcel);

  // Kasa & Banka
  const btnNewVault = document.getElementById("btn-new-vault");
  if (btnNewVault) btnNewVault.addEventListener("click", () => openVaultModal(null, (msg) => showToast(msg)));
  const btnVirman = document.getElementById("btn-open-virman");
  if (btnVirman) btnVirman.addEventListener("click", () => openVirmanModal((msg) => showToast(msg)));

  root.querySelectorAll("[data-edit-vault]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const v = store.state.vaults.find((x) => x.id === btn.dataset.editVault);
      if (v) openVaultModal(v, (msg) => showToast(msg));
    });
  });

  root.querySelectorAll("[data-delete-vault]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const v = store.state.vaults.find((x) => x.id === btn.dataset.deleteVault);
      if (!v) return;
      if (!confirm(`"${v.name}" hesabını silmek istediğinize emin misiniz?`)) return;
      try {
        await store.deleteVault(v.id);
        showToast("Kasa/Banka hesabı silindi.");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  // Raporlar Dışa Aktarma
  const btnRepBal = document.getElementById("btn-report-export-balances");
  if (btnRepBal) btnRepBal.addEventListener("click", exportBalancesExcel);
  const btnRepLed = document.getElementById("btn-report-export-ledger");
  if (btnRepLed) btnRepLed.addEventListener("click", exportTransactionsExcel);

  // Ayarlar
  const companyForm = document.getElementById("settings-company-form");
  if (companyForm) {
    companyForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await store.saveSettings(Object.fromEntries(fd.entries()));
        showToast("Firma bilgileri güncellendi.");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  const ratesForm = document.getElementById("settings-rates-form");
  if (ratesForm) {
    ratesForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const usd = parseFloat(document.getElementById("input-usd-rate").value);
      const eur = parseFloat(document.getElementById("input-eur-rate").value);
      try {
        await store.saveSettings({ rates: { TRY: 1, USD: usd, EUR: eur } });
        showToast("Döviz kurları güncellendi.");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  const btnLiveRates = document.getElementById("btn-fetch-live-rates");
  if (btnLiveRates) {
    btnLiveRates.addEventListener("click", async () => {
      btnLiveRates.disabled = true;
      btnLiveRates.textContent = "Çekiliyor...";
      try {
        const rates = await fetchLiveExchangeRates();
        await store.saveSettings({ rates });
        showToast(`Güncel kurlar alındı: USD ${rates.USD}, EUR ${rates.EUR}`);
      } catch (err) {
        showToast("Canlı kur alınamadı: " + err.message, "error");
      } finally {
        btnLiveRates.disabled = false;
        btnLiveRates.textContent = "↻ Canlı Kur Çek";
      }
    });
  }

  const btnFbSettings = document.getElementById("btn-open-fb-modal-settings");
  if (btnFbSettings) {
    btnFbSettings.addEventListener("click", () => {
      openFirebaseConfigModal((msg) => {
        showToast(msg, "info");
        renderCurrentView();
      });
    });
  }

  const btnMigrate = document.getElementById("btn-migrate-local-cloud");
  if (btnMigrate) {
    btnMigrate.addEventListener("click", async () => {
      if (!confirm("Yerel tarayıcıdaki demo/cari verileriniz Firebase hesabınıza yüklensin mi?")) return;
      try {
        await store.uploadSeedOrLocalToCloud("local");
        showToast("Yerel veriler Firebase Firestore'a başarıyla aktarıldı!");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  const btnSeedCloud = document.getElementById("btn-seed-cloud");
  if (btnSeedCloud) {
    btnSeedCloud.addEventListener("click", async () => {
      if (!confirm("Örnek cari, kasa ve fatura verileri Firebase hesabınıza eklensin mi?")) return;
      try {
        await store.uploadSeedOrLocalToCloud("seed");
        showToast("Örnek demo verileri buluta yüklendi!");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  const btnResetDemo = document.getElementById("btn-reset-demo-data");
  if (btnResetDemo) {
    btnResetDemo.addEventListener("click", () => {
      if (!confirm("Tüm yerel veriler başlangıç demo verilerine sıfırlansın mı?")) return;
      store.resetDemoData();
      showToast("Demo verileri sıfırlandı.");
    });
  }

  const btnExpJson = document.getElementById("btn-export-json");
  if (btnExpJson) {
    btnExpJson.addEventListener("click", () => {
      store.exportBackupJSON();
      showToast("JSON yedeği indirildi.");
    });
  }

  const inpImpJson = document.getElementById("input-import-json");
  if (inpImpJson) {
    inpImpJson.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const json = JSON.parse(text);
        await store.importBackupJSON(json);
        showToast("Yedek başarıyla geri yüklendi!");
      } catch (err) {
        showToast("Yedek yüklenemedi: " + err.message, "error");
      }
      e.target.value = "";
    });
  }

  const passForm = document.getElementById("settings-local-pass-form");
  if (passForm) {
    passForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const newPass = new FormData(e.target).get("newPass");
      try {
        store.setLocalPassword(newPass);
        e.target.reset();
        showToast("Yerel yönetici şifresi güncellendi.");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }
}

// --- Excel / PDF Dışa Aktarma İşlevleri ---
function exportBalancesExcel() {
  const rates = store.state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };
  const base = store.state.settings.baseCurrency || "TRY";
  const rows = store.state.accounts.map((acc) => {
    const sum = computeAccountSummary(acc, store.state.transactions, rates);
    return {
      "Cari Ünvanı": acc.name,
      "Tip": (ACCOUNT_TYPES[acc.type] || ACCOUNT_TYPES.musteri).label,
      "Yetkili": acc.contactName || "",
      "Telefon": acc.phone || "",
      "Vergi Dairesi": acc.taxOffice || "",
      "Vergi No": acc.taxNo || "",
      "Para Birimi": sum.currency,
      "Toplam Borç": Number(sum.totalDebit.toFixed(2)),
      "Toplam Alacak": Number(sum.totalCredit.toFixed(2)),
      "Net Bakiye": Number(sum.balance.toFixed(2)),
      [`${base} Karşılığı`]: Number(convertAmount(sum.balance, sum.currency, base, rates).toFixed(2))
    };
  });
  if (exportToExcel(rows, `cari-mizan-${todayISO()}`, "Cari Mizan")) {
    showToast("Cari bakiye mizanı Excel olarak indirildi.");
  } else {
    showToast("Dışa aktarılacak cari bulunamadı.", "info");
  }
}

function exportTransactionsExcel() {
  const accMap = new Map(store.state.accounts.map((a) => [a.id, a.name]));
  const vMap = new Map(store.state.vaults.map((v) => [v.id, v.name]));
  const rows = [...store.state.transactions]
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .map((tx) => ({
      "Tarih": formatDateTR(tx.date),
      "Vade": tx.dueDate ? formatDateTR(tx.dueDate) : "",
      "İşlem Türü": (TX_TYPES[tx.type] || {}).label || tx.type,
      "Belge No": tx.docNo || "",
      "Cari Hesap": accMap.get(tx.accountId) || (tx.type === "virman" ? "Virman" : ""),
      "Kasa / Banka": vMap.get(tx.vaultId) || "",
      "Açıklama": tx.description || "",
      "Matrah": Number(tx.netAmount || 0),
      "KDV %": Number(tx.vatRate || 0),
      "Toplam Tutar": Number(tx.amount || 0),
      "Para Birimi": tx.currency,
      "Kur": Number(tx.exchangeRate || 1),
      "Durum": tx.status === "odendi" ? "Kapandı" : tx.status === "kismi" ? "Kısmi" : "Açık"
    }));
  if (exportToExcel(rows, `cari-hareketler-${todayISO()}`, "Hareketler")) {
    showToast("Hareket listesi Excel olarak indirildi.");
  } else {
    showToast("Dışa aktarılacak hareket bulunamadı.", "info");
  }
}

function exportDuesExcel() {
  const dues = getDueItems(store.state).filter((d) => d.tx.status !== "odendi");
  const rows = dues.map((d) => ({
    "Vade Tarihi": formatDateTR(d.tx.dueDate),
    "Fatura Tarihi": formatDateTR(d.tx.date),
    "Durum": d.diff < 0 ? `${Math.abs(d.diff)} gün gecikti` : `${d.diff} gün kaldı`,
    "Yön": d.isReceivable ? "Alacak" : "Borç",
    "Cari Ünvanı": d.accountName,
    "Belge No": d.tx.docNo || "",
    "Açıklama": d.tx.description || "",
    "Tutar": Number(d.tx.amount),
    "Para Birimi": d.tx.currency
  }));
  if (exportToExcel(rows, `vade-takip-${todayISO()}`, "Açık Vadeler")) {
    showToast("Açık vadeler Excel olarak indirildi.");
  } else {
    showToast("Açık vade kaydı bulunamadı.", "info");
  }
}

function handleAccountStatementExport(format) {
  const acc = store.state.accounts.find((a) => a.id === ui.selectedAccountId);
  if (!acc) return;
  const rates = store.state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };
  const sum = computeAccountSummary(acc, store.state.transactions, rates);

  const rows = [];
  let running = sum.opening;
  if (Math.abs(sum.opening) > 0.005) {
    rows.push({
      date: "Devir",
      rawDate: "0000-00-00",
      docNo: "AÇILIŞ",
      typeLabel: "Açılış Bakiyesi",
      description: "Önceki dönem devir",
      dueDate: "—",
      debit: sum.opening > 0 ? sum.opening : 0,
      credit: sum.opening < 0 ? Math.abs(sum.opening) : 0,
      runningBalance: running
    });
  }
  for (const tx of sum.transactions) {
    const meta = TX_TYPES[tx.type] || TX_TYPES.satis_faturasi;
    const amt = convertAmount(tx.amount, tx.currency, sum.currency, rates);
    const debit = meta.direction === "debit" ? amt : 0;
    const credit = meta.direction === "credit" ? amt : 0;
    running += debit - credit;
    rows.push({
      date: formatDateTR(tx.date),
      rawDate: tx.date,
      docNo: tx.docNo || "—",
      typeLabel: meta.label,
      description: tx.description || "",
      dueDate: tx.dueDate ? formatDateTR(tx.dueDate) : "—",
      debit,
      credit,
      runningBalance: running
    });
  }

  const filtered = rows.filter((r) => {
    if (r.rawDate === "0000-00-00") return !ui.detailFilters.dateFrom;
    if (ui.detailFilters.dateFrom && r.rawDate < ui.detailFilters.dateFrom) return false;
    if (ui.detailFilters.dateTo && r.rawDate > ui.detailFilters.dateTo) return false;
    return true;
  });

  if (format === "pdf") {
    printStatementPDF({
      company: store.state.settings,
      account: acc,
      summary: sum,
      rows: filtered,
      dateFrom: ui.detailFilters.dateFrom,
      dateTo: ui.detailFilters.dateTo
    });
  } else {
    const excelRows = filtered.map((r) => ({
      "Tarih": r.date,
      "Belge No": r.docNo,
      "İşlem Türü": r.typeLabel,
      "Açıklama": r.description,
      "Vade": r.dueDate,
      "Borç": Number(r.debit.toFixed(2)),
      "Alacak": Number(r.credit.toFixed(2)),
      "Yürüyen Bakiye": Number(r.runningBalance.toFixed(2)),
      "Para Birimi": sum.currency
    }));
    const safeName = acc.name.toLowerCase().replace(/[^a-z0-9ğüşöçı]+/gi, "-").slice(0, 30);
    if (exportToExcel(excelRows, `ekstre-${safeName}-${todayISO()}`, "Cari Ekstre")) {
      showToast("Cari ekstre Excel olarak indirildi.");
    }
  }
}

// --- Mobil Sidebar ---
function openMobileSidebar() {
  document.getElementById("sidebar").classList.add("open");
  document.getElementById("sidebar-overlay").classList.add("open");
}

function closeMobileSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebar-overlay").classList.remove("open");
}

// --- Global App Shell Bağlantıları ---
function setupShellListeners() {
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => navigateTo(btn.dataset.view));
  });

  document.getElementById("btn-mobile-menu").addEventListener("click", openMobileSidebar);
  document.getElementById("sidebar-overlay").addEventListener("click", closeMobileSidebar);
  document.getElementById("btn-theme-toggle").addEventListener("click", toggleTheme);

  document.getElementById("btn-quick-tx").addEventListener("click", () => {
    openTransactionModal({}, (msg) => showToast(msg));
  });

  document.getElementById("base-currency-select").addEventListener("change", async (e) => {
    try {
      await store.saveSettings({ baseCurrency: e.target.value });
      showToast(`Raporlama para birimi ${e.target.value} olarak ayarlandı.`, "info");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("btn-logout").addEventListener("click", async () => {
    await store.logout();
    showAuthScreen();
    showToast("Oturum kapatıldı.", "info");
  });

  // Escape tuşu ile modalı kapat
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const root = document.getElementById("modal-root");
      if (root && root.innerHTML) root.innerHTML = "";
    }
  });
}

// --- Bootstrap ---
async function init() {
  initTheme();
  setupAuthScreen();
  setupShellListeners();

  store.subscribe(() => {
    if (store.user) {
      renderCurrentView();
    }
  });

  await store.initAuthObserver((user) => {
    if (user) {
      showAppShell();
    } else {
      showAuthScreen();
    }
  });
}

init();
