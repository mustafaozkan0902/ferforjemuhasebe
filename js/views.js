// Tüm Uygulama Görünümleri (Dashboard, Cariler, Cari Detay/Ekstre, Hareketler, Vade Takibi, Kasa/Banka, Raporlar, Ayarlar)

import { store } from "./store.js";
import {
  CURRENCIES,
  TX_TYPES,
  ACCOUNT_TYPES,
  formatMoney,
  formatNumber,
  convertAmount,
  formatDateTR,
  daysDiffFromToday,
  computeAccountSummary,
  computeVaultBalance,
  escapeHtml
} from "./utils.js";

// Yardımcı: Tüm gecikmiş / yaklaşan açık faturaları hesaplar
export function getDueItems(state) {
  const accountMap = new Map(state.accounts.map((a) => [a.id, a]));
  return state.transactions
    .filter(
      (t) =>
        t.dueDate &&
        t.type !== "tahsilat" &&
        t.type !== "odeme" &&
        t.type !== "virman"
    )
    .map((t) => {
      const diff = daysDiffFromToday(t.dueDate);
      const isReceivable = t.type === "satis_faturasi" || t.type === "borc_dekontu";
      const account = accountMap.get(t.accountId);
      return {
        tx: t,
        accountName: account?.name || "Silinmiş Cari",
        account,
        diff,
        isReceivable,
        isOverdue: t.status !== "odendi" && diff !== null && diff < 0,
        isDueSoon: t.status !== "odendi" && diff !== null && diff >= 0 && diff <= 30
      };
    })
    .sort((a, b) => (a.tx.dueDate || "").localeCompare(b.tx.dueDate || ""));
}

// 1. GENEL BAKIŞ (DASHBOARD)
export function renderDashboardView(state) {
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
  const liquidityByCur = { TRY: 0, USD: 0, EUR: 0 };
  for (const v of state.vaults) {
    const bal = computeVaultBalance(v, state.transactions);
    liquidityByCur[v.currency] = (liquidityByCur[v.currency] || 0) + bal;
    totalLiquidity += convertAmount(bal, v.currency, base, rates);
  }

  const netWorth = totalReceivables - totalPayables + totalLiquidity;
  const dueItems = getDueItems(state);
  const overdueReceivables = dueItems.filter((d) => d.isOverdue && d.isReceivable);
  const overduePayables = dueItems.filter((d) => d.isOverdue && !d.isReceivable);
  const overdueTotalRec = overdueReceivables.reduce(
    (s, d) => s + convertAmount(d.tx.amount, d.tx.currency, base, rates),
    0
  );

  const topAccounts = [...accountSummaries]
    .filter((x) => Math.abs(x.inBase) > 0.01)
    .sort((a, b) => Math.abs(b.inBase) - Math.abs(a.inBase))
    .slice(0, 6);

  const accountMap = new Map(state.accounts.map((a) => [a.id, a]));
  const recentTxs = [...state.transactions]
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""))
    .slice(0, 7);

  const overdueBanner =
    overdueReceivables.length + overduePayables.length > 0
      ? `
      <div class="alert-banner">
        <div class="alert-banner-left">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          <span>
            Vadesi geçmiş <strong>${overdueReceivables.length} alacak</strong> (${formatMoney(overdueTotalRec, base)})
            ve <strong>${overduePayables.length} tedarikçi borcu</strong> bulunuyor!
          </span>
        </div>
        <button type="button" class="btn btn-rose btn-sm" data-goto-view="dues">Vade Takibine Git →</button>
      </div>
    `
      : "";

  return `
    ${overdueBanner}

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-head">
          <span>Toplam Alacaklarımız</span>
          <div class="kpi-icon emerald">↗</div>
        </div>
        <div class="kpi-value text-emerald">${formatMoney(totalReceivables, base)}</div>
        <div class="kpi-sub">
          <span>${accountSummaries.filter((x) => x.inBase > 0.01).length} borçlu cari</span>
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-head">
          <span>Toplam Borçlarımız</span>
          <div class="kpi-icon rose">↙</div>
        </div>
        <div class="kpi-value text-rose">${formatMoney(totalPayables, base)}</div>
        <div class="kpi-sub">
          <span>${accountSummaries.filter((x) => x.inBase < -0.01).length} alacaklı tedarikçi</span>
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-head">
          <span>Kasa & Banka Toplamı</span>
          <div class="kpi-icon indigo">₺</div>
        </div>
        <div class="kpi-value">${formatMoney(totalLiquidity, base)}</div>
        <div class="kpi-sub">
          <span>${formatMoney(liquidityByCur.TRY, "TRY")}</span>
          <span>•</span>
          <span>${formatMoney(liquidityByCur.USD, "USD")}</span>
          <span>•</span>
          <span>${formatMoney(liquidityByCur.EUR, "EUR")}</span>
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-head">
          <span>Net Finansal Pozisyon</span>
          <div class="kpi-icon amber">◈</div>
        </div>
        <div class="kpi-value ${netWorth >= 0 ? "text-emerald" : "text-rose"}">${formatMoney(netWorth, base)}</div>
        <div class="kpi-sub">
          <span>Nakit + Alacak − Borç (${base})</span>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h3 class="panel-title">Aylık Nakit Akışı (Son 6 Ay)</h3>
            <p class="panel-sub">Tahsilat vs Ödeme ve Faturalaşma (${base} karşılığı)</p>
          </div>
        </div>
        <div class="panel-body">
          <div class="chart-wrap">
            <canvas id="chart-cashflow"></canvas>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div>
            <h3 class="panel-title">Likidite & Para Birimi Dağılımı</h3>
            <p class="panel-sub">Kasa ve banka hesapları (${base} bazında)</p>
          </div>
        </div>
        <div class="panel-body">
          <div class="chart-wrap">
            <canvas id="chart-liquidity"></canvas>
          </div>
        </div>
      </div>
    </div>

    <div class="grid-2-equal">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h3 class="panel-title">En Yüksek Bakiyeli Cariler</h3>
            <p class="panel-sub">Detaylı ekstre için satıra tıklayın</p>
          </div>
          <button type="button" class="btn btn-sm" data-goto-view="accounts">Tümü</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Cari Ünvanı</th>
                <th>Tip</th>
                <th class="num">Bakiye</th>
              </tr>
            </thead>
            <tbody>
              ${
                topAccounts.length
                  ? topAccounts
                      .map(({ acc, sum }) => {
                        const typeMeta = ACCOUNT_TYPES[acc.type] || ACCOUNT_TYPES.musteri;
                        return `
                        <tr class="row-clickable" data-open-account="${acc.id}">
                          <td>
                            <div class="cell-primary">${escapeHtml(acc.name)}</div>
                            <div class="cell-sub">${escapeHtml(acc.contactName || acc.phone || "")}</div>
                          </td>
                          <td><span class="badge ${typeMeta.badge}">${typeMeta.label}</span></td>
                          <td class="num">
                            <strong class="${sum.balance >= 0 ? "text-emerald" : "text-rose"}">
                              ${formatMoney(Math.abs(sum.balance), sum.currency)}
                            </strong>
                            <div class="cell-sub">${sum.balance >= 0 ? "Alacağımız (B)" : "Borcumuz (A)"}</div>
                          </td>
                        </tr>
                      `;
                      })
                      .join("")
                  : `<tr><td colspan="3" class="empty-state">Henüz bakiyeli cari hesap yok.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div>
            <h3 class="panel-title">Son Hareketler</h3>
            <p class="panel-sub">En güncel fatura, tahsilat ve ödemeler</p>
          </div>
          <button type="button" class="btn btn-sm" data-goto-view="transactions">Tümü</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Tarih / Cari</th>
                <th>Tür</th>
                <th class="num">Tutar</th>
              </tr>
            </thead>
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
                            <div class="cell-primary">${escapeHtml(acc?.name || (tx.type === "virman" ? "Kasa/Banka Virmanı" : "—"))}</div>
                            <div class="cell-sub">${formatDateTR(tx.date)} • ${escapeHtml(tx.docNo || tx.description || "")}</div>
                          </td>
                          <td><span class="badge ${meta.badge}">${meta.shortLabel}</span></td>
                          <td class="num"><strong>${formatMoney(tx.amount, tx.currency)}</strong></td>
                        </tr>
                      `;
                      })
                      .join("")
                  : `<tr><td colspan="3" class="empty-state">Henüz işlem kaydı yok.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// 2. CARİ HESAPLAR LİSTESİ
export function renderAccountsView(state, filters) {
  const rates = state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };
  const q = (filters.search || "").toLowerCase().trim();

  const list = state.accounts
    .map((acc) => ({
      acc,
      sum: computeAccountSummary(acc, state.transactions, rates)
    }))
    .filter(({ acc, sum }) => {
      if (filters.type && filters.type !== "all" && acc.type !== filters.type) return false;
      if (filters.currency && filters.currency !== "all" && acc.currency !== filters.currency) return false;
      if (filters.balance === "borclu" && sum.balance <= 0.005) return false;
      if (filters.balance === "alacakli" && sum.balance >= -0.005) return false;
      if (q) {
        const hay = `${acc.name} ${acc.contactName} ${acc.phone} ${acc.taxNo} ${acc.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.acc.name.localeCompare(b.acc.name, "tr"));

  return `
    <div class="toolbar">
      <div class="filter-group">
        <input id="acc-search" class="input search-input" placeholder="Cari adı, yetkili, telefon, VKN ara..." value="${escapeHtml(filters.search || "")}" />
        <select id="acc-filter-type" class="select">
          <option value="all" ${filters.type === "all" ? "selected" : ""}>Tüm Tipler</option>
          <option value="musteri" ${filters.type === "musteri" ? "selected" : ""}>Müşteriler</option>
          <option value="tedarikci" ${filters.type === "tedarikci" ? "selected" : ""}>Tedarikçiler</option>
          <option value="her_ikisi" ${filters.type === "her_ikisi" ? "selected" : ""}>Müşteri & Tedarikçi</option>
        </select>
        <select id="acc-filter-balance" class="select">
          <option value="all" ${filters.balance === "all" ? "selected" : ""}>Tüm Bakiyeler</option>
          <option value="borclu" ${filters.balance === "borclu" ? "selected" : ""}>Alacağımız Olanlar</option>
          <option value="alacakli" ${filters.balance === "alacakli" ? "selected" : ""}>Borcumuz Olanlar</option>
        </select>
        <select id="acc-filter-currency" class="select">
          <option value="all" ${filters.currency === "all" ? "selected" : ""}>Tüm Para Birimleri</option>
          <option value="TRY" ${filters.currency === "TRY" ? "selected" : ""}>₺ TRY</option>
          <option value="USD" ${filters.currency === "USD" ? "selected" : ""}>$ USD</option>
          <option value="EUR" ${filters.currency === "EUR" ? "selected" : ""}>€ EUR</option>
        </select>
      </div>
      <div class="filter-group">
        <button type="button" class="btn" id="btn-export-accounts-xlsx">Excel İndir</button>
        <label class="btn" style="cursor:pointer;">
          Excel ile Yükle
          <input type="file" id="input-import-accounts-excel" accept=".xlsx,.xls,.csv" class="hidden" />
        </label>
        <button type="button" class="btn btn-primary" id="btn-new-account">+ Yeni Cari Kart</button>
      </div>
    </div>

    <div class="panel">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Cari Ünvanı & İletişim</th>
              <th>Tip</th>
              <th>Vergi Dairesi / No</th>
              <th class="num">Toplam Borç</th>
              <th class="num">Toplam Alacak</th>
              <th class="num">Güncel Bakiye</th>
              <th style="text-align:right;">İşlemler</th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length
                ? list
                    .map(({ acc, sum }) => {
                      const typeMeta = ACCOUNT_TYPES[acc.type] || ACCOUNT_TYPES.musteri;
                      const balClass =
                        sum.balance > 0.005
                          ? "text-emerald"
                          : sum.balance < -0.005
                          ? "text-rose"
                          : "text-muted";
                      const balHint =
                        sum.balance > 0.005
                          ? "Alacağımız (B)"
                          : sum.balance < -0.005
                          ? "Borcumuz (A)"
                          : "Kapalı";
                      return `
                      <tr>
                        <td class="row-clickable" data-open-account="${acc.id}">
                          <div class="cell-primary">${escapeHtml(acc.name)}</div>
                          <div class="cell-sub">${escapeHtml(acc.contactName || "—")} • ${escapeHtml(acc.phone || "—")}</div>
                        </td>
                        <td><span class="badge ${typeMeta.badge}">${typeMeta.label}</span></td>
                        <td>
                          <div>${escapeHtml(acc.taxOffice || "—")}</div>
                          <div class="cell-sub">${escapeHtml(acc.taxNo || "")}</div>
                        </td>
                        <td class="num">${formatMoney(sum.totalDebit, sum.currency)}</td>
                        <td class="num">${formatMoney(sum.totalCredit, sum.currency)}</td>
                        <td class="num">
                          <strong class="${balClass}">${formatMoney(Math.abs(sum.balance), sum.currency)}</strong>
                          <div class="cell-sub">${balHint}</div>
                        </td>
                        <td>
                          <div class="actions-cell">
                            <button type="button" class="btn btn-sm btn-primary" data-open-account="${acc.id}">Ekstre</button>
                            <button type="button" class="btn btn-sm" data-edit-account="${acc.id}">Düzenle</button>
                            <button type="button" class="btn btn-sm btn-ghost text-rose" data-delete-account="${acc.id}">Sil</button>
                          </div>
                        </td>
                      </tr>
                    `;
                    })
                    .join("")
                : `<tr><td colspan="7"><div class="empty-state"><h4>Cari hesap bulunamadı</h4><p>Filtreleri temizleyin veya yeni bir cari kart oluşturun.</p></div></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// 3. CARİ DETAY & EKSTRE GÖRÜNÜMÜ
export function renderAccountDetailView(state, accountId, filters) {
  const account = state.accounts.find((a) => a.id === accountId);
  if (!account) {
    return `<div class="empty-state"><h4>Cari hesap bulunamadı</h4><button class="btn" data-goto-view="accounts">Listeye Dön</button></div>`;
  }

  const rates = state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };
  const sum = computeAccountSummary(account, state.transactions, rates);
  const typeMeta = ACCOUNT_TYPES[account.type] || ACCOUNT_TYPES.musteri;

  // Yürüyen bakiye (running balance) satırları
  const rows = [];
  let running = sum.opening;
  if (Math.abs(sum.opening) > 0.005) {
    rows.push({
      id: null,
      date: "Devir",
      docNo: "AÇILIŞ",
      typeLabel: "Açılış Bakiyesi",
      badge: "badge-slate",
      description: "Önceki dönemden devir bakiyesi",
      dueDate: "—",
      debit: sum.opening > 0 ? sum.opening : 0,
      credit: sum.opening < 0 ? Math.abs(sum.opening) : 0,
      runningBalance: running,
      rawDate: "0000-00-00"
    });
  }

  for (const tx of sum.transactions) {
    const meta = TX_TYPES[tx.type] || TX_TYPES.satis_faturasi;
    const amtInAccCur = convertAmount(tx.amount, tx.currency, sum.currency, rates);
    const debit = meta.direction === "debit" ? amtInAccCur : 0;
    const credit = meta.direction === "credit" ? amtInAccCur : 0;
    running += debit - credit;

    const noteCur =
      tx.currency !== sum.currency
        ? ` (${formatMoney(tx.amount, tx.currency)})`
        : "";

    rows.push({
      id: tx.id,
      date: formatDateTR(tx.date),
      rawDate: tx.date,
      docNo: tx.docNo || "—",
      typeLabel: meta.label,
      badge: meta.badge,
      description: `${tx.description || ""}${noteCur}`,
      dueDate: tx.dueDate ? formatDateTR(tx.dueDate) : "—",
      debit,
      credit,
      runningBalance: running
    });
  }

  const filteredRows = rows.filter((r) => {
    if (r.rawDate === "0000-00-00") return !filters.dateFrom;
    if (filters.dateFrom && r.rawDate < filters.dateFrom) return false;
    if (filters.dateTo && r.rawDate > filters.dateTo) return false;
    return true;
  });

  const riskLimit = Number(account.riskLimit) || 0;
  const riskPct = riskLimit > 0 ? Math.min(100, Math.round((Math.max(0, sum.balance) / riskLimit) * 100)) : 0;
  const riskClass = riskPct >= 90 ? "danger" : riskPct >= 70 ? "warn" : "";

  return `
    <div class="detail-hero">
      <div>
        <button type="button" class="btn btn-sm" data-goto-view="accounts" style="margin-bottom:10px;">← Cari Listesine Dön</button>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <h2 style="margin:0;font-size:22px;">${escapeHtml(account.name)}</h2>
          <span class="badge ${typeMeta.badge}">${typeMeta.label}</span>
          <span class="badge badge-slate">${sum.currency}</span>
        </div>
        <p class="text-muted" style="margin:4px 0 0;font-size:12.5px;">
          ${escapeHtml(account.contactName || "Yetkili belirtilmemiş")} • ${escapeHtml(account.phone || "—")} •
          VD: ${escapeHtml(account.taxOffice || "—")} / VKN: ${escapeHtml(account.taxNo || "—")}
        </p>
      </div>

      <div class="filter-group">
        <button type="button" class="btn btn-primary" data-quick-account-tx="satis_faturasi" data-acc-id="${account.id}">+ Satış Faturası</button>
        <button type="button" class="btn btn-emerald" data-quick-account-tx="tahsilat" data-acc-id="${account.id}">+ Tahsilat Al</button>
        <button type="button" class="btn" data-quick-account-tx="alis_faturasi" data-acc-id="${account.id}">+ Alış Faturası</button>
        <button type="button" class="btn" data-quick-account-tx="odeme" data-acc-id="${account.id}">+ Ödeme Yap</button>
        <button type="button" class="btn" data-edit-account="${account.id}">Kartı Düzenle</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-head"><span>Toplam Borç</span></div>
        <div class="kpi-value">${formatMoney(sum.totalDebit, sum.currency)}</div>
        <div class="kpi-sub"><span>Cariye kesilen borç hareketleri</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>Toplam Alacak</span></div>
        <div class="kpi-value">${formatMoney(sum.totalCredit, sum.currency)}</div>
        <div class="kpi-sub"><span>Tahsilatlar & alış faturaları</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>Net Bakiye</span></div>
        <div class="kpi-value ${sum.balance >= 0 ? "text-emerald" : "text-rose"}">
          ${formatMoney(Math.abs(sum.balance), sum.currency)}
        </div>
        <div class="kpi-sub">
          <span>${sum.balance > 0.005 ? "Cari Borçlu (Alacağımız)" : sum.balance < -0.005 ? "Cari Alacaklı (Borcumuz)" : "Bakiye Sıfır"}</span>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>Risk Limiti Kullanımı</span></div>
        <div class="kpi-value" style="font-size:18px;">
          ${riskLimit > 0 ? `%${riskPct} / ${formatMoney(riskLimit, sum.currency)}` : "Limitsiz"}
        </div>
        ${
          riskLimit > 0
            ? `<div class="progress-bar"><div class="progress-fill ${riskClass}" style="width:${riskPct}%"></div></div>`
            : `<div class="kpi-sub"><span>Kart ayarından risk limiti tanımlanabilir</span></div>`
        }
      </div>
    </div>

    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">Cari Hesap Ekstresi (Yürüyen Bakiyeli)</h3>
          <p class="panel-sub">${filteredRows.length} hareket listeleniyor</p>
        </div>
        <div class="filter-group">
          <input type="date" id="detail-date-from" class="input" value="${filters.dateFrom || ""}" title="Başlangıç Tarihi" />
          <input type="date" id="detail-date-to" class="input" value="${filters.dateTo || ""}" title="Bitiş Tarihi" />
          <button type="button" class="btn" id="btn-print-statement-pdf">PDF Ekstre Yazdır</button>
          <button type="button" class="btn" id="btn-export-statement-xlsx">Excel Ekstre</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tarih</th>
              <th>Belge No</th>
              <th>İşlem Türü</th>
              <th>Açıklama</th>
              <th>Vade</th>
              <th class="num">Borç</th>
              <th class="num">Alacak</th>
              <th class="num">Bakiye</th>
              <th style="text-align:right;">İşlem</th>
            </tr>
          </thead>
          <tbody>
            ${
              filteredRows.length
                ? filteredRows
                    .map(
                      (r) => `
                    <tr>
                      <td>${escapeHtml(r.date)}</td>
                      <td><strong>${escapeHtml(r.docNo)}</strong></td>
                      <td><span class="badge ${r.badge}">${escapeHtml(r.typeLabel)}</span></td>
                      <td>${escapeHtml(r.description || "—")}</td>
                      <td>${escapeHtml(r.dueDate)}</td>
                      <td class="num">${r.debit ? formatMoney(r.debit, sum.currency) : "—"}</td>
                      <td class="num">${r.credit ? formatMoney(r.credit, sum.currency) : "—"}</td>
                      <td class="num">
                        <strong class="${r.runningBalance >= 0 ? "text-emerald" : "text-rose"}">
                          ${formatMoney(Math.abs(r.runningBalance), sum.currency)}
                        </strong>
                        <span class="cell-sub">${r.runningBalance > 0.005 ? "(B)" : r.runningBalance < -0.005 ? "(A)" : ""}</span>
                      </td>
                      <td>
                        <div class="actions-cell">
                          ${
                            r.id
                              ? `<button type="button" class="btn btn-sm" data-edit-tx="${r.id}">Düzenle</button>
                                 <button type="button" class="btn btn-sm btn-ghost text-rose" data-delete-tx="${r.id}">Sil</button>`
                              : ""
                          }
                        </div>
                      </td>
                    </tr>
                  `
                    )
                    .join("")
                : `<tr><td colspan="9"><div class="empty-state">Seçili tarih aralığında hareket bulunamadı.</div></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// 4. TÜM İŞLEMLER / FATURA & HAREKETLER
export function renderTransactionsView(state, filters) {
  const accountMap = new Map(state.accounts.map((a) => [a.id, a]));
  const vaultMap = new Map(state.vaults.map((v) => [v.id, v]));
  const q = (filters.search || "").toLowerCase().trim();

  const list = state.transactions
    .filter((tx) => {
      if (filters.type && filters.type !== "all" && tx.type !== filters.type) return false;
      if (filters.currency && filters.currency !== "all" && tx.currency !== filters.currency) return false;
      if (filters.dateFrom && tx.date < filters.dateFrom) return false;
      if (filters.dateTo && tx.date > filters.dateTo) return false;
      if (q) {
        const accName = accountMap.get(tx.accountId)?.name || "";
        const hay = `${accName} ${tx.docNo} ${tx.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""));

  return `
    <div class="toolbar">
      <div class="filter-group">
        <input id="tx-search" class="input search-input" placeholder="Cari, belge no veya açıklama ara..." value="${escapeHtml(filters.search || "")}" />
        <select id="tx-filter-type" class="select">
          <option value="all" ${filters.type === "all" ? "selected" : ""}>Tüm İşlem Türleri</option>
          <option value="satis_faturasi" ${filters.type === "satis_faturasi" ? "selected" : ""}>Satış Faturası</option>
          <option value="alis_faturasi" ${filters.type === "alis_faturasi" ? "selected" : ""}>Alış Faturası</option>
          <option value="tahsilat" ${filters.type === "tahsilat" ? "selected" : ""}>Tahsilat</option>
          <option value="odeme" ${filters.type === "odeme" ? "selected" : ""}>Ödeme</option>
          <option value="borc_dekontu" ${filters.type === "borc_dekontu" ? "selected" : ""}>Borç Dekontu</option>
          <option value="alacak_dekontu" ${filters.type === "alacak_dekontu" ? "selected" : ""}>Alacak Dekontu</option>
          <option value="virman" ${filters.type === "virman" ? "selected" : ""}>Virman</option>
        </select>
        <select id="tx-filter-currency" class="select">
          <option value="all" ${filters.currency === "all" ? "selected" : ""}>Para Birimi</option>
          <option value="TRY" ${filters.currency === "TRY" ? "selected" : ""}>₺ TRY</option>
          <option value="USD" ${filters.currency === "USD" ? "selected" : ""}>$ USD</option>
          <option value="EUR" ${filters.currency === "EUR" ? "selected" : ""}>€ EUR</option>
        </select>
        <input type="date" id="tx-date-from" class="input" value="${filters.dateFrom || ""}" title="Başlangıç" />
        <input type="date" id="tx-date-to" class="input" value="${filters.dateTo || ""}" title="Bitiş" />
      </div>
      <div class="filter-group">
        <button type="button" class="btn" id="btn-export-tx-xlsx">Excel İndir</button>
        <button type="button" class="btn btn-primary" id="btn-new-tx">+ Yeni İşlem</button>
      </div>
    </div>

    <div class="panel">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tarih</th>
              <th>Tür</th>
              <th>Cari / Hesap</th>
              <th>Belge No & Açıklama</th>
              <th>Vade / Durum</th>
              <th class="num">Tutar</th>
              <th style="text-align:right;">İşlem</th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length
                ? list
                    .map((tx) => {
                      const meta = TX_TYPES[tx.type] || TX_TYPES.satis_faturasi;
                      const acc = accountMap.get(tx.accountId);
                      const vSrc = vaultMap.get(tx.vaultId);
                      const vDst = vaultMap.get(tx.targetVaultId);
                      const partyLabel =
                        tx.type === "virman"
                          ? `${vSrc?.name || "—"} → ${vDst?.name || "—"}`
                          : acc?.name || "—";
                      const subParty =
                        tx.type === "tahsilat" || tx.type === "odeme"
                          ? `Kasa/Banka: ${vSrc?.name || "—"}`
                          : tx.vatRate
                          ? `Matrah: ${formatMoney(tx.netAmount, tx.currency)} + %${tx.vatRate} KDV`
                          : "";

                      let statusHtml = `<span class="badge badge-emerald">Kapandı</span>`;
                      if (tx.status === "acik") {
                        const diff = daysDiffFromToday(tx.dueDate);
                        if (diff !== null && diff < 0) {
                          statusHtml = `<span class="badge badge-rose">${Math.abs(diff)} gün gecikti</span>`;
                        } else {
                          statusHtml = `<span class="badge badge-amber">Açık (${formatDateTR(tx.dueDate)})</span>`;
                        }
                      } else if (tx.status === "kismi") {
                        statusHtml = `<span class="badge badge-sky">Kısmi Ödendi</span>`;
                      }

                      return `
                      <tr>
                        <td><strong>${formatDateTR(tx.date)}</strong></td>
                        <td><span class="badge ${meta.badge}">${meta.label}</span></td>
                        <td>
                          <div class="cell-primary ${acc ? "row-clickable" : ""}" ${acc ? `data-open-account="${acc.id}"` : ""}>${escapeHtml(partyLabel)}</div>
                          ${subParty ? `<div class="cell-sub">${escapeHtml(subParty)}</div>` : ""}
                        </td>
                        <td>
                          <div class="cell-primary">${escapeHtml(tx.docNo || "—")}</div>
                          <div class="cell-sub">${escapeHtml(tx.description || "")}</div>
                        </td>
                        <td>${statusHtml}</td>
                        <td class="num">
                          <strong>${formatMoney(tx.amount, tx.currency)}</strong>
                          ${
                            tx.type === "virman" && tx.targetCurrency && tx.targetCurrency !== tx.currency
                              ? `<div class="cell-sub">→ ${formatMoney(tx.targetAmount, tx.targetCurrency)}</div>`
                              : ""
                          }
                        </td>
                        <td>
                          <div class="actions-cell">
                            ${
                              tx.type !== "virman"
                                ? `<button type="button" class="btn btn-sm" data-edit-tx="${tx.id}">Düzenle</button>`
                                : ""
                            }
                            <button type="button" class="btn btn-sm btn-ghost text-rose" data-delete-tx="${tx.id}">Sil</button>
                          </div>
                        </td>
                      </tr>
                    `;
                    })
                    .join("")
                : `<tr><td colspan="7"><div class="empty-state"><h4>Hareket bulunamadı</h4><p>Yeni fatura, tahsilat veya ödeme ekleyebilirsiniz.</p></div></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// 5. VADE TAKİBİ & GECİKMİŞ ÖDEMELER
export function renderDuesView(state, activeTab = "overdue_rec") {
  const base = state.settings.baseCurrency || "TRY";
  const rates = state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };
  const allDues = getDueItems(state);

  const overdueRec = allDues.filter((d) => d.isOverdue && d.isReceivable);
  const overduePay = allDues.filter((d) => d.isOverdue && !d.isReceivable);
  const upcoming = allDues.filter((d) => d.isDueSoon);
  const openAll = allDues.filter((d) => d.tx.status !== "odendi");
  const closed = allDues.filter((d) => d.tx.status === "odendi");

  const sumInBase = (arr) =>
    arr.reduce((s, d) => s + convertAmount(d.tx.amount, d.tx.currency, base, rates), 0);

  let visible = overdueRec;
  if (activeTab === "overdue_pay") visible = overduePay;
  else if (activeTab === "upcoming") visible = upcoming;
  else if (activeTab === "open_all") visible = openAll;
  else if (activeTab === "closed") visible = closed;

  return `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-head"><span>Gecikmiş Alacaklar</span><div class="kpi-icon rose">!</div></div>
        <div class="kpi-value text-rose">${formatMoney(sumInBase(overdueRec), base)}</div>
        <div class="kpi-sub"><span>${overdueRec.length} gecikmiş fatura</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>Gecikmiş Borçlar</span><div class="kpi-icon amber">!</div></div>
        <div class="kpi-value text-amber">${formatMoney(sumInBase(overduePay), base)}</div>
        <div class="kpi-sub"><span>${overduePay.length} gecikmiş ödeme</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>30 Gün İçinde Vadeli</span><div class="kpi-icon indigo">◷</div></div>
        <div class="kpi-value">${formatMoney(sumInBase(upcoming), base)}</div>
        <div class="kpi-sub"><span>${upcoming.length} yaklaşan vade</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>Kapatılmış Vadeler</span><div class="kpi-icon emerald">✓</div></div>
        <div class="kpi-value text-emerald">${closed.length} Kayıt</div>
        <div class="kpi-sub"><span>Toplam ${formatMoney(sumInBase(closed), base)}</span></div>
      </div>
    </div>

    <div class="toolbar">
      <div class="pill-tabs">
        <button type="button" class="pill-tab ${activeTab === "overdue_rec" ? "active" : ""}" data-due-tab="overdue_rec">Gecikmiş Alacak (${overdueRec.length})</button>
        <button type="button" class="pill-tab ${activeTab === "overdue_pay" ? "active" : ""}" data-due-tab="overdue_pay">Gecikmiş Borç (${overduePay.length})</button>
        <button type="button" class="pill-tab ${activeTab === "upcoming" ? "active" : ""}" data-due-tab="upcoming">Yaklaşan 30 Gün (${upcoming.length})</button>
        <button type="button" class="pill-tab ${activeTab === "open_all" ? "active" : ""}" data-due-tab="open_all">Tüm Açıklar (${openAll.length})</button>
        <button type="button" class="pill-tab ${activeTab === "closed" ? "active" : ""}" data-due-tab="closed">Kapananlar (${closed.length})</button>
      </div>
      <button type="button" class="btn" id="btn-export-dues-xlsx">Vade Listesi Excel</button>
    </div>

    <div class="panel">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Vade Tarihi</th>
              <th>Durum</th>
              <th>Cari Hesap</th>
              <th>Belge & Açıklama</th>
              <th>Tür</th>
              <th class="num">Tutar</th>
              <th style="text-align:right;">Hızlı İşlem</th>
            </tr>
          </thead>
          <tbody>
            ${
              visible.length
                ? visible
                    .map((d) => {
                      const meta = TX_TYPES[d.tx.type] || TX_TYPES.satis_faturasi;
                      let badge = `<span class="badge badge-emerald">Kapandı</span>`;
                      if (d.tx.status !== "odendi") {
                        if (d.diff < 0) badge = `<span class="badge badge-rose">${Math.abs(d.diff)} gün gecikti</span>`;
                        else if (d.diff === 0) badge = `<span class="badge badge-amber">Bugün son gün</span>`;
                        else badge = `<span class="badge badge-sky">${d.diff} gün kaldı</span>`;
                      }
                      return `
                      <tr>
                        <td><strong>${formatDateTR(d.tx.dueDate)}</strong><div class="cell-sub">Fat: ${formatDateTR(d.tx.date)}</div></td>
                        <td>${badge}</td>
                        <td class="row-clickable" data-open-account="${d.tx.accountId}">
                          <div class="cell-primary">${escapeHtml(d.accountName)}</div>
                          <div class="cell-sub">${escapeHtml(d.account?.phone || "")}</div>
                        </td>
                        <td>
                          <div class="cell-primary">${escapeHtml(d.tx.docNo || "—")}</div>
                          <div class="cell-sub">${escapeHtml(d.tx.description || "")}</div>
                        </td>
                        <td><span class="badge ${meta.badge}">${meta.shortLabel}</span></td>
                        <td class="num"><strong>${formatMoney(d.tx.amount, d.tx.currency)}</strong></td>
                        <td>
                          <div class="actions-cell">
                            ${
                              d.tx.status !== "odendi"
                                ? `<button type="button" class="btn btn-sm ${d.isReceivable ? "btn-emerald" : "btn-primary"}" data-settle-tx="${d.tx.id}">
                                     ${d.isReceivable ? "Tahsil Et" : "Ödeme Yap"}
                                   </button>`
                                : `<span class="text-muted" style="font-size:12px;">Tamamlandı</span>`
                            }
                          </div>
                        </td>
                      </tr>
                    `;
                    })
                    .join("")
                : `<tr><td colspan="7"><div class="empty-state"><h4>Bu sekmede kayıt bulunmuyor</h4><p>Harika! Gecikmiş veya açık kayıt yok.</p></div></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// 6. KASA & BANKA HESAPLARI
export function renderVaultsView(state) {
  const base = state.settings.baseCurrency || "TRY";
  const rates = state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };

  const vaultCards = state.vaults.map((v) => {
    const bal = computeVaultBalance(v, state.transactions);
    const inBase = convertAmount(bal, v.currency, base, rates);
    return { v, bal, inBase };
  });

  const totalsByCur = { TRY: 0, USD: 0, EUR: 0 };
  let totalInBase = 0;
  for (const item of vaultCards) {
    totalsByCur[item.v.currency] = (totalsByCur[item.v.currency] || 0) + item.bal;
    totalInBase += item.inBase;
  }

  const accountMap = new Map(state.accounts.map((a) => [a.id, a]));
  const vaultMap = new Map(state.vaults.map((v) => [v.id, v]));
  const cashTxs = state.transactions
    .filter((t) => t.type === "tahsilat" || t.type === "odeme" || t.type === "virman")
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .slice(0, 25);

  return `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-head"><span>Toplam Likidite (${base})</span><div class="kpi-icon indigo">◈</div></div>
        <div class="kpi-value">${formatMoney(totalInBase, base)}</div>
        <div class="kpi-sub"><span>${state.vaults.length} aktif kasa/banka hesabı</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>TRY Hesapları Toplamı</span></div>
        <div class="kpi-value">${formatMoney(totalsByCur.TRY, "TRY")}</div>
        <div class="kpi-sub"><span>Türk Lirası nakit & banka</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>USD Hesapları Toplamı</span></div>
        <div class="kpi-value">${formatMoney(totalsByCur.USD, "USD")}</div>
        <div class="kpi-sub"><span>≈ ${formatMoney(convertAmount(totalsByCur.USD, "USD", "TRY", rates), "TRY")}</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>EUR Hesapları Toplamı</span></div>
        <div class="kpi-value">${formatMoney(totalsByCur.EUR, "EUR")}</div>
        <div class="kpi-sub"><span>≈ ${formatMoney(convertAmount(totalsByCur.EUR, "EUR", "TRY", rates), "TRY")}</span></div>
      </div>
    </div>

    <div class="toolbar">
      <h3 style="margin:0;">Kasa ve Banka Kartları</h3>
      <div class="filter-group">
        <button type="button" class="btn" id="btn-open-virman">⇄ Hesaplar Arası Virman</button>
        <button type="button" class="btn btn-primary" id="btn-new-vault">+ Yeni Kasa / Banka</button>
      </div>
    </div>

    <div class="vault-grid">
      ${
        vaultCards.length
          ? vaultCards
              .map(
                ({ v, bal, inBase }) => `
              <div class="vault-card ${v.kind}">
                <div>
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
                    <div>
                      <span class="badge ${v.kind === "kasa" ? "badge-amber" : "badge-indigo"}">
                        ${v.kind === "kasa" ? "Nakit Kasa" : "Banka Hesabı"}
                      </span>
                      <span class="badge badge-slate" style="margin-left:4px;">${v.currency}</span>
                    </div>
                    <div style="display:flex;gap:4px;">
                      <button type="button" class="btn btn-sm btn-ghost" data-edit-vault="${v.id}">Düzenle</button>
                      <button type="button" class="btn btn-sm btn-ghost text-rose" data-delete-vault="${v.id}">Sil</button>
                    </div>
                  </div>
                  <div style="font-weight:700;font-size:15px;margin-bottom:6px;">${escapeHtml(v.name)}</div>
                  <div class="vault-balance ${bal >= 0 ? "" : "text-rose"}">${formatMoney(bal, v.currency)}</div>
                  ${
                    v.currency !== base
                      ? `<div class="cell-sub" style="margin-top:4px;">≈ ${formatMoney(inBase, base)}</div>`
                      : ""
                  }
                </div>
                <div>
                  ${v.iban ? `<div class="vault-iban">${escapeHtml(v.iban)}</div>` : ""}
                  ${v.notes ? `<div class="cell-sub" style="margin-top:6px;">${escapeHtml(v.notes)}</div>` : ""}
                </div>
              </div>
            `
              )
              .join("")
          : `<div class="panel panel-body empty-state">Henüz kasa veya banka hesabı eklenmemiş.</div>`
      }
    </div>

    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">Son Nakit & Banka Hareketleri</h3>
          <p class="panel-sub">Tahsilat, ödeme ve virman dökümü</p>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tarih</th>
              <th>Tür</th>
              <th>Kasa / Banka</th>
              <th>İlgili Cari / Açıklama</th>
              <th class="num">Tutar</th>
            </tr>
          </thead>
          <tbody>
            ${
              cashTxs.length
                ? cashTxs
                    .map((tx) => {
                      const meta = TX_TYPES[tx.type];
                      const vSrc = vaultMap.get(tx.vaultId);
                      const vDst = vaultMap.get(tx.targetVaultId);
                      const acc = accountMap.get(tx.accountId);
                      const sign = tx.type === "tahsilat" ? "+" : tx.type === "odeme" ? "-" : "⇄";
                      const cls =
                        tx.type === "tahsilat"
                          ? "text-emerald"
                          : tx.type === "odeme"
                          ? "text-rose"
                          : "";
                      return `
                      <tr>
                        <td>${formatDateTR(tx.date)}</td>
                        <td><span class="badge ${meta.badge}">${meta.label}</span></td>
                        <td>
                          <strong>${escapeHtml(vSrc?.name || "—")}</strong>
                          ${vDst ? `<div class="cell-sub">→ ${escapeHtml(vDst.name)}</div>` : ""}
                        </td>
                        <td>
                          <div>${escapeHtml(acc?.name || tx.docNo || "—")}</div>
                          <div class="cell-sub">${escapeHtml(tx.description || "")}</div>
                        </td>
                        <td class="num"><strong class="${cls}">${sign} ${formatMoney(tx.amount, tx.currency)}</strong></td>
                      </tr>
                    `;
                    })
                    .join("")
                : `<tr><td colspan="5" class="empty-state">Henüz nakit hareketi yok.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// 7. RAPORLAR & YAŞLANDIRMA ANALİZİ
export function renderReportsView(state) {
  const base = state.settings.baseCurrency || "TRY";
  const rates = state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };

  // Alacak Yaşlandırma (0-30, 31-60, 61-90, 90+ gün gecikme)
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

  const accRows = state.accounts.map((acc) => {
    const sum = computeAccountSummary(acc, state.transactions, rates);
    return { acc, sum, inBase: convertAmount(sum.balance, sum.currency, base, rates) };
  });

  return `
    <div class="panel" style="margin-bottom:20px;">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">Alacak Yaşlandırma Raporu (${base})</h3>
          <p class="panel-sub">Açık satış faturalarının vade gecikme kırılımı</p>
        </div>
        <div class="filter-group">
          <button type="button" class="btn" id="btn-report-export-balances">Bakiye Mizanı Excel (.xlsx)</button>
          <button type="button" class="btn btn-primary" id="btn-report-export-ledger">Tüm Hareketler Excel (.xlsx)</button>
        </div>
      </div>
      <div class="panel-body">
        <div class="aging-grid">
          <div class="aging-box">
            <span>Vadesi Gelmemiş</span>
            <strong class="text-emerald">${formatMoney(buckets.current, base)}</strong>
          </div>
          <div class="aging-box">
            <span>1 – 30 Gün Gecikmiş</span>
            <strong class="text-amber">${formatMoney(buckets.d30, base)}</strong>
          </div>
          <div class="aging-box">
            <span>31 – 60 Gün Gecikmiş</span>
            <strong class="text-rose">${formatMoney(buckets.d60, base)}</strong>
          </div>
          <div class="aging-box">
            <span>60+ Gün Kritik Gecikme</span>
            <strong class="text-rose">${formatMoney(buckets.d90, base)}</strong>
          </div>
        </div>
        <div class="chart-wrap" style="height:240px;">
          <canvas id="chart-aging"></canvas>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">Konsolide Cari Mizan Özeti</h3>
          <p class="panel-sub">Orijinal para birimi ve ${base} karşılığı ile tüm cariler</p>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Cari Ünvanı</th>
              <th>Tip</th>
              <th>Döviz</th>
              <th class="num">Orijinal Bakiye</th>
              <th class="num">${base} Karşılığı</th>
              <th style="text-align:right;">Ekstre</th>
            </tr>
          </thead>
          <tbody>
            ${accRows
              .map(({ acc, sum, inBase }) => {
                const tm = ACCOUNT_TYPES[acc.type] || ACCOUNT_TYPES.musteri;
                return `
                <tr>
                  <td class="cell-primary">${escapeHtml(acc.name)}</td>
                  <td><span class="badge ${tm.badge}">${tm.label}</span></td>
                  <td><span class="badge badge-slate">${sum.currency}</span></td>
                  <td class="num">
                    <strong class="${sum.balance >= 0 ? "text-emerald" : "text-rose"}">
                      ${formatMoney(Math.abs(sum.balance), sum.currency)} ${sum.balance > 0.005 ? "(B)" : sum.balance < -0.005 ? "(A)" : ""}
                    </strong>
                  </td>
                  <td class="num">${formatMoney(Math.abs(inBase), base)}</td>
                  <td style="text-align:right;">
                    <button type="button" class="btn btn-sm" data-open-account="${acc.id}">Ekstre & PDF</button>
                  </td>
                </tr>
              `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// 8. FİRMA BİLGİLERİ (Sadece Firma Bilgileri, Canlı Önizleme ve Güncelleme Geçmişi)
export function renderCompanyProfileView(state, historyList = []) {
  const s = state.settings;
  const updatedText = s.updatedAt
    ? new Date(s.updatedAt).toLocaleString("tr-TR")
    : "Henüz güncellenmedi";

  return `
    <div class="grid-2">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h3 class="panel-title">Firma Bilgileri</h3>
            <p class="panel-sub">Fatura/ekstre başlıklarında ve üst menüde kullanılacak resmi firma bilgileri</p>
          </div>
          <div class="filter-group">
            <button type="button" class="btn btn-sm" id="btn-download-company-template">Excel Şablonu</button>
            <label class="btn btn-sm btn-emerald" style="cursor:pointer;">
              Excel ile Yükle
              <input type="file" id="input-import-company-excel" accept=".xlsx,.xls,.csv" class="hidden" />
            </label>
          </div>
        </div>
        <div style="padding:10px 20px;background:var(--bg-subtle);border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;">
          <span class="text-muted">Tek satırlı Excel kendi firma bilginizi günceller; çok satırlı liste cari firmaları toplu ekler.</span>
          <span class="badge badge-indigo">Son Güncelleme: ${escapeHtml(updatedText)}</span>
        </div>
        <form id="settings-company-form" class="panel-body">
          <div class="form-grid">
            <div class="form-field full">
              <label>Firma Ünvanı / İşletme Adı *</label>
              <input name="companyName" class="input" maxlength="150" value="${escapeHtml(s.companyName || "")}" placeholder="Örn: Özkan Ferforje & Metal Sanayi" required />
            </div>
            <div class="form-field">
              <label>Vergi Dairesi</label>
              <input name="taxOffice" class="input" maxlength="100" value="${escapeHtml(s.taxOffice || "")}" placeholder="Örn: Kadıköy Vergi Dairesi" />
            </div>
            <div class="form-field">
              <label>Vergi No / TCKN</label>
              <input name="taxNo" class="input" maxlength="30" value="${escapeHtml(s.taxNo || "")}" placeholder="10 veya 11 haneli numara" />
            </div>
            <div class="form-field full">
              <label>Telefon</label>
              <input name="phone" class="input" maxlength="40" value="${escapeHtml(s.phone || "")}" placeholder="+90 5XX XXX XX XX" />
            </div>
            <div class="form-field full">
              <label>Açık Adres</label>
              <textarea name="address" class="textarea" maxlength="400" placeholder="Atölye / merkez adresiniz...">${escapeHtml(s.address || "")}</textarea>
            </div>
          </div>
          <div style="margin-top:18px;display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">Firma Bilgilerini Kaydet</button>
          </div>
        </form>
      </div>

      <div style="display:flex;flex-direction:column;gap:18px;">
        <div class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">Ekstre Başlığı Önizleme</h3>
              <p class="panel-sub">PDF cari ekstrelerde görünecek antet bilgisi</p>
            </div>
          </div>
          <div class="panel-body">
            <div style="border:1px solid var(--border);border-radius:10px;padding:16px;background:var(--bg-subtle);">
              <div style="font-size:17px;font-weight:800;margin-bottom:4px;">${escapeHtml(s.companyName || "Firma Adı Girilmedi")}</div>
              <div class="cell-sub" style="font-size:12.5px;">
                VD: ${escapeHtml(s.taxOffice || "—")} &nbsp;|&nbsp; VKN: ${escapeHtml(s.taxNo || "—")}
              </div>
              <div class="cell-sub" style="font-size:12.5px;margin-top:3px;">Tel: ${escapeHtml(s.phone || "—")}</div>
              <div class="cell-sub" style="font-size:12.5px;margin-top:3px;">${escapeHtml(s.address || "Adres girilmedi")}</div>
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">Firma Bilgileri Güncelleme Geçmişi</h3>
              <p class="panel-sub">Bu sayfada yapılan son değişiklik kayıtları</p>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Tarih / Saat</th>
                  <th>Güncellenen Alanlar</th>
                </tr>
              </thead>
              <tbody>
                ${
                  historyList.length
                    ? historyList
                        .map(
                          (h) => `
                        <tr>
                          <td style="white-space:nowrap;"><strong>${escapeHtml(h.at)}</strong></td>
                          <td>
                            <div class="cell-primary">${escapeHtml(h.companyName)}</div>
                            <div class="cell-sub">${escapeHtml(h.summary)}</div>
                          </td>
                        </tr>
                      `
                        )
                        .join("")
                    : `<tr><td colspan="2"><div class="empty-state" style="padding:20px;">Henüz güncelleme geçmişi yok. Firma bilgilerinizi kaydettiğinizde burada listelenir.</div></td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;
}

// 9. DÖVİZ KURLARI (Sadece Kurlar & Rapor Para Birimi)
export function renderExchangeRatesView(state) {
  const s = state.settings;
  const rates = s.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };

  return `
    <div class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
      <div class="kpi-card">
        <div class="kpi-head"><span>Aktif Rapor Para Birimi</span></div>
        <div class="kpi-value">${escapeHtml(s.baseCurrency || "TRY")}</div>
        <div class="kpi-sub"><span>Özet kartları bu birime çevrilir</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>1 USD Karşılığı</span></div>
        <div class="kpi-value">${formatNumber(rates.USD, 4)} ₺</div>
        <div class="kpi-sub"><span>Dolar işlem & rapor kuru</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>1 EUR Karşılığı</span></div>
        <div class="kpi-value">${formatNumber(rates.EUR, 4)} ₺</div>
        <div class="kpi-sub"><span>Euro işlem & rapor kuru</span></div>
      </div>
    </div>

    <div class="panel" style="max-width:680px;">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">Döviz Kurlarını Güncelle</h3>
          <p class="panel-sub">Çoklu para birimli bakiyeler ve dövizli virman hesaplamaları için</p>
        </div>
        <button type="button" class="btn btn-sm" id="btn-fetch-live-rates">↻ İnternetten Canlı Kur Çek</button>
      </div>
      <form id="settings-rates-form" class="panel-body">
        <div class="form-grid">
          <div class="form-field">
            <label>1 USD = ? TRY</label>
            <input name="usdRate" id="input-usd-rate" type="number" step="0.0001" min="0.01" class="input" required value="${rates.USD}" />
          </div>
          <div class="form-field">
            <label>1 EUR = ? TRY</label>
            <input name="eurRate" id="input-eur-rate" type="number" step="0.0001" min="0.01" class="input" required value="${rates.EUR}" />
          </div>
        </div>
        <div style="margin-top:16px;display:flex;justify-content:flex-end;">
          <button type="submit" class="btn btn-primary">Kurları Kaydet</button>
        </div>
      </form>
    </div>
  `;
}

// 10. BULUT & FİREBASE (Sadece Bulut Bağlantısı & Veri Aktarımı)
export function renderCloudSyncView(state, mode) {
  const fb = store.getFirebaseSummary();

  return `
    <div class="panel" style="max-width:740px;">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">Firebase Bulut Senkronizasyonu</h3>
          <p class="panel-sub">Tüm cihazlardan eş zamanlı erişim ve canlı Firestore bağlantısı</p>
        </div>
        <span class="badge ${mode === "cloud" ? "badge-emerald" : "badge-amber"}">
          ${mode === "cloud" ? "Buluta Bağlı (Canlı)" : "Yerel Demo Modu"}
        </span>
      </div>
      <div class="panel-body" style="display:flex;flex-direction:column;gap:16px;">
        <div style="border:1px solid var(--border);border-radius:10px;padding:14px;background:var(--bg-subtle);">
          ${
            fb.configured
              ? `<div><strong>Proje ID:</strong> ${escapeHtml(fb.projectId)}</div>
                 <div class="cell-sub" style="margin-top:4px;">Auth Domain: ${escapeHtml(fb.authDomain)}</div>
                 <div class="cell-sub" style="margin-top:4px;">Durum: ${escapeHtml(state.syncStatus || "Hazır")}</div>`
              : `<div>Henüz bir Firebase projesi bağlı değil.</div>`
          }
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="btn-open-fb-modal-settings">Firebase Config Düzenle</button>
          ${
            mode === "cloud"
              ? `<button type="button" class="btn" id="btn-migrate-local-cloud">Yerel Verileri Buluta Aktar</button>
                 <button type="button" class="btn" id="btn-seed-cloud">Örnek Demo Verisi Yükle</button>`
              : `<span class="text-muted" style="font-size:12.5px;align-self:center;">Bulut verisine geçmek için çıkış yapıp Firebase Bulut sekmesinden giriş yapabilirsiniz.</span>`
          }
        </div>
      </div>
    </div>
  `;
}

// 11. YEDEKLEME & GÜVENLİK (Sadece JSON Yedek & Şifre)
export function renderBackupSecurityView(state, mode) {
  return `
    <div class="grid-2-equal">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h3 class="panel-title">Veri Yedekleme & Geri Yükleme</h3>
            <p class="panel-sub">Tüm cari, kasa ve işlem kayıtlarınızı tek JSON dosyasında saklayın</p>
          </div>
        </div>
        <div class="panel-body" style="display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="btn-export-json">JSON Yedek İndir</button>
            <label class="btn" style="cursor:pointer;">
              JSON Yedek Yükle
              <input type="file" id="input-import-json" accept=".json" class="hidden" />
            </label>
          </div>
          ${
            mode === "local"
              ? `<div style="padding-top:12px;border-top:1px solid var(--border);">
                   <button type="button" class="btn btn-ghost text-rose" id="btn-reset-demo-data">Yerel Demo Verilerini Başlangıca Sıfırla</button>
                 </div>`
              : ""
          }
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div>
            <h3 class="panel-title">Yönetici Erişim Güvenliği</h3>
            <p class="panel-sub">${mode === "cloud" ? "Firebase Authentication koruması aktif" : "Yerel giriş şifrenizi güncelleyin"}</p>
          </div>
        </div>
        <div class="panel-body">
          ${
            mode === "local"
              ? `<form id="settings-local-pass-form" style="display:flex;flex-direction:column;gap:12px;">
                   <div class="form-field">
                     <label>Yeni Yerel Yönetici Şifresi</label>
                     <input name="newPass" type="password" minlength="4" class="input" placeholder="En az 4 karakter" required />
                   </div>
                   <button type="submit" class="btn btn-primary" style="align-self:flex-start;">Şifreyi Güncelle</button>
                 </form>`
              : `<p class="text-muted" style="margin:0;font-size:13px;">
                   Bulut modunda şifreniz Firebase Authentication tarafından korunur.
                   Şifrenizi değiştirmek için çıkış yapıp giriş ekranındaki <strong>"Şifremi Unuttum"</strong> bağlantısını kullanabilirsiniz.
                 </p>`
          }
        </div>
      </div>
    </div>
  `;
}
