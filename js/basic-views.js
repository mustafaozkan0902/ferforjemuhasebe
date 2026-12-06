// Basic Mod & Aylık Çalışma Ekranları:
// 1. Tek Sayfa Özet (basic_overview)
// 2. O Ayki Çalışma Ekranı (monthly_workspace)
// 3. Ay Ay Detay (monthly_archive)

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

// ============================================================
// 1. TEK SAYFA ÖZET (Her Şey Tek Ekranda - Basic Mod Ana Sayfa)
// ============================================================
export function renderBasicOverviewView(state, filters) {
  const base = state.settings.baseCurrency || "TRY";
  const rates = state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };
  const currentMonth = todayISO().slice(0, 7);
  const monthStat = computeMonthMetrics(state, currentMonth);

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
  const vaultItems = state.vaults.map((v) => {
    const bal = computeVaultBalance(v, state.transactions);
    const inBase = convertAmount(bal, v.currency, base, rates);
    totalLiquidity += inBase;
    return { v, bal, inBase };
  });

  // Arama & tip filtresi
  const q = (filters.search || "").toLowerCase().trim();
  const filteredAccounts = accountSummaries
    .filter(({ acc }) => {
      if (filters.type && filters.type !== "all" && acc.type !== filters.type) return false;
      if (q) {
        const hay = `${acc.name} ${acc.contactName} ${acc.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => Math.abs(b.inBase) - Math.abs(a.inBase));

  // Yaklaşan ve geciken vadeler (en acil 6)
  const urgentDues = getDueItems(state)
    .filter((d) => d.tx.status !== "odendi")
    .slice(0, 6);

  const accountMap = new Map(state.accounts.map((a) => [a.id, a]));
  const recentTxs = [...state.transactions]
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""))
    .slice(0, 6);

  return `
    <!-- 4 Sade Özet Kart -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-head">
          <span>Toplam Alacağımız</span>
          <div class="kpi-icon emerald">↗</div>
        </div>
        <div class="kpi-value text-emerald">${formatMoney(totalReceivables, base)}</div>
        <div class="kpi-sub"><span>Müşterilerden beklenen toplam</span></div>
      </div>

      <div class="kpi-card">
        <div class="kpi-head">
          <span>Toplam Borcumuz</span>
          <div class="kpi-icon rose">↙</div>
        </div>
        <div class="kpi-value text-rose">${formatMoney(totalPayables, base)}</div>
        <div class="kpi-sub"><span>Tedarikçilere ödenecek toplam</span></div>
      </div>

      <div class="kpi-card">
        <div class="kpi-head">
          <span>Kasa & Banka Toplamı</span>
          <div class="kpi-icon indigo">₺</div>
        </div>
        <div class="kpi-value">${formatMoney(totalLiquidity, base)}</div>
        <div class="kpi-sub"><span>${state.vaults.length} hesapta eldeki nakit</span></div>
      </div>

      <div class="kpi-card row-clickable" data-goto-view="monthly_workspace">
        <div class="kpi-head">
          <span>${formatMonthLabelTR(currentMonth)} Net Nakit</span>
          <div class="kpi-icon amber">◷</div>
        </div>
        <div class="kpi-value ${monthStat.netCash >= 0 ? "text-emerald" : "text-rose"}">
          ${formatMoney(monthStat.netCash, base, true)}
        </div>
        <div class="kpi-sub">
          <span>Giren: ${formatMoney(monthStat.collections, base)} • Çıkan: ${formatMoney(monthStat.payments, base)}</span>
        </div>
      </div>
    </div>

    <!-- Tek Tık Hızlı İşlemler -->
    <div class="quick-action-bar">
      <button type="button" class="quick-action-btn" data-quick-tx-type="satis_faturasi">
        <div class="qa-icon" style="background:var(--primary-soft);color:var(--primary);">+</div>
        <div>
          <strong>Satış / İş Ekle</strong>
          <span>Müşteriye borç / fatura yaz</span>
        </div>
      </button>
      <button type="button" class="quick-action-btn" data-quick-tx-type="tahsilat">
        <div class="qa-icon" style="background:var(--emerald-soft);color:var(--emerald);">↓</div>
        <div>
          <strong>Tahsilat Al</strong>
          <span>Müşteriden para girişi</span>
        </div>
      </button>
      <button type="button" class="quick-action-btn" data-quick-tx-type="odeme">
        <div class="qa-icon" style="background:var(--rose-soft);color:var(--rose);">↑</div>
        <div>
          <strong>Ödeme Yap</strong>
          <span>Tedarikçiye / gidere ödeme</span>
        </div>
      </button>
      <button type="button" class="quick-action-btn" id="btn-basic-new-account">
        <div class="qa-icon" style="background:var(--amber-soft);color:var(--amber);">☺</div>
        <div>
          <strong>Yeni Cari Ekle</strong>
          <span>Müşteri veya tedarikçi kartı</span>
        </div>
      </button>
    </div>

    <!-- Tek Sayfa 2 Sütunlu Ana Alan -->
    <div class="basic-layout">
      <!-- SOL: Tüm Cariler ve Bakiyeler -->
      <div class="panel">
        <div class="panel-header">
          <div>
            <h3 class="panel-title">Tüm Cariler & Bakiyeler (${filteredAccounts.length})</h3>
            <p class="panel-sub">Ekstre için cari adına tıklayın veya doğrudan işlem girin</p>
          </div>
          <div class="filter-group">
            <input id="basic-acc-search" class="input" style="width:185px;" placeholder="Cari ara..." value="${escapeHtml(filters.search || "")}" />
            <select id="basic-acc-type" class="select">
              <option value="all" ${filters.type === "all" ? "selected" : ""}>Tümü</option>
              <option value="musteri" ${filters.type === "musteri" ? "selected" : ""}>Müşteriler</option>
              <option value="tedarikci" ${filters.type === "tedarikci" ? "selected" : ""}>Tedarikçiler</option>
            </select>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Cari Hesap</th>
                <th class="num">Güncel Bakiye</th>
                <th style="text-align:right;">Hızlı İşlem</th>
              </tr>
            </thead>
            <tbody>
              ${
                filteredAccounts.length
                  ? filteredAccounts
                      .map(({ acc, sum }) => {
                        const tm = ACCOUNT_TYPES[acc.type] || ACCOUNT_TYPES.musteri;
                        const balClass =
                          sum.balance > 0.005
                            ? "text-emerald"
                            : sum.balance < -0.005
                            ? "text-rose"
                            : "text-muted";
                        const balText =
                          sum.balance > 0.005
                            ? "Alacağımız"
                            : sum.balance < -0.005
                            ? "Borcumuz"
                            : "Kapalı";
                        return `
                        <tr>
                          <td class="row-clickable" data-open-account="${acc.id}">
                            <div class="cell-primary">${escapeHtml(acc.name)}</div>
                            <div class="cell-sub">
                              <span class="badge ${tm.badge}" style="padding:1px 7px;font-size:10.5px;">${tm.label}</span>
                              ${acc.phone ? ` • ${escapeHtml(acc.phone)}` : ""}
                            </div>
                          </td>
                          <td class="num">
                            <strong class="${balClass}">${formatMoney(Math.abs(sum.balance), sum.currency)}</strong>
                            <div class="cell-sub">${balText}</div>
                          </td>
                          <td>
                            <div class="actions-cell">
                              <button type="button" class="btn btn-sm btn-emerald" data-quick-account-tx="tahsilat" data-acc-id="${acc.id}" title="Tahsilat Al">Al</button>
                              <button type="button" class="btn btn-sm" data-quick-account-tx="odeme" data-acc-id="${acc.id}" title="Ödeme Yap">Öde</button>
                              <button type="button" class="btn btn-sm btn-primary" data-open-account="${acc.id}">Ekstre</button>
                            </div>
                          </td>
                        </tr>
                      `;
                      })
                      .join("")
                  : `<tr><td colspan="3" class="empty-state">Henüz cari hesap eklenmemiş. Yukarıdan "Yeni Cari Ekle" butonuna tıklayın.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- SAĞ: Vadesi Gelenler + Kasa/Banka + Son Hareketler -->
      <div class="basic-side-stack">
        <!-- Geciken & Yaklaşan Vadeler -->
        <div class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">Vadesi Gelen & Gecikenler</h3>
              <p class="panel-sub">Tek tıkla tahsilat veya ödeme yapıp kapatın</p>
            </div>
            <button type="button" class="btn btn-sm" data-goto-view="monthly_workspace">Bu Ay →</button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <tbody>
                ${
                  urgentDues.length
                    ? urgentDues
                        .map((d) => {
                          const badge =
                            d.diff < 0
                              ? `<span class="badge badge-rose">${Math.abs(d.diff)} gün gecikti</span>`
                              : d.diff === 0
                              ? `<span class="badge badge-amber">Bugün</span>`
                              : `<span class="badge badge-sky">${d.diff} gün kaldı</span>`;
                          return `
                          <tr>
                            <td>
                              <div class="cell-primary">${escapeHtml(d.accountName)}</div>
                              <div class="cell-sub">${formatDateTR(d.tx.dueDate)} • ${badge}</div>
                            </td>
                            <td class="num">
                              <strong class="${d.isReceivable ? "text-emerald" : "text-rose"}">
                                ${formatMoney(d.tx.amount, d.tx.currency)}
                              </strong>
                            </td>
                            <td style="text-align:right;">
                              <button type="button" class="btn btn-sm ${d.isReceivable ? "btn-emerald" : "btn-primary"}" data-settle-tx="${d.tx.id}">
                                ${d.isReceivable ? "Tahsil Et" : "Öde"}
                              </button>
                            </td>
                          </tr>
                        `;
                        })
                        .join("")
                    : `<tr><td class="empty-state" style="padding:20px;">Geciken veya açık vade kaydı yok.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>

        <!-- Kasa & Banka Özeti -->
        <div class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">Kasa & Bankalar</h3>
              <p class="panel-sub">Anlık hesap bakiyeleri</p>
            </div>
            <div class="filter-group">
              <button type="button" class="btn btn-sm" id="btn-basic-virman">⇄ Virman</button>
              <button type="button" class="btn btn-sm" id="btn-basic-new-vault">+ Ekle</button>
            </div>
          </div>
          <div class="panel-body">
            <div class="mini-vault-list">
              ${
                vaultItems.length
                  ? vaultItems
                      .map(
                        ({ v, bal }) => `
                      <div class="mini-vault-item">
                        <span title="${escapeHtml(v.name)}">${escapeHtml(v.name)}</span>
                        <strong class="${bal >= 0 ? "" : "text-rose"}">${formatMoney(bal, v.currency)}</strong>
                      </div>
                    `
                      )
                      .join("")
                  : `<div class="text-muted">Kasa/Banka hesabı yok.</div>`
              }
            </div>
          </div>
        </div>

        <!-- Son Hareketler -->
        <div class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">Son Hareketler</h3>
              <p class="panel-sub">En güncel 6 kayıt</p>
            </div>
            <button type="button" class="btn btn-sm" data-goto-view="monthly_archive">Ay Ay Gör →</button>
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
                              <div class="cell-sub">${formatDateTR(tx.date)} • ${escapeHtml(tx.description || meta.shortLabel)}</div>
                            </td>
                            <td><span class="badge ${meta.badge}">${meta.shortLabel}</span></td>
                            <td class="num"><strong>${formatMoney(tx.amount, tx.currency)}</strong></td>
                          </tr>
                        `;
                        })
                        .join("")
                    : `<tr><td colspan="3" class="empty-state" style="padding:20px;">Henüz hareket yok.</td></tr>`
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
export function renderMonthlyWorkspaceView(state, workMonth, workFilter = "all") {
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

  // Bu ayda vadesi gelen açık faturalar
  const monthDues = getDueItems(state).filter(
    (d) => d.tx.status !== "odendi" && String(d.tx.dueDate || "").startsWith(workMonth)
  );

  const accOpts = state.accounts
    .map((a) => `<option value="${a.id}" data-currency="${a.currency}">${escapeHtml(a.name)}</option>`)
    .join("");
  const vaultOpts = state.vaults
    .map((v) => `<option value="${v.id}" data-currency="${v.currency}">${escapeHtml(v.name)} (${v.currency})</option>`)
    .join("");

  return `
    <!-- Ay Seçici Bar -->
    <div class="month-switcher">
      <div class="month-nav-controls">
        <button type="button" class="btn" id="btn-ws-prev-month">← Önceki Ay</button>
        <div class="month-current-title">${formatMonthLabelTR(workMonth)}</div>
        <button type="button" class="btn" id="btn-ws-next-month">Sonraki Ay →</button>
        <input type="month" id="input-ws-month" class="input" value="${workMonth}" title="Ay Seç" />
        <button type="button" class="btn btn-ghost btn-sm" id="btn-ws-today-month">Bu Aya Dön</button>
      </div>
      <div class="filter-group">
        <button type="button" class="btn" id="btn-ws-export-xlsx">Bu Ayı Excel İndir</button>
        <button type="button" class="btn btn-primary" data-goto-view="monthly_archive">Ay Ay Karşılaştır</button>
      </div>
    </div>

    <!-- O Aya Özel 4 KPI Kartı -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-head"><span>${formatMonthLabelTR(workMonth)} Satış / İş</span><div class="kpi-icon indigo">₺</div></div>
        <div class="kpi-value">${formatMoney(m.sales, base)}</div>
        <div class="kpi-sub"><span>Kesilen satış & iş kayıtları</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>Giren Nakit (Tahsilat)</span><div class="kpi-icon emerald">↓</div></div>
        <div class="kpi-value text-emerald">${formatMoney(m.collections, base)}</div>
        <div class="kpi-sub"><span>Kasaya / bankaya giren</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>Alış / Ödeme (Çıkış)</span><div class="kpi-icon rose">↑</div></div>
        <div class="kpi-value text-rose">${formatMoney(m.payments, base)}</div>
        <div class="kpi-sub"><span>Alış Faturası: ${formatMoney(m.purchases, base)}</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>O Ay Net Nakit Farkı</span><div class="kpi-icon amber">◈</div></div>
        <div class="kpi-value ${m.netCash >= 0 ? "text-emerald" : "text-rose"}">${formatMoney(m.netCash, base, true)}</div>
        <div class="kpi-sub"><span>${m.txs.length} toplam işlem kaydı</span></div>
      </div>
    </div>

    <!-- ANINDA HIZLI KAYIT ŞERİDİ (Inline Form) -->
    <div class="inline-entry-panel">
      <div class="inline-entry-head">
        <h3>⚡ ${formatMonthLabelTR(workMonth)} Hızlı İşlem Girişi</h3>
        <button type="button" class="btn btn-sm" id="btn-ws-quick-add-account">+ Hızlı Yeni Cari</button>
      </div>
      <form id="ws-inline-form">
        <div class="inline-entry-grid">
          <div class="form-field">
            <label>İşlem Türü</label>
            <select name="type" id="ws-type" class="select">
              <option value="satis_faturasi">Satış / İş Yaz</option>
              <option value="tahsilat">Tahsilat (Para Girişi)</option>
              <option value="alis_faturasi">Alış / Malzeme</option>
              <option value="odeme">Ödeme (Para Çıkışı)</option>
            </select>
          </div>

          <div class="form-field">
            <label>Cari Hesap</label>
            <select name="accountId" id="ws-account" class="select" required>
              ${accOpts || `<option value="">Önce cari ekleyin</option>`}
            </select>
          </div>

          <div class="form-field">
            <label>Tarih</label>
            <input name="date" type="date" class="input" required value="${defaultDateForMonth(workMonth)}" />
          </div>

          <div class="form-field">
            <label>Açıklama / İşin Adı</label>
            <input name="description" class="input" placeholder="Örn: Bahçe kapısı, demir profil..." required />
          </div>

          <div class="form-field">
            <label>Tutar</label>
            <input name="amount" type="number" step="0.01" min="0.01" class="input" placeholder="0.00" required />
          </div>

          <div class="form-field">
            <label>Döviz</label>
            <select name="currency" id="ws-currency" class="select">
              <option value="TRY">₺ TRY</option>
              <option value="USD">$ USD</option>
              <option value="EUR">€ EUR</option>
            </select>
          </div>

          <button type="submit" class="btn btn-primary" style="height:36px;">+ Kaydet</button>
        </div>

        <div id="ws-extra-row" style="display:flex;gap:12px;margin-top:10px;flex-wrap:wrap;align-items:center;">
          <div id="ws-vault-field" class="form-field hidden" style="min-width:240px;">
            <label>Kasa / Banka Hesabı</label>
            <select name="vaultId" class="select">
              ${vaultOpts || `<option value="">Kasa/Banka yok</option>`}
            </select>
          </div>
          <div id="ws-due-field" class="form-field" style="min-width:180px;">
            <label>Vade Tarihi (Opsiyonel)</label>
            <input name="dueDate" type="date" class="input" />
          </div>
          <div class="form-field" style="min-width:160px;">
            <label>Belge / Fatura No (Opsiyonel)</label>
            <input name="docNo" class="input" placeholder="Örn: FAT-001" />
          </div>
        </div>
      </form>
    </div>

    <!-- O Ayın Defteri + O Ayın Vadeleri -->
    <div class="panel" style="margin-bottom:18px;">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">${formatMonthLabelTR(workMonth)} Çalışma Defteri (${filteredTxs.length} Kayıt)</h3>
          <p class="panel-sub">Bu aya ait tüm satış, alış, tahsilat ve ödemeler</p>
        </div>
        <div class="pill-tabs">
          <button type="button" class="pill-tab ${workFilter === "all" ? "active" : ""}" data-ws-filter="all">Tümü (${m.txs.length})</button>
          <button type="button" class="pill-tab ${workFilter === "sales" ? "active" : ""}" data-ws-filter="sales">Satış / İş</button>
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
              <th>Cari Hesap</th>
              <th>Açıklama / Belge</th>
              <th class="num">Tutar</th>
              <th style="text-align:right;">İşlem</th>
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
                        <td><strong>${formatDateTR(tx.date)}</strong></td>
                        <td><span class="badge ${meta.badge}">${meta.label}</span></td>
                        <td class="${acc ? "row-clickable" : ""}" ${acc ? `data-open-account="${acc.id}"` : ""}>
                          <div class="cell-primary">${escapeHtml(party)}</div>
                          ${vSrc && tx.type !== "virman" ? `<div class="cell-sub">${escapeHtml(vSrc.name)}</div>` : ""}
                        </td>
                        <td>
                          <div>${escapeHtml(tx.description || "—")}</div>
                          ${tx.docNo ? `<div class="cell-sub">Belge: ${escapeHtml(tx.docNo)}</div>` : ""}
                        </td>
                        <td class="num"><strong>${formatMoney(tx.amount, tx.currency)}</strong></td>
                        <td>
                          <div class="actions-cell">
                            ${tx.type !== "virman" ? `<button type="button" class="btn btn-sm" data-edit-tx="${tx.id}">Düzenle</button>` : ""}
                            <button type="button" class="btn btn-sm btn-ghost text-rose" data-delete-tx="${tx.id}">Sil</button>
                          </div>
                        </td>
                      </tr>
                    `;
                    })
                    .join("")
                : `<tr><td colspan="6"><div class="empty-state"><h4>${formatMonthLabelTR(workMonth)} için kayıt bulunmuyor</h4><p>Yukarıdaki hızlı kayıt çubuğundan anında işlem ekleyebilirsiniz.</p></div></td></tr>`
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
            <div>
              <h3 class="panel-title">${formatMonthLabelTR(workMonth)} İçinde Vadesi Gelenler (${monthDues.length})</h3>
              <p class="panel-sub">Bu ay içinde tahsil edilmesi veya ödenmesi gereken açık faturalar</p>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Vade Tarihi</th>
                  <th>Cari Hesap</th>
                  <th>Açıklama</th>
                  <th class="num">Tutar</th>
                  <th style="text-align:right;">Kapat</th>
                </tr>
              </thead>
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
                      <button type="button" class="btn btn-sm ${d.isReceivable ? "btn-emerald" : "btn-primary"}" data-settle-tx="${d.tx.id}">
                        ${d.isReceivable ? "Tahsil Et" : "Ödeme Yap"}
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

  // Seçili ayda cari bazlı özet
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
    <!-- Yıl Seçici Bar -->
    <div class="month-switcher">
      <div class="month-nav-controls">
        <button type="button" class="btn" id="btn-arch-prev-year">← ${selectedYear - 1}</button>
        <div class="month-current-title">${selectedYear} Yılı Ay Ay Özeti</div>
        <button type="button" class="btn" id="btn-arch-next-year">${selectedYear + 1} →</button>
      </div>
      <div class="filter-group">
        <button type="button" class="btn" id="btn-arch-export-xlsx">${selectedYear} Yıllık Excel İndir</button>
      </div>
    </div>

    <!-- Yıllık 4 KPI Kartı -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-head"><span>${selectedYear} Toplam Satış</span><div class="kpi-icon indigo">₺</div></div>
        <div class="kpi-value">${formatMoney(yearSales, base)}</div>
        <div class="kpi-sub"><span>Yıl boyu kesilen satış / iş</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>${selectedYear} Toplam Tahsilat</span><div class="kpi-icon emerald">↓</div></div>
        <div class="kpi-value text-emerald">${formatMoney(yearCollections, base)}</div>
        <div class="kpi-sub"><span>Toplam nakit girişi</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>${selectedYear} Alış & Ödeme</span><div class="kpi-icon rose">↑</div></div>
        <div class="kpi-value text-rose">${formatMoney(yearPayments, base)}</div>
        <div class="kpi-sub"><span>Alış Faturası: ${formatMoney(yearPurchases, base)}</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>${selectedYear} Yıllık Net Nakit</span><div class="kpi-icon amber">◈</div></div>
        <div class="kpi-value ${yearCollections - yearPayments >= 0 ? "text-emerald" : "text-rose"}">
          ${formatMoney(yearCollections - yearPayments, base, true)}
        </div>
        <div class="kpi-sub"><span>Tahsilat − Ödeme (${base})</span></div>
      </div>
    </div>

    <!-- 12 Aylık Grafik -->
    <div class="panel" style="margin-bottom:20px;">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">${selectedYear} Aylık Karşılaştırma Grafiği</h3>
          <p class="panel-sub">Ocak – Aralık tahsilat, ödeme ve satış trendi (${base})</p>
        </div>
      </div>
      <div class="panel-body">
        <div class="chart-wrap" style="height:240px;">
          <canvas id="chart-yearly-months"></canvas>
        </div>
      </div>
    </div>

    <!-- 12 Ay Kartları -->
    <div class="months-grid">
      ${months
        .map((m) => {
          const isSelected = m.ym === focused.ym;
          const isEmpty = m.txs.length === 0;
          return `
          <div class="month-card ${isSelected ? "selected" : ""} ${isEmpty ? "empty-month" : ""}" data-select-archive-month="${m.ym}">
            <div class="month-card-top">
              <span class="month-card-name">${m.monthName}</span>
              <span class="badge ${isEmpty ? "badge-slate" : "badge-indigo"}">${m.txs.length} işlem</span>
            </div>
            <div class="month-card-rows">
              <div class="month-card-row"><span>Satış / İş</span><strong>${formatMoney(m.sales, base)}</strong></div>
              <div class="month-card-row"><span>Tahsilat (Giriş)</span><strong class="text-emerald">${formatMoney(m.collections, base)}</strong></div>
              <div class="month-card-row"><span>Ödeme (Çıkış)</span><strong class="text-rose">${formatMoney(m.payments, base)}</strong></div>
            </div>
            <div class="month-card-net">
              <span>Net Nakit</span>
              <span class="${m.netCash >= 0 ? "text-emerald" : "text-rose"}">${formatMoney(m.netCash, base, true)}</span>
            </div>
          </div>
        `;
        })
        .join("")}
    </div>

    <!-- Seçili Ayın Detaylı Dökümü -->
    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">${formatMonthLabelTR(focused.ym)} — Detaylı Döküm</h3>
          <p class="panel-sub">${focused.txs.length} işlem • ${focusedAccounts.length} aktif cari</p>
        </div>
        <button type="button" class="btn btn-primary" data-open-month-workspace="${focused.ym}">
          Bu Ayın Çalışma Ekranını Aç →
        </button>
      </div>

      ${
        focusedAccounts.length
          ? `
          <div class="panel-body" style="border-bottom:1px solid var(--border);background:var(--bg-subtle);">
            <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:var(--text-muted);margin-bottom:8px;">
              ${formatMonthLabelTR(focused.ym)} Cari Bazlı Özet (${base})
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Cari Hesap</th>
                    <th class="num">Satış / İş</th>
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
          <thead>
            <tr>
              <th>Tarih</th>
              <th>Tür</th>
              <th>Cari Hesap</th>
              <th>Açıklama</th>
              <th class="num">Tutar</th>
            </tr>
          </thead>
          <tbody>
            ${
              focused.txs.length
                ? focused.txs
                    .map((tx) => {
                      const meta = TX_TYPES[tx.type] || TX_TYPES.satis_faturasi;
                      const acc = accountMap.get(tx.accountId);
                      return `
                      <tr>
                        <td><strong>${formatDateTR(tx.date)}</strong></td>
                        <td><span class="badge ${meta.badge}">${meta.label}</span></td>
                        <td class="cell-primary">${escapeHtml(acc?.name || "Virman")}</td>
                        <td>${escapeHtml(tx.description || tx.docNo || "—")}</td>
                        <td class="num"><strong>${formatMoney(tx.amount, tx.currency)}</strong></td>
                      </tr>
                    `;
                    })
                    .join("")
                : `<tr><td colspan="5"><div class="empty-state">${formatMonthLabelTR(focused.ym)} ayında kayıtlı hareket bulunmuyor.</div></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}
