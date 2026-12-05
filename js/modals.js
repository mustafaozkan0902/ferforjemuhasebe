// Modal Pencereleri: Cari Kart, Fatura/Tahsilat/Ödeme, Vade Kapama, Kasa/Banka, Virman, Firebase Kurulum

import { store } from "./store.js";
import {
  getActiveFirebaseConfig,
  saveFirebaseConfig,
  clearFirebaseConfig
} from "./firebase-config.js";
import {
  CURRENCIES,
  TX_TYPES,
  todayISO,
  addDaysISO,
  formatMoney,
  convertAmount,
  escapeHtml
} from "./utils.js";

const modalRoot = () => document.getElementById("modal-root");

export function closeModal() {
  const root = modalRoot();
  if (root) root.innerHTML = "";
}

function openModalHtml(innerHtml, sizeClass = "") {
  const root = modalRoot();
  root.innerHTML = `
    <div class="modal-backdrop" id="active-modal-backdrop">
      <div class="modal ${sizeClass}" role="dialog" aria-modal="true">
        ${innerHtml}
      </div>
    </div>
  `;
  const backdrop = document.getElementById("active-modal-backdrop");
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal();
  });
  root.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", closeModal);
  });
}

// 1. Cari Hesap Ekle / Düzenle Modalı
export function openAccountModal(account = null, onSaved = () => {}) {
  const isEdit = Boolean(account);
  const a = account || {
    name: "",
    type: "musteri",
    contactName: "",
    phone: "",
    email: "",
    taxOffice: "",
    taxNo: "",
    address: "",
    currency: "TRY",
    riskLimit: 0,
    openingBalance: 0,
    notes: ""
  };

  openModalHtml(`
    <div class="modal-header">
      <h3>${isEdit ? "Cari Kartı Düzenle" : "Yeni Cari Hesap Kartı"}</h3>
      <button type="button" class="btn btn-ghost btn-sm" data-close-modal>✕</button>
    </div>
    <form id="modal-account-form">
      <div class="modal-body">
        <div class="form-grid">
          <div class="form-field full">
            <label>Cari Ünvanı / Firma Adı *</label>
            <input name="name" class="input" required maxlength="150" value="${escapeHtml(a.name)}" placeholder="Örn: Anadolu Yapı ve İnşaat A.Ş." />
          </div>

          <div class="form-field">
            <label>Cari Tipi</label>
            <select name="type" class="select">
              <option value="musteri" ${a.type === "musteri" ? "selected" : ""}>Müşteri</option>
              <option value="tedarikci" ${a.type === "tedarikci" ? "selected" : ""}>Tedarikçi</option>
              <option value="her_ikisi" ${a.type === "her_ikisi" ? "selected" : ""}>Müşteri & Tedarikçi</option>
            </select>
          </div>

          <div class="form-field">
            <label>Varsayılan Para Birimi</label>
            <select name="currency" class="select">
              <option value="TRY" ${a.currency === "TRY" ? "selected" : ""}>₺ TRY (Türk Lirası)</option>
              <option value="USD" ${a.currency === "USD" ? "selected" : ""}>$ USD (ABD Doları)</option>
              <option value="EUR" ${a.currency === "EUR" ? "selected" : ""}>€ EUR (Euro)</option>
            </select>
          </div>

          <div class="form-field">
            <label>Yetkili Kişi</label>
            <input name="contactName" class="input" maxlength="150" value="${escapeHtml(a.contactName)}" placeholder="Ad Soyad" />
          </div>

          <div class="form-field">
            <label>Telefon</label>
            <input name="phone" class="input" maxlength="40" value="${escapeHtml(a.phone)}" placeholder="05XX XXX XX XX" />
          </div>

          <div class="form-field">
            <label>E-posta</label>
            <input name="email" type="email" class="input" maxlength="150" value="${escapeHtml(a.email)}" placeholder="muhasebe@firma.com" />
          </div>

          <div class="form-field">
            <label>Vergi Dairesi</label>
            <input name="taxOffice" class="input" maxlength="100" value="${escapeHtml(a.taxOffice)}" placeholder="Örn: Kadıköy" />
          </div>

          <div class="form-field">
            <label>Vergi No / TCKN</label>
            <input name="taxNo" class="input" maxlength="30" value="${escapeHtml(a.taxNo)}" placeholder="10 veya 11 haneli no" />
          </div>

          <div class="form-field">
            <label>Risk Limiti (${a.currency || "TRY"})</label>
            <input name="riskLimit" type="number" step="0.01" min="0" class="input" value="${Number(a.riskLimit) || 0}" />
          </div>

          <div class="form-field full">
            <label>Açılış / Devir Bakiyesi</label>
            <input name="openingBalance" type="number" step="0.01" class="input" value="${Number(a.openingBalance) || 0}" />
            <span class="form-hint">Pozitif (+) değer cariyi borçlu (alacağımız), negatif (-) değer cariyi alacaklı (borcumuz) başlatır.</span>
          </div>

          <div class="form-field full">
            <label>Adres</label>
            <input name="address" class="input" maxlength="400" value="${escapeHtml(a.address)}" placeholder="Açık fatura adresi" />
          </div>

          <div class="form-field full">
            <label>Notlar</label>
            <textarea name="notes" class="textarea" maxlength="500" placeholder="Vade anlaşması, özel notlar...">${escapeHtml(a.notes)}</textarea>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" data-close-modal>Vazgeç</button>
        <button type="submit" class="btn btn-primary">${isEdit ? "Değişiklikleri Kaydet" : "Cari Kartı Oluştur"}</button>
      </div>
    </form>
  `, "modal-lg");

  document.getElementById("modal-account-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    if (isEdit) data.id = a.id;
    try {
      const id = await store.saveAccount(data);
      closeModal();
      onSaved(id, isEdit ? "Cari kartı güncellendi." : "Yeni cari kartı oluşturuldu.");
    } catch (err) {
      alert(err.message);
    }
  });
}

// 2. İşlem / Fatura / Tahsilat / Ödeme Modalı
export function openTransactionModal(preset = {}, onSaved = () => {}) {
  const isEdit = Boolean(preset.id);
  const { accounts, vaults, settings } = store.state;
  const rates = settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };

  const tx = {
    type: preset.type || "satis_faturasi",
    accountId: preset.accountId || (accounts[0]?.id || ""),
    vaultId: preset.vaultId || (vaults[0]?.id || ""),
    date: preset.date || todayISO(),
    dueDate: preset.dueDate !== undefined ? preset.dueDate : addDaysISO(todayISO(), 30),
    docNo: preset.docNo || "",
    description: preset.description || "",
    netAmount: preset.netAmount ?? "",
    vatRate: preset.vatRate ?? 20,
    amount: preset.amount ?? "",
    currency: preset.currency || "TRY",
    exchangeRate: preset.exchangeRate || rates[preset.currency || "TRY"] || 1,
    status: preset.status || "acik"
  };

  const accOptions = accounts
    .map(
      (a) =>
        `<option value="${a.id}" data-currency="${a.currency}" ${tx.accountId === a.id ? "selected" : ""}>${escapeHtml(a.name)} (${a.currency})</option>`
    )
    .join("");

  const vaultOptions = vaults
    .map(
      (v) =>
        `<option value="${v.id}" data-currency="${v.currency}" ${tx.vaultId === v.id ? "selected" : ""}>${escapeHtml(v.name)} (${v.currency})</option>`
    )
    .join("");

  openModalHtml(`
    <div class="modal-header">
      <h3>${isEdit ? "İşlem Kaydını Düzenle" : "Yeni Cari İşlem / Fatura / Ödeme"}</h3>
      <button type="button" class="btn btn-ghost btn-sm" data-close-modal>✕</button>
    </div>
    <form id="modal-tx-form">
      <div class="modal-body">
        <div class="form-grid">
          <div class="form-field">
            <label>İşlem Türü *</label>
            <select name="type" id="tx-type-select" class="select">
              <option value="satis_faturasi" ${tx.type === "satis_faturasi" ? "selected" : ""}>Satış Faturası (Cari Borçlanır)</option>
              <option value="alis_faturasi" ${tx.type === "alis_faturasi" ? "selected" : ""}>Alış Faturası (Cari Alacaklanır)</option>
              <option value="tahsilat" ${tx.type === "tahsilat" ? "selected" : ""}>Tahsilat (Müşteriden Para Girişi)</option>
              <option value="odeme" ${tx.type === "odeme" ? "selected" : ""}>Ödeme (Tedarikçiye Para Çıkışı)</option>
              <option value="borc_dekontu" ${tx.type === "borc_dekontu" ? "selected" : ""}>Borç Dekontu</option>
              <option value="alacak_dekontu" ${tx.type === "alacak_dekontu" ? "selected" : ""}>Alacak Dekontu</option>
            </select>
          </div>

          <div class="form-field">
            <label>Cari Hesap *</label>
            <select name="accountId" id="tx-account-select" class="select" required>
              ${accOptions || `<option value="">Önce cari hesap ekleyin</option>`}
            </select>
          </div>

          <div class="form-field" id="tx-vault-wrap">
            <label>Kasa / Banka Hesabı *</label>
            <select name="vaultId" id="tx-vault-select" class="select">
              ${vaultOptions || `<option value="">Önce kasa/banka ekleyin</option>`}
            </select>
          </div>

          <div class="form-field">
            <label>Belge / Fatura No</label>
            <input name="docNo" class="input" maxlength="100" value="${escapeHtml(tx.docNo)}" placeholder="Örn: FAT-2026-0125" />
          </div>

          <div class="form-field">
            <label>İşlem Tarihi *</label>
            <input name="date" id="tx-date-input" type="date" class="input" required value="${tx.date}" />
          </div>

          <div class="form-field" id="tx-due-wrap">
            <label>Vade Tarihi</label>
            <input name="dueDate" id="tx-due-input" type="date" class="input" value="${tx.dueDate || ""}" />
          </div>

          <div class="form-field">
            <label>Para Birimi</label>
            <select name="currency" id="tx-currency-select" class="select">
              <option value="TRY" ${tx.currency === "TRY" ? "selected" : ""}>₺ TRY</option>
              <option value="USD" ${tx.currency === "USD" ? "selected" : ""}>$ USD</option>
              <option value="EUR" ${tx.currency === "EUR" ? "selected" : ""}>€ EUR</option>
            </select>
          </div>

          <div class="form-field">
            <label>İşlem Kuru (TRY Karşılığı)</label>
            <input name="exchangeRate" id="tx-rate-input" type="number" step="0.0001" min="0.0001" class="input" required value="${tx.exchangeRate}" />
          </div>

          <div class="form-field" id="tx-net-wrap">
            <label>Matrah (KDV Hariç Tutar)</label>
            <input name="netAmount" id="tx-net-input" type="number" step="0.01" min="0" class="input" value="${tx.netAmount}" placeholder="0.00" />
          </div>

          <div class="form-field" id="tx-vat-wrap">
            <label>KDV Oranı (%)</label>
            <select name="vatRate" id="tx-vat-select" class="select">
              <option value="0" ${Number(tx.vatRate) === 0 ? "selected" : ""}>%0 (KDV'siz / İhracat)</option>
              <option value="1" ${Number(tx.vatRate) === 1 ? "selected" : ""}>%1</option>
              <option value="10" ${Number(tx.vatRate) === 10 ? "selected" : ""}>%10</option>
              <option value="20" ${Number(tx.vatRate) === 20 ? "selected" : ""}>%20</option>
            </select>
          </div>

          <div class="form-field">
            <label>Toplam Tutar (KDV Dahil) *</label>
            <input name="amount" id="tx-amount-input" type="number" step="0.01" min="0.01" class="input" required value="${tx.amount}" placeholder="0.00" />
          </div>

          <div class="form-field" id="tx-status-wrap">
            <label>Ödeme / Tahsilat Durumu</label>
            <select name="status" id="tx-status-select" class="select">
              <option value="acik" ${tx.status === "acik" ? "selected" : ""}>Açık (Vade Takipli)</option>
              <option value="kismi" ${tx.status === "kismi" ? "selected" : ""}>Kısmi Ödendi</option>
              <option value="odendi" ${tx.status === "odendi" ? "selected" : ""}>Kapandı / Ödendi</option>
            </select>
          </div>

          <div class="form-field full">
            <label>Açıklama</label>
            <textarea name="description" class="textarea" maxlength="500" placeholder="İşlem detayı, proje adı, banka referans no...">${escapeHtml(tx.description)}</textarea>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" data-close-modal>Vazgeç</button>
        <button type="submit" class="btn btn-primary">${isEdit ? "Kaydı Güncelle" : "İşlemi Kaydet"}</button>
      </div>
    </form>
  `, "modal-lg");

  const typeSel = document.getElementById("tx-type-select");
  const vaultWrap = document.getElementById("tx-vault-wrap");
  const dueWrap = document.getElementById("tx-due-wrap");
  const netWrap = document.getElementById("tx-net-wrap");
  const vatWrap = document.getElementById("tx-vat-wrap");
  const statusWrap = document.getElementById("tx-status-wrap");
  const currSel = document.getElementById("tx-currency-select");
  const rateInp = document.getElementById("tx-rate-input");
  const netInp = document.getElementById("tx-net-input");
  const vatSel = document.getElementById("tx-vat-select");
  const amtInp = document.getElementById("tx-amount-input");
  const accSel = document.getElementById("tx-account-select");
  const vaultSel = document.getElementById("tx-vault-select");

  function syncVisibility() {
    const t = typeSel.value;
    const isCash = t === "tahsilat" || t === "odeme";
    const isInvoice = t === "satis_faturasi" || t === "alis_faturasi";
    vaultWrap.classList.toggle("hidden", !isCash);
    dueWrap.classList.toggle("hidden", isCash);
    statusWrap.classList.toggle("hidden", isCash);
    netWrap.classList.toggle("hidden", !isInvoice);
    vatWrap.classList.toggle("hidden", !isInvoice);
    if (isCash) {
      vatSel.value = "0";
      document.getElementById("tx-status-select").value = "odendi";
    }
  }

  function recalcFromNet() {
    const net = parseFloat(netInp.value);
    const vat = parseFloat(vatSel.value) || 0;
    if (!isNaN(net) && net >= 0) {
      amtInp.value = (net * (1 + vat / 100)).toFixed(2);
    }
  }

  function recalcFromAmount() {
    const amt = parseFloat(amtInp.value);
    const vat = parseFloat(vatSel.value) || 0;
    if (!isNaN(amt) && amt >= 0) {
      netInp.value = (amt / (1 + vat / 100)).toFixed(2);
    }
  }

  typeSel.addEventListener("change", syncVisibility);
  netInp.addEventListener("input", recalcFromNet);
  vatSel.addEventListener("change", recalcFromNet);
  amtInp.addEventListener("input", recalcFromAmount);

  currSel.addEventListener("change", () => {
    const c = currSel.value;
    rateInp.value = rates[c] || 1;
  });

  if (!isEdit) {
    accSel.addEventListener("change", () => {
      const opt = accSel.selectedOptions[0];
      if (opt && opt.dataset.currency) {
        currSel.value = opt.dataset.currency;
        rateInp.value = rates[opt.dataset.currency] || 1;
      }
    });
  }

  syncVisibility();

  document.getElementById("modal-tx-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    const isCash = data.type === "tahsilat" || data.type === "odeme";
    if (!data.accountId) {
      alert("Lütfen bir cari hesap seçin.");
      return;
    }
    if (isCash) {
      if (!data.vaultId) {
        alert("Tahsilat/Ödeme için Kasa veya Banka hesabı seçmelisiniz.");
        return;
      }
      const chosenVault = vaults.find((v) => v.id === data.vaultId);
      if (chosenVault && chosenVault.currency !== data.currency) {
        const ok = confirm(
          `Seçilen kasa/banka (${chosenVault.currency}) ile işlem para birimi (${data.currency}) farklı. Kasa para birimi (${chosenVault.currency}) olarak kaydedilsin mi?`
        );
        if (ok) {
          data.currency = chosenVault.currency;
          data.exchangeRate = rates[chosenVault.currency] || 1;
        }
      }
      data.dueDate = "";
      data.status = "odendi";
      data.vatRate = 0;
      data.netAmount = data.amount;
    } else {
      data.vaultId = "";
    }
    if (isEdit) data.id = preset.id;

    try {
      await store.saveTransaction(data);
      closeModal();
      onSaved(isEdit ? "İşlem güncellendi." : "İşlem başarıyla kaydedildi.");
    } catch (err) {
      alert(err.message);
    }
  });
}

// 3. Hızlı Vade Kapama (Tahsil Et / Öde) Modalı
export function openSettleDueModal(invoiceTx, accountName, onSaved = () => {}) {
  const isReceivable =
    invoiceTx.type === "satis_faturasi" || invoiceTx.type === "borc_dekontu";
  const matchingVaults = store.state.vaults.filter((v) => v.currency === invoiceTx.currency);
  const allVaults = matchingVaults.length > 0 ? matchingVaults : store.state.vaults;

  const vaultOpts = allVaults
    .map(
      (v) =>
        `<option value="${v.id}">${escapeHtml(v.name)} (${v.currency})</option>`
    )
    .join("");

  openModalHtml(`
    <div class="modal-header">
      <h3>${isReceivable ? "Vadesi Gelen Alacağı Tahsil Et" : "Vadesi Gelen Borcu Öde"}</h3>
      <button type="button" class="btn btn-ghost btn-sm" data-close-modal>✕</button>
    </div>
    <form id="modal-settle-form">
      <div class="modal-body">
        <div class="demo-hint" style="margin-top:0;margin-bottom:16px;">
          <strong>${escapeHtml(accountName)}</strong> — Belge: <strong>${escapeHtml(invoiceTx.docNo || "Belgesiz")}</strong><br/>
          Fatura Tutarı: <strong>${formatMoney(invoiceTx.amount, invoiceTx.currency)}</strong>
        </div>
        <div class="form-grid">
          <div class="form-field full">
            <label>${isReceivable ? "Paranın Gireceği Kasa / Banka *" : "Ödemenin Yapılacağı Kasa / Banka *"}</label>
            <select name="vaultId" class="select" required>
              ${vaultOpts || `<option value="">Kasa/Banka bulunamadı</option>`}
            </select>
          </div>
          <div class="form-field">
            <label>İşlem Tarihi</label>
            <input name="date" type="date" class="input" required value="${todayISO()}" />
          </div>
          <div class="form-field">
            <label>Ödenen / Tahsil Edilen Tutar (${invoiceTx.currency})</label>
            <input name="amount" type="number" step="0.01" min="0.01" class="input" required value="${Number(invoiceTx.amount).toFixed(2)}" />
          </div>
          <div class="form-field">
            <label>Makbuz / Dekont No</label>
            <input name="docNo" class="input" placeholder="Örn: TAH-2026-099" />
          </div>
          <div class="form-field">
            <label>Açıklama</label>
            <input name="description" class="input" value="${escapeHtml((invoiceTx.docNo || "Fatura") + (isReceivable ? " tahsilatı" : " ödemesi"))}" />
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" data-close-modal>Vazgeç</button>
        <button type="submit" class="btn ${isReceivable ? "btn-emerald" : "btn-primary"}">
          ${isReceivable ? "Tahsilatı Onayla & Faturayı Kapat" : "Ödemeyi Onayla & Faturayı Kapat"}
        </button>
      </div>
    </form>
  `);

  document.getElementById("modal-settle-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    try {
      await store.settleDueTransaction(invoiceTx, data);
      closeModal();
      onSaved(isReceivable ? "Tahsilat kaydedildi ve vade kapatıldı." : "Ödeme kaydedildi ve vade kapatıldı.");
    } catch (err) {
      alert(err.message);
    }
  });
}

// 4. Kasa / Banka Ekle / Düzenle Modalı
export function openVaultModal(vault = null, onSaved = () => {}) {
  const isEdit = Boolean(vault);
  const v = vault || {
    name: "",
    kind: "banka",
    currency: "TRY",
    iban: "",
    openingBalance: 0,
    notes: ""
  };

  openModalHtml(`
    <div class="modal-header">
      <h3>${isEdit ? "Kasa / Banka Düzenle" : "Yeni Kasa veya Banka Hesabı"}</h3>
      <button type="button" class="btn btn-ghost btn-sm" data-close-modal>✕</button>
    </div>
    <form id="modal-vault-form">
      <div class="modal-body">
        <div class="form-grid">
          <div class="form-field full">
            <label>Hesap Adı *</label>
            <input name="name" class="input" required maxlength="100" value="${escapeHtml(v.name)}" placeholder="Örn: Garanti BBVA Ticari (TL)" />
          </div>
          <div class="form-field">
            <label>Hesap Türü</label>
            <select name="kind" class="select">
              <option value="kasa" ${v.kind === "kasa" ? "selected" : ""}>Nakit Kasa</option>
              <option value="banka" ${v.kind === "banka" ? "selected" : ""}>Banka Hesabı</option>
            </select>
          </div>
          <div class="form-field">
            <label>Para Birimi</label>
            <select name="currency" class="select">
              <option value="TRY" ${v.currency === "TRY" ? "selected" : ""}>₺ TRY</option>
              <option value="USD" ${v.currency === "USD" ? "selected" : ""}>$ USD</option>
              <option value="EUR" ${v.currency === "EUR" ? "selected" : ""}>€ EUR</option>
            </select>
          </div>
          <div class="form-field full">
            <label>IBAN / Hesap No (Banka ise)</label>
            <input name="iban" class="input" maxlength="50" value="${escapeHtml(v.iban)}" placeholder="TR00 0000 0000 0000 0000 0000 00" />
          </div>
          <div class="form-field full">
            <label>Açılış Bakiyesi</label>
            <input name="openingBalance" type="number" step="0.01" class="input" value="${Number(v.openingBalance) || 0}" />
          </div>
          <div class="form-field full">
            <label>Notlar</label>
            <textarea name="notes" class="textarea" maxlength="500">${escapeHtml(v.notes)}</textarea>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" data-close-modal>Vazgeç</button>
        <button type="submit" class="btn btn-primary">${isEdit ? "Güncelle" : "Hesabı Oluştur"}</button>
      </div>
    </form>
  `);

  document.getElementById("modal-vault-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    if (isEdit) data.id = v.id;
    try {
      await store.saveVault(data);
      closeModal();
      onSaved(isEdit ? "Kasa/Banka güncellendi." : "Yeni kasa/banka eklendi.");
    } catch (err) {
      alert(err.message);
    }
  });
}

// 5. Hesaplar Arası Virman / Döviz Transferi Modalı
export function openVirmanModal(onSaved = () => {}) {
  const { vaults, settings } = store.state;
  const rates = settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };

  if (vaults.length < 2) {
    alert("Virman yapabilmek için en az 2 kasa/banka hesabınız olmalıdır.");
    return;
  }

  const opts = (selectedIdx) =>
    vaults
      .map(
        (v, idx) =>
          `<option value="${v.id}" data-currency="${v.currency}" ${idx === selectedIdx ? "selected" : ""}>${escapeHtml(v.name)} (${v.currency})</option>`
      )
      .join("");

  openModalHtml(`
    <div class="modal-header">
      <h3>Kasa / Banka Arası Virman (Döviz Çevrim Destekli)</h3>
      <button type="button" class="btn btn-ghost btn-sm" data-close-modal>✕</button>
    </div>
    <form id="modal-virman-form">
      <div class="modal-body">
        <div class="form-grid">
          <div class="form-field">
            <label>Çıkış Hesabı (Gönderen) *</label>
            <select name="vaultId" id="vrm-src" class="select">${opts(0)}</select>
          </div>
          <div class="form-field">
            <label>Giriş Hesabı (Alıcı) *</label>
            <select name="targetVaultId" id="vrm-dst" class="select">${opts(1)}</select>
          </div>
          <div class="form-field">
            <label>Çıkan Tutar (<span id="vrm-src-cur">${vaults[0].currency}</span>) *</label>
            <input name="amount" id="vrm-amt" type="number" step="0.01" min="0.01" class="input" required placeholder="0.00" />
          </div>
          <div class="form-field">
            <label>Giren Tutar (<span id="vrm-dst-cur">${vaults[1].currency}</span>) *</label>
            <input name="targetAmount" id="vrm-target-amt" type="number" step="0.01" min="0.01" class="input" required placeholder="0.00" />
            <span class="form-hint">Farklı para birimleri arasında güncel kurla otomatik hesaplanır; dilerseniz banka kuruna göre düzenleyebilirsiniz.</span>
          </div>
          <div class="form-field">
            <label>İşlem Tarihi</label>
            <input name="date" type="date" class="input" required value="${todayISO()}" />
          </div>
          <div class="form-field">
            <label>Belge No</label>
            <input name="docNo" class="input" placeholder="VRM-2026-01" />
          </div>
          <div class="form-field full">
            <label>Açıklama</label>
            <input name="description" class="input" placeholder="Örn: Bankadan kasaya nakit çekimi / Döviz bozdurma" />
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn" data-close-modal>Vazgeç</button>
        <button type="submit" class="btn btn-primary">Virmanı Gerçekleştir</button>
      </div>
    </form>
  `);

  const srcSel = document.getElementById("vrm-src");
  const dstSel = document.getElementById("vrm-dst");
  const amtInp = document.getElementById("vrm-amt");
  const dstAmtInp = document.getElementById("vrm-target-amt");
  const srcCurEl = document.getElementById("vrm-src-cur");
  const dstCurEl = document.getElementById("vrm-dst-cur");

  function updateConversion() {
    const srcCur = srcSel.selectedOptions[0]?.dataset.currency || "TRY";
    const dstCur = dstSel.selectedOptions[0]?.dataset.currency || "TRY";
    srcCurEl.textContent = srcCur;
    dstCurEl.textContent = dstCur;
    const val = parseFloat(amtInp.value);
    if (!isNaN(val) && val > 0) {
      dstAmtInp.value = convertAmount(val, srcCur, dstCur, rates).toFixed(2);
    }
  }

  srcSel.addEventListener("change", updateConversion);
  dstSel.addEventListener("change", updateConversion);
  amtInp.addEventListener("input", updateConversion);

  document.getElementById("modal-virman-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    if (data.vaultId === data.targetVaultId) {
      alert("Çıkış ve giriş hesabı aynı olamaz.");
      return;
    }
    const srcVault = vaults.find((v) => v.id === data.vaultId);
    const dstVault = vaults.find((v) => v.id === data.targetVaultId);
    try {
      await store.saveTransaction({
        type: "virman",
        accountId: "",
        vaultId: data.vaultId,
        targetVaultId: data.targetVaultId,
        amount: Number(data.amount),
        targetAmount: Number(data.targetAmount),
        currency: srcVault?.currency || "TRY",
        targetCurrency: dstVault?.currency || "TRY",
        exchangeRate: rates[srcVault?.currency || "TRY"] || 1,
        date: data.date,
        dueDate: "",
        docNo: data.docNo || `VRM-${Date.now().toString().slice(-4)}`,
        description:
          data.description || `${srcVault?.name} → ${dstVault?.name} virmanı`,
        vatRate: 0,
        netAmount: Number(data.amount),
        status: "odendi"
      });
      closeModal();
      onSaved("Virman başarıyla kaydedildi.");
    } catch (err) {
      alert(err.message);
    }
  });
}

// 6. Firebase Bağlantı Yapılandırma Modalı
export function openFirebaseConfigModal(onUpdated = () => {}) {
  const current = getActiveFirebaseConfig() || {
    apiKey: "",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: ""
  };

  openModalHtml(`
    <div class="modal-header">
      <h3>Firebase Bulut Bağlantı Ayarları</h3>
      <button type="button" class="btn btn-ghost btn-sm" data-close-modal>✕</button>
    </div>
    <form id="modal-fb-config-form">
      <div class="modal-body">
        <div class="demo-hint" style="margin-top:0;margin-bottom:14px;">
          <strong>Firebase Console &gt; Project Settings &gt; Web App</strong> bölümünden aldığınız
          <code>firebaseConfig</code> nesnesini aşağıya doğrudan yapıştırabilir veya alanları tek tek doldurabilirsiniz.
        </div>

        <div class="form-field" style="margin-bottom:14px;">
          <label>Hızlı JSON / Config Yapıştır (Opsiyonel)</label>
          <textarea id="fb-raw-paste" class="textarea" placeholder='const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "..." };'></textarea>
          <button type="button" class="btn btn-sm" id="btn-parse-fb-paste" style="align-self:flex-start;margin-top:4px;">
            Yapıştırılan Config'i Alanlara Doldur
          </button>
        </div>

        <div class="form-grid">
          <div class="form-field">
            <label>apiKey *</label>
            <input name="apiKey" class="input" required value="${escapeHtml(current.apiKey)}" />
          </div>
          <div class="form-field">
            <label>authDomain *</label>
            <input name="authDomain" class="input" required value="${escapeHtml(current.authDomain)}" placeholder="proje-id.firebaseapp.com" />
          </div>
          <div class="form-field">
            <label>projectId *</label>
            <input name="projectId" class="input" required value="${escapeHtml(current.projectId)}" />
          </div>
          <div class="form-field">
            <label>storageBucket</label>
            <input name="storageBucket" class="input" value="${escapeHtml(current.storageBucket)}" />
          </div>
          <div class="form-field">
            <label>messagingSenderId</label>
            <input name="messagingSenderId" class="input" value="${escapeHtml(current.messagingSenderId)}" />
          </div>
          <div class="form-field">
            <label>appId</label>
            <input name="appId" class="input" value="${escapeHtml(current.appId)}" />
          </div>
        </div>
      </div>
      <div class="modal-footer" style="justify-content:space-between;">
        <button type="button" class="btn btn-ghost text-rose" id="btn-clear-fb-cfg">Bağlantıyı Temizle</button>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" data-close-modal>Vazgeç</button>
          <button type="submit" class="btn btn-primary">Kaydet ve Bağlan</button>
        </div>
      </div>
    </form>
  `);

  document.getElementById("btn-parse-fb-paste").addEventListener("click", () => {
    const raw = document.getElementById("fb-raw-paste").value;
    const keys = ["apiKey", "authDomain", "projectId", "storageBucket", "messagingSenderId", "appId"];
    const form = document.getElementById("modal-fb-config-form");
    let matched = 0;
    for (const k of keys) {
      const re = new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`);
      const m = raw.match(re);
      if (m && form.elements[k]) {
        form.elements[k].value = m[1];
        matched++;
      }
    }
    if (matched === 0) {
      alert("Config alanları ayrıştırılamadı. Lütfen tek tek doldurun.");
    }
  });

  document.getElementById("btn-clear-fb-cfg").addEventListener("click", () => {
    if (confirm("Kayıtlı Firebase bağlantı ayarları silinsin mi?")) {
      clearFirebaseConfig();
      closeModal();
      onUpdated("Firebase bağlantısı kaldırıldı.");
    }
  });

  document.getElementById("modal-fb-config-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      saveFirebaseConfig(Object.fromEntries(fd.entries()));
      closeModal();
      onUpdated("Firebase ayarları kaydedildi! Şimdi bulut hesabınızla giriş yapabilirsiniz.");
    } catch (err) {
      alert(err.message);
    }
  });
}
