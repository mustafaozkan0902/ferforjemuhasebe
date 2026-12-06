// Birleşik Veri Katmanı: Bulut Modu (Firebase Auth + Firestore) & Yerel Demo Modu

import {
  initFirebaseServices,
  isFirebaseConfigured,
  getActiveFirebaseConfig
} from "./firebase-config.js";
import { createSeedData } from "./seed-data.js";
import { generateId } from "./utils.js";

const LOCAL_DATA_KEY = "cari_pro_local_data_v1";
const LOCAL_AUTH_KEY = "cari_pro_local_auth_v1";
const LOCAL_SESSION_KEY = "cari_pro_local_session_v1";

function serializeSettings(s) {
  return {
    companyName: String(s.companyName || "CariPro Finans").slice(0, 150),
    taxOffice: String(s.taxOffice || "").slice(0, 100),
    taxNo: String(s.taxNo || "").slice(0, 30),
    phone: String(s.phone || "").slice(0, 40),
    address: String(s.address || "").slice(0, 400),
    bossEmails: String(s.bossEmails || "").trim().slice(0, 300),
    baseCurrency: ["TRY", "USD", "EUR"].includes(s.baseCurrency) ? s.baseCurrency : "TRY",
    rates: {
      TRY: 1,
      USD: Math.max(0.0001, Number(s.rates?.USD) || 36.45),
      EUR: Math.max(0.0001, Number(s.rates?.EUR) || 39.20)
    },
    updatedAt: new Date().toISOString()
  };
}

function serializePaymentPlan(p, existingCreatedAt) {
  const now = new Date().toISOString();
  const dueDate = String(p.dueDate || "").slice(0, 20);
  const month = String(p.month || dueDate.slice(0, 7) || now.slice(0, 7)).slice(0, 10);
  return {
    month,
    dueDate: dueDate || `${month}-01`,
    direction: p.direction === "tahsilat" ? "tahsilat" : "odeme",
    partyName: String(p.partyName || "").trim().slice(0, 150),
    accountId: String(p.accountId || "").slice(0, 100),
    description: String(p.description || "").trim().slice(0, 500),
    amount: Math.max(0.01, Number(p.amount) || 0),
    currency: ["TRY", "USD", "EUR"].includes(p.currency) ? p.currency : "TRY",
    patronConfirmed: Boolean(p.patronConfirmed),
    patronConfirmedAt: String(p.patronConfirmedAt || "").slice(0, 40),
    paid: Boolean(p.paid),
    paidAt: String(p.paidAt || "").slice(0, 40),
    linkedTxId: String(p.linkedTxId || "").slice(0, 100),
    note: String(p.note || "").trim().slice(0, 500),
    createdAt: existingCreatedAt || p.createdAt || now,
    updatedAt: now
  };
}

function serializeAccount(a, existingCreatedAt) {
  const now = new Date().toISOString();
  return {
    name: String(a.name || "").trim().slice(0, 150),
    type: ["musteri", "tedarikci", "her_ikisi"].includes(a.type) ? a.type : "musteri",
    contactName: String(a.contactName || "").trim().slice(0, 150),
    phone: String(a.phone || "").trim().slice(0, 40),
    email: String(a.email || "").trim().slice(0, 150),
    taxOffice: String(a.taxOffice || "").trim().slice(0, 100),
    taxNo: String(a.taxNo || "").trim().slice(0, 30),
    address: String(a.address || "").trim().slice(0, 400),
    currency: ["TRY", "USD", "EUR"].includes(a.currency) ? a.currency : "TRY",
    riskLimit: Math.max(0, Number(a.riskLimit) || 0),
    openingBalance: Number(a.openingBalance) || 0,
    notes: String(a.notes || "").trim().slice(0, 500),
    createdAt: existingCreatedAt || a.createdAt || now,
    updatedAt: now
  };
}

function serializeVault(v, existingCreatedAt) {
  const now = new Date().toISOString();
  return {
    name: String(v.name || "").trim().slice(0, 100),
    kind: ["kasa", "banka"].includes(v.kind) ? v.kind : "kasa",
    currency: ["TRY", "USD", "EUR"].includes(v.currency) ? v.currency : "TRY",
    iban: String(v.iban || "").trim().slice(0, 50),
    openingBalance: Number(v.openingBalance) || 0,
    notes: String(v.notes || "").trim().slice(0, 500),
    createdAt: existingCreatedAt || v.createdAt || now,
    updatedAt: now
  };
}

function serializeTransaction(t, existingCreatedAt) {
  const now = new Date().toISOString();
  const validTypes = [
    "satis_faturasi",
    "alis_faturasi",
    "tahsilat",
    "odeme",
    "borc_dekontu",
    "alacak_dekontu",
    "virman"
  ];
  const validStatuses = ["acik", "odendi", "kismi"];
  const amount = Math.max(0.01, Number(t.amount) || 0);
  const vatRate = Math.min(100, Math.max(0, Number(t.vatRate) || 0));
  const netAmount =
    t.netAmount !== undefined && t.netAmount !== ""
      ? Math.max(0, Number(t.netAmount) || 0)
      : Number((amount / (1 + vatRate / 100)).toFixed(2));

  return {
    type: validTypes.includes(t.type) ? t.type : "satis_faturasi",
    accountId: String(t.accountId || "").slice(0, 100),
    vaultId: String(t.vaultId || "").slice(0, 100),
    targetVaultId: String(t.targetVaultId || "").slice(0, 100),
    targetAmount: Math.max(0, Number(t.targetAmount) || 0),
    targetCurrency: ["", "TRY", "USD", "EUR"].includes(t.targetCurrency) ? t.targetCurrency : "",
    date: String(t.date || "").slice(0, 20),
    dueDate: String(t.dueDate || "").slice(0, 20),
    docNo: String(t.docNo || "").trim().slice(0, 100),
    description: String(t.description || "").trim().slice(0, 500),
    amount,
    vatRate,
    netAmount,
    currency: ["TRY", "USD", "EUR"].includes(t.currency) ? t.currency : "TRY",
    exchangeRate: Math.max(0.0001, Number(t.exchangeRate) || 1),
    status: validStatuses.includes(t.status) ? t.status : "acik",
    linkedTxId: String(t.linkedTxId || "").slice(0, 100),
    createdAt: existingCreatedAt || t.createdAt || now,
    updatedAt: now
  };
}

class CariStore {
  constructor() {
    this.mode = "local"; // 'cloud' | 'local'
    this.user = null;
    this.services = null;
    this.unsubscribers = [];
    this.listeners = new Set();

    const defaultSeed = createSeedData();
    this.state = {
      settings: defaultSeed.settings,
      accounts: [],
      vaults: [],
      transactions: [],
      paymentPlans: [],
      loading: false,
      syncStatus: "Hazır"
    };
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) {
      try {
        fn(this.state, this.mode, this.user);
      } catch (err) {
        console.error("Store listener hatası:", err);
      }
    }
  }

  // --- Yerel Yönetici Şifre Yönetimi ---
  getLocalPassword() {
    try {
      const raw = localStorage.getItem(LOCAL_AUTH_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.password) return parsed.password;
      }
    } catch (_) {}
    return "admin123";
  }

  setLocalPassword(newPass) {
    const clean = String(newPass || "").trim();
    if (clean.length < 4) {
      throw new Error("Yönetici şifresi en az 4 karakter olmalıdır.");
    }
    localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify({ password: clean }));
  }

  hasLocalSession() {
    return sessionStorage.getItem(LOCAL_SESSION_KEY) === "1";
  }

  // --- Yerel Veri Yükleme / Kaydetme ---
  loadLocalData() {
    try {
      const raw = localStorage.getItem(LOCAL_DATA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.accounts) && Array.isArray(parsed.vaults)) {
          this.state.settings = parsed.settings || createSeedData().settings;
          this.state.accounts = parsed.accounts;
          this.state.vaults = parsed.vaults;
          this.state.transactions = Array.isArray(parsed.transactions) ? parsed.transactions : [];
          this.state.paymentPlans = Array.isArray(parsed.paymentPlans)
            ? parsed.paymentPlans
            : createSeedData().paymentPlans;
          this.state.syncStatus = "Yerel Demo Modu";
          this.emit();
          return;
        }
      }
    } catch (err) {
      console.warn("Yerel veri okuma hatası:", err);
    }

    const seed = createSeedData();
    this.state.settings = seed.settings;
    this.state.accounts = seed.accounts;
    this.state.vaults = seed.vaults;
    this.state.transactions = seed.transactions;
    this.state.paymentPlans = seed.paymentPlans;
    this.state.syncStatus = "Yerel Demo Modu";
    this.persistLocalData();
    this.emit();
  }

  persistLocalData() {
    if (this.mode !== "local") return;
    localStorage.setItem(
      LOCAL_DATA_KEY,
      JSON.stringify({
        settings: this.state.settings,
        accounts: this.state.accounts,
        vaults: this.state.vaults,
        transactions: this.state.transactions,
        paymentPlans: this.state.paymentPlans
      })
    );
  }

  resetDemoData() {
    const seed = createSeedData();
    this.state.settings = seed.settings;
    this.state.accounts = seed.accounts;
    this.state.vaults = seed.vaults;
    this.state.transactions = seed.transactions;
    this.state.paymentPlans = seed.paymentPlans;
    this.persistLocalData();
    this.emit();
  }

  // --- Oturum & Mod Başlatma ---
  async initAuthObserver(onAuthReady) {
    this.clearSubscriptions();

    if (isFirebaseConfigured()) {
      try {
        this.services = await initFirebaseServices();
        const { auth, authMod } = this.services;
        const unsubAuth = authMod.onAuthStateChanged(auth, async (fbUser) => {
          if (fbUser) {
            this.mode = "cloud";
            this.user = {
              uid: fbUser.uid,
              email: fbUser.email || "Yönetici",
              mode: "cloud"
            };
            await this.startCloudSync(fbUser.uid);
            onAuthReady(this.user);
          } else if (this.hasLocalSession()) {
            this.mode = "local";
            this.user = { uid: "local_admin", email: "Yerel Yönetici (Demo)", mode: "local" };
            this.loadLocalData();
            onAuthReady(this.user);
          } else {
            this.user = null;
            this.clearDataSubscriptions();
            onAuthReady(null);
          }
        });
        this.unsubscribers.push(unsubAuth);
        return;
      } catch (err) {
        console.error("Firebase başlatılamadı:", err);
      }
    }

    // Firebase yapılandırılmamışsa yerel oturumu kontrol et
    if (this.hasLocalSession()) {
      this.mode = "local";
      this.user = { uid: "local_admin", email: "Yerel Yönetici (Demo)", mode: "local" };
      this.loadLocalData();
      onAuthReady(this.user);
    } else {
      this.user = null;
      onAuthReady(null);
    }
  }

  async loginLocal(password) {
    const expected = this.getLocalPassword();
    if (String(password || "") !== expected) {
      throw new Error("Yönetici şifresi hatalı. (Varsayılan demo şifresi: admin123)");
    }
    this.clearDataSubscriptions();
    this.mode = "local";
    this.user = { uid: "local_admin", email: "Yerel Yönetici (Demo)", mode: "local" };
    sessionStorage.setItem(LOCAL_SESSION_KEY, "1");
    this.loadLocalData();
    return this.user;
  }

  async loginCloud(email, password) {
    if (!isFirebaseConfigured()) {
      throw new Error("Önce Firebase bağlantı bilgilerini girmeniz gerekiyor.");
    }
    this.services = await initFirebaseServices();
    const { auth, authMod } = this.services;
    const cred = await authMod.signInWithEmailAndPassword(auth, email.trim(), password);
    sessionStorage.removeItem(LOCAL_SESSION_KEY);
    return cred.user;
  }

  async registerCloudAdmin(email, password) {
    if (!isFirebaseConfigured()) {
      throw new Error("Önce Firebase bağlantı bilgilerini girmeniz gerekiyor.");
    }
    this.services = await initFirebaseServices();
    const { auth, authMod } = this.services;
    const cred = await authMod.createUserWithEmailAndPassword(auth, email.trim(), password);
    sessionStorage.removeItem(LOCAL_SESSION_KEY);
    return cred.user;
  }

  async resetCloudPassword(email) {
    if (!isFirebaseConfigured()) {
      throw new Error("Firebase bağlantısı tanımlı değil.");
    }
    this.services = await initFirebaseServices();
    const { auth, authMod } = this.services;
    await authMod.sendPasswordResetEmail(auth, email.trim());
  }

  async logout() {
    sessionStorage.removeItem(LOCAL_SESSION_KEY);
    this.clearDataSubscriptions();
    if (this.mode === "cloud" && this.services) {
      await this.services.authMod.signOut(this.services.auth);
    }
    this.user = null;
    this.emit();
  }

  clearDataSubscriptions() {
    if (this.dataUnsubs) {
      this.dataUnsubs.forEach((u) => {
        try {
          u();
        } catch (_) {}
      });
    }
    this.dataUnsubs = [];
  }

  clearSubscriptions() {
    this.clearDataSubscriptions();
    this.unsubscribers.forEach((u) => {
      try {
        u();
      } catch (_) {}
    });
    this.unsubscribers = [];
  }

  // --- Cloud Firestore Canlı Senkronizasyon (onSnapshot) ---
  async startCloudSync(uid) {
    this.clearDataSubscriptions();
    const { db, fsMod } = this.services;
    const { doc, collection, onSnapshot, getDoc, setDoc } = fsMod;

    this.state.loading = true;
    this.state.syncStatus = "Buluta bağlanıyor...";
    this.emit();

    const userDocRef = doc(db, "users", uid);
    try {
      const snap = await getDoc(userDocRef);
      if (!snap.exists()) {
        // İlk kez giriş yapan bulut kullanıcısı için varsayılan ayarları ve temel kasayı oluştur
        const defaultSeed = createSeedData();
        await setDoc(userDocRef, serializeSettings(defaultSeed.settings));
        await setDoc(
          doc(db, "users", uid, "vaults", "vault_kasa_try"),
          serializeVault({
            name: "Merkez Nakit Kasa (TL)",
            kind: "kasa",
            currency: "TRY",
            iban: "",
            openingBalance: 0,
            notes: "Varsayılan TL kasası"
          })
        );
      }
    } catch (err) {
      console.error("Başlangıç bulut dokümanı oluşturulamadı:", err);
    }

    const unsubSettings = onSnapshot(
      userDocRef,
      (snap) => {
        if (snap.exists()) {
          this.state.settings = { ...this.state.settings, ...snap.data() };
        }
        this.state.loading = false;
        this.state.syncStatus = "Firebase Canlı Senkron";
        this.emit();
      },
      (err) => {
        console.error("Settings snapshot hatası:", err);
        this.state.syncStatus = "Bağlantı Hatası";
        this.emit();
      }
    );

    const unsubAccounts = onSnapshot(
      collection(db, "users", uid, "accounts"),
      (snap) => {
        this.state.accounts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        this.emit();
      },
      (err) => console.error("Accounts snapshot hatası:", err)
    );

    const unsubVaults = onSnapshot(
      collection(db, "users", uid, "vaults"),
      (snap) => {
        this.state.vaults = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        this.emit();
      },
      (err) => console.error("Vaults snapshot hatası:", err)
    );

    const unsubTx = onSnapshot(
      collection(db, "users", uid, "transactions"),
      (snap) => {
        this.state.transactions = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        this.emit();
      },
      (err) => console.error("Transactions snapshot hatası:", err)
    );

    const unsubPlans = onSnapshot(
      collection(db, "users", uid, "paymentPlans"),
      (snap) => {
        this.state.paymentPlans = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        this.emit();
      },
      (err) => console.error("PaymentPlans snapshot hatası:", err)
    );

    this.dataUnsubs = [unsubSettings, unsubAccounts, unsubVaults, unsubTx, unsubPlans];
  }

  // --- CRUD: Ayarlar ---
  async saveSettings(newSettings) {
    const clean = serializeSettings({ ...this.state.settings, ...newSettings });
    if (this.mode === "cloud" && this.user && this.services) {
      const { db, fsMod } = this.services;
      await fsMod.setDoc(fsMod.doc(db, "users", this.user.uid), clean);
    } else {
      this.state.settings = clean;
      this.persistLocalData();
      this.emit();
    }
  }

  // --- CRUD: Cari Hesaplar ---
  async saveAccount(accountData) {
    const existing = accountData.id
      ? this.state.accounts.find((a) => a.id === accountData.id)
      : null;
    const id = existing ? existing.id : generateId("acc");
    const payload = serializeAccount(accountData, existing?.createdAt);
    if (!payload.name) throw new Error("Cari ünvanı boş bırakılamaz.");

    if (this.mode === "cloud" && this.user && this.services) {
      const { db, fsMod } = this.services;
      await fsMod.setDoc(fsMod.doc(db, "users", this.user.uid, "accounts", id), payload);
    } else {
      const record = { id, ...payload };
      if (existing) {
        this.state.accounts = this.state.accounts.map((a) => (a.id === id ? record : a));
      } else {
        this.state.accounts = [...this.state.accounts, record];
      }
      this.persistLocalData();
      this.emit();
    }
    return id;
  }

  async deleteAccount(accountId) {
    const linked = this.state.transactions.filter((t) => t.accountId === accountId);
    if (linked.length > 0) {
      throw new Error(
        `Bu cariye bağlı ${linked.length} adet hareket bulunuyor. Önce hareketleri silmeniz gerekir.`
      );
    }
    if (this.mode === "cloud" && this.user && this.services) {
      const { db, fsMod } = this.services;
      await fsMod.deleteDoc(fsMod.doc(db, "users", this.user.uid, "accounts", accountId));
    } else {
      this.state.accounts = this.state.accounts.filter((a) => a.id !== accountId);
      this.persistLocalData();
      this.emit();
    }
  }

  // --- CRUD: Kasa & Banka ---
  async saveVault(vaultData) {
    const existing = vaultData.id
      ? this.state.vaults.find((v) => v.id === vaultData.id)
      : null;
    const id = existing ? existing.id : generateId("vault");
    const payload = serializeVault(vaultData, existing?.createdAt);
    if (!payload.name) throw new Error("Hesap adı boş bırakılamaz.");

    if (this.mode === "cloud" && this.user && this.services) {
      const { db, fsMod } = this.services;
      await fsMod.setDoc(fsMod.doc(db, "users", this.user.uid, "vaults", id), payload);
    } else {
      const record = { id, ...payload };
      if (existing) {
        this.state.vaults = this.state.vaults.map((v) => (v.id === id ? record : v));
      } else {
        this.state.vaults = [...this.state.vaults, record];
      }
      this.persistLocalData();
      this.emit();
    }
    return id;
  }

  async deleteVault(vaultId) {
    const linked = this.state.transactions.filter(
      (t) => t.vaultId === vaultId || t.targetVaultId === vaultId
    );
    if (linked.length > 0) {
      throw new Error(
        `Bu kasa/banka hesabına bağlı ${linked.length} adet hareket var. Önce ilgili hareketleri güncelleyin.`
      );
    }
    if (this.mode === "cloud" && this.user && this.services) {
      const { db, fsMod } = this.services;
      await fsMod.deleteDoc(fsMod.doc(db, "users", this.user.uid, "vaults", vaultId));
    } else {
      this.state.vaults = this.state.vaults.filter((v) => v.id !== vaultId);
      this.persistLocalData();
      this.emit();
    }
  }

  // --- CRUD: İşlemler / Hareketler ---
  async saveTransaction(txData) {
    const existing = txData.id
      ? this.state.transactions.find((t) => t.id === txData.id)
      : null;
    const id = existing ? existing.id : generateId("tx");
    const payload = serializeTransaction(txData, existing?.createdAt);

    if (this.mode === "cloud" && this.user && this.services) {
      const { db, fsMod } = this.services;
      await fsMod.setDoc(fsMod.doc(db, "users", this.user.uid, "transactions", id), payload);
    } else {
      const record = { id, ...payload };
      if (existing) {
        this.state.transactions = this.state.transactions.map((t) => (t.id === id ? record : t));
      } else {
        this.state.transactions = [record, ...this.state.transactions];
      }
      this.persistLocalData();
      this.emit();
    }
    return id;
  }

  async deleteTransaction(txId) {
    if (this.mode === "cloud" && this.user && this.services) {
      const { db, fsMod } = this.services;
      await fsMod.deleteDoc(fsMod.doc(db, "users", this.user.uid, "transactions", txId));
    } else {
      this.state.transactions = this.state.transactions.filter((t) => t.id !== txId);
      this.persistLocalData();
      this.emit();
    }
  }

  // Hızlı Vade Kapama: Faturayı 'odendi' yapar ve karşılık gelen tahsilat/ödeme kaydını oluşturur
  async settleDueTransaction(invoiceTx, { vaultId, date, docNo, description, amount }) {
    const isReceivable =
      invoiceTx.type === "satis_faturasi" || invoiceTx.type === "borc_dekontu";
    const payType = isReceivable ? "tahsilat" : "odeme";
    const payAmount = Math.max(0.01, Number(amount) || Number(invoiceTx.amount));
    const isFull = payAmount >= Number(invoiceTx.amount) - 0.005;
    const newStatus = isFull ? "odendi" : "kismi";

    const updatedInvoice = serializeTransaction(
      { ...invoiceTx, status: newStatus },
      invoiceTx.createdAt
    );

    const paymentId = generateId("tx");
    const paymentPayload = serializeTransaction({
      type: payType,
      accountId: invoiceTx.accountId,
      vaultId,
      targetVaultId: "",
      targetAmount: 0,
      targetCurrency: "",
      date,
      dueDate: "",
      docNo: docNo || `${isReceivable ? "TAH" : "ODM"}-${Date.now().toString().slice(-5)}`,
      description:
        description ||
        `${invoiceTx.docNo || "Fatura"} ${isReceivable ? "tahsilatı" : "ödemesi"}`,
      amount: payAmount,
      vatRate: 0,
      netAmount: payAmount,
      currency: invoiceTx.currency,
      exchangeRate: invoiceTx.exchangeRate || 1,
      status: "odendi",
      linkedTxId: invoiceTx.id
    });

    if (this.mode === "cloud" && this.user && this.services) {
      const { db, fsMod } = this.services;
      const batch = fsMod.writeBatch(db);
      batch.set(
        fsMod.doc(db, "users", this.user.uid, "transactions", invoiceTx.id),
        updatedInvoice
      );
      batch.set(
        fsMod.doc(db, "users", this.user.uid, "transactions", paymentId),
        paymentPayload
      );
      await batch.commit();
    } else {
      this.state.transactions = [
        { id: paymentId, ...paymentPayload },
        ...this.state.transactions.map((t) =>
          t.id === invoiceTx.id ? { id: invoiceTx.id, ...updatedInvoice } : t
        )
      ];
      this.persistLocalData();
      this.emit();
    }
  }

  // --- CRUD: Aylık Ödeme Planı ---
  async savePaymentPlan(planData) {
    const existing = planData.id
      ? this.state.paymentPlans.find((p) => p.id === planData.id)
      : null;
    const id = existing ? existing.id : generateId("plan");
    const payload = serializePaymentPlan(planData, existing?.createdAt);
    if (!payload.partyName) throw new Error("Firma / ödeme kalemi adı boş olamaz.");

    if (this.mode === "cloud" && this.user && this.services) {
      const { db, fsMod } = this.services;
      await fsMod.setDoc(fsMod.doc(db, "users", this.user.uid, "paymentPlans", id), payload);
    } else {
      const record = { id, ...payload };
      if (existing) {
        this.state.paymentPlans = this.state.paymentPlans.map((p) => (p.id === id ? record : p));
      } else {
        this.state.paymentPlans = [...this.state.paymentPlans, record];
      }
      this.persistLocalData();
      this.emit();
    }
    return id;
  }

  async deletePaymentPlan(planId) {
    if (this.mode === "cloud" && this.user && this.services) {
      const { db, fsMod } = this.services;
      await fsMod.deleteDoc(fsMod.doc(db, "users", this.user.uid, "paymentPlans", planId));
    } else {
      this.state.paymentPlans = this.state.paymentPlans.filter((p) => p.id !== planId);
      this.persistLocalData();
      this.emit();
    }
  }

  async togglePlanPatronConfirm(planId) {
    const existing = this.state.paymentPlans.find((p) => p.id === planId);
    if (!existing) return;
    const nextVal = !existing.patronConfirmed;
    await this.savePaymentPlan({
      ...existing,
      patronConfirmed: nextVal,
      patronConfirmedAt: nextVal ? new Date().toISOString() : ""
    });
    return nextVal;
  }

  async togglePlanPaid(planId, syncToLedger = true) {
    const existing = this.state.paymentPlans.find((p) => p.id === planId);
    if (!existing) return;
    const nextPaid = !existing.paid;
    let linkedTxId = existing.linkedTxId || "";

    if (nextPaid && syncToLedger && !linkedTxId) {
      // Tik atılınca ilgili cari + kasaya otomatik ödeme/tahsilat kaydı işle
      let accountId = existing.accountId || "";
      if (!accountId) {
        const match = this.state.accounts.find(
          (a) => a.name.trim().toLocaleLowerCase("tr-TR") === existing.partyName.trim().toLocaleLowerCase("tr-TR")
        );
        accountId = match?.id || "";
      }
      const vault =
        this.state.vaults.find((v) => v.currency === existing.currency) || this.state.vaults[0];
      if (vault) {
        const rates = this.state.settings.rates || { TRY: 1, USD: 36.45, EUR: 39.2 };
        linkedTxId = await this.saveTransaction({
          type: existing.direction === "tahsilat" ? "tahsilat" : "odeme",
          accountId,
          vaultId: vault.id,
          date: new Date().toISOString().slice(0, 10),
          dueDate: "",
          docNo: "",
          description: existing.description || `${existing.partyName} — Ödeme planı`,
          amount: existing.amount,
          netAmount: existing.amount,
          vatRate: 0,
          currency: existing.currency,
          exchangeRate: rates[existing.currency] || 1,
          status: "odendi"
        });
      }
    } else if (!nextPaid && linkedTxId) {
      // Tik kaldırılırsa otomatik oluşturulan ödeme kaydını da geri al
      try {
        await this.deleteTransaction(linkedTxId);
      } catch (_) {}
      linkedTxId = "";
    }

    await this.savePaymentPlan({
      ...existing,
      paid: nextPaid,
      paidAt: nextPaid ? new Date().toISOString() : "",
      linkedTxId
    });
    return nextPaid;
  }

  // Yerel Demo Verilerini Buluta Aktarma (Cloud Mode'dayken)
  async uploadSeedOrLocalToCloud(source = "local") {
    if (this.mode !== "cloud" || !this.user || !this.services) {
      throw new Error("Bu işlem için önce Firebase hesabınızla giriş yapmalısınız.");
    }
    let payloadData = null;
    if (source === "local") {
      const raw = localStorage.getItem(LOCAL_DATA_KEY);
      if (!raw) throw new Error("Aktarılacak yerel veri bulunamadı.");
      payloadData = JSON.parse(raw);
    } else {
      payloadData = createSeedData();
    }

    const { db, fsMod } = this.services;
    const uid = this.user.uid;
    const batch = fsMod.writeBatch(db);

    if (payloadData.settings) {
      batch.set(fsMod.doc(db, "users", uid), serializeSettings(payloadData.settings));
    }
    for (const acc of payloadData.accounts || []) {
      const id = acc.id || generateId("acc");
      batch.set(fsMod.doc(db, "users", uid, "accounts", id), serializeAccount(acc, acc.createdAt));
    }
    for (const v of payloadData.vaults || []) {
      const id = v.id || generateId("vault");
      batch.set(fsMod.doc(db, "users", uid, "vaults", id), serializeVault(v, v.createdAt));
    }
    for (const tx of payloadData.transactions || []) {
      const id = tx.id || generateId("tx");
      batch.set(
        fsMod.doc(db, "users", uid, "transactions", id),
        serializeTransaction(tx, tx.createdAt)
      );
    }
    for (const p of payloadData.paymentPlans || []) {
      const id = p.id || generateId("plan");
      batch.set(
        fsMod.doc(db, "users", uid, "paymentPlans", id),
        serializePaymentPlan(p, p.createdAt)
      );
    }
    await batch.commit();
  }

  // JSON Yedekleme & Geri Yükleme
  exportBackupJSON() {
    const dump = {
      exportedAt: new Date().toISOString(),
      app: "CariPro",
      version: 1,
      settings: this.state.settings,
      accounts: this.state.accounts,
      vaults: this.state.vaults,
      transactions: this.state.transactions,
      paymentPlans: this.state.paymentPlans
    };
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `caripro-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async importBackupJSON(jsonObj) {
    if (!jsonObj || !Array.isArray(jsonObj.accounts) || !Array.isArray(jsonObj.vaults)) {
      throw new Error("Geçersiz yedek dosyası formatı.");
    }
    if (this.mode === "cloud" && this.user && this.services) {
      const { db, fsMod } = this.services;
      const uid = this.user.uid;
      const batch = fsMod.writeBatch(db);
      if (jsonObj.settings) {
        batch.set(fsMod.doc(db, "users", uid), serializeSettings(jsonObj.settings));
      }
      for (const acc of jsonObj.accounts) {
        const id = acc.id || generateId("acc");
        batch.set(fsMod.doc(db, "users", uid, "accounts", id), serializeAccount(acc, acc.createdAt));
      }
      for (const v of jsonObj.vaults) {
        const id = v.id || generateId("vault");
        batch.set(fsMod.doc(db, "users", uid, "vaults", id), serializeVault(v, v.createdAt));
      }
      for (const tx of jsonObj.transactions || []) {
        const id = tx.id || generateId("tx");
        batch.set(
          fsMod.doc(db, "users", uid, "transactions", id),
          serializeTransaction(tx, tx.createdAt)
        );
      }
      for (const p of jsonObj.paymentPlans || []) {
        const id = p.id || generateId("plan");
        batch.set(
          fsMod.doc(db, "users", uid, "paymentPlans", id),
          serializePaymentPlan(p, p.createdAt)
        );
      }
      await batch.commit();
    } else {
      this.state.settings = serializeSettings(jsonObj.settings || this.state.settings);
      this.state.accounts = jsonObj.accounts.map((a) => ({
        id: a.id || generateId("acc"),
        ...serializeAccount(a, a.createdAt)
      }));
      this.state.vaults = jsonObj.vaults.map((v) => ({
        id: v.id || generateId("vault"),
        ...serializeVault(v, v.createdAt)
      }));
      this.state.transactions = (jsonObj.transactions || []).map((t) => ({
        id: t.id || generateId("tx"),
        ...serializeTransaction(t, t.createdAt)
      }));
      this.state.paymentPlans = (jsonObj.paymentPlans || []).map((p) => ({
        id: p.id || generateId("plan"),
        ...serializePaymentPlan(p, p.createdAt)
      }));
      this.persistLocalData();
      this.emit();
    }
  }

  getFirebaseSummary() {
    const cfg = getActiveFirebaseConfig();
    return {
      configured: Boolean(cfg),
      projectId: cfg?.projectId || "",
      authDomain: cfg?.authDomain || ""
    };
  }
}

export const store = new CariStore();
