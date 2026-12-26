/**
 * SiKontrakan V2 - Lapisan Data Bersama (shared/db.js)
 * --------------------------------------------------------------------------
 * File ini dipakai bersama oleh index.html (Portal Penghuni) dan
 * admin.html (Panel Pengelola). Seluruh perubahan otomatis tersinkronisasi
 * antar-tab browser melalui event "storage".
 *
 * Catatan migrasi cloud:
 * Bagian yang diberi tanda [CLOUD-READY] dapat diganti dengan pemanggilan API
 * backend (Supabase / REST API MySQL / PHP / Node.js) tanpa perlu merombak
 * struktur logika UI pada user/app.js maupun admin/app.js.
 */

(function (global) {
  "use strict";

  const STORAGE_KEY = "sikontrakan_v2_db";
  const USER_SESSION_KEY = "sikontrakan_v2_user_session";
  const ADMIN_SESSION_KEY = "sikontrakan_v2_admin_session";
  const DEFAULT_OWNER_ID = "owner-1";
  const SCHEMA_VERSION = 2;
  const DEFAULT_FUTURE_MONTHS = 14;
  const NOTIFICATION_MAX_AGE_DAYS = 30;

  const BULAN_ID = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember"
  ];

  const BULAN_SHORT_ID = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des"
  ];

  const CONSTANTS = Object.freeze({
    UNIT_STATUS: Object.freeze({
      OCCUPIED: "terisi",
      VACANT: "kosong"
    }),
    BILL_STATUS: Object.freeze({
      UNPAID: "belum_bayar",
      PENDING: "menunggu",
      PAID: "lunas"
    }),
    PAYMENT_STATUS: Object.freeze({
      PENDING: "menunggu",
      APPROVED: "disetujui",
      REJECTED: "ditolak"
    }),
    PAYMENT_METHOD: Object.freeze({
      TRANSFER: "transfer",
      EWALLET: "ewallet",
      QRIS: "qris",
      CASH: "tunai"
    }),
    REPORT_STATUS: Object.freeze({
      WAITING: "Menunggu",
      IN_PROGRESS: "Diproses",
      DONE: "Selesai"
    }),
    ADVANCE_MONTH_PRESETS: Object.freeze([3, 6, 12])
  });

  // --------------------------------------------------------------------------
  // Helper Umum: Keamanan String, Format Rupiah, Tanggal, ID & WhatsApp
  // --------------------------------------------------------------------------

  function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isSafeImageSrc(src) {
    if (typeof src !== "string") return false;
    const trimmed = src.trim();
    return (
      trimmed.startsWith("data:image/") ||
      trimmed.startsWith("https://") ||
      trimmed.startsWith("http://") ||
      trimmed.startsWith("./")
    );
  }

  function generateId(prefix) {
    const safePrefix = prefix || "id";
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return `${safePrefix}-${global.crypto.randomUUID().slice(0, 8)}`;
    }
    const randomPart = Math.random().toString(36).slice(2, 10);
    return `${safePrefix}-${Date.now().toString(36)}-${randomPart}`;
  }

  function formatRupiah(amount) {
    const numeric = Number(amount);
    const safeVal = Number.isFinite(numeric) ? Math.round(numeric) : 0;
    const isNegative = safeVal < 0;
    const absStr = Math.abs(safeVal)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `${isNegative ? "-Rp " : "Rp "}${absStr}`;
  }

  function pad2(num) {
    return String(num).padStart(2, "0");
  }

  function getCurrentPeriod(dateInput) {
    const date = dateInput instanceof Date ? dateInput : new Date();
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
  }

  function parsePeriod(periodStr) {
    const match = /^(\d{4})-(\d{2})$/.exec(String(periodStr || "").trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) return null;
    return { year, month };
  }

  function addMonths(periodStr, delta) {
    const parsed = parsePeriod(periodStr);
    if (!parsed) return getCurrentPeriod();
    const totalMonths = parsed.year * 12 + (parsed.month - 1) + Number(delta || 0);
    const newYear = Math.floor(totalMonths / 12);
    const newMonth = (totalMonths % 12 + 12) % 12 + 1;
    return `${newYear}-${pad2(newMonth)}`;
  }

  function comparePeriod(a, b) {
    if (a === b) return 0;
    return String(a) < String(b) ? -1 : 1;
  }

  function formatPeriod(periodStr, options) {
    const parsed = parsePeriod(periodStr);
    if (!parsed) return String(periodStr || "-");
    const useShort = Boolean(options && options.short);
    const monthName = useShort
      ? BULAN_SHORT_ID[parsed.month - 1]
      : BULAN_ID[parsed.month - 1];
    return `${monthName} ${parsed.year}`;
  }

  function formatTanggal(dateInput, options) {
    if (!dateInput) return "-";
    const opts = options || {};
    const useShort = Boolean(opts.short);
    const withTime = Boolean(opts.withTime);

    if (typeof dateInput === "string") {
      const trimmed = dateInput.trim();
      // Format periode bulan saja: YYYY-MM
      if (/^\d{4}-\d{2}$/.test(trimmed)) {
        return formatPeriod(trimmed, { short: useShort });
      }
      // Format tanggal lokal YYYY-MM-DD tanpa pergeseran zona waktu UTC
      const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
      if (dateOnly) {
        const y = Number(dateOnly[1]);
        const m = Number(dateOnly[2]);
        const d = Number(dateOnly[3]);
        const monthName = useShort ? BULAN_SHORT_ID[m - 1] : BULAN_ID[m - 1];
        return monthName ? `${d} ${monthName} ${y}` : trimmed;
      }
    }

    const parsedDate =
      dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(parsedDate.getTime())) {
      return String(dateInput);
    }

    const day = parsedDate.getDate();
    const monthName = useShort
      ? BULAN_SHORT_ID[parsedDate.getMonth()]
      : BULAN_ID[parsedDate.getMonth()];
    const year = parsedDate.getFullYear();

    if (withTime) {
      return `${day} ${monthName} ${year}, ${pad2(parsedDate.getHours())}:${pad2(parsedDate.getMinutes())}`;
    }
    return `${day} ${monthName} ${year}`;
  }

  function normalizePhone(rawPhone) {
    const digits = String(rawPhone || "").replace(/\D+/g, "");
    if (!digits) return "";
    if (digits.startsWith("0")) {
      return `62${digits.slice(1)}`;
    }
    if (digits.startsWith("8")) {
      return `62${digits}`;
    }
    return digits;
  }

  function buildWhatsAppUrl(phone, message) {
    const cleanPhone = normalizePhone(phone);
    if (!cleanPhone) return "#";
    const text = message ? `?text=${encodeURIComponent(String(message))}` : "";
    return `https://wa.me/${cleanPhone}${text}`;
  }

  // --------------------------------------------------------------------------
  // Helper Gambar: Placeholder SVG Demo & Kompresi Foto HTML5 Canvas
  // --------------------------------------------------------------------------

  function createPlaceholderImage(label, options) {
    const opts = options || {};
    const safeLabel = escapeHtml(label || "Contoh Lampiran");
    const safeSubtitle = escapeHtml(opts.subtitle || "Data Demo SiKontrakan");
    const isQr = Boolean(opts.isQr);

    if (isQr) {
      const bg = opts.background || "#f8fafc";
      const border = opts.border || "#94a3b8";
      const accent = opts.accent || "#0f766e";
      const svgQr = [
        `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">`,
        `<rect width="320" height="320" rx="16" fill="${bg}"/>`,
        `<rect x="12" y="12" width="296" height="296" rx="12" fill="#ffffff" stroke="${border}" stroke-width="3" stroke-dasharray="10 6"/>`,
        // Ilustrasi sudut ala QR yang samar agar jelas merupakan placeholder demo
        `<g fill="${accent}" opacity="0.18">`,
        `<rect x="44" y="44" width="60" height="60" rx="6"/>`,
        `<rect x="56" y="56" width="36" height="36" rx="3" fill="#ffffff"/>`,
        `<rect x="64" y="64" width="20" height="20" rx="2"/>`,
        `<rect x="216" y="44" width="60" height="60" rx="6"/>`,
        `<rect x="228" y="56" width="36" height="36" rx="3" fill="#ffffff"/>`,
        `<rect x="236" y="64" width="20" height="20" rx="2"/>`,
        `<rect x="44" y="216" width="60" height="60" rx="6"/>`,
        `<rect x="56" y="228" width="36" height="36" rx="3" fill="#ffffff"/>`,
        `<rect x="64" y="236" width="20" height="20" rx="2"/>`,
        `<rect x="132" y="60" width="18" height="18"/>`,
        `<rect x="164" y="84" width="18" height="18"/>`,
        `<rect x="132" y="228" width="24" height="24"/>`,
        `<rect x="180" y="246" width="24" height="24"/>`,
        `<rect x="228" y="228" width="36" height="18"/>`,
        `<rect x="246" y="256" width="22" height="22"/>`,
        `</g>`,
        `<rect x="48" y="128" width="224" height="64" rx="10" fill="#f0fdfa" stroke="${accent}" stroke-width="2"/>`,
        `<text x="160" y="158" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="700" fill="${accent}">${safeLabel}</text>`,
        `<text x="160" y="180" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="12" fill="#475569">${safeSubtitle}</text>`,
        `</svg>`
      ].join("");
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgQr)}`;
    }

    const width = Number(opts.width) || 640;
    const height = Number(opts.height) || 400;
    const bg = opts.background || "#f1f5f9";
    const border = opts.border || "#94a3b8";
    const accent = opts.accent || "#0f766e";
    const badgeBg = opts.badgeBg || "#ccfbf1";

    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
      `<rect width="${width}" height="${height}" fill="${bg}"/>`,
      `<rect x="24" y="24" width="${width - 48}" height="${height - 48}" rx="18" fill="#ffffff" stroke="${border}" stroke-width="3" stroke-dasharray="12 8"/>`,
      `<circle cx="${width / 2}" cy="${height / 2 - 58}" r="36" fill="${badgeBg}"/>`,
      `<rect x="${width / 2 - 18}" y="${height / 2 - 72}" width="36" height="28" rx="4" fill="none" stroke="${accent}" stroke-width="3"/>`,
      `<circle cx="${width / 2 - 8}" cy="${height / 2 - 62}" r="3" fill="${accent}"/>`,
      `<path d="M${width / 2 - 16} ${height / 2 - 48}l10-10 8 8 6-6 8 8" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
      `<text x="${width / 2}" y="${height / 2 + 12}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="700" fill="#0f172a">${safeLabel}</text>`,
      `<text x="${width / 2}" y="${height / 2 + 46}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="16" fill="#64748b">${safeSubtitle}</text>`,
      `</svg>`
    ].join("");

    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  const PLACEHOLDERS = Object.freeze({
    attachment: createPlaceholderImage("Contoh Lampiran", {
      subtitle: "Bukti transfer demo (Transfer Bank)",
      accent: "#0f766e",
      badgeBg: "#ccfbf1"
    }),
    cashReceipt: createPlaceholderImage("Contoh Nota Tunai", {
      subtitle: "Nota pembayaran tunai dicatat pengelola",
      accent: "#1d4ed8",
      badgeBg: "#dbeafe"
    }),
    reportBefore: createPlaceholderImage("Contoh Kondisi Awal", {
      subtitle: "Foto kerusakan dari penghuni (keran bocor)",
      accent: "#b45309",
      badgeBg: "#fef3c7"
    }),
    reportAfter: createPlaceholderImage("Contoh Hasil Perbaikan", {
      subtitle: "Foto selesai dari pengelola (sudah diganti)",
      accent: "#15803d",
      badgeBg: "#dcfce7"
    }),
    qris: createPlaceholderImage("Placeholder QR", {
      subtitle: "Unggah QRIS di menu Pengaturan",
      isQr: true,
      accent: "#0f766e"
    })
  });

  /**
   * Mengompresi file gambar menggunakan HTML5 Canvas agar hemat kuota localStorage.
   * Default: lebar maksimal 800px, format JPEG kualitas 0.72.
   */
  function compressImageToBase64(file, options) {
    const opts = options || {};
    const maxWidth = Number(opts.maxWidth) || 800;
    const quality =
      typeof opts.quality === "number" ? opts.quality : 0.72;

    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error("File gambar belum dipilih."));
        return;
      }
      if (!file.type || !file.type.startsWith("image/")) {
        reject(new Error("Format file harus berupa gambar (JPG, PNG, atau WebP)."));
        return;
      }

      const reader = new FileReader();
      reader.onerror = () => {
        reject(new Error("Gagal membaca file gambar."));
      };

      reader.onload = (event) => {
        const img = new Image();
        img.onerror = () => {
          reject(new Error("Gambar tidak valid atau rusak."));
        };
        img.onload = () => {
          try {
            let targetWidth = img.naturalWidth || img.width;
            let targetHeight = img.naturalHeight || img.height;

            if (targetWidth > maxWidth) {
              const ratio = maxWidth / targetWidth;
              targetWidth = maxWidth;
              targetHeight = Math.round(targetHeight * ratio);
            }

            const canvas = document.createElement("canvas");
            canvas.width = targetWidth;
            canvas.height = targetHeight;

            const ctx = canvas.getContext("2d");
            if (!ctx) {
              reject(new Error("Browser tidak mendukung pemrosesan Canvas."));
              return;
            }

            // Isi latar putih agar PNG transparan tidak berubah menjadi hitam saat jadi JPEG.
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, targetWidth, targetHeight);
            ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

            const dataUrl = canvas.toDataURL("image/jpeg", quality);
            resolve(dataUrl);
          } catch (err) {
            reject(new Error("Gagal mengompresi gambar."));
          }
        };
        img.src = String(event.target && event.target.result ? event.target.result : "");
      };

      reader.readAsDataURL(file);
    });
  }

  // --------------------------------------------------------------------------
  // Logika Tagihan Mendatang & Pembersihan Notifikasi
  // --------------------------------------------------------------------------

  function makeBillId(unitId, period) {
    return `bill-${unitId}-${period}`;
  }

  /**
   * Memastikan setiap unit selalu memiliki minimal `monthsAhead` bulan tagihan
   * mendatang setelah bulan berjalan agar pembayaran dimuka hingga 12 bulan
   * selalu tersedia.
   *
   * Mengembalikan jumlah record tagihan baru yang ditambahkan.
   */
  function ensureFutureBills(db, unitId, monthsAhead) {
    if (!db || !Array.isArray(db.units) || !Array.isArray(db.bills)) {
      return 0;
    }

    const unit = db.units.find((item) => item.id === unitId);
    if (!unit) return 0;

    const totalFuture =
      typeof monthsAhead === "number" && monthsAhead > 0
        ? Math.floor(monthsAhead)
        : DEFAULT_FUTURE_MONTHS;

    const basePeriod = getCurrentPeriod();
    const dueDay =
      db.settings && Number(db.settings.defaultDueDay)
        ? Number(db.settings.defaultDueDay)
        : 10;
    let addedCount = 0;

    // Loop i = 0 (bulan berjalan) sampai i = totalFuture (14 bulan penuh ke depan)
    for (let i = 0; i <= totalFuture; i += 1) {
      const period = addMonths(basePeriod, i);
      const exists = db.bills.some(
        (bill) => bill.unitId === unit.id && bill.period === period
      );
      if (exists) continue;

      db.bills.push({
        id: makeBillId(unit.id, period),
        ownerId: unit.ownerId || db.ownerId || DEFAULT_OWNER_ID,
        unitId: unit.id,
        tenantId: unit.currentTenantId || null,
        period,
        amount: Number(unit.rentPrice) || 0,
        dueDate: `${period}-${pad2(dueDay)}`,
        status: CONSTANTS.BILL_STATUS.UNPAID,
        paymentId: null,
        paidAt: null,
        createdAt: new Date().toISOString()
      });
      addedCount += 1;
    }

    if (addedCount > 0) {
      db.bills.sort((a, b) => {
        if (a.unitId !== b.unitId) return a.unitId.localeCompare(b.unitId);
        return comparePeriod(a.period, b.period);
      });
    }

    return addedCount;
  }

  /**
   * Menghapus notifikasi yang berusia lebih dari `maxDays` hari (default 30 hari).
   * Mengembalikan jumlah notifikasi yang dihapus.
   */
  function pruneOldNotifications(db, maxDays) {
    if (!db || !Array.isArray(db.notifications)) return 0;
    const days =
      typeof maxDays === "number" && maxDays > 0
        ? maxDays
        : NOTIFICATION_MAX_AGE_DAYS;
    const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
    const initialLength = db.notifications.length;

    db.notifications = db.notifications.filter((item) => {
      if (!item || !item.createdAt) return false;
      const timeMs = Date.parse(item.createdAt);
      if (Number.isNaN(timeMs)) return true;
      return timeMs >= cutoffMs;
    });

    return initialLength - db.notifications.length;
  }

  function addNotification(db, payload) {
    if (!db || !Array.isArray(db.notifications)) return null;
    const entry = {
      id: generateId("notif"),
      ownerId: (payload && payload.ownerId) || db.ownerId || DEFAULT_OWNER_ID,
      recipientRole: (payload && payload.recipientRole) || "tenant", // "tenant" | "admin"
      recipientId: (payload && payload.recipientId) || null,
      type: (payload && payload.type) || "info", // "payment" | "report" | "announcement" | "info"
      title: String((payload && payload.title) || "Notifikasi"),
      message: String((payload && payload.message) || ""),
      isRead: false,
      relatedId: (payload && payload.relatedId) || null,
      createdAt: (payload && payload.createdAt) || new Date().toISOString()
    };
    db.notifications.unshift(entry);
    return entry;
  }

  /**
   * Ringkasan status tagihan seorang penghuni untuk menentukan tampilan
   * 3 status beranda & membuka/mengunci fitur "Lapor Kerusakan".
   */
  function getTenantBillingSummary(db, userId, referenceDate) {
    const empty = {
      currentPeriod: getCurrentPeriod(referenceDate),
      billingState: CONSTANTS.BILL_STATUS.PAID,
      dueBills: [],
      pendingBills: [],
      futureBills: [],
      paidBills: [],
      pendingPayments: [],
      totalDueAmount: 0,
      totalPendingAmount: 0,
      canReportDamage: false,
      lockReason: "Akun penghuni belum terhubung ke unit sewa."
    };

    if (!db || !Array.isArray(db.users)) return empty;
    const user = db.users.find((item) => item.id === userId);
    if (!user || !user.unitId) return empty;

    const currentPeriod = getCurrentPeriod(referenceDate);
    const unitBills = (db.bills || [])
      .filter(
        (bill) =>
          bill.unitId === user.unitId &&
          (!bill.tenantId || bill.tenantId === user.id)
      )
      .sort((a, b) => comparePeriod(a.period, b.period));

    const dueBills = unitBills.filter(
      (bill) =>
        comparePeriod(bill.period, currentPeriod) <= 0 &&
        bill.status === CONSTANTS.BILL_STATUS.UNPAID
    );

    const pendingBills = unitBills.filter(
      (bill) => bill.status === CONSTANTS.BILL_STATUS.PENDING
    );

    const futureBills = unitBills.filter(
      (bill) =>
        comparePeriod(bill.period, currentPeriod) > 0 &&
        bill.status === CONSTANTS.BILL_STATUS.UNPAID
    );

    const paidBills = unitBills.filter(
      (bill) => bill.status === CONSTANTS.BILL_STATUS.PAID
    );

    const pendingPayments = (db.payments || []).filter(
      (payment) =>
        payment.tenantId === user.id &&
        payment.status === CONSTANTS.PAYMENT_STATUS.PENDING
    );

    const totalDueAmount = dueBills.reduce(
      (sum, bill) => sum + (Number(bill.amount) || 0),
      0
    );

    const totalPendingAmount = pendingPayments.reduce(
      (sum, payment) => sum + (Number(payment.totalAmount) || 0),
      0
    );

    const hasPending = pendingPayments.length > 0 || pendingBills.length > 0;
    const canReportDamage = totalDueAmount === 0 && !hasPending;

    let billingState = CONSTANTS.BILL_STATUS.PAID;
    let lockReason = "";

    if (totalDueAmount > 0) {
      billingState = CONSTANTS.BILL_STATUS.UNPAID;
      lockReason =
        "Lunasi seluruh tagihan sewa terlebih dahulu untuk membuka fitur Lapor Kerusakan.";
    } else if (hasPending) {
      billingState = CONSTANTS.BILL_STATUS.PENDING;
      lockReason =
        "Terdapat pembayaran yang sedang menunggu verifikasi pengelola.";
    }

    return {
      currentPeriod,
      billingState,
      dueBills,
      pendingBills,
      futureBills,
      paidBills,
      pendingPayments,
      totalDueAmount,
      totalPendingAmount,
      canReportDamage,
      lockReason
    };
  }

  // --------------------------------------------------------------------------
  // Seed Data Awal SiKontrakan V2
  // --------------------------------------------------------------------------

  function createSeedData() {
    const ownerId = DEFAULT_OWNER_ID;
    const seedTimestamp = "2026-12-01T08:00:00+07:00";

    const db = {
      schemaVersion: SCHEMA_VERSION,
      ownerId,
      meta: {
        createdAt: seedTimestamp,
        updatedAt: new Date().toISOString()
      },
      // Pengaturan profil, WhatsApp, dan metode pembayaran (ubah dari menu Pengaturan)
      settings: {
        ownerId,
        appName: "SiKontrakan",
        adminName: "Pengelola SiKontrakan",
        adminPhone: "6280000000000",
        bankName: "Bank Contoh",
        bankAccount: "1234567890",
        bankHolder: "Nama Pemilik",
        ewalletProvider: "E-Wallet Contoh",
        ewalletPhone: "080000000000",
        qrisImage: "",
        defaultDueDay: 10,
        updatedAt: seedTimestamp
      },
      // [CLOUD-READY: Auth] Di produksi (Supabase / MySQL backend), kata sandi
      // wajib disimpan dalam bentuk hash (bcrypt / Argon2) atau via Supabase Auth.
      admins: [
        {
          id: "admin-1",
          ownerId,
          username: "admin",
          password: "admin-demo",
          name: "Pengelola SiKontrakan",
          phone: "6280000000000",
          role: "admin",
          isActive: true,
          createdAt: seedTimestamp
        }
      ],
      units: [
        {
          id: "unit-1",
          ownerId,
          unitNumber: "1",
          name: "Unit No. 1",
          status: CONSTANTS.UNIT_STATUS.OCCUPIED,
          rentPrice: 1500000,
          address: "Jalan Raya Setia Budi Blok A, Tangerang Selatan",
          meterNumber: "1240 2345 3901 2345",
          area: "36 x 25 meter",
          waterPump: "Pompa Mesin Satelit",
          currentTenantId: "user-budi",
          notes: ""
        },
        {
          id: "unit-2",
          ownerId,
          unitNumber: "2",
          name: "Unit No. 2",
          status: CONSTANTS.UNIT_STATUS.OCCUPIED,
          rentPrice: 1500000,
          address: "Jalan Raya Setia Budi Blok A, Tangerang Selatan",
          meterNumber: "1240 2345 3902 6789",
          area: "36 x 25 meter",
          waterPump: "Pompa Mesin Satelit",
          currentTenantId: "user-siti",
          notes: ""
        },
        {
          id: "unit-3",
          ownerId,
          unitNumber: "3",
          name: "Unit No. 3",
          status: CONSTANTS.UNIT_STATUS.VACANT,
          rentPrice: 1350000,
          address: "Jalan Raya Setia Budi Blok A, Tangerang Selatan",
          meterNumber: "1240 2345 3903 1122",
          area: "36 x 20 meter",
          waterPump: "Pompa Sumur Bor",
          currentTenantId: null,
          notes: "Unit kosong siap huni"
        }
      ],
      users: [
        {
          id: "user-budi",
          ownerId,
          username: "budi",
          password: "demo-budi",
          fullName: "Budiyawan Setya",
          nickname: "Budi",
          phone: "6281200000001",
          unitId: "unit-1",
          role: "tenant",
          isActive: true,
          moveInDate: "2026-11-01",
          createdAt: "2026-11-01T08:00:00+07:00"
        },
        {
          id: "user-siti",
          ownerId,
          username: "siti",
          password: "demo-siti",
          fullName: "Siti Rahmawati",
          nickname: "Siti",
          phone: "6281200000002",
          unitId: "unit-2",
          role: "tenant",
          isActive: true,
          moveInDate: "2026-10-01",
          createdAt: "2026-10-01T08:00:00+07:00"
        }
      ],
      bills: [
        // Budi (Unit No. 1): Nov 2026 lunas, Des 2026 belum bayar
        {
          id: makeBillId("unit-1", "2026-11"),
          ownerId,
          unitId: "unit-1",
          tenantId: "user-budi",
          period: "2026-11",
          amount: 1500000,
          dueDate: "2026-11-10",
          status: CONSTANTS.BILL_STATUS.PAID,
          paymentId: "pay-seed-budi-1",
          paidAt: "2026-11-05T10:15:00+07:00",
          createdAt: "2026-11-01T08:00:00+07:00"
        },
        {
          id: makeBillId("unit-1", "2026-12"),
          ownerId,
          unitId: "unit-1",
          tenantId: "user-budi",
          period: "2026-12",
          amount: 1500000,
          dueDate: "2026-12-10",
          status: CONSTANTS.BILL_STATUS.UNPAID,
          paymentId: null,
          paidAt: null,
          createdAt: "2026-12-01T08:00:00+07:00"
        },
        // Siti (Unit No. 2): Okt 2026 lunas, Nov & Des 2026 belum bayar
        {
          id: makeBillId("unit-2", "2026-10"),
          ownerId,
          unitId: "unit-2",
          tenantId: "user-siti",
          period: "2026-10",
          amount: 1500000,
          dueDate: "2026-10-10",
          status: CONSTANTS.BILL_STATUS.PAID,
          paymentId: "pay-seed-siti-1",
          paidAt: "2026-10-08T09:00:00+07:00",
          createdAt: "2026-10-01T08:00:00+07:00"
        },
        {
          id: makeBillId("unit-2", "2026-11"),
          ownerId,
          unitId: "unit-2",
          tenantId: "user-siti",
          period: "2026-11",
          amount: 1500000,
          dueDate: "2026-11-10",
          status: CONSTANTS.BILL_STATUS.UNPAID,
          paymentId: null,
          paidAt: null,
          createdAt: "2026-11-01T08:00:00+07:00"
        },
        {
          id: makeBillId("unit-2", "2026-12"),
          ownerId,
          unitId: "unit-2",
          tenantId: "user-siti",
          period: "2026-12",
          amount: 1500000,
          dueDate: "2026-12-10",
          status: CONSTANTS.BILL_STATUS.UNPAID,
          paymentId: null,
          paidAt: null,
          createdAt: "2026-12-01T08:00:00+07:00"
        }
      ],
      payments: [
        {
          id: "pay-seed-budi-1",
          ownerId,
          tenantId: "user-budi",
          tenantName: "Budiyawan Setya",
          unitId: "unit-1",
          unitName: "Unit No. 1",
          billIds: [makeBillId("unit-1", "2026-11")],
          periods: ["2026-11"],
          monthCount: 1,
          totalAmount: 1500000,
          method: CONSTANTS.PAYMENT_METHOD.TRANSFER,
          methodLabel: "Transfer Bank",
          proofImage: PLACEHOLDERS.attachment,
          note: "Pembayaran sewa bulan November 2026.",
          adminNote: "Dana telah diterima dan diverifikasi.",
          status: CONSTANTS.PAYMENT_STATUS.APPROVED,
          recordedBy: "tenant",
          verifiedBy: "admin-1",
          createdAt: "2026-11-05T10:15:00+07:00",
          verifiedAt: "2026-11-05T13:00:00+07:00"
        },
        {
          id: "pay-seed-siti-1",
          ownerId,
          tenantId: "user-siti",
          tenantName: "Siti Rahmawati",
          unitId: "unit-2",
          unitName: "Unit No. 2",
          billIds: [makeBillId("unit-2", "2026-10")],
          periods: ["2026-10"],
          monthCount: 1,
          totalAmount: 1500000,
          method: CONSTANTS.PAYMENT_METHOD.CASH,
          methodLabel: "Tunai (Cash)",
          proofImage: PLACEHOLDERS.cashReceipt,
          note: "Dibayar tunai langsung ke pengelola.",
          adminNote: "Nota tunai dilampirkan oleh pengelola.",
          status: CONSTANTS.PAYMENT_STATUS.APPROVED,
          recordedBy: "admin-1",
          verifiedBy: "admin-1",
          createdAt: "2026-10-08T09:00:00+07:00",
          verifiedAt: "2026-10-08T09:00:00+07:00"
        }
      ],
      reports: [
        {
          id: "rep-seed-budi-1",
          ownerId,
          tenantId: "user-budi",
          tenantName: "Budiyawan Setya",
          unitId: "unit-1",
          unitName: "Unit No. 1",
          title: "Keran air kamar mandi bocor",
          description:
            "Keran air di kamar mandi terus menetes meskipun sudah diputar tertutup rapat.",
          category: "Saluran Air",
          status: CONSTANTS.REPORT_STATUS.DONE,
          beforeImage: PLACEHOLDERS.reportBefore,
          afterImage: PLACEHOLDERS.reportAfter,
          adminNote:
            "Keran dan seal karet telah diganti baru. Aliran air sudah normal dan tidak bocor.",
          createdAt: "2026-12-01T08:30:00+07:00",
          updatedAt: "2026-12-02T14:15:00+07:00",
          resolvedAt: "2026-12-02T14:15:00+07:00"
        }
      ],
      announcements: [
        {
          id: "ann-1",
          ownerId,
          title: "Layanan Buang Sampah",
          content: "Untuk layanan buang sampah silakan hubungi pengelola.",
          isActive: true,
          createdAt: "2026-11-01T08:00:00+07:00",
          updatedAt: "2026-11-01T08:00:00+07:00"
        }
      ],
      notifications: [
        {
          id: "notif-seed-budi-2",
          ownerId,
          recipientRole: "tenant",
          recipientId: "user-budi",
          type: "report",
          title: "Laporan Kerusakan Selesai",
          message:
            "Laporan \"Keran air kamar mandi bocor\" telah diperbaiki dan ditandai Selesai oleh pengelola.",
          isRead: false,
          relatedId: "rep-seed-budi-1",
          createdAt: "2026-12-02T14:20:00+07:00"
        },
        {
          id: "notif-seed-budi-1",
          ownerId,
          recipientRole: "tenant",
          recipientId: "user-budi",
          type: "payment",
          title: "Tagihan Desember 2026",
          message:
            "Tagihan sewa Unit No. 1 periode Desember 2026 sebesar Rp 1.500.000 sudah tersedia.",
          isRead: false,
          relatedId: makeBillId("unit-1", "2026-12"),
          createdAt: "2026-12-01T09:00:00+07:00"
        },
        {
          id: "notif-seed-siti-1",
          ownerId,
          recipientRole: "tenant",
          recipientId: "user-siti",
          type: "payment",
          title: "Pengingat Tagihan Sewa",
          message:
            "Terdapat 2 bulan tagihan belum dibayar (November & Desember 2026) sebesar Rp 3.000.000.",
          isRead: false,
          relatedId: makeBillId("unit-2", "2026-12"),
          createdAt: "2026-12-01T09:05:00+07:00"
        }
      ]
    };

    // Pastikan seluruh unit memiliki minimal 14 bulan tagihan mendatang
    db.units.forEach((unit) => {
      ensureFutureBills(db, unit.id, DEFAULT_FUTURE_MONTHS);
    });

    return db;
  }

  // --------------------------------------------------------------------------
  // Operasi Penyimpanan localStorage & Sesi Terpisah
  // [CLOUD-READY: Repository] Ganti baca/tulis localStorage di bawah dengan
  // client Supabase (supabase.from(...)) atau fetch() ke API MySQL backend.
  // --------------------------------------------------------------------------

  function safeReadJson(key) {
    try {
      const raw = global.localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      return null;
    }
  }

  function safeWriteJson(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      if (
        err &&
        (err.name === "QuotaExceededError" ||
          err.name === "NS_ERROR_DOM_QUOTA_REACHED")
      ) {
        throw new Error(
          "Penyimpanan browser penuh. Hapus lampiran lama atau gunakan foto dengan ukuran lebih kecil."
        );
      }
      throw new Error("Gagal menyimpan data ke browser.");
    }
  }

  function load() {
    // [CLOUD-READY: Select] Saat pakai backend online, fungsi ini dapat diubah
    // menjadi async fetch dari endpoint GET /api/bootstrap?ownerId=...
    let db = safeReadJson(STORAGE_KEY);
    let dirty = false;

    if (
      !db ||
      typeof db !== "object" ||
      !Array.isArray(db.units) ||
      !Array.isArray(db.users) ||
      !Array.isArray(db.admins)
    ) {
      db = createSeedData();
      dirty = true;
    } else {
      if (!db.ownerId) {
        db.ownerId = DEFAULT_OWNER_ID;
        dirty = true;
      }
      if (!Array.isArray(db.bills)) {
        db.bills = [];
        dirty = true;
      }
      if (!Array.isArray(db.payments)) {
        db.payments = [];
        dirty = true;
      }
      if (!Array.isArray(db.reports)) {
        db.reports = [];
        dirty = true;
      }
      if (!Array.isArray(db.announcements)) {
        db.announcements = [];
        dirty = true;
      }
      if (!Array.isArray(db.notifications)) {
        db.notifications = [];
        dirty = true;
      }

      db.units.forEach((unit) => {
        if (ensureFutureBills(db, unit.id, DEFAULT_FUTURE_MONTHS) > 0) {
          dirty = true;
        }
      });

      if (pruneOldNotifications(db, NOTIFICATION_MAX_AGE_DAYS) > 0) {
        dirty = true;
      }
    }

    if (dirty) {
      try {
        save(db);
      } catch (err) {
        // Biarkan objek tetap terbaca walau storage menolak tulis saat mode privat.
      }
    }

    return db;
  }

  function save(db) {
    // [CLOUD-READY: Upsert/Transaction] Saat pakai Supabase atau MySQL, pecah
    // operasi tulis ke tabel masing-masing (units, users, bills, payments, dst.).
    if (!db || typeof db !== "object") {
      throw new Error("Format data tidak valid.");
    }
    if (!db.meta || typeof db.meta !== "object") {
      db.meta = { createdAt: new Date().toISOString() };
    }
    db.meta.updatedAt = new Date().toISOString();
    safeWriteJson(STORAGE_KEY, db);
    return db;
  }

  function reset() {
    const freshDb = createSeedData();
    save(freshDb);
    return freshDb;
  }

  /**
   * Berlangganan event perubahan localStorage dari tab lain (sinkronisasi realtime
   * antara tab index.html dan tab admin.html).
   */
  function subscribe(callback, options) {
    if (typeof callback !== "function") {
      return function noop() {};
    }
    const keysToWatch =
      options && Array.isArray(options.keys) && options.keys.length > 0
        ? options.keys
        : [STORAGE_KEY, USER_SESSION_KEY, ADMIN_SESSION_KEY];

    const handler = (event) => {
      if (!event || !event.key || keysToWatch.includes(event.key)) {
        callback({
          key: event ? event.key : null,
          db: load()
        });
      }
    };

    global.addEventListener("storage", handler);
    return function unsubscribe() {
      global.removeEventListener("storage", handler);
    };
  }

  // --------------------------------------------------------------------------
  // Autentikasi & Sesi Terpisah (Penghuni vs Pengelola)
  // [CLOUD-READY: Auth] Ganti ke supabase.auth.signInWithPassword() atau JWT API.
  // --------------------------------------------------------------------------

  function getUserSession() {
    return safeReadJson(USER_SESSION_KEY);
  }

  function setUserSession(user) {
    if (!user) {
      clearUserSession();
      return null;
    }
    const session = {
      userId: user.id,
      ownerId: user.ownerId || DEFAULT_OWNER_ID,
      username: user.username,
      fullName: user.fullName,
      nickname: user.nickname || user.fullName,
      unitId: user.unitId || null,
      role: "tenant",
      loggedInAt: new Date().toISOString()
    };
    safeWriteJson(USER_SESSION_KEY, session);
    return session;
  }

  function clearUserSession() {
    try {
      global.localStorage.removeItem(USER_SESSION_KEY);
    } catch (err) {
      // Abaikan jika localStorage tidak dapat diakses.
    }
  }

  function authenticateUser(username, password) {
    const db = load();
    const cleanUsername = String(username || "").trim().toLowerCase();
    const cleanPassword = String(password || "");

    const matched = db.users.find(
      (user) =>
        user.username.toLowerCase() === cleanUsername &&
        user.password === cleanPassword
    );

    if (!matched) {
      return { ok: false, message: "Username atau kata sandi salah." };
    }
    if (!matched.isActive) {
      return {
        ok: false,
        message: "Akun tidak aktif. Silakan hubungi pengelola melalui WhatsApp."
      };
    }

    const session = setUserSession(matched);
    return { ok: true, session, user: matched };
  }

  function getAdminSession() {
    return safeReadJson(ADMIN_SESSION_KEY);
  }

  function setAdminSession(admin) {
    if (!admin) {
      clearAdminSession();
      return null;
    }
    const session = {
      adminId: admin.id,
      ownerId: admin.ownerId || DEFAULT_OWNER_ID,
      username: admin.username,
      name: admin.name || "Pengelola",
      role: "admin",
      loggedInAt: new Date().toISOString()
    };
    safeWriteJson(ADMIN_SESSION_KEY, session);
    return session;
  }

  function clearAdminSession() {
    try {
      global.localStorage.removeItem(ADMIN_SESSION_KEY);
    } catch (err) {
      // Abaikan jika localStorage tidak dapat diakses.
    }
  }

  function authenticateAdmin(username, password) {
    const db = load();
    const cleanUsername = String(username || "").trim().toLowerCase();
    const cleanPassword = String(password || "");

    const matched = db.admins.find(
      (admin) =>
        admin.username.toLowerCase() === cleanUsername &&
        admin.password === cleanPassword &&
        admin.isActive !== false
    );

    if (!matched) {
      return { ok: false, message: "Username atau kata sandi pengelola salah." };
    }

    const session = setAdminSession(matched);
    return { ok: true, session, admin: matched };
  }

  // Registrasi Service Worker yang aman (hanya jalan di http/https)
  function registerServiceWorker(swPath) {
    if (
      !("serviceWorker" in navigator) ||
      !global.location ||
      !/^https?:$/i.test(global.location.protocol)
    ) {
      return Promise.resolve(null);
    }
    return navigator.serviceWorker
      .register(swPath || "./sw.js")
      .catch(() => null);
  }

  // --------------------------------------------------------------------------
  // Ekspor Objek Global SiKontrakanDB
  // --------------------------------------------------------------------------

  global.SiKontrakanDB = {
    STORAGE_KEY,
    USER_SESSION_KEY,
    ADMIN_SESSION_KEY,
    DEFAULT_OWNER_ID,
    CONSTANTS,
    PLACEHOLDERS,

    // Penyimpanan utama & sinkronisasi tab
    load,
    save,
    reset,
    subscribe,
    createSeedData,

    // Sesi penghuni & pengelola (terpisah)
    getUserSession,
    setUserSession,
    clearUserSession,
    authenticateUser,
    getAdminSession,
    setAdminSession,
    clearAdminSession,
    authenticateAdmin,

    // Tagihan & notifikasi
    ensureFutureBills,
    pruneOldNotifications,
    addNotification,
    getTenantBillingSummary,

    // Helper gambar & utilitas
    createPlaceholderImage,
    compressImageToBase64,
    isSafeImageSrc,
    generateId,
    formatRupiah,
    formatTanggal,
    formatPeriod,
    getCurrentPeriod,
    addMonths,
    comparePeriod,
    escapeHtml,
    normalizePhone,
    buildWhatsAppUrl,
    registerServiceWorker
  };
})(window);