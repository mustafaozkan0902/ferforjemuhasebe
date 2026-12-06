// Aylık Ödeme Planı Ekranı:
// - Tek satır hızlı ekleme (Enter ile)
// - Yapılınca tek tık tik atma (otomatik kasa/cari işleme seçeneğiyle)
// - Patron Teyit durumu (Teyit Bekliyor -> Sarı/Turuncu uyarı, Teyitli -> Yeşil)
// - Zamanı geçince satır tamamen KIRMIZI alarm
// - Patronlara tek tık Mail (mailto:) & WhatsApp özeti kopyalama + gelecekteki otomatik mail için e-posta kaydı

import {
  formatMoney,
  convertAmount,
  formatDateTR,
  daysDiffFromToday,
  escapeHtml
} from "./utils.js";
import { formatMonthLabelTR, defaultDateForMonth } from "./basic-views.js";

export function analyzePaymentPlanItem(item) {
  const diff = daysDiffFromToday(item.dueDate);
  const isOverdue = !item.paid && diff !== null && diff < 0;
  const isToday = !item.paid && diff === 0;
  const isUnconfirmed = !item.paid && !item.patronConfirmed;
  return { item, diff, isOverdue, isToday, isUnconfirmed };
}

export function getPaymentPlanAlerts(state) {
  const analyzed = (state.paymentPlans || []).map(analyzePaymentPlanItem);
  return {
    overdue: analyzed.filter((x) => x.isOverdue),
    unconfirmed: analyzed.filter((x) => x.isUnconfirmed),
    open: analyzed.filter((x) => !x.item.paid)
  };
}

export function buildBossSummaryText(state, monthKey) {
  const items = (state.paymentPlans || [])
    .filter((p) => p.month === monthKey && !p.paid)
    .map(analyzePaymentPlanItem)
    .sort((a, b) => (a.item.dueDate || "").localeCompare(b.item.dueDate || ""));

  const overdue = items.filter((x) => x.isOverdue);
  const unconfirmed = items.filter((x) => !x.item.patronConfirmed);
  const company = state.settings.companyName || "Firma";
  const monthLabel = formatMonthLabelTR(monthKey);

  const lines = [
    `${company} — ${monthLabel} Ödeme Planı Durum Raporu`,
    `Tarih: ${formatDateTR(new Date().toISOString().slice(0, 10))}`,
    ""
  ];

  if (overdue.length > 0) {
    lines.push(`🔴 ZAMANI GEÇEN (GECİKMİŞ) ÖDEMELER (${overdue.length} adet):`);
    overdue.forEach((x, idx) => {
      const teyit = x.item.patronConfirmed ? "Patron Teyitli" : "TEYİT EDİLMEDİ";
      lines.push(
        `${idx + 1}. ${x.item.partyName} — ${formatMoney(x.item.amount, x.item.currency)} | Tarih: ${formatDateTR(x.item.dueDate)} (${Math.abs(x.diff)} gün gecikti) | ${teyit}${x.item.description ? ` (${x.item.description})` : ""}`
      );
    });
    lines.push("");
  }

  if (unconfirmed.length > 0) {
    lines.push(`🟠 PATRON TEYİDİ BEKLEYEN ÖDEMELER (${unconfirmed.length} adet):`);
    unconfirmed.forEach((x, idx) => {
      lines.push(
        `${idx + 1}. ${x.item.partyName} — ${formatMoney(x.item.amount, x.item.currency)} | Plan Tarihi: ${formatDateTR(x.item.dueDate)}${x.item.description ? ` (${x.item.description})` : ""}`
      );
    });
    lines.push("");
  }

  if (overdue.length === 0 && unconfirmed.length === 0) {
    lines.push("Bu ay için zamanı geçen veya teyit bekleyen ödeme bulunmamaktadır.");
  }

  return {
    subject: `${company} — ${monthLabel} Ödeme Planı (${overdue.length} Gecikmiş, ${unconfirmed.length} Teyit Bekleyen)`,
    body: lines.join("\n")
  };
}

export function renderPaymentPlanView(state, planMonth, planFilter = "all", autoSyncLedger = true) {
  const base = state.settings.baseCurrency || "TRY";
  const rates = state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };

  const monthItems = (state.paymentPlans || [])
    .filter((p) => p.month === planMonth)
    .map(analyzePaymentPlanItem)
    .sort((a, b) => {
      // Önce yapılmamış + zamanı geçmişler, sonra tarih sırası, en altta yapılanlar
      if (a.item.paid !== b.item.paid) return a.item.paid ? 1 : -1;
      if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
      return (a.item.dueDate || "").localeCompare(b.item.dueDate || "");
    });

  let totalPlanned = 0;
  let totalPaid = 0;
  let totalUnconfirmed = 0;
  let totalOverdue = 0;
  let countPaid = 0;
  let countUnconfirmed = 0;
  let countOverdue = 0;

  for (const x of monthItems) {
    const val = convertAmount(x.item.amount, x.item.currency, base, rates);
    totalPlanned += val;
    if (x.item.paid) {
      totalPaid += val;
      countPaid++;
    }
    if (x.isUnconfirmed) {
      totalUnconfirmed += val;
      countUnconfirmed++;
    }
    if (x.isOverdue) {
      totalOverdue += val;
      countOverdue++;
    }
  }

  const visible = monthItems.filter((x) => {
    if (planFilter === "open") return !x.item.paid;
    if (planFilter === "unconfirmed") return x.isUnconfirmed;
    if (planFilter === "overdue") return x.isOverdue;
    if (planFilter === "paid") return x.item.paid;
    return true;
  });

  const accountOptions = state.accounts
    .map((a) => `<option value="${escapeHtml(a.name)}"></option>`)
    .join("");

  return `
    <!-- Ay Seçici Bar -->
    <div class="month-switcher">
      <div class="month-nav-controls">
        <button type="button" class="btn" id="btn-plan-prev-month">← Önceki Ay</button>
        <div class="month-current-title">${formatMonthLabelTR(planMonth)} Ödeme Planı</div>
        <button type="button" class="btn" id="btn-plan-next-month">Sonraki Ay →</button>
        <input type="month" id="input-plan-month" class="input" value="${planMonth}" />
        <button type="button" class="btn btn-ghost btn-sm" id="btn-plan-today">Bu Ay</button>
      </div>
      <div class="filter-group">
        <button type="button" class="btn btn-sm" id="btn-plan-export-xlsx">Excel İndir</button>
      </div>
    </div>

    ${
      countOverdue > 0 || countUnconfirmed > 0
        ? `
        <div class="plan-alert-bar ${countOverdue > 0 ? "danger" : "warn"}">
          <div class="plan-alert-text">
            ${
              countOverdue > 0
                ? `<strong>🔴 ${countOverdue} adet zamanı geçmiş ödeme (${formatMoney(totalOverdue, base)})</strong> `
                : ""
            }
            ${
              countUnconfirmed > 0
                ? `<span>• <strong>🟠 ${countUnconfirmed} kalem patron teyidi bekliyor (${formatMoney(totalUnconfirmed, base)})</strong></span>`
                : ""
            }
          </div>
          <div class="filter-group">
            <button type="button" class="btn btn-sm btn-rose" id="btn-plan-boss-mailto">✉ Patronlara Mail Hazırla</button>
            <button type="button" class="btn btn-sm" id="btn-plan-copy-summary">📋 Özeti Kopyala</button>
          </div>
        </div>
      `
        : ""
    }

    <!-- 4 Özet Kart -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-head"><span>Planlanan Toplam</span><div class="kpi-icon indigo">₺</div></div>
        <div class="kpi-value">${formatMoney(totalPlanned, base)}</div>
        <div class="kpi-sub"><span>${monthItems.length} ödeme kalemi</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>Yapılan (Tikli)</span><div class="kpi-icon emerald">✓</div></div>
        <div class="kpi-value text-emerald">${formatMoney(totalPaid, base)}</div>
        <div class="kpi-sub"><span>${countPaid} / ${monthItems.length} tamamlandı</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>Patron Teyidi Bekleyen</span><div class="kpi-icon amber">!</div></div>
        <div class="kpi-value text-amber">${formatMoney(totalUnconfirmed, base)}</div>
        <div class="kpi-sub"><span>${countUnconfirmed} kalem henüz teyit edilmedi</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-head"><span>Zamanı Geçen (Gecikmiş)</span><div class="kpi-icon rose">!</div></div>
        <div class="kpi-value text-rose">${formatMoney(totalOverdue, base)}</div>
        <div class="kpi-sub"><span>${countOverdue} gecikmiş ödeme alarmı</span></div>
      </div>
    </div>

    <!-- Hızlı Ödeme Planı Ekleme Satırı (Enter ile) -->
    <div class="fast-entry-card">
      <div class="fast-entry-top">
        <strong style="font-size:14px;">+ ${formatMonthLabelTR(planMonth)} Planına Ödeme Ekle</strong>
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--text-secondary);cursor:pointer;">
          <input type="checkbox" id="chk-plan-auto-ledger" ${autoSyncLedger ? "checked" : ""} />
          Tik atınca Kasa & Cariye de otomatik işle
        </label>
      </div>
      <form id="plan-fast-form">
        <div class="plan-entry-grid">
          <input
            name="partyName"
            list="plan-accounts-list"
            class="input"
            placeholder="Firma / Ödeme Yeri (örn: Kira, SGK, Demirci...)"
            autocomplete="off"
            required
          />
          <datalist id="plan-accounts-list">${accountOptions}</datalist>

          <input name="description" class="input" placeholder="Açıklama (opsiyonel)" />

          <input name="dueDate" type="date" class="input" value="${defaultDateForMonth(planMonth)}" required title="Planlanan Ödeme Tarihi" />

          <input name="amount" type="number" step="0.01" min="0.01" class="input" placeholder="Tutar" required />

          <select name="currency" class="select">
            <option value="TRY">₺ TRY</option>
            <option value="USD">$ USD</option>
            <option value="EUR">€ EUR</option>
          </select>

          <button type="submit" class="btn btn-primary">Ekle ↵</button>
        </div>
      </form>
    </div>

    <!-- Ödeme Planı Listesi -->
    <div class="panel" style="margin-bottom:18px;">
      <div class="panel-header">
        <div class="pill-tabs">
          <button type="button" class="pill-tab ${planFilter === "all" ? "active" : ""}" data-plan-filter="all">Tümü (${monthItems.length})</button>
          <button type="button" class="pill-tab ${planFilter === "open" ? "active" : ""}" data-plan-filter="open">Yapılmayanlar (${monthItems.length - countPaid})</button>
          <button type="button" class="pill-tab ${planFilter === "unconfirmed" ? "active" : ""}" data-plan-filter="unconfirmed">Teyit Bekleyen (${countUnconfirmed})</button>
          <button type="button" class="pill-tab ${planFilter === "overdue" ? "active" : ""}" data-plan-filter="overdue">Zamanı Geçen (${countOverdue})</button>
          <button type="button" class="pill-tab ${planFilter === "paid" ? "active" : ""}" data-plan-filter="paid">Yapılanlar (${countPaid})</button>
        </div>
        <div class="filter-group">
          <button type="button" class="btn btn-sm" id="btn-plan-boss-mailto-2">✉ Patronlara Mail</button>
          <button type="button" class="btn btn-sm" id="btn-plan-copy-summary-2">📋 Kopyala</button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table plan-table">
          <thead>
            <tr>
              <th style="width:54px;text-align:center;">Tik</th>
              <th>Ödeme Tarihi</th>
              <th>Firma / Ödeme Kalemi</th>
              <th class="num">Tutar</th>
              <th>Patron Teyidi</th>
              <th style="width:54px;text-align:right;">Sil</th>
            </tr>
          </thead>
          <tbody>
            ${
              visible.length
                ? visible
                    .map(({ item, diff, isOverdue, isToday }) => {
                      const rowClass = item.paid
                        ? "plan-row-paid"
                        : isOverdue
                        ? "plan-row-overdue"
                        : !item.patronConfirmed
                        ? "plan-row-unconfirmed"
                        : "";

                      let dateBadge = "";
                      if (item.paid) {
                        dateBadge = `<span class="badge badge-emerald">Yapıldı ✓</span>`;
                      } else if (isOverdue) {
                        dateBadge = `<span class="badge badge-rose-solid">${Math.abs(diff)} gün GECİKTİ!</span>`;
                      } else if (isToday) {
                        dateBadge = `<span class="badge badge-amber">BUGÜN SON GÜN</span>`;
                      } else if (diff !== null) {
                        dateBadge = `<span class="badge badge-slate">${diff} gün kaldı</span>`;
                      }

                      const confirmBtn = item.patronConfirmed
                        ? `<button type="button" class="btn btn-sm plan-confirm-btn confirmed" data-toggle-patron="${item.id}" title="Patron teyidini kaldırmak için tıklayın">✓ Patron Teyitli</button>`
                        : `<button type="button" class="btn btn-sm plan-confirm-btn pending" data-toggle-patron="${item.id}" title="Patron teyidi vermek için tıklayın">⏳ Teyit Bekliyor</button>`;

                      return `
                      <tr class="${rowClass}">
                        <td style="text-align:center;">
                          <button type="button" class="plan-check-btn ${item.paid ? "checked" : ""}" data-toggle-paid="${item.id}" title="${item.paid ? "Yapıldı işaretini kaldır" : "Ödeme yapıldı olarak tik at"}">
                            ${item.paid ? "✓" : ""}
                          </button>
                        </td>
                        <td>
                          <strong>${formatDateTR(item.dueDate)}</strong>
                          <div style="margin-top:3px;">${dateBadge}</div>
                        </td>
                        <td>
                          <div class="cell-primary plan-title">${escapeHtml(item.partyName)}</div>
                          ${item.description ? `<div class="cell-sub">${escapeHtml(item.description)}</div>` : ""}
                        </td>
                        <td class="num">
                          <strong style="font-size:14.5px;">${formatMoney(item.amount, item.currency)}</strong>
                        </td>
                        <td>${confirmBtn}</td>
                        <td style="text-align:right;">
                          <button type="button" class="btn btn-sm btn-ghost text-rose" data-delete-plan="${item.id}">✕</button>
                        </td>
                      </tr>
                    `;
                    })
                    .join("")
                : `<tr><td colspan="6"><div class="empty-state">Bu listede ödeme planı kaydı bulunmuyor. Yukarıdan yeni ödeme ekleyebilirsiniz.</div></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- Patron E-posta Bildirim Ayarı (Otomatik Mail Altyapısı Hazır) -->
    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">Patron Bildirim E-postaları (Otomatik Mail Altyapısına Hazır)</h3>
          <p class="panel-sub">Teyit edilmeyen ve zamanı geçen ödemeler için patron e-posta adreslerini kaydedin</p>
        </div>
      </div>
      <form id="plan-boss-emails-form" class="panel-body" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;">
        <div class="form-field" style="flex:1;min-width:260px;">
          <label>Patron E-posta Adresleri (Birden fazla ise virgülle ayırın)</label>
          <input name="bossEmails" class="input" maxlength="300" value="${escapeHtml(state.settings.bossEmails || "")}" placeholder="patron1@firma.com, patron2@firma.com" />
        </div>
        <button type="submit" class="btn btn-primary">E-postaları Kaydet</button>
      </form>
    </div>
  `;
}
