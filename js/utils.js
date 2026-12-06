// Yardımcı Fonksiyonlar: Para Birimi, Tarih, Vade, Excel & PDF Ekstre

export const CURRENCIES = {
  TRY: { code: "TRY", symbol: "₺", name: "Türk Lirası", locale: "tr-TR" },
  USD: { code: "USD", symbol: "$", name: "ABD Doları", locale: "tr-TR" },
  EUR: { code: "EUR", symbol: "€", name: "Euro", locale: "tr-TR" }
};

export const TX_TYPES = {
  satis_faturasi: {
    label: "Satış Faturası",
    shortLabel: "Satış Fat.",
    badge: "badge-indigo",
    direction: "debit", // Cari borçlanır (alacağımız artar)
    affectsVault: false,
    hasDueDate: true
  },
  alis_faturasi: {
    label: "Alış Faturası",
    shortLabel: "Alış Fat.",
    badge: "badge-amber",
    direction: "credit", // Cari alacaklanır (borcumuz artar)
    affectsVault: false,
    hasDueDate: true
  },
  tahsilat: {
    label: "Tahsilat",
    shortLabel: "Tahsilat",
    badge: "badge-emerald",
    direction: "credit", // Müşteriden para alındı -> cari borcu azalır (alacak hareketi), kasa/banka artar
    affectsVault: true,
    vaultDeltaSign: 1,
    hasDueDate: false
  },
  odeme: {
    label: "Ödeme",
    shortLabel: "Ödeme",
    badge: "badge-rose",
    direction: "debit", // Tedarikçiye para ödendi -> cari alacağı azalır (borç hareketi), kasa/banka azalır
    affectsVault: true,
    vaultDeltaSign: -1,
    hasDueDate: false
  },
  borc_dekontu: {
    label: "Borç Dekontu",
    shortLabel: "Borç Dek.",
    badge: "badge-sky",
    direction: "debit",
    affectsVault: false,
    hasDueDate: true
  },
  alacak_dekontu: {
    label: "Alacak Dekontu",
    shortLabel: "Alacak Dek.",
    badge: "badge-purple",
    direction: "credit",
    affectsVault: false,
    hasDueDate: true
  },
  virman: {
    label: "Kasa/Banka Virmanı",
    shortLabel: "Virman",
    badge: "badge-slate",
    direction: "none",
    affectsVault: true,
    vaultDeltaSign: -1,
    hasDueDate: false
  }
};

export const ACCOUNT_TYPES = {
  musteri: { label: "Müşteri", badge: "badge-indigo" },
  tedarikci: { label: "Tedarikçi", badge: "badge-amber" },
  her_ikisi: { label: "Müşteri / Tedarikçi", badge: "badge-purple" }
};

export function formatMoney(amount, currency = "TRY", showSign = false) {
  const num = Number(amount) || 0;
  const info = CURRENCIES[currency] || CURRENCIES.TRY;
  const formatted = new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Math.abs(num));

  const prefix = num < 0 ? "-" : showSign && num > 0 ? "+" : "";
  if (currency === "TRY") {
    return `${prefix}${formatted} ${info.symbol}`;
  }
  return `${prefix}${info.symbol}${formatted}`;
}

export function formatNumber(val, decimals = 2) {
  return new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(Number(val) || 0);
}

export function convertAmount(amount, fromCurrency, toCurrency, rates) {
  const num = Number(amount) || 0;
  if (fromCurrency === toCurrency) return num;
  const r = rates || { TRY: 1, USD: 36.5, EUR: 39.2 };
  const fromRate = Number(r[fromCurrency]) || 1;
  const toRate = Number(r[toCurrency]) || 1;
  // Rates are stored as TRY per 1 unit of currency (TRY=1, USD=36.5, EUR=39.2)
  const inTry = num * fromRate;
  return inTry / toRate;
}

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseDateStr, days) {
  const base = baseDateStr ? new Date(`${baseDateStr}T12:00:00`) : new Date();
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatDateTR(isoStr) {
  if (!isoStr) return "—";
  const parts = String(isoStr).slice(0, 10).split("-");
  if (parts.length !== 3) return isoStr;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function daysDiffFromToday(isoStr) {
  if (!isoStr) return null;
  const today = new Date(`${todayISO()}T00:00:00`);
  const target = new Date(`${String(isoStr).slice(0, 10)}T00:00:00`);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function generateId(prefix = "id") {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Cari Bakiye Hesabı:
// Pozitif (+) = Bize borçlu (Bizim alacağımız var - Müşteri bakiyesi)
// Negatif (-) = Bizden alacaklı (Bizim borcumuz var - Tedarikçi bakiyesi)
export function getTxAccountDelta(tx, accountCurrency, rates) {
  const meta = TX_TYPES[tx.type];
  if (!meta || meta.direction === "none") return 0;
  const amt = convertAmount(tx.amount, tx.currency, accountCurrency, rates);
  return meta.direction === "debit" ? amt : -amt;
}

export function computeAccountSummary(account, transactions, rates) {
  const accCurrency = account.currency || "TRY";
  const opening = Number(account.openingBalance) || 0;
  let totalDebit = opening > 0 ? opening : 0;
  let totalCredit = opening < 0 ? Math.abs(opening) : 0;

  const accTxs = transactions
    .filter((t) => t.accountId === account.id && t.type !== "virman")
    .sort((a, b) => (a.date || "").localeCompare(b.date || "") || (a.createdAt || "").localeCompare(b.createdAt || ""));

  for (const tx of accTxs) {
    const meta = TX_TYPES[tx.type];
    if (!meta || meta.direction === "none") continue;
    const amt = convertAmount(tx.amount, tx.currency, accCurrency, rates);
    if (meta.direction === "debit") totalDebit += amt;
    else totalCredit += amt;
  }

  const balance = totalDebit - totalCredit;
  return {
    currency: accCurrency,
    opening,
    totalDebit,
    totalCredit,
    balance,
    txCount: accTxs.length,
    transactions: accTxs
  };
}

export function computeVaultBalance(vault, transactions) {
  let bal = Number(vault.openingBalance) || 0;
  for (const tx of transactions) {
    if (tx.type === "tahsilat" && tx.vaultId === vault.id) {
      bal += Number(tx.amount) || 0;
    } else if (tx.type === "odeme" && tx.vaultId === vault.id) {
      bal -= Number(tx.amount) || 0;
    } else if (tx.type === "virman") {
      if (tx.vaultId === vault.id) {
        bal -= Number(tx.amount) || 0;
      }
      if (tx.targetVaultId === vault.id) {
        bal += Number(tx.targetAmount ?? tx.amount) || 0;
      }
    }
  }
  return bal;
}

// Excel (.xlsx) Dışa Aktarma (SheetJS varsa xlsx, yoksa UTF-8 BOM CSV)
export function exportToExcel(rows, filename, sheetName = "Rapor") {
  if (!rows || rows.length === 0) {
    return false;
  }
  if (window.XLSX) {
    const ws = window.XLSX.utils.json_to_sheet(rows);
    const colWidths = Object.keys(rows[0]).map((key) => {
      const maxLen = Math.max(
        key.length,
        ...rows.map((r) => String(r[key] ?? "").length)
      );
      return { wch: Math.min(Math.max(maxLen + 3, 12), 42) };
    });
    ws["!cols"] = colWidths;
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    window.XLSX.writeFile(wb, `${filename}.xlsx`);
    return true;
  }

  // Fallback: UTF-8 BOM CSV (Excel uyumlu)
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(";"),
    ...rows.map((row) =>
      headers
        .map((h) => `"${String(row[h] ?? "").replace(/"/g, '""')}"`)
        .join(";")
    )
  ];
  const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], {
    type: "text/csv;charset=utf-8;"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}

// PDF / Yazdırılabilir Kurumsal Cari Ekstre Oluşturucu
export function printStatementPDF({ company, account, summary, rows, dateFrom, dateTo }) {
  const win = window.open("", "_blank", "width=960,height=780");
  if (!win) {
    alert("PDF penceresi açılamadı. Lütfen tarayıcı açılır pencere (popup) iznini kontrol edin.");
    return;
  }

  const periodText =
    dateFrom || dateTo
      ? `${dateFrom ? formatDateTR(dateFrom) : "Başlangıç"} — ${dateTo ? formatDateTR(dateTo) : "Bugün"}`
      : "Tüm Dönem";

  const statusLabel =
    summary.balance > 0.005
      ? "BORÇLU (ALACAĞIMIZ)"
      : summary.balance < -0.005
      ? "ALACAKLI (BORCUMUZ)"
      : "BAKİYE KAPALI";

  const tableRowsHtml = rows
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.date)}</td>
        <td>${escapeHtml(r.docNo)}</td>
        <td>${escapeHtml(r.typeLabel)}</td>
        <td>${escapeHtml(r.description)}</td>
        <td>${escapeHtml(r.dueDate)}</td>
        <td class="num">${r.debit ? formatMoney(r.debit, summary.currency) : ""}</td>
        <td class="num">${r.credit ? formatMoney(r.credit, summary.currency) : ""}</td>
        <td class="num bold">${formatMoney(Math.abs(r.runningBalance), summary.currency)} ${
        r.runningBalance > 0.005 ? "(B)" : r.runningBalance < -0.005 ? "(A)" : ""
      }</td>
      </tr>
    `
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>Cari Ekstre - ${escapeHtml(account.name)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 28px 34px;
      font-size: 12px;
      line-height: 1.45;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .brand h1 { margin: 0 0 4px; font-size: 20px; letter-spacing: -0.02em; }
    .brand p { margin: 2px 0; color: #475569; font-size: 11px; }
    .doc-meta { text-align: right; }
    .doc-meta h2 { margin: 0 0 6px; font-size: 16px; color: #4338ca; text-transform: uppercase; letter-spacing: 0.06em; }
    .doc-meta p { margin: 2px 0; color: #334155; }
    .cards {
      display: grid;
      grid-template-columns: 1.3fr 1fr;
      gap: 16px;
      margin-bottom: 20px;
    }
    .box {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 12px 14px;
      background: #f8fafc;
    }
    .box h3 { margin: 0 0 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; }
    .box p { margin: 3px 0; }
    .summary-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .metric-label { font-size: 10px; color: #64748b; text-transform: uppercase; }
    .metric-val { font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .metric-val.highlight { color: ${summary.balance >= 0 ? "#047857" : "#be123c"}; font-size: 16px; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
    }
    th {
      background: #1e293b;
      color: #ffffff;
      text-align: left;
      padding: 8px 8px;
      font-size: 11px;
      font-weight: 600;
    }
    td {
      border-bottom: 1px solid #e2e8f0;
      padding: 7px 8px;
      vertical-align: top;
    }
    tr:nth-child(even) td { background: #f8fafc; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .bold { font-weight: 700; }
    .footer {
      margin-top: 26px;
      padding-top: 12px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      color: #64748b;
      font-size: 10.5px;
    }
    .no-print {
      margin-bottom: 18px;
      display: flex;
      gap: 10px;
      justify-content: flex-end;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      cursor: pointer;
      font-weight: 600;
      font-size: 12px;
    }
    .btn-primary { background: #4338ca; color: #ffffff; border-color: #4338ca; }
    @media print {
      .no-print { display: none !important; }
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn" onclick="window.close()">Kapat</button>
    <button class="btn btn-primary" onclick="window.print()">PDF Kaydet / Yazdır</button>
  </div>

  <div class="header">
    <div class="brand">
      <h1>${escapeHtml(company.companyName || "CariPro Finans")}</h1>
      ${company.taxOffice || company.taxNo ? `<p>VD: ${escapeHtml(company.taxOffice || "-")} | VKN: ${escapeHtml(company.taxNo || "-")}</p>` : ""}
      ${company.phone ? `<p>Tel: ${escapeHtml(company.phone)}</p>` : ""}
      ${company.address ? `<p>${escapeHtml(company.address)}</p>` : ""}
    </div>
    <div class="doc-meta">
      <h2>Cari Hesap Ekstresi</h2>
      <p><strong>Dönem:</strong> ${escapeHtml(periodText)}</p>
      <p><strong>Para Birimi:</strong> ${escapeHtml(summary.currency)}</p>
      <p><strong>Düzenleme Tarihi:</strong> ${formatDateTR(todayISO())}</p>
    </div>
  </div>

  <div class="cards">
    <div class="box">
      <h3>Cari Bilgileri</h3>
      <p style="font-size:14px;font-weight:700;margin-bottom:4px;">${escapeHtml(account.name)}</p>
      <p><strong>Yetkili:</strong> ${escapeHtml(account.contactName || "—")} &nbsp;|&nbsp; <strong>Tel:</strong> ${escapeHtml(account.phone || "—")}</p>
      <p><strong>Vergi Dairesi / No:</strong> ${escapeHtml(account.taxOffice || "—")} / ${escapeHtml(account.taxNo || "—")}</p>
      <p><strong>Adres:</strong> ${escapeHtml(account.address || "—")}</p>
    </div>
    <div class="box">
      <h3>Dönem Özeti</h3>
      <div class="summary-grid">
        <div>
          <div class="metric-label">Toplam Borç</div>
          <div class="metric-val">${formatMoney(summary.totalDebit, summary.currency)}</div>
        </div>
        <div>
          <div class="metric-label">Toplam Alacak</div>
          <div class="metric-val">${formatMoney(summary.totalCredit, summary.currency)}</div>
        </div>
        <div style="grid-column: span 2; padding-top: 6px; border-top: 1px dashed #cbd5e1;">
          <div class="metric-label">Güncel Net Bakiye (${statusLabel})</div>
          <div class="metric-val highlight">${formatMoney(Math.abs(summary.balance), summary.currency)}</div>
        </div>
      </div>
    </div>
  </div>

  <table>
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
      </tr>
    </thead>
    <tbody>
      ${tableRowsHtml || `<tr><td colspan="8" style="text-align:center;padding:18px;color:#64748b;">Bu dönemde hareket bulunmamaktadır.</td></tr>`}
    </tbody>
  </table>

  <div class="footer">
    <span>(B): Cari Borçlu (Alacağımız) &nbsp;•&nbsp; (A): Cari Alacaklı (Borcumuz)</span>
    <span>CariPro Finans Yönetim Sistemi ile oluşturulmuştur.</span>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

export async function fetchLiveExchangeRates() {
  const res = await fetch("https://open.er-api.com/v6/latest/TRY");
  if (!res.ok) throw new Error("Kur servisine ulaşılamadı.");
  const data = await res.json();
  if (!data || !data.rates || !data.rates.USD || !data.rates.EUR) {
    throw new Error("Geçersiz kur verisi.");
  }
  const usdToTry = Number((1 / data.rates.USD).toFixed(4));
  const eurToTry = Number((1 / data.rates.EUR).toFixed(4));
  return { TRY: 1, USD: usdToTry, EUR: eurToTry };
}

// Türkçe karakter normalizasyonu (Excel başlık eşleştirme için)
function normHeader(str) {
  return String(str || "")
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/İ/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function matchCompanyFieldKey(rawKey) {
  const k = normHeader(rawKey);
  if (!k) return null;
  if (["firma unvani", "firma adi", "firma", "unvan", "cari unvani", "cari adi", "sirket", "sirket adi", "isletme adi", "ad", "name", "company", "companyname"].includes(k)) return "companyName";
  if (["vergi dairesi", "vd", "v d", "taxoffice", "tax office"].includes(k)) return "taxOffice";
  if (["vergi no", "vkn", "tckn", "tc", "vergi numarasi", "vergi kimlik no", "taxno", "tax no"].includes(k)) return "taxNo";
  if (["telefon", "tel", "gsm", "cep", "cep telefonu", "phone"].includes(k)) return "phone";
  if (["adres", "acik adres", "fatura adresi", "address"].includes(k)) return "address";
  if (["yetkili", "yetkili kisi", "ilgili", "ilgili kisi", "contact", "contactname"].includes(k)) return "contactName";
  if (["eposta", "e posta", "email", "mail"].includes(k)) return "email";
  if (["tip", "cari tipi", "tur", "type"].includes(k)) return "type";
  if (["para birimi", "doviz", "birim", "currency"].includes(k)) return "currency";
  if (["acilis bakiyesi", "devir", "devir bakiyesi", "bakiye", "openingbalance"].includes(k)) return "openingBalance";
  if (["risk limiti", "limit", "risklimit"].includes(k)) return "riskLimit";
  if (["not", "notlar", "aciklama", "notes"].includes(k)) return "notes";
  return null;
}

function parseLocalizedNumber(val) {
  if (typeof val === "number") return isFinite(val) ? val : 0;
  const s = String(val || "").trim();
  if (!s) return 0;
  // "12.500,50" -> 12500.50 veya "12500.50" -> 12500.50
  const cleaned = s.includes(",") && s.includes(".")
    ? s.replace(/\./g, "").replace(",", ".")
    : s.includes(",")
    ? s.replace(",", ".")
    : s;
  const n = parseFloat(cleaned.replace(/[^0-9.-]/g, ""));
  return isFinite(n) ? n : 0;
}

function normalizeRowToCompany(rawRow) {
  const out = {};
  for (const [k, v] of Object.entries(rawRow)) {
    const field = matchCompanyFieldKey(k);
    if (!field) continue;
    const strVal = String(v ?? "").trim();
    if (field === "openingBalance" || field === "riskLimit") {
      out[field] = parseLocalizedNumber(v);
    } else if (field === "type") {
      const nt = normHeader(strVal);
      if (nt.includes("tedarik")) out.type = "tedarikci";
      else if (nt.includes("her") || nt.includes("ikisi")) out.type = "her_ikisi";
      else out.type = "musteri";
    } else if (field === "currency") {
      const cu = strVal.toUpperCase();
      out.currency = ["TRY", "USD", "EUR"].includes(cu) ? cu : cu === "TL" ? "TRY" : "TRY";
    } else {
      out[field] = strVal;
    }
  }
  return out;
}

// Excel (.xlsx / .xls / .csv) dosyasından firma bilgilerini okur
export async function parseCompanyExcelFile(file) {
  let rawRows = [];
  let matrix = [];

  if (window.XLSX) {
    const buf = await file.arrayBuffer();
    const wb = window.XLSX.read(buf, { type: "array" });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) throw new Error("Excel dosyasında sayfa bulunamadı.");
    const ws = wb.Sheets[firstSheetName];
    matrix = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    rawRows = window.XLSX.utils.sheet_to_json(ws, { defval: "" });
  } else {
    // Fallback CSV okuyucu
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    const sep = lines[0]?.includes(";") ? ";" : ",";
    matrix = lines.map((line) =>
      line.split(sep).map((c) => c.trim().replace(/^"|"$/g, "").replace(/""/g, '"'))
    );
    if (matrix.length >= 2) {
      const headers = matrix[0];
      rawRows = matrix.slice(1).map((r) => {
        const obj = {};
        headers.forEach((h, i) => {
          obj[h] = r[i] ?? "";
        });
        return obj;
      });
    }
  }

  // 1) Önce standart yatay tablo formatını dene (satır 1 başlıklar, satır 2+ veriler)
  const parsedTable = rawRows
    .map(normalizeRowToCompany)
    .filter((r) => r.companyName || r.taxNo || r.phone || r.address);

  if (parsedTable.length > 0) {
    return parsedTable;
  }

  // 2) Yatay eşleşme yoksa dikey 2 sütunlu (Alan | Değer) formatını dene
  const verticalObj = {};
  for (const row of matrix) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const field = matchCompanyFieldKey(row[0]);
    if (field && String(row[1] ?? "").trim() !== "") {
      verticalObj[field] = String(row[1]).trim();
    }
  }
  if (verticalObj.companyName || verticalObj.taxNo || verticalObj.phone || verticalObj.address) {
    return [verticalObj];
  }

  throw new Error(
    "Excel sütunları tanınamadı. Lütfen 'Firma Ünvanı', 'Vergi Dairesi', 'Vergi No', 'Telefon', 'Adres' başlıklarını kullanın veya 'Excel Şablonu' butonundan örnek şablonu indirin."
  );
}

export function downloadCompanyExcelTemplate() {
  const sample = [
    {
      "Firma Ünvanı": "Özkan Ferforje & Metal Sanayi Ltd. Şti.",
      "Vergi Dairesi": "Kadıköy Vergi Dairesi",
      "Vergi No": "6490812345",
      "Telefon": "0532 000 00 00",
      "Adres": "Örnek Mah. Sanayi Cad. No:12 İstanbul",
      "Tip": "Müşteri",
      "Yetkili": "Mustafa Özkan",
      "E-posta": "info@firmaniz.com",
      "Para Birimi": "TRY",
      "Açılış Bakiyesi": 0
    }
  ];
  return exportToExcel(sample, "firma-bilgileri-sablon", "Firma Bilgileri");
}
