// Firebase Yapılandırması (Modular Web SDK v11)
// Kendi Firebase projenizin bilgilerini buraya yapıştırabilir VEYA
// uygulamanın giriş ekranındaki / Ayarlar menüsündeki "Firebase Bağlantısı" bölümünden kaydedebilirsiniz.

export const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "AIzaSyDj_xCrmWSY7Mbvz26LsoU3QIzwaxeC5qs",
  authDomain: "ferforje-muhasebe.firebaseapp.com",
  projectId: "ferforje-muhasebe",
  storageBucket: "ferforje-muhasebe.firebasestorage.app",
  messagingSenderId: "448022953374",
  appId: "1:448022953374:web:038fdc92cdda6e49d66a8f",
  measurementId: "G-KVSDD8F74D"
};

const STORAGE_KEY = "cari_pro_firebase_config_v1";
const FB_VERSION = "11.6.0";

let cachedServices = null;

export function getActiveFirebaseConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.apiKey && parsed.projectId) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn("Firebase config okunamadı:", err);
  }
  if (DEFAULT_FIREBASE_CONFIG.apiKey && DEFAULT_FIREBASE_CONFIG.projectId) {
    return DEFAULT_FIREBASE_CONFIG;
  }
  return null;
}

export function isFirebaseConfigured() {
  const cfg = getActiveFirebaseConfig();
  return Boolean(cfg && cfg.apiKey && cfg.projectId && cfg.authDomain);
}

export function saveFirebaseConfig(configObj) {
  const clean = {
    apiKey: String(configObj.apiKey || "").trim(),
    authDomain: String(configObj.authDomain || "").trim(),
    projectId: String(configObj.projectId || "").trim(),
    storageBucket: String(configObj.storageBucket || "").trim(),
    messagingSenderId: String(configObj.messagingSenderId || "").trim(),
    appId: String(configObj.appId || "").trim()
  };
  if (!clean.apiKey || !clean.projectId || !clean.authDomain) {
    throw new Error("apiKey, authDomain ve projectId alanları zorunludur.");
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  cachedServices = null;
  return clean;
}

export function clearFirebaseConfig() {
  localStorage.removeItem(STORAGE_KEY);
  cachedServices = null;
}

export async function initFirebaseServices() {
  if (cachedServices) return cachedServices;

  const config = getActiveFirebaseConfig();
  if (!config) return null;

  const [appMod, authMod, fsMod] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-firestore.js`)
  ]);

  const existingApps = appMod.getApps();
  const app = existingApps.length > 0 ? existingApps[0] : appMod.initializeApp(config);
  const auth = authMod.getAuth(app);
  const db = fsMod.getFirestore(app);

  cachedServices = {
    app,
    auth,
    db,
    config,
    authMod,
    fsMod
  };

  return cachedServices;
}
