// Basic Mod & Aylık Çalışma Ekranları:
// 1. Tek Sayfa Özet (basic_overview) — Maksimum sadelik, sıfır modal hızlı giriş
// 2. O Ayki Çalışma Ekranı (monthly_workspace) — Seçili ayın hızlı çalışma masası
// 3. Ay Ay Detay (monthly_archive) — 12 aylık yıl karşılaştırması

import {
  TX_TYPES,
  ACCOUNT_TYPES,
  formatMoney,
  convertAmount,
  formatDateTR,
  todayISO,
  computeAccountSummary,
  computeVaultBalance,
  escapeHtml
} from "./utils.js";
import { getDueItems } from "./views.js";
import { getPaymentPlanAlerts } from "./payment-plan-view.js";

export const TR_MONTH_NAMES = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık"
];

export function formatMonthLabelTR(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || "";
  const [y, m] = ym.split("-");
  const idx = parseInt(m, 10) - 1;
  return `${TR_MONTH_NAMES[idx] || m} ${y}`;
}

export function shiftMonthKey(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function defaultDateForMonth(ym) {
  const today = todayISO();
  if (today.startsWith(ym)) return today;
  return `${ym}-01`;
}

export function computeMonthMetrics(state, ym) {
  const base = state.settings.baseCurrency || "TRY";
  const rates = state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };

  const txs = state.transactions
    .filter((t) => String(t.date || "").startsWith(ym))
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""));

  let sales = 0;
  let purchases = 0;
  let collections = 0;
  let payments = 0;

  for (const tx of txs) {
    const val = convertAmount(tx.amount, tx.currency, base, rates);
    if (tx.type === "satis_faturasi" || tx.type === "borc_dekontu") sales += val;
    else if (tx.type === "alis_faturasi" || tx.type === "alacak_dekontu") purchases += val;
    else if (tx.type === "tahsilat") collections += val;
    else if (tx.type === "odeme") payments += val;
  }

  return {
    ym,
    base,
    txs,
    sales,
    purchases,
    collections,
    payments,
    netCash: collections - payments,
    netTrade: sales - purchases
  };
}

// Ortak Süper Hızlı Giriş Çubuğu (Modal açmadan, Enter'a basınca anında kaydeder; yeni cari yazarsanız otomatik açar!)
function renderFastEntryBar(state, { formId, activeType = "satis_faturasi", defaultDate, presetAccountName = "" }) {
  const accountOptions = state.accounts
    .map((a) => `<option value="${escapeHtml(a.name)}"></option>`)
    .join("");

  const vaultOptions = state.vaults
    .map((v) => `<option value="${v.id}">${escapeHtml(v.name)} (${v.currency})</option>`)
    .join("");

  const isCash = activeType === "tahsilat" || activeType === "odeme";

  return `
    <div class="fast-entry-card">
      <div class="fast-entry-top">
        <div class="fast-type-pills" data-fast-pills="${formId}">
          <button type="button" class="fast-type-pill ${activeType === "satis_faturasi" ? "active" : ""}" data-fast-type="satis_faturasi">Satış / İş</button>
          <button type="button" class="fast-type-pill ${activeType === "tahsilat" ? "active" : ""}" data-fast-type="tahsilat">Tahsilat (Giriş)</button>
          <button type="button" class="fast-type-pill ${activeType === "alis_faturasi" ? "active" : ""}" data-fast-type="alis_faturasi">Alış / Malzeme</button>
          <button type="button" class="fast-type-pill ${activeType === "odeme" ? "active" : ""}" data-fast-type="odeme">Ödeme (Çıkış)</button>
        </div>
        <span class="fast-entry-hint">Yeni firma adını direkt yazın, <strong>Enter</strong>'a basın → otomatik kaydeder</span>
      </div>

      <form id="${formId}" data-fast-entry-form="1">
        <input type="hidden" name="type" value="${activeType}" />
        <div class="fast-entry-row">
          <input
            name="accountName"
            list="${formId}-accounts"
            class="input"
            placeholder="Firma / Kişi adı yazın veya seçin..."
            value="${escapeHtml(presetAccountName)}"
            autocomplete="off"
            required
          />
          <datalist id="${formId}-accounts">${accountOptions}</datalist>

          <input
            name="description"
            class="input"
            placeholder="Açıklama (opsiyonel — örn: Ferforje kapı)"
          />

          <input
            name="amount"
            type="number"
            step="0.01"
            min="0.01"
            class="input"
            placeholder="Tutar"
            required
          />

          <select name="currency" class="select">
            <option value="TRY">₺ TRY</option>
            <option value="USD">$ USD</option>
            <option value="EUR">€ EUR</option>
          </select>

          <button type="submit" class="btn btn-primary">Kaydet ↵</button>
        </div>

        <div class="fast-entry-extra">
          <input name="date" type="date" class="input" value="${defaultDate}" title="İşlem Tarihi" />
          <select name="vaultId" class="select ${isCash ? "" : "hidden"}" data-fast-vault title="Kasa / Banka">
            ${vaultOptions || `<option value="">Varsayılan Kasa</option>`}
          </select>
          <input name="dueDate" type="date" class="input ${isCash ? "hidden" : ""}" data-fast-due title="Vade Tarihi (Opsiyonel)" placeholder="Vade" />
        </div>
      </form>
    </div>
  `;
}

// ============================================================
// 1. TEK SAYFA ÖZET (Basic Mod — Maksimum Sadelik)
// ============================================================
export function renderBasicOverviewView(state, filters, fastState = {}) {
  const base = state.settings.baseCurrency || "TRY";
  const rates = state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };

  let totalReceivables = 0;
  let totalPayables = 0;
  const accountSummaries = state.accounts.map((acc) => {
    const sum = computeAccountSummary(acc, state.transactions, rates);
    const inBase = convertAmount(sum.balance, sum.currency, base, rates);
    if (inBase > 0) totalReceivables += inBase;
    else if (inBase < 0) totalPayables += Math.abs(inBase);
    return { acc, sum, inBase };
  });

  let totalLiquidity = 0;
  for (const v of state.vaults) {
    const bal = computeVaultBalance(v, state.transactions);
    totalLiquidity += convertAmount(bal, v.currency, base, rates);
  }

  const q = (filters.search || "").toLowerCase().trim();
  const filteredAccounts = accountSummaries
    .filter(({ acc }) => {
      if (filters.type && filters.type !== "all" && acc.type !== filters.type) return false;
      if (q) {
        const hay = `${acc.name} ${acc.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => Math.abs(b.inBase) - Math.abs(a.inBase));

  const urgentDues = getDueItems(state)
    .filter((d) => d.tx.status !== "odendi")
    .slice(0, 5);

  const accountMap = new Map(state.accounts.map((a) => [a.id, a]));
  const recentTxs = [...state.transactions]
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""))
    .slice(0, 6);

  const planAlerts = getPaymentPlanAlerts(state);
  const planBanner =
    planAlerts.overdue.length > 0 || planAlerts.unconfirmed.length > 0
      ? `
      <div class="plan-alert-bar ${planAlerts.overdue.length > 0 ? "danger" : "warn"}">
        <div>
          <strong>Ödeme Planı:</strong>
          ${planAlerts.overdue.length > 0 ? `<strong>🔴 ${planAlerts.overdue.length} zamanı geçmiş</strong>` : ""}
          ${planAlerts.unconfirmed.length > 0 ? `<span> • <strong>🟠 ${planAlerts.unconfirmed.length} patron teyidi bekliyor</strong></span>` : ""}
        </div>
        <button type="button" class="btn btn-sm ${planAlerts.overdue.length > 0 ? "btn-rose" : "btn-primary"}" data-goto-view="payment_plan">
          Ödeme Planını Aç →
        </button>
      </div>
    `
      : "";

  return `
    ${planBanner}

    <!-- 3 Sade Ana Rakam -->
    <div class="basic-kpi-strip">
      <div class="basic-kpi-item">
        <div>
          <span>Alacağımız</span>
          <strong class="text-emerald">${formatMoney(totalReceivables, base)}</strong>
        </div>
      </div>
      <div class="basic-kpi-item">
        <div>
          <span>Borcumuz</span>
          <strong class="text-rose">${formatMoney(totalPayables, base)}</strong>
        </div>
      </div>
      <div class="basic-kpi-item">
        <div>
          <span>Kasa & Banka</span>
          <strong>${formatMoney(totalLiquidity, base)}</strong>
        </div>
      </div>
    </div>

    <!-- Süper Hızlı Giriş (Modal Yok, Yaz + Enter) -->
    ${renderFastEntryBar(state, {
      formId: "basic-fast-form",
      activeType: fastState.type || "satis_faturasi",
      defaultDate: todayISO(),
      presetAccountName: fastState.accountName || ""
    })}

    <!-- Sade 2 Sütun: Sol Cariler, Sağ Açık Vadeler + Son İşlemler -->
    <div class="basic-layout">
      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">Cariler (${filteredAccounts.length})</h3>
          <div class="filter-group">
            <input id="basic-acc-search" class="input" style="width:170px;" placeholder="Cari ara..." value="${escapeHtml(filters.search || "")}" />
            <select id="basic-acc-type" class="select">
              <option value="all" ${filters.type === "all" ? "selected" : ""}>Tümü</option>
              <option value="musteri" ${filters.type === "musteri" ? "selected" : ""}>Müşteri</option>
              <option value="tedarikci" ${filters.type === "tedarikci" ? "selected" : ""}>Tedarikçi</option>
            </select>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <tbody>
              ${
                filteredAccounts.length
                  ? filteredAccounts
                      .map(({ acc, sum }) => {
                        const balClass =
                          sum.balance > 0.005
                            ? "text-emerald"
                            : sum.balance < -0.005
                            ? "text-rose"
                            : "text-muted";
                        const balText =
                          sum.balance > 0.005
                            ? "Alacak"
                            : sum.balance < -0.005
                            ? "Borç"
                            : "Sıfır";
                        return `
                        <tr>
                          <td class="row-clickable" data-open-account="${acc.id}">
                            <div class="cell-primary">${escapeHtml(acc.name)}</div>
                          </td>
                          <td class="num">
                            <strong class="${balClass}">${formatMoney(Math.abs(sum.balance), sum.currency)}</strong>
                            <span class="cell-sub" style="margin-left:4px;">${balText}</span>
                          </td>
                          <td>
                            <div class="actions-cell">
                              <button type="button" class="btn btn-sm btn-emerald" data-prefill-fast="tahsilat" data-acc-name="${escapeHtml(acc.name)}" data-acc-cur="${acc.currency}">Al</button>
                              <button type="button" class="btn btn-sm" data-prefill-fast="odeme" data-acc-name="${escapeHtml(acc.name)}" data-acc-cur="${acc.currency}">Öde</button>
                              <button type="button" class="btn btn-sm btn-ghost" data-open-account="${acc.id}">Ekstre</button>
                            </div>
                          </td>
                        </tr>
                      `;
                      })
                      .join("")
                  : `<tr><td colspan="3" class="empty-state">Yukarıdan ilk işleminizi yazdığınızda cari otomatik oluşur.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="basic-side-stack">
        ${
          urgentDues.length
            ? `
            <div class="panel">
              <div class="panel-header">
                <h3 class="panel-title">Açık Vadeler</h3>
              </div>
              <div class="table-wrap">
                <table class="data-table">
                  <tbody>
                    ${urgentDues
                      .map((d) => {
                        const badge =
                          d.diff < 0
                            ? `<span class="badge badge-rose">${Math.abs(d.diff)}g gecikti</span>`
                            : `<span class="badge badge-sky">${formatDateTR(d.tx.dueDate)}</span>`;
                        return `
                        <tr>
                          <td>
                            <div class="cell-primary">${escapeHtml(d.accountName)}</div>
                            <div class="cell-sub">${badge}</div>
                          </td>
                          <td class="num">
                            <strong class="${d.isReceivable ? "text-emerald" : "text-rose"}">${formatMoney(d.tx.amount, d.tx.currency)}</strong>
                          </td>
                          <td style="text-align:right;">
                            <button type="button" class="btn btn-sm ${d.isReceivable ? "btn-emerald" : "btn-primary"}" data-instant-settle="${d.tx.id}">
                              ${d.isReceivable ? "Al ✓" : "Öde ✓"}
                            </button>
                          </td>
                        </tr>
                      `;
                      })
                      .join("")}
                  </tbody>
                </table>
              </div>
            </div>
          `
            : ""
        }

        <div class="panel">
          <div class="panel-header">
            <h3 class="panel-title">Son Hareketler</h3>
            <button type="button" class="btn btn-sm btn-ghost" data-goto-view="monthly_workspace">Bu Ay →</button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <tbody>
                ${
                  recentTxs.length
                    ? recentTxs
                        .map((tx) => {
                          const meta = TX_TYPES[tx.type] || TX_TYPES.satis_faturasi;
                          const acc = accountMap.get(tx.accountId);
                          return `
                          <tr>
                            <td>
                              <div class="cell-primary">${escapeHtml(acc?.name || "Virman")}</div>
                              <div class="cell-sub">${formatDateTR(tx.date)} ${tx.description ? `• ${escapeHtml(tx.description)}` : ""}</div>
                            </td>
                            <td><span class="badge ${meta.badge}">${meta.shortLabel}</span></td>
                            <td class="num"><strong>${formatMoney(tx.amount, tx.currency)}</strong></td>
                          </tr>
                        `;
                        })
                        .join("")
                    : `<tr><td colspan="3" class="empty-state" style="padding:18px;">Henüz hareket yok.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// 2. O AYKİ ÇALIŞMA EKRANI (Aktif Ayın Hızlı Kayıt & Defteri)
// ============================================================
export function renderMonthlyWorkspaceView(state, workMonth, workFilter = "all", fastState = {}) {
  const m = computeMonthMetrics(state, workMonth);
  const base = m.base;
  const accountMap = new Map(state.accounts.map((a) => [a.id, a]));
  const vaultMap = new Map(state.vaults.map((v) => [v.id, v]));

  const filteredTxs = m.txs.filter((tx) => {
    if (workFilter === "all") return true;
    if (workFilter === "sales") return tx.type === "satis_faturasi" || tx.type === "borc_dekontu";
    if (workFilter === "collections") return tx.type === "tahsilat";
    if (workFilter === "purchases") return tx.type === "alis_faturasi" || tx.type === "alacak_dekontu";
    if (workFilter === "payments") return tx.type === "odeme";
    return true;
  });

  const monthDues = getDueItems(state).filter(
    (d) => d.tx.status !== "odendi" && String(d.tx.dueDate || "").startsWith(workMonth)
  );

  return `
    <!-- Ay Seçici Bar -->
    <div class="month-switcher">
      <div class="month-nav-controls">
        <button type="button" class="btn" id="btn-ws-prev-month">← Önceki</button>
        <div class="month-current-title">${formatMonthLabelTR(workMonth)}</div>
        <button type="button" class="btn" id="btn-ws-next-month">Sonraki →</button>
        <input type="month" id="input-ws-month" class="input" value="${workMonth}" title="Ay Seç" />
        <button type="button" class="btn btn-ghost btn-sm" id="btn-ws-today-month">Bugün</button>
      </div>
      <div class="filter-group">
        <button type="button" class="btn btn-sm" id="btn-ws-export-xlsx">Excel İndir</button>
      </div>
    </div>

    <!-- 3 Sade Aylık Özet -->
    <div class="basic-kpi-strip">
      <div class="basic-kpi-item">
        <div>
          <span>Satış / İş</span>
          <strong>${formatMoney(m.sales, base)}</strong>
        </div>
      </div>
      <div class="basic-kpi-item">
        <div>
          <span>Tahsilat (Giriş)</span>
          <strong class="text-emerald">${formatMoney(m.collections, base)}</strong>
        </div>
      </div>
      <div class="basic-kpi-item">
        <div>
          <span>Ödeme / Net Nakit</span>
          <strong class="${m.netCash >= 0 ? "text-emerald" : "text-rose"}">${formatMoney(m.netCash, base, true)}</strong>
        </div>
        <div class="cell-sub" style="text-align:right;">Çıkış: ${formatMoney(m.payments, base)}</div>
      </div>
    </div>

    <!-- Süper Hızlı Giriş Çubuğu (Enter'la Ard Arda Kayıt) -->
    ${renderFastEntryBar(state, {
      formId: "ws-fast-form",
      activeType: fastState.type || "satis_faturasi",
      defaultDate: defaultDateForMonth(workMonth),
      presetAccountName: fastState.accountName || ""
    })}

    <!-- O Ayın Defteri -->
    <div class="panel" style="margin-bottom:18px;">
      <div class="panel-header">
        <h3 class="panel-title">${formatMonthLabelTR(workMonth)} Defteri (${filteredTxs.length})</h3>
        <div class="pill-tabs">
          <button type="button" class="pill-tab ${workFilter === "all" ? "active" : ""}" data-ws-filter="all">Tümü</button>
          <button type="button" class="pill-tab ${workFilter === "sales" ? "active" : ""}" data-ws-filter="sales">Satış</button>
          <button type="button" class="pill-tab ${workFilter === "collections" ? "active" : ""}" data-ws-filter="collections">Tahsilat</button>
          <button type="button" class="pill-tab ${workFilter === "purchases" ? "active" : ""}" data-ws-filter="purchases">Alış</button>
          <button type="button" class="pill-tab ${workFilter === "payments" ? "active" : ""}" data-ws-filter="payments">Ödeme</button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tarih</th>
              <th>Tür</th>
              <th>Cari</th>
              <th>Açıklama</th>
              <th class="num">Tutar</th>
              <th style="text-align:right;">Sil</th>
            </tr>
          </thead>
          <tbody>
            ${
              filteredTxs.length
                ? filteredTxs
                    .map((tx) => {
                      const meta = TX_TYPES[tx.type] || TX_TYPES.satis_faturasi;
                      const acc = accountMap.get(tx.accountId);
                      const vSrc = vaultMap.get(tx.vaultId);
                      const vDst = vaultMap.get(tx.targetVaultId);
                      const party =
                        tx.type === "virman"
                          ? `${vSrc?.name || "—"} → ${vDst?.name || "—"}`
                          : acc?.name || "—";
                      return `
                      <tr>
                        <td>${formatDateTR(tx.date)}</td>
                        <td><span class="badge ${meta.badge}">${meta.shortLabel}</span></td>
                        <td class="cell-primary ${acc ? "row-clickable" : ""}" ${acc ? `data-open-account="${acc.id}"` : ""}>${escapeHtml(party)}</td>
                        <td>${escapeHtml(tx.description || tx.docNo || "—")}</td>
                        <td class="num"><strong>${formatMoney(tx.amount, tx.currency)}</strong></td>
                        <td style="text-align:right;">
                          <button type="button" class="btn btn-sm btn-ghost text-rose" data-delete-tx="${tx.id}">✕</button>
                        </td>
                      </tr>
                    `;
                    })
                    .join("")
                : `<tr><td colspan="6"><div class="empty-state">Bu ayda kayıt yok — yukarıya yazıp Enter'a basın.</div></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>

    ${
      monthDues.length
        ? `
        <div class="panel">
          <div class="panel-header">
            <h3 class="panel-title">${formatMonthLabelTR(workMonth)} Vadeleri (${monthDues.length})</h3>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <tbody>
                ${monthDues
                  .map(
                    (d) => `
                  <tr>
                    <td><strong>${formatDateTR(d.tx.dueDate)}</strong></td>
                    <td class="cell-primary">${escapeHtml(d.accountName)}</td>
                    <td>${escapeHtml(d.tx.description || d.tx.docNo || "—")}</td>
                    <td class="num"><strong class="${d.isReceivable ? "text-emerald" : "text-rose"}">${formatMoney(d.tx.amount, d.tx.currency)}</strong></td>
                    <td style="text-align:right;">
                      <button type="button" class="btn btn-sm ${d.isReceivable ? "btn-emerald" : "btn-primary"}" data-instant-settle="${d.tx.id}">
                        ${d.isReceivable ? "Tahsil Et ✓" : "Öde ✓"}
                      </button>
                    </td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      `
        : ""
    }
  `;
}

// ============================================================
// 3. AY AY DETAY GÖRÜNÜMÜ (12 Aylık Yıl Özeti + Seçili Ay Detayı)
// ============================================================
export function renderMonthlyArchiveView(state, selectedYear, focusedMonthKey) {
  const base = state.settings.baseCurrency || "TRY";
  const accountMap = new Map(state.accounts.map((a) => [a.id, a]));

  const months = [];
  let yearSales = 0;
  let yearPurchases = 0;
  let yearCollections = 0;
  let yearPayments = 0;

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const ym = `${selectedYear}-${String(mIdx + 1).padStart(2, "0")}`;
    const stat = computeMonthMetrics(state, ym);
    yearSales += stat.sales;
    yearPurchases += stat.purchases;
    yearCollections += stat.collections;
    yearPayments += stat.payments;
    months.push({ ...stat, monthName: TR_MONTH_NAMES[mIdx] });
  }

  const focused = months.find((x) => x.ym === focusedMonthKey) || months[new Date().getMonth()];

  const rates = state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };
  const perAccount = new Map();
  for (const tx of focused.txs) {
    if (!tx.accountId || tx.type === "virman") continue;
    const entry = perAccount.get(tx.accountId) || {
      id: tx.accountId,
      name: accountMap.get(tx.accountId)?.name || "Silinmiş Cari",
      sales: 0,
      collections: 0,
      purchases: 0,
      payments: 0
    };
    const val = convertAmount(tx.amount, tx.currency, base, rates);
    if (tx.type === "satis_faturasi" || tx.type === "borc_dekontu") entry.sales += val;
    else if (tx.type === "tahsilat") entry.collections += val;
    else if (tx.type === "alis_faturasi" || tx.type === "alacak_dekontu") entry.purchases += val;
    else if (tx.type === "odeme") entry.payments += val;
    perAccount.set(tx.accountId, entry);
  }
  const focusedAccounts = Array.from(perAccount.values());

  return `
    <div class="month-switcher">
      <div class="month-nav-controls">
        <button type="button" class="btn" id="btn-arch-prev-year">← ${selectedYear - 1}</button>
        <div class="month-current-title">${selectedYear} Yılı Ay Ay Özeti</div>
        <button type="button" class="btn" id="btn-arch-next-year">${selectedYear + 1} →</button>
      </div>
      <div class="filter-group">
        <button type="button" class="btn" id="btn-arch-export-xlsx">${selectedYear} Excel İndir</button>
      </div>
    </div>

    <div class="basic-kpi-strip">
      <div class="basic-kpi-item">
        <div>
          <span>${selectedYear} Toplam Satış</span>
          <strong>${formatMoney(yearSales, base)}</strong>
        </div>
      </div>
      <div class="basic-kpi-item">
        <div>
          <span>${selectedYear} Toplam Tahsilat</span>
          <strong class="text-emerald">${formatMoney(yearCollections, base)}</strong>
        </div>
      </div>
      <div class="basic-kpi-item">
        <div>
          <span>${selectedYear} Yıllık Net Nakit</span>
          <strong class="${yearCollections - yearPayments >= 0 ? "text-emerald" : "text-rose"}">
            ${formatMoney(yearCollections - yearPayments, base, true)}
          </strong>
        </div>
        <div class="cell-sub" style="text-align:right;">Ödeme: ${formatMoney(yearPayments, base)}</div>
      </div>
    </div>

    <div class="panel" style="margin-bottom:20px;">
      <div class="panel-header">
        <h3 class="panel-title">${selectedYear} Aylık Grafik</h3>
      </div>
      <div class="panel-body">
        <div class="chart-wrap" style="height:220px;">
          <canvas id="chart-yearly-months"></canvas>
        </div>
      </div>
    </div>

    <div class="months-grid">
      ${months
        .map((m) => {
          const isSelected = m.ym === focused.ym;
          const isEmpty = m.txs.length === 0;
          return `
          <div class="month-card ${isSelected ? "selected" : ""} ${isEmpty ? "empty-month" : ""}" data-select-archive-month="${m.ym}">
            <div class="month-card-top">
              <span class="month-card-name">${m.monthName}</span>
              <span class="badge ${isEmpty ? "badge-slate" : "badge-indigo"}">${m.txs.length}</span>
            </div>
            <div class="month-card-rows">
              <div class="month-card-row"><span>Satış</span><strong>${formatMoney(m.sales, base)}</strong></div>
              <div class="month-card-row"><span>Giriş</span><strong class="text-emerald">${formatMoney(m.collections, base)}</strong></div>
              <div class="month-card-row"><span>Çıkış</span><strong class="text-rose">${formatMoney(m.payments, base)}</strong></div>
            </div>
            <div class="month-card-net">
              <span>Net</span>
              <span class="${m.netCash >= 0 ? "text-emerald" : "text-rose"}">${formatMoney(m.netCash, base, true)}</span>
            </div>
          </div>
        `;
        })
        .join("")}
    </div>

    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">${formatMonthLabelTR(focused.ym)} Detayı (${focused.txs.length} kayıt)</h3>
        </div>
        <button type="button" class="btn btn-primary" data-open-month-workspace="${focused.ym}">
          Bu Ayın Çalışma Ekranını Aç →
        </button>
      </div>

      ${
        focusedAccounts.length
          ? `
          <div class="panel-body" style="border-bottom:1px solid var(--border);background:var(--bg-subtle);">
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Cari</th>
                    <th class="num">Satış</th>
                    <th class="num">Tahsilat</th>
                    <th class="num">Alış</th>
                    <th class="num">Ödeme</th>
                  </tr>
                </thead>
                <tbody>
                  ${focusedAccounts
                    .map(
                      (a) => `
                    <tr class="row-clickable" data-open-account="${a.id}">
                      <td class="cell-primary">${escapeHtml(a.name)}</td>
                      <td class="num">${a.sales ? formatMoney(a.sales, base) : "—"}</td>
                      <td class="num text-emerald">${a.collections ? formatMoney(a.collections, base) : "—"}</td>
                      <td class="num">${a.purchases ? formatMoney(a.purchases, base) : "—"}</td>
                      <td class="num text-rose">${a.payments ? formatMoney(a.payments, base) : "—"}</td>
                    </tr>
                  `
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>
        `
          : ""
      }

      <div class="table-wrap">
        <table class="data-table">
          <tbody>
            ${
              focused.txs.length
                ? focused.txs
                    .map((tx) => {
                      const meta = TX_TYPES[tx.type] || TX_TYPES.satis_faturasi;
                      const acc = accountMap.get(tx.accountId);
                      return `
                      <tr>
                        <td>${formatDateTR(tx.date)}</td>
                        <td><span class="badge ${meta.badge}">${meta.shortLabel}</span></td>
                        <td class="cell-primary">${escapeHtml(acc?.name || "Virman")}</td>
                        <td>${escapeHtml(tx.description || tx.docNo || "—")}</td>
                        <td class="num"><strong>${formatMoney(tx.amount, tx.currency)}</strong></td>
                      </tr>
                    `;
                    })
                    .join("")
                : `<tr><td colspan="5"><div class="empty-state">${formatMonthLabelTR(focused.ym)} ayında kayıt yok.</div></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}
