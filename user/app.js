/**
 * SiKontrakan V2 - Logika Portal Penghuni (user/app.js)
 * Terhubung ke window.SiKontrakanDB (shared/db.js) dan otomatis sinkron
 * antar-tab melalui event "storage" tanpa refresh manual.
 */

(function () {
  "use strict";

  const DB = window.SiKontrakanDB;
  if (!DB) {
    console.error("shared/db.js belum dimuat sebelum user/app.js.");
    return;
  }

  const MAX_PAY_MONTHS = 12;
  const MIN_REPORT_DESC = 10;

  const TAB_VIEWS = ["beranda", "status", "notifikasi", "profil"];
  const SUBPAGE_META = {
    detailTagihan: { title: "Detail Tagihan", parent: "beranda" },
    pembayaran: { title: "Pembayaran Sewa", parent: "detailTagihan" },
    laporKerusakan: { title: "Lapor Kerusakan", parent: "beranda" },
    riwayatPembayaran: { title: "Riwayat Pembayaran", parent: "profil" },
    riwayatLaporan: { title: "Riwayat Laporan", parent: "profil" }
  };

  // State UI sementara (tidak disimpan permanen di localStorage)
  const state = {
    currentView: "beranda",
    lastParentView: "beranda",
    notifFilter: "all",
    selectedBillIds: [],
    activePaymentMethod: "transfer", // "transfer" | "ewallet"
    paymentForm: {
      proofImage: "",
      proofLabel: "",
      note: "",
      isDemoProof: false
    },
    reportForm: {
      category: "Saluran Air",
      title: "",
      description: "",
      beforeImage: "",
      beforeLabel: "",
      isDemoProof: false
    },
    openModal: {
      type: null, // "payment" | "report" | "logout" | "lightbox"
      id: null
    }
  };

  // Referensi elemen DOM utama
  const el = {
    loginView: document.getElementById("loginView"),
    loginForm: document.getElementById("loginForm"),
    loginUsername: document.getElementById("loginUsername"),
    loginPassword: document.getElementById("loginPassword"),
    togglePasswordBtn: document.getElementById("togglePasswordBtn"),
    loginError: document.getElementById("loginError"),
    forgotPasswordLink: document.getElementById("forgotPasswordLink"),
    requestAccountLink: document.getElementById("requestAccountLink"),

    appShell: document.getElementById("appShell"),
    subpageHeader: document.getElementById("subpageHeader"),
    subpageBackBtn: document.getElementById("subpageBackBtn"),
    subpageTitle: document.getElementById("subpageTitle"),
    bottomNav: document.getElementById("bottomNav"),
    navNotifBadge: document.getElementById("navNotifBadge"),

    views: {
      beranda: document.getElementById("berandaView"),
      status: document.getElementById("statusView"),
      notifikasi: document.getElementById("notifikasiView"),
      profil: document.getElementById("profilView"),
      detailTagihan: document.getElementById("detailTagihanView"),
      pembayaran: document.getElementById("pembayaranView"),
      laporKerusakan: document.getElementById("laporKerusakanView"),
      riwayatPembayaran: document.getElementById("riwayatPembayaranView"),
      riwayatLaporan: document.getElementById("riwayatLaporanView")
    },

    paymentDetailModal: document.getElementById("paymentDetailModal"),
    paymentDetailBody: document.getElementById("paymentDetailBody"),
    closePaymentModalBtn: document.getElementById("closePaymentModalBtn"),

    reportDetailModal: document.getElementById("reportDetailModal"),
    reportDetailBody: document.getElementById("reportDetailBody"),
    closeReportModalBtn: document.getElementById("closeReportModalBtn"),

    logoutModal: document.getElementById("logoutModal"),
    cancelLogoutBtn: document.getElementById("cancelLogoutBtn"),
    confirmLogoutBtn: document.getElementById("confirmLogoutBtn"),

    lightboxModal: document.getElementById("lightboxModal"),
    lightboxImg: document.getElementById("lightboxImg"),
    lightboxCaption: document.getElementById("lightboxCaption"),
    closeLightboxBtn: document.getElementById("closeLightboxBtn"),

    toastContainer: document.getElementById("toastContainer")
  };

  // --------------------------------------------------------------------------
  // Ikon SVG Inline Ringkas
  // --------------------------------------------------------------------------

  const ICONS = {
    wa: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
    receipt: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2v20l3-2 3 2 2-2 2 2 3-2 3 2V2l-3 2-3-2-2 2-2-2-3 2-3-2z"/><path d="M8 9h8"/><path d="M8 13h6"/></svg>`,
    wrench: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4l-5.6 5.6a2 2 0 1 0 2.8 2.8l5.6-5.6a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.8-2.8 2.3-2.3z"/></svg>`,
    bell: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
    megaphone: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l18-5v12L3 13v-2z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>`,
    chevronRight: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>`,
    copy: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    upload: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
    bank: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21h18"/><path d="M3 10h18"/><path d="M12 3l9 7H3l9-7z"/><path d="M5 10v11"/><path d="M9 10v11"/><path d="M15 10v11"/><path d="M19 10v11"/></svg>`,
    qr: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M19 19h2v2h-2z"/><path d="M14 19h2"/><path d="M19 14h2v2"/></svg>`,
    checkCircle: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/></svg>`,
    lock: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
    logout: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
    eyeOpen: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
    eyeOff: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.94 10.94 0 0 1 12 5c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`
  };

  function getCompactLogoSvg() {
    return `
      <svg class="brand-logo" viewBox="0 0 64 64" width="38" height="38" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="rgba(255,255,255,0.16)"/>
        <path d="M32 14L12 30h6v18h28V30h6L32 14z" fill="#FFFFFF"/>
        <circle cx="32" cy="31.5" r="4" fill="#2D5A53"/>
        <path d="M30.2 34.5h3.6l1.1 7.5h-5.8l1.1-7.5z" fill="#2D5A53"/>
        <circle cx="46" cy="44" r="9" fill="#15803D" stroke="#FFFFFF" stroke-width="2.5"/>
        <path d="M42.2 44.2l2.6 2.6 5.2-5.2" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
  }

  function getWatermarkLogoSvg() {
    return `
      <svg class="notif-watermark" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M32 8L6 29h8v25h36V29h8L32 8z" fill="#2D5A53"/>
        <circle cx="32" cy="31" r="5" fill="#F7FAF9"/>
        <path d="M29.5 35h5l1.5 10h-8l1.5-10z" fill="#F7FAF9"/>
        <circle cx="49" cy="47" r="10" fill="#2D5A53" stroke="#F7FAF9" stroke-width="3"/>
        <path d="M44.5 47.2l3 3 6-6" fill="none" stroke="#F7FAF9" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
  }

  // --------------------------------------------------------------------------
  // Toast Kustom & Clipboard Aman
  // --------------------------------------------------------------------------

  function showToast(message, type) {
    const toast = document.createElement("div");
    const variant = type === "success" || type === "warning" || type === "danger" ? ` is-${type}` : "";
    toast.className = `toast${variant}`;
    toast.setAttribute("role", "status");
    toast.textContent = String(message || "");
    el.toastContainer.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add("is-leaving");
      window.setTimeout(() => {
        toast.remove();
      }, 220);
    }, 3000);
  }

  function copyToClipboard(text, label) {
    const cleanText = String(text || "").trim();
    if (!cleanText) return;

    const onSuccess = () => showToast(`${label || "Teks"} berhasil disalin.`, "success");
    const onFail = () => showToast("Gagal menyalin. Salin secara manual.", "danger");

    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function" && window.isSecureContext) {
      navigator.clipboard.writeText(cleanText).then(onSuccess).catch(() => fallbackCopy(cleanText, onSuccess, onFail));
      return;
    }
    fallbackCopy(cleanText, onSuccess, onFail);
  }

  function fallbackCopy(text, onSuccess, onFail) {
    try {
      const temp = document.createElement("textarea");
      temp.value = text;
      temp.setAttribute("readonly", "");
      temp.style.position = "fixed";
      temp.style.left = "-9999px";
      document.body.appendChild(temp);
      temp.select();
      const copied = document.execCommand("copy");
      temp.remove();
      if (copied) onSuccess();
      else onFail();
    } catch (err) {
      onFail();
    }
  }

  // --------------------------------------------------------------------------
  // Helper Konteks Data Penghuni Saat Ini
  // --------------------------------------------------------------------------

  function getContext() {
    const db = DB.load();
    const session = DB.getUserSession();
    if (!session || !session.userId) {
      return { db, session: null, user: null, unit: null, summary: null };
    }
    const user = db.users.find((u) => u.id === session.userId) || null;
    if (!user || !user.isActive) {
      return { db, session, user: null, unit: null, summary: null, invalidSession: true };
    }
    const unit = db.units.find((un) => un.id === user.unitId) || null;
    const summary = DB.getTenantBillingSummary(db, user.id);
    return { db, session, user, unit, summary };
  }

  function getPayableQueue(summary) {
    if (!summary) return [];
    return [...(summary.dueBills || []), ...(summary.futureBills || [])].sort((a, b) =>
      DB.comparePeriod(a.period, b.period)
    );
  }

  function getUserNotifications(db, userId) {
    return (db.notifications || [])
      .filter((n) => n.recipientRole === "tenant" && (!n.recipientId || n.recipientId === userId))
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }

  function getUnreadCount(db, userId) {
    return getUserNotifications(db, userId).filter((n) => !n.isRead).length;
  }

  function getActiveAnnouncements(db) {
    return (db.announcements || [])
      .filter((a) => a.isActive !== false)
      .sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
  }

  function getLastPaidPeriod(summary) {
    const paid = summary && Array.isArray(summary.paidBills) ? summary.paidBills : [];
    if (paid.length === 0) return null;
    const sorted = [...paid].sort((a, b) => DB.comparePeriod(a.period, b.period));
    return sorted[sorted.length - 1].period;
  }

  function formatRangeText(bills) {
    if (!bills || bills.length === 0) return "-";
    if (bills.length === 1) return DB.formatPeriod(bills[0].period);
    return `${DB.formatPeriod(bills[0].period, { short: true })} s/d ${DB.formatPeriod(bills[bills.length - 1].period, { short: true })}`;
  }

  function buildAdminWaLink(settings, user, unit, customMessage) {
    const phone = settings && settings.adminPhone ? settings.adminPhone : "6280000000000";
    let text = customMessage;
    if (!text) {
      if (user) {
        const unitLabel = unit ? unit.name : "Unit Sewa";
        text = `Halo Pengelola SiKontrakan, saya ${user.fullName} (${unitLabel}). Saya ingin bertanya terkait hunian/tagihan sewa.`;
      } else {
        text = "Halo Pengelola SiKontrakan, saya membutuhkan bantuan terkait akun penghuni.";
      }
    }
    return DB.buildWhatsAppUrl(phone, text);
  }

  function normalizePaymentStatus(rawStatus) {
    const val = String(rawStatus || "").toLowerCase();
    if (val === "disetujui" || val === "approved" || val === "lunas") {
      return { label: "Disetujui", badgeClass: "badge-success", key: "approved" };
    }
    if (val === "ditolak" || val === "rejected") {
      return { label: "Ditolak", badgeClass: "badge-danger", key: "rejected" };
    }
    return { label: "Dalam Antrean", badgeClass: "badge-warning", key: "pending" };
  }

  function normalizeReportStatus(rawStatus) {
    const val = String(rawStatus || "").toLowerCase();
    if (val === "selesai" || val === "done") {
      return { label: "Selesai", badgeClass: "badge-success", key: "done" };
    }
    if (val === "menunggu" || val === "waiting") {
      return { label: "Menunggu", badgeClass: "badge-warning", key: "waiting" };
    }
    return { label: "Sedang Diproses", badgeClass: "badge-warning", key: "in_progress" };
  }

  function getSafeImageOrFallback(src, fallback) {
    if (DB.isSafeImageSrc(src)) return src;
    return fallback;
  }

  function getInitials(name) {
    const parts = String(name || "P").trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "P";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  function syncLoginWaLinks() {
    const db = DB.load();
    const forgotUrl = DB.buildWhatsAppUrl(
      db.settings.adminPhone,
      "Halo Pengelola SiKontrakan, saya lupa kata sandi akun penghuni saya. Mohon bantuan untuk mereset kata sandi."
    );
    const registerUrl = DB.buildWhatsAppUrl(
      db.settings.adminPhone,
      "Halo Pengelola SiKontrakan, saya penghuni baru dan ingin meminta pembuatan akun aplikasi SiKontrakan."
    );
    el.forgotPasswordLink.href = forgotUrl;
    el.requestAccountLink.href = registerUrl;
  }

  // --------------------------------------------------------------------------
  // Sinkronisasi Seleksi Tagihan
  // --------------------------------------------------------------------------

  function syncSelectedBillIds(summary, autoSelectDue) {
    const queue = getPayableQueue(summary);
    const queueIds = queue.map((b) => b.id);
    const validSelected = state.selectedBillIds.filter((id) => queueIds.includes(id));

    // Pastikan pilihan selalu berurutan dari awal tanpa lompat bulan
    const contiguous = [];
    for (let i = 0; i < queue.length; i += 1) {
      if (validSelected.includes(queue[i].id)) {
        contiguous.push(queue[i].id);
      } else {
        break;
      }
    }

    if (contiguous.length === 0 && autoSelectDue) {
      if (summary.dueBills.length > 0) {
        state.selectedBillIds = summary.dueBills.slice(0, MAX_PAY_MONTHS).map((b) => b.id);
      } else if (queue.length > 0) {
        state.selectedBillIds = [queue[0].id];
      } else {
        state.selectedBillIds = [];
      }
    } else {
      state.selectedBillIds = contiguous.slice(0, MAX_PAY_MONTHS);
    }

    return queue.filter((b) => state.selectedBillIds.includes(b.id));
  }

  // --------------------------------------------------------------------------
  // Navigasi View & Sub-Halaman
  // --------------------------------------------------------------------------

  function navigateTo(viewName, options) {
    const opts = options || {};
    const ctx = getContext();

    if (!ctx.user) {
      showLogin();
      return;
    }

    if (viewName === "laporKerusakan" && !ctx.summary.canReportDamage) {
      showToast(ctx.summary.lockReason || "Lapor Kerusakan masih terkunci.", "warning");
      return;
    }

    if (viewName === "pembayaran" && ctx.summary.billingState === DB.CONSTANTS.BILL_STATUS.PENDING) {
      showToast("Pembayaran sebelumnya masih menunggu verifikasi pengelola.", "warning");
      return;
    }

    if (viewName === "detailTagihan") {
      if (opts.presetMonths) {
        const queue = getPayableQueue(ctx.summary);
        const count = Math.min(opts.presetMonths, MAX_PAY_MONTHS, queue.length);
        state.selectedBillIds = queue.slice(0, count).map((b) => b.id);
      } else if (opts.resetSelection) {
        state.selectedBillIds = [];
        syncSelectedBillIds(ctx.summary, true);
      } else {
        syncSelectedBillIds(ctx.summary, true);
      }
    }

    if (viewName === "pembayaran") {
      const selected = syncSelectedBillIds(ctx.summary, true);
      if (selected.length === 0) {
        showToast("Pilih minimal 1 bulan tagihan terlebih dahulu.", "warning");
        state.currentView = "detailTagihan";
      } else {
        state.currentView = "pembayaran";
      }
    } else {
      if (TAB_VIEWS.includes(viewName)) {
        state.lastParentView = viewName;
      }
      state.currentView = viewName;
    }

    renderApp();
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function showLogin() {
    closeAllModals();
    syncLoginWaLinks();
    el.appShell.hidden = true;
    el.loginView.hidden = false;
  }

  function updateNotifBadge(db, userId) {
    const count = getUnreadCount(db, userId);
    if (count > 0) {
      el.navNotifBadge.textContent = count > 99 ? "99+" : String(count);
      el.navNotifBadge.hidden = false;
    } else {
      el.navNotifBadge.hidden = true;
    }
  }

  function renderApp() {
    const ctx = getContext();
    if (ctx.invalidSession) {
      DB.clearUserSession();
      showToast("Sesi berakhir atau akun dinonaktifkan pengelola.", "warning");
      showLogin();
      return;
    }
    if (!ctx.user) {
      showLogin();
      return;
    }

    el.loginView.hidden = true;
    el.appShell.hidden = false;

    const isTab = TAB_VIEWS.includes(state.currentView);
    const meta = SUBPAGE_META[state.currentView];

    el.bottomNav.hidden = !isTab;
    el.subpageHeader.hidden = isTab;
    if (!isTab && meta) {
      el.subpageTitle.textContent = meta.title;
    }

    Object.keys(el.views).forEach((key) => {
      el.views[key].hidden = key !== state.currentView;
    });

    el.bottomNav.querySelectorAll(".nav-item").forEach((btn) => {
      const target = btn.dataset.nav;
      const active = isTab && target === state.currentView;
      btn.classList.toggle("is-active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });

    updateNotifBadge(ctx.db, ctx.user.id);

    switch (state.currentView) {
      case "beranda":
        renderBeranda(ctx);
        break;
      case "status":
        renderStatus(ctx);
        break;
      case "notifikasi":
        renderNotifikasi(ctx);
        break;
      case "profil":
        renderProfil(ctx);
        break;
      case "detailTagihan":
        renderDetailTagihan(ctx);
        break;
      case "pembayaran":
        renderPembayaran(ctx);
        break;
      case "laporKerusakan":
        renderLaporKerusakan(ctx);
        break;
      case "riwayatPembayaran":
        renderRiwayatPembayaran(ctx);
        break;
      case "riwayatLaporan":
        renderRiwayatLaporan(ctx);
        break;
      default:
        state.currentView = "beranda";
        renderBeranda(ctx);
    }

    refreshOpenModalIfNeeded(ctx);
  }

  // --------------------------------------------------------------------------
  // Render 1: Beranda (#berandaView)
  // --------------------------------------------------------------------------

  function renderBeranda(ctx) {
    const { db, user, unit, summary } = ctx;
    const esc = DB.escapeHtml;
    const waUrl = buildAdminWaLink(db.settings, user, unit);
    const announcements = getActiveAnnouncements(db);
    const latestAnn = announcements[0] || null;
    const unreadCount = getUnreadCount(db, user.id);
    const reportCount = (db.reports || []).filter((r) => r.tenantId === user.id).length;

    let badgeHtml = "";
    let stateClass = "state-paid";
    let amountLabel = "Total Tagihan Berjalan";
    let amountValue = DB.formatRupiah(0);
    let statusNote = "";
    let actionsHtml = "";

    if (summary.billingState === DB.CONSTANTS.BILL_STATUS.UNPAID) {
      stateClass = "state-unpaid";
      badgeHtml = `<span class="badge badge-danger"><span class="badge-dot"></span>Belum Bayar</span>`;
      amountLabel = `Total Tagihan (${summary.dueBills.length} bulan)`;
      amountValue = DB.formatRupiah(summary.totalDueAmount);
      statusNote = `Periode: ${formatRangeText(summary.dueBills)}. Lunasi tagihan untuk membuka fitur Lapor Kerusakan.`;
      actionsHtml = `
        <button type="button" class="btn btn-primary btn-block" data-action="go-pay-due">Bayar Sekarang</button>
        <button type="button" class="btn btn-secondary btn-block" data-action="go-detail-bills">Lihat Detail Tagihan</button>
        <a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-soft btn-block wa-btn-full">
          ${ICONS.wa} Hubungi Pengelola
        </a>
      `;
    } else if (summary.billingState === DB.CONSTANTS.BILL_STATUS.PENDING) {
      stateClass = "state-pending";
      badgeHtml = `<span class="badge badge-warning"><span class="badge-dot"></span>Dalam Antrean</span>`;
      amountLabel = "Menunggu Verifikasi Pengelola";
      amountValue = DB.formatRupiah(summary.totalPendingAmount);
      const pendingPeriods = summary.pendingBills.map((b) => b.period).sort(DB.comparePeriod);
      const rangeInfo =
        pendingPeriods.length === 1
          ? DB.formatPeriod(pendingPeriods[0])
          : pendingPeriods.length > 1
          ? `${DB.formatPeriod(pendingPeriods[0], { short: true })} s/d ${DB.formatPeriod(pendingPeriods[pendingPeriods.length - 1], { short: true })}`
          : "sedang diproses";
      statusNote = `Bukti pembayaran periode ${rangeInfo} sedang diperiksa. Fitur Lapor Kerusakan terbuka setelah pembayaran disetujui.`;
      actionsHtml = `
        <button type="button" class="btn btn-primary btn-block" disabled>Pembayaran Dalam Antrean</button>
        <button type="button" class="btn btn-secondary btn-block" data-action="go-detail-bills">Lihat Detail Tagihan</button>
        <a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-soft btn-block wa-btn-full">
          ${ICONS.wa} Hubungi Pengelola
        </a>
      `;
    } else {
      stateClass = "state-paid";
      badgeHtml = `<span class="badge badge-success"><span class="badge-dot"></span>Lunas</span>`;
      const lastPaid = getLastPaidPeriod(summary);
      amountLabel = "Status Tagihan Sewa";
      amountValue = DB.formatRupiah(0);
      statusNote = lastPaid
        ? `Lunas s/d ${DB.formatPeriod(lastPaid)}. Terima kasih telah membayar tepat waktu.`
        : "Tidak ada tagihan tertunggak saat ini.";
      actionsHtml = `
        <button type="button" class="btn btn-primary btn-block" data-action="go-pay-advance">Bayar Sewa Dimuka</button>
        <button type="button" class="btn btn-secondary btn-block" data-action="go-detail-bills">Lihat Detail Tagihan</button>
        <div class="btn-grid-2">
          <button type="button" class="btn btn-soft" data-action="go-report">${ICONS.wrench} Lapor Kerusakan</button>
          <a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary wa-btn-full">
            ${ICONS.wa} Hubungi Pengelola
          </a>
        </div>
      `;
    }

    const annHtml = latestAnn
      ? `
        <article class="announcement-banner" aria-label="Pengumuman Layanan Terbaru">
          <div class="announcement-icon">${ICONS.megaphone}</div>
          <div>
            <p class="announcement-title">${esc(latestAnn.title || "Pengumuman Layanan")}</p>
            <p class="announcement-text">${esc(latestAnn.content)}</p>
          </div>
        </article>
      `
      : "";

    el.views.beranda.innerHTML = `
      <header class="home-hero">
        <div class="home-hero-top">
          <div class="brand-lockup brand-lockup-compact">
            ${getCompactLogoSvg()}
            <div class="brand-text">
              <span class="brand-wordmark">sikontrakan</span>
              <span class="brand-tagline">Portal Penghuni</span>
            </div>
          </div>
          <span class="hero-period-pill">${esc(DB.formatPeriod(summary.currentPeriod, { short: true }))}</span>
        </div>
        <div>
          <h1 class="home-greeting-name">Halo, ${esc(user.nickname || user.fullName)}</h1>
          <p class="home-greeting-unit">${esc(unit ? `${unit.name} • Tarif ${DB.formatRupiah(unit.rentPrice)}/bln` : "Unit belum terhubung")}</p>
        </div>
      </header>

      <article class="card billing-status-card ${stateClass}">
        <div class="row-between">
          <span class="billing-amount-label">${esc(amountLabel)}</span>
          ${badgeHtml}
        </div>
        <div>
          <p class="billing-amount-value tabular">${esc(amountValue)}</p>
          <p class="billing-status-note">${esc(statusNote)}</p>
        </div>
        <div class="stack-1">
          ${actionsHtml}
        </div>
      </article>

      ${annHtml}

      <div class="quick-summary-grid">
        <button type="button" class="summary-tile" data-action="go-notif">
          <span class="summary-tile-label">Notifikasi Baru</span>
          <span class="summary-tile-val tabular">${esc(unreadCount)} belum dibaca</span>
        </button>
        <button type="button" class="summary-tile" data-action="go-report-history">
          <span class="summary-tile-label">Riwayat Laporan</span>
          <span class="summary-tile-val tabular">${esc(reportCount)} laporan</span>
        </button>
      </div>
    `;

    el.views.beranda.querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.action;
        if (action === "go-pay-due") {
          state.selectedBillIds = summary.dueBills.slice(0, MAX_PAY_MONTHS).map((b) => b.id);
          navigateTo("pembayaran");
        } else if (action === "go-pay-advance") {
          navigateTo("detailTagihan", { resetSelection: true });
        } else if (action === "go-detail-bills") {
          navigateTo("detailTagihan", { resetSelection: true });
        } else if (action === "go-report") {
          navigateTo("laporKerusakan");
        } else if (action === "go-notif") {
          navigateTo("notifikasi");
        } else if (action === "go-report-history") {
          navigateTo("riwayatLaporan");
        }
      });
    });
  }

  // --------------------------------------------------------------------------
  // Render 2: Detail Tagihan (#detailTagihanView)
  // --------------------------------------------------------------------------

  function renderDetailTagihan(ctx) {
    const { user, unit, summary } = ctx;
    const esc = DB.escapeHtml;
    const queue = getPayableQueue(summary);
    const hasPending = summary.billingState === DB.CONSTANTS.BILL_STATUS.PENDING;
    const selectedBills = hasPending ? [] : syncSelectedBillIds(summary, false);
    const selectedIdSet = new Set(selectedBills.map((b) => b.id));
    const totalAmount = selectedBills.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);
    const lastSelectedIndex = selectedBills.length - 1;

    const renderBillRow = (bill, groupType) => {
      const isSelected = selectedIdSet.has(bill.id);
      const isSelectable = !hasPending && (groupType === "unpaid" || groupType === "future");
      const queueIdx = queue.findIndex((q) => q.id === bill.id);
      const statusBadge =
        groupType === "paid"
          ? `<span class="badge badge-success">Lunas</span>`
          : groupType === "pending"
          ? `<span class="badge badge-warning">Dalam Antrean</span>`
          : groupType === "unpaid"
          ? `<span class="badge badge-danger">Belum Bayar</span>`
          : `<span class="badge badge-neutral">Mendatang</span>`;

      const metaText =
        groupType === "paid"
          ? `Dibayar ${DB.formatTanggal(bill.paidAt, { short: true })}`
          : `Jatuh tempo ${DB.formatTanggal(bill.dueDate, { short: true })}`;

      if (!isSelectable) {
        return `
          <div class="bill-item is-${groupType}">
            <div class="bill-info">
              <p class="bill-period">${esc(DB.formatPeriod(bill.period))}</p>
              <p class="bill-meta">${esc(metaText)}</p>
            </div>
            <div class="bill-right">
              <span class="bill-amount tabular">${esc(DB.formatRupiah(bill.amount))}</span>
              ${statusBadge}
            </div>
          </div>
        `;
      }

      return `
        <label class="bill-item is-selectable is-${groupType}${isSelected ? " is-selected" : ""}">
          <input
            type="checkbox"
            class="bill-checkbox"
            data-bill-index="${esc(queueIdx)}"
            ${isSelected ? "checked" : ""}
          >
          <div class="bill-info">
            <p class="bill-period">${esc(DB.formatPeriod(bill.period))}</p>
            <p class="bill-meta">${esc(metaText)}</p>
          </div>
          <div class="bill-right">
            <span class="bill-amount tabular">${esc(DB.formatRupiah(bill.amount))}</span>
            ${statusBadge}
          </div>
        </label>
      `;
    };

    const presetHtml = DB.CONSTANTS.ADVANCE_MONTH_PRESETS.map((months) => {
      const disabled = hasPending || queue.length < months;
      const isActive = !hasPending && selectedBills.length === months;
      return `
        <button type="button" class="preset-btn${isActive ? " is-active" : ""}" data-preset="${esc(months)}" ${disabled ? "disabled" : ""}>
          ${esc(months)} Bulan
        </button>
      `;
    }).join("");

    const paidSorted = [...summary.paidBills].sort((a, b) => DB.comparePeriod(b.period, a.period));

    const pendingBanner = hasPending
      ? `<div class="note-box-inline">Terdapat pembayaran yang sedang menunggu verifikasi pengelola. Anda belum dapat membuat pengajuan pembayaran baru sampai pengajuan sebelumnya selesai diproses.</div>`
      : `<div class="note-box-inline is-info">Pemilihan bulan harus berurutan secara kronologis. Tagihan belum bayar wajib tercentang lebih dulu sebelum bulan mendatang (maks. 12 bulan per transaksi).</div>`;

    el.views.detailTagihan.innerHTML = `
      <div class="card stack-1">
        <div class="row-between">
          <div>
            <p class="section-title">${esc(unit ? unit.name : "Unit Sewa")}</p>
            <p class="section-subtitle">${esc(user.fullName)} • ${esc(DB.formatRupiah(unit ? unit.rentPrice : 0))}/bulan</p>
          </div>
        </div>
        ${pendingBanner}
      </div>

      <div class="card stack-1">
        <p class="section-title">Pilih Cepat Bayar Dimuka</p>
        <p class="field-hint">Otomatis mencentang bulan berurutan dari tagihan paling awal (hingga 1 tahun).</p>
        <div class="preset-row">${presetHtml}</div>
      </div>

      ${
        summary.dueBills.length > 0
          ? `
        <div class="bill-group">
          <div class="bill-group-header">
            <h2 class="section-title">Belum Bayar (${esc(summary.dueBills.length)})</h2>
            <span class="badge badge-danger">${esc(DB.formatRupiah(summary.totalDueAmount))}</span>
          </div>
          <div class="stack-1">
            ${summary.dueBills.map((b) => renderBillRow(b, "unpaid")).join("")}
          </div>
        </div>
      `
          : ""
      }

      ${
        summary.pendingBills.length > 0
          ? `
        <div class="bill-group">
          <div class="bill-group-header">
            <h2 class="section-title">Menunggu Verifikasi (${esc(summary.pendingBills.length)})</h2>
            <span class="badge badge-warning">Dalam Antrean</span>
          </div>
          <div class="stack-1">
            ${summary.pendingBills.map((b) => renderBillRow(b, "pending")).join("")}
          </div>
        </div>
      `
          : ""
      }

      <div class="bill-group">
        <div class="bill-group-header">
          <h2 class="section-title">Mendatang / Bayar Dimuka (${esc(summary.futureBills.length)})</h2>
        </div>
        <div class="stack-1">
          ${
            summary.futureBills.length > 0
              ? summary.futureBills.map((b) => renderBillRow(b, "future")).join("")
              : `<div class="card muted">Belum ada tagihan mendatang yang tersedia.</div>`
          }
        </div>
      </div>

      <div class="bill-group">
        <div class="bill-group-header">
          <h2 class="section-title">Sudah Dibayar (${esc(paidSorted.length)})</h2>
        </div>
        <div class="stack-1">
          ${
            paidSorted.length > 0
              ? paidSorted.map((b) => renderBillRow(b, "paid")).join("")
              : `<div class="card muted">Belum ada tagihan yang lunas.</div>`
          }
        </div>
      </div>

      <div class="sticky-checkout">
        <div class="sticky-summary-row">
          <div>
            <p class="sticky-summary-label">${esc(selectedBills.length)} bulan dipilih</p>
            <p class="sticky-summary-range">${esc(selectedBills.length > 0 ? formatRangeText(selectedBills) : "Belum ada bulan dipilih")}</p>
          </div>
          <p class="sticky-summary-total tabular">${esc(DB.formatRupiah(totalAmount))}</p>
        </div>
        <button
          id="proceedToPayBtn"
          type="button"
          class="btn btn-primary btn-block"
          ${hasPending || selectedBills.length === 0 ? "disabled" : ""}
        >
          ${hasPending ? "Menunggu Verifikasi Pengelola" : "Lanjut ke Pembayaran"}
        </button>
      </div>
    `;

    el.views.detailTagihan.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const months = Number(btn.dataset.preset);
        const count = Math.min(months, MAX_PAY_MONTHS, queue.length);
        state.selectedBillIds = queue.slice(0, count).map((b) => b.id);
        renderDetailTagihan(ctx);
      });
    });

    el.views.detailTagihan.querySelectorAll("[data-bill-index]").forEach((checkbox) => {
      checkbox.addEventListener("change", () => {
        const idx = Number(checkbox.dataset.billIndex);
        if (checkbox.checked) {
          if (idx + 1 > MAX_PAY_MONTHS) {
            showToast(`Maksimal ${MAX_PAY_MONTHS} bulan dalam satu pembayaran.`, "warning");
            state.selectedBillIds = queue.slice(0, MAX_PAY_MONTHS).map((b) => b.id);
          } else {
            if (idx > lastSelectedIndex + 1) {
              showToast("Bulan sebelumnya ikut dicentang agar urutan pembayaran tetap kronologis.");
            }
            state.selectedBillIds = queue.slice(0, idx + 1).map((b) => b.id);
          }
        } else {
          // Hapus bulan ini dan seluruh bulan setelahnya agar tidak ada bulan lompat
          state.selectedBillIds = queue.slice(0, idx).map((b) => b.id);
        }
        renderDetailTagihan(ctx);
      });
    });

    const proceedBtn = document.getElementById("proceedToPayBtn");
    if (proceedBtn) {
      proceedBtn.addEventListener("click", () => {
        navigateTo("pembayaran");
      });
    }
  }

  // --------------------------------------------------------------------------
  // Render 3: Pembayaran (#pembayaranView)
  // --------------------------------------------------------------------------

  function renderPembayaran(ctx) {
    const { db, user, unit, summary } = ctx;
    const esc = DB.escapeHtml;

    if (summary.billingState === DB.CONSTANTS.BILL_STATUS.PENDING) {
      showToast("Pembayaran Anda sedang menunggu verifikasi pengelola.", "warning");
      state.currentView = "beranda";
      renderApp();
      return;
    }

    const queue = getPayableQueue(summary);
    const maxCount = Math.min(MAX_PAY_MONTHS, queue.length);
    const selectedBills = syncSelectedBillIds(summary, true);

    if (selectedBills.length === 0) {
      el.views.pembayaran.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">${ICONS.checkCircle}</div>
          <p class="empty-state-title">Tidak Ada Tagihan Tersedia</p>
          <p class="empty-state-desc">Seluruh tagihan yang tersedia sudah lunas atau sedang menunggu verifikasi.</p>
          <button type="button" class="btn btn-primary" data-action="back-home">Kembali ke Beranda</button>
        </div>
      `;
      el.views.pembayaran.querySelector("[data-action='back-home']").addEventListener("click", () => navigateTo("beranda"));
      return;
    }

    const count = selectedBills.length;
    const unitPrice = Number(unit ? unit.rentPrice : selectedBills[0].amount) || 0;
    const totalAmount = selectedBills.reduce((sum, b) => sum + (Number(b.amount) || unitPrice), 0);
    const hasCustomQris = DB.isSafeImageSrc(db.settings.qrisImage);
    const qrSrc = hasCustomQris ? db.settings.qrisImage : DB.PLACEHOLDERS.qris;
    const qrCaption = hasCustomQris ? "Kode QRIS Pengelola" : "Placeholder QR (Demo)";

    const methodDetailsHtml =
      state.activePaymentMethod === "transfer"
        ? `
          <div class="account-info-box">
            <span class="field-hint">Transfer Bank ke rekening pengelola:</span>
            <p class="section-title">${esc(db.settings.bankName || "Bank Contoh")}</p>
            <div class="account-copy-row">
              <span class="account-number tabular">${esc(db.settings.bankAccount || "-")}</span>
              <button type="button" class="btn btn-secondary btn-sm" id="copyBankBtn">${ICONS.copy} Salin</button>
            </div>
            <p class="field-hint">Atas nama: <strong>${esc(db.settings.bankHolder || "Nama Pemilik")}</strong></p>
          </div>
        `
        : `
          <div class="account-info-box">
            <span class="field-hint">Kirim lewat E-Wallet / Scan QRIS:</span>
            <p class="section-title">${esc(db.settings.ewalletProvider || "E-Wallet Contoh")}</p>
            <div class="account-copy-row">
              <span class="account-number tabular">${esc(db.settings.ewalletPhone || "-")}</span>
              <button type="button" class="btn btn-secondary btn-sm" id="copyEwalletBtn">${ICONS.copy} Salin</button>
            </div>
            <div class="qr-preview-wrap">
              <img
                id="payQrPreviewImg"
                class="qr-preview-img"
                src="${esc(qrSrc)}"
                alt="${esc(qrCaption)}"
              >
              <span class="field-hint">${hasCustomQris ? "Ketuk gambar QR untuk memperbesar." : "Placeholder QR demo — pengelola dapat mengunggah QRIS asli di Pengaturan."}</span>
            </div>
          </div>
        `;

    const hasProof = DB.isSafeImageSrc(state.paymentForm.proofImage);
    const proofPreviewHtml = hasProof
      ? `
        <div class="upload-preview">
          <img id="paymentProofPreviewImg" src="${esc(state.paymentForm.proofImage)}" alt="Pratinjau bukti pembayaran">
          <div class="upload-preview-bar">
            <span>${esc(state.paymentForm.proofLabel || "Bukti siap dikirim")}</span>
            <button type="button" class="btn btn-danger-outline btn-sm" id="removePaymentProofBtn">Hapus</button>
          </div>
        </div>
      `
      : "";

    el.views.pembayaran.innerHTML = `
      <div class="card stack-2">
        <div class="field">
          <span class="field-label">Durasi Pembayaran</span>
          <div class="month-stepper">
            <button type="button" class="stepper-btn" id="stepMinusBtn" aria-label="Kurangi bulan" ${count <= 1 ? "disabled" : ""}>−</button>
            <div class="stepper-display">
              <div class="stepper-value tabular">${esc(count)} Bulan</div>
              <div class="stepper-sub">${esc(formatRangeText(selectedBills))}</div>
            </div>
            <button type="button" class="stepper-btn" id="stepPlusBtn" aria-label="Tambah bulan" ${count >= maxCount ? "disabled" : ""}>+</button>
          </div>
          <p class="field-hint">Pembayaran dimulai dari periode paling awal yang belum lunas. Maks. ${esc(MAX_PAY_MONTHS)} bulan.</p>
        </div>

        <div class="locked-total-box" aria-live="polite">
          <span class="field-hint">Total Pembayaran (Terkunci Otomatis)</span>
          <span class="locked-total-value tabular">${esc(DB.formatRupiah(totalAmount))}</span>
          <span class="locked-total-formula tabular">${esc(count)} bulan × ${esc(DB.formatRupiah(unitPrice))}</span>
        </div>
      </div>

      <div class="card stack-2">
        <span class="section-title">Pilih Metode Pembayaran</span>
        <div class="method-tabs" role="tablist" aria-label="Metode pembayaran">
          <button type="button" role="tab" aria-selected="${state.activePaymentMethod === "transfer"}" class="method-tab${state.activePaymentMethod === "transfer" ? " is-active" : ""}" data-method="transfer">
            ${ICONS.bank} Transfer Bank
          </button>
          <button type="button" role="tab" aria-selected="${state.activePaymentMethod === "ewallet"}" class="method-tab${state.activePaymentMethod === "ewallet" ? " is-active" : ""}" data-method="ewallet">
            ${ICONS.qr} E-Wallet / QR
          </button>
        </div>
        ${methodDetailsHtml}
        <p class="field-hint">Pembayaran tunai (cash) dicatat langsung beserta nota fisiknya oleh pengelola.</p>
      </div>

      <div class="card stack-2">
        <span class="section-title">Unggah Bukti Pembayaran</span>
        <div class="upload-box">
          <input id="paymentProofInput" class="upload-file-input" type="file" accept="image/*">
          <div class="btn-grid-2">
            <label for="paymentProofInput" class="btn btn-secondary btn-sm">${ICONS.upload} Pilih Foto</label>
            <button type="button" id="useDemoPaymentProofBtn" class="btn btn-soft btn-sm">Pakai Contoh Demo</button>
          </div>
          <p class="field-hint">Foto otomatis dikompresi (maks. lebar 800px) agar ringan disimpan.</p>
          ${proofPreviewHtml}
        </div>

        <div class="field">
          <label class="field-label" for="paymentNoteInput">Catatan (Opsional)</label>
          <textarea
            id="paymentNoteInput"
            class="textarea"
            rows="2"
            placeholder="Contoh: Transfer dari rekening a.n. Budiyawan"
          >${esc(state.paymentForm.note)}</textarea>
        </div>

        <button type="button" id="submitPaymentBtn" class="btn btn-primary btn-block">
          Konfirmasi Pembayaran
        </button>
      </div>
    `;

    document.getElementById("stepMinusBtn").addEventListener("click", () => {
      if (count > 1) {
        state.selectedBillIds = queue.slice(0, count - 1).map((b) => b.id);
        renderPembayaran(ctx);
      }
    });

    document.getElementById("stepPlusBtn").addEventListener("click", () => {
      if (count < maxCount) {
        state.selectedBillIds = queue.slice(0, count + 1).map((b) => b.id);
        renderPembayaran(ctx);
      }
    });

    el.views.pembayaran.querySelectorAll("[data-method]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activePaymentMethod = btn.dataset.method === "ewallet" ? "ewallet" : "transfer";
        renderPembayaran(ctx);
      });
    });

    const copyBankBtn = document.getElementById("copyBankBtn");
    if (copyBankBtn) {
      copyBankBtn.addEventListener("click", () => copyToClipboard(db.settings.bankAccount, "Nomor rekening"));
    }
    const copyEwalletBtn = document.getElementById("copyEwalletBtn");
    if (copyEwalletBtn) {
      copyEwalletBtn.addEventListener("click", () => copyToClipboard(db.settings.ewalletPhone, "Nomor e-wallet"));
    }
    const payQrImg = document.getElementById("payQrPreviewImg");
    if (payQrImg) {
      payQrImg.addEventListener("click", () => openLightbox(qrSrc, qrCaption));
    }

    const proofInput = document.getElementById("paymentProofInput");
    proofInput.addEventListener("change", async () => {
      const file = proofInput.files && proofInput.files[0];
      if (!file) return;
      try {
        const compressed = await DB.compressImageToBase64(file, { maxWidth: 800, quality: 0.72 });
        state.paymentForm.proofImage = compressed;
        state.paymentForm.proofLabel = file.name || "Foto bukti terkompresi";
        state.paymentForm.isDemoProof = false;
        showToast("Foto bukti berhasil dikompresi.", "success");
        renderPembayaran(ctx);
      } catch (err) {
        showToast(err.message || "Gagal memproses foto bukti.", "danger");
      }
    });

    document.getElementById("useDemoPaymentProofBtn").addEventListener("click", () => {
      state.paymentForm.proofImage = DB.PLACEHOLDERS.attachment;
      state.paymentForm.proofLabel = "Contoh Lampiran (Demo)";
      state.paymentForm.isDemoProof = true;
      showToast("Contoh lampiran demo dipasang.");
      renderPembayaran(ctx);
    });

    const proofPreviewImg = document.getElementById("paymentProofPreviewImg");
    if (proofPreviewImg) {
      proofPreviewImg.addEventListener("click", () => openLightbox(state.paymentForm.proofImage, state.paymentForm.proofLabel || "Bukti Pembayaran"));
    }

    const removeProofBtn = document.getElementById("removePaymentProofBtn");
    if (removeProofBtn) {
      removeProofBtn.addEventListener("click", () => {
        state.paymentForm.proofImage = "";
        state.paymentForm.proofLabel = "";
        state.paymentForm.isDemoProof = false;
        renderPembayaran(ctx);
      });
    }

    const noteInput = document.getElementById("paymentNoteInput");
    noteInput.addEventListener("input", () => {
      state.paymentForm.note = noteInput.value;
    });

    document.getElementById("submitPaymentBtn").addEventListener("click", () => {
      submitPayment();
    });
  }

  function submitPayment() {
    const freshDb = DB.load();
    const session = DB.getUserSession();
    const user = session ? freshDb.users.find((u) => u.id === session.userId && u.isActive) : null;
    if (!user) {
      showLogin();
      return;
    }

    const unit = freshDb.units.find((un) => un.id === user.unitId) || null;
    const summary = DB.getTenantBillingSummary(freshDb, user.id);

    if (summary.billingState === DB.CONSTANTS.BILL_STATUS.PENDING) {
      showToast("Sudah ada pembayaran menunggu verifikasi pengelola.", "warning");
      navigateTo("beranda");
      return;
    }

    const queue = getPayableQueue(summary);
    const chosenBills = queue.filter((b) => state.selectedBillIds.includes(b.id));
    if (chosenBills.length === 0) {
      showToast("Silakan pilih bulan tagihan terlebih dahulu.", "warning");
      navigateTo("detailTagihan", { resetSelection: true });
      return;
    }

    if (!DB.isSafeImageSrc(state.paymentForm.proofImage)) {
      showToast("Unggah bukti pembayaran atau gunakan Contoh Demo terlebih dahulu.", "warning");
      return;
    }

    const method =
      state.activePaymentMethod === "ewallet"
        ? DB.CONSTANTS.PAYMENT_METHOD.EWALLET
        : DB.CONSTANTS.PAYMENT_METHOD.TRANSFER;
    const methodLabel = state.activePaymentMethod === "ewallet" ? "E-Wallet / QRIS" : "Transfer Bank";
    const totalAmount = chosenBills.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);
    const periods = chosenBills.map((b) => b.period);
    const billIds = chosenBills.map((b) => b.id);
    const nowIso = new Date().toISOString();
    const paymentId = DB.generateId("pay");

    // Simpan dengan status konstanta shared/db.js ("menunggu") agar sinkron dengan getTenantBillingSummary
    freshDb.payments.unshift({
      id: paymentId,
      ownerId: user.ownerId || freshDb.ownerId || DB.DEFAULT_OWNER_ID,
      tenantId: user.id,
      tenantName: user.fullName,
      unitId: user.unitId,
      unitName: unit ? unit.name : "-",
      billIds,
      periods,
      monthCount: chosenBills.length,
      totalAmount,
      method,
      methodLabel,
      proofImage: state.paymentForm.proofImage,
      note: String(state.paymentForm.note || "").trim(),
      adminNote: "",
      status: DB.CONSTANTS.PAYMENT_STATUS.PENDING,
      recordedBy: "tenant",
      verifiedBy: null,
      createdAt: nowIso,
      verifiedAt: null
    });

    freshDb.bills.forEach((bill) => {
      if (billIds.includes(bill.id)) {
        bill.status = DB.CONSTANTS.BILL_STATUS.PENDING;
        bill.paymentId = paymentId;
        bill.tenantId = user.id;
      }
    });

    DB.addNotification(freshDb, {
      ownerId: user.ownerId || freshDb.ownerId,
      recipientRole: "tenant",
      recipientId: user.id,
      type: "payment",
      title: "Pembayaran Dalam Antrean",
      message: `Pembayaran ${chosenBills.length} bulan (${formatRangeText(chosenBills)}) sebesar ${DB.formatRupiah(totalAmount)} telah dikirim dan menunggu verifikasi pengelola.`,
      relatedId: paymentId,
      createdAt: nowIso
    });

    DB.addNotification(freshDb, {
      ownerId: user.ownerId || freshDb.ownerId,
      recipientRole: "admin",
      recipientId: null,
      type: "payment",
      title: "Pembayaran Baru Masuk",
      message: `${user.fullName} (${unit ? unit.name : "-"}) mengirim bukti ${methodLabel} untuk ${chosenBills.length} bulan (${DB.formatRupiah(totalAmount)}).`,
      relatedId: paymentId,
      createdAt: nowIso
    });

    try {
      DB.save(freshDb);
    } catch (err) {
      showToast(err.message || "Gagal menyimpan pembayaran.", "danger");
      return;
    }

    // Reset draft form pembayaran
    state.selectedBillIds = [];
    state.paymentForm = { proofImage: "", proofLabel: "", note: "", isDemoProof: false };

    showToast("Pembayaran berhasil dikirim dan menunggu verifikasi.", "success");
    navigateTo("beranda");
  }

  // --------------------------------------------------------------------------
  // Render 4: Status Unit (#statusView)
  // --------------------------------------------------------------------------

  function renderStatus(ctx) {
    const { db, user, unit, summary } = ctx;
    const esc = DB.escapeHtml;
    const waUrl = buildAdminWaLink(db.settings, user, unit);
    const announcements = getActiveAnnouncements(db);

    const annListHtml =
      announcements.length > 0
        ? announcements
            .map(
              (ann) => `
          <div class="announcement-banner">
            <div class="announcement-icon">${ICONS.megaphone}</div>
            <div>
              <p class="announcement-title">${esc(ann.title || "Pengumuman Layanan")}</p>
              <p class="announcement-text">${esc(ann.content)}</p>
              <p class="notif-time">${esc(DB.formatTanggal(ann.updatedAt || ann.createdAt))}</p>
            </div>
          </div>
        `
            )
            .join("")
        : `<div class="card muted">Belum ada pengumuman layanan aktif saat ini.</div>`;

    const reportActionHtml = summary.canReportDamage
      ? `<button type="button" class="btn btn-primary btn-block" id="statusReportBtn">${ICONS.wrench} Lapor Kerusakan</button>`
      : `<p class="report-lock-note">${ICONS.lock} ${esc(summary.lockReason || "Lapor Kerusakan terbuka saat seluruh tagihan lunas.")}</p>`;

    el.views.status.innerHTML = `
      <header class="page-header">
        <div>
          <h1 class="page-title">Status Unit</h1>
          <p class="page-subtitle">Informasi fasilitas dan pengumuman layanan</p>
        </div>
      </header>

      <article class="card stack-2">
        <div class="row-between">
          <div>
            <h2 class="section-title">${esc(unit ? unit.name : "Unit Sewa")}</h2>
            <p class="field-hint">Tarif sewa: ${esc(DB.formatRupiah(unit ? unit.rentPrice : 0))}/bulan</p>
          </div>
          <span class="badge ${summary.canReportDamage ? "badge-success" : summary.billingState === DB.CONSTANTS.BILL_STATUS.PENDING ? "badge-warning" : "badge-danger"}">
            ${summary.canReportDamage ? "Lunas" : summary.billingState === DB.CONSTANTS.BILL_STATUS.PENDING ? "Dalam Antrean" : "Belum Bayar"}
          </span>
        </div>

        <hr class="divider">

        <div class="info-list">
          <div class="info-row">
            <span class="info-label">Alamat Unit</span>
            <span class="info-value">${esc(unit ? unit.address : "-")}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Tanggal Masuk</span>
            <span class="info-value">${esc(DB.formatTanggal(user.moveInDate))}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Meteran Listrik</span>
            <div class="meter-copy-wrap">
              <span class="info-value tabular">${esc(unit ? unit.meterNumber : "-")}</span>
              ${
                unit && unit.meterNumber
                  ? `<button type="button" class="btn btn-secondary btn-sm" id="copyMeterBtn">${ICONS.copy} Salin Nomor</button>`
                  : ""
              }
            </div>
          </div>
          <div class="info-row">
            <span class="info-label">Luas Bangunan</span>
            <span class="info-value">${esc(unit ? unit.area : "-")}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Pompa Air</span>
            <span class="info-value">${esc(unit ? unit.waterPump : "-")}</span>
          </div>
        </div>
      </article>

      <div class="stack-1">
        <h2 class="section-title">Pengumuman Layanan</h2>
        ${annListHtml}
      </div>

      <div class="card stack-1">
        ${reportActionHtml}
        <a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-soft btn-block wa-btn-full">
          ${ICONS.wa} Hubungi Pengelola
        </a>
      </div>
    `;

    const copyMeterBtn = document.getElementById("copyMeterBtn");
    if (copyMeterBtn && unit) {
      copyMeterBtn.addEventListener("click", () => copyToClipboard(unit.meterNumber, "Nomor meteran"));
    }

    const reportBtn = document.getElementById("statusReportBtn");
    if (reportBtn) {
      reportBtn.addEventListener("click", () => navigateTo("laporKerusakan"));
    }
  }

  // --------------------------------------------------------------------------
  // Render 5: Lapor Kerusakan (#laporKerusakanView)
  // --------------------------------------------------------------------------

  function renderLaporKerusakan(ctx) {
    const { user, unit, summary } = ctx;
    const esc = DB.escapeHtml;

    if (!summary.canReportDamage) {
      showToast(summary.lockReason || "Lapor Kerusakan masih terkunci.", "warning");
      state.currentView = "beranda";
      renderApp();
      return;
    }

    const descLen = state.reportForm.description.trim().length;
    const isDescOk = descLen >= MIN_REPORT_DESC;
    const hasPhoto = DB.isSafeImageSrc(state.reportForm.beforeImage);
    const categories = ["Saluran Air", "Listrik", "Pintu & Jendela", "Atap & Dinding", "Pompa Air", "Lainnya"];

    el.views.laporKerusakan.innerHTML = `
      <div class="note-box-inline is-success">
        Seluruh tagihan Anda sudah lunas. Kirim laporan kerusakan beserta foto kondisi awal agar pengelola segera menindaklanjuti.
      </div>

      <form id="reportForm" class="card stack-2" novalidate>
        <div class="field">
          <label class="field-label" for="reportUnitInput">Unit Sewa</label>
          <input id="reportUnitInput" class="input" type="text" value="${esc(unit ? unit.name : "-")}" readonly>
        </div>

        <div class="field">
          <label class="field-label" for="reportNameInput">Nama Penghuni</label>
          <input id="reportNameInput" class="input" type="text" value="${esc(user.fullName)}" readonly>
        </div>

        <div class="field">
          <label class="field-label" for="reportCategorySelect">Kategori Kerusakan</label>
          <select id="reportCategorySelect" class="select">
            ${categories
              .map(
                (cat) => `<option value="${esc(cat)}"${state.reportForm.category === cat ? " selected" : ""}>${esc(cat)}</option>`
              )
              .join("")}
          </select>
        </div>

        <div class="field">
          <label class="field-label" for="reportTitleInput">Judul Singkat (Opsional)</label>
          <input
            id="reportTitleInput"
            class="input"
            type="text"
            maxlength="80"
            placeholder="Contoh: Pipa wastafel dapur merembes"
            value="${esc(state.reportForm.title)}"
          >
        </div>

        <div class="field">
          <div class="field-label-row">
            <label class="field-label" for="reportDescInput">Deskripsi Kerusakan</label>
            <span id="reportCharCounter" class="char-counter${isDescOk ? " is-ok" : " is-warn"}">${esc(descLen)} / min. ${esc(MIN_REPORT_DESC)} karakter</span>
          </div>
          <textarea
            id="reportDescInput"
            class="textarea"
            placeholder="Jelaskan lokasi dan kondisi kerusakan secara jelas (minimal 10 karakter)..."
          >${esc(state.reportForm.description)}</textarea>
        </div>

        <div class="field">
          <span class="field-label">Foto Kondisi Awal</span>
          <div class="upload-box">
            <input id="reportPhotoInput" class="upload-file-input" type="file" accept="image/*">
            <div class="btn-grid-2">
              <label for="reportPhotoInput" class="btn btn-secondary btn-sm">${ICONS.upload} Unggah Foto</label>
              <button type="button" id="useDemoReportPhotoBtn" class="btn btn-soft btn-sm">Pakai Contoh Demo</button>
            </div>
            <p class="field-hint">Saat perbaikan selesai, pengelola akan melampirkan foto hasil perbaikan sebagai validasi dua arah.</p>
            ${
              hasPhoto
                ? `
              <div class="upload-preview">
                <img id="reportPhotoPreviewImg" src="${esc(state.reportForm.beforeImage)}" alt="Pratinjau foto kondisi awal">
                <div class="upload-preview-bar">
                  <span>${esc(state.reportForm.beforeLabel || "Foto kondisi awal siap")}</span>
                  <button type="button" id="removeReportPhotoBtn" class="btn btn-danger-outline btn-sm">Hapus</button>
                </div>
              </div>
            `
                : ""
            }
          </div>
        </div>

        <button type="submit" class="btn btn-primary btn-block">Kirim Laporan Kerusakan</button>
      </form>
    `;

    const categoryEl = document.getElementById("reportCategorySelect");
    const titleEl = document.getElementById("reportTitleInput");
    const descEl = document.getElementById("reportDescInput");
    const counterEl = document.getElementById("reportCharCounter");

    categoryEl.addEventListener("change", () => {
      state.reportForm.category = categoryEl.value;
    });
    titleEl.addEventListener("input", () => {
      state.reportForm.title = titleEl.value;
    });
    descEl.addEventListener("input", () => {
      state.reportForm.description = descEl.value;
      const len = descEl.value.trim().length;
      counterEl.textContent = `${len} / min. ${MIN_REPORT_DESC} karakter`;
      counterEl.classList.toggle("is-ok", len >= MIN_REPORT_DESC);
      counterEl.classList.toggle("is-warn", len < MIN_REPORT_DESC);
    });

    const photoInput = document.getElementById("reportPhotoInput");
    photoInput.addEventListener("change", async () => {
      const file = photoInput.files && photoInput.files[0];
      if (!file) return;
      try {
        const compressed = await DB.compressImageToBase64(file, { maxWidth: 800, quality: 0.72 });
        state.reportForm.beforeImage = compressed;
        state.reportForm.beforeLabel = file.name || "Foto kondisi awal terkompresi";
        state.reportForm.isDemoProof = false;
        showToast("Foto kondisi awal berhasil dikompresi.", "success");
        renderLaporKerusakan(ctx);
      } catch (err) {
        showToast(err.message || "Gagal memproses foto.", "danger");
      }
    });

    document.getElementById("useDemoReportPhotoBtn").addEventListener("click", () => {
      state.reportForm.beforeImage = DB.PLACEHOLDERS.reportBefore;
      state.reportForm.beforeLabel = "Contoh Kondisi Awal (Demo)";
      state.reportForm.isDemoProof = true;
      showToast("Foto contoh kondisi awal dipasang.");
      renderLaporKerusakan(ctx);
    });

    const previewImg = document.getElementById("reportPhotoPreviewImg");
    if (previewImg) {
      previewImg.addEventListener("click", () =>
        openLightbox(state.reportForm.beforeImage, state.reportForm.beforeLabel || "Foto Kondisi Awal")
      );
    }

    const removeBtn = document.getElementById("removeReportPhotoBtn");
    if (removeBtn) {
      removeBtn.addEventListener("click", () => {
        state.reportForm.beforeImage = "";
        state.reportForm.beforeLabel = "";
        state.reportForm.isDemoProof = false;
        renderLaporKerusakan(ctx);
      });
    }

    document.getElementById("reportForm").addEventListener("submit", (event) => {
      event.preventDefault();
      submitDamageReport();
    });
  }

  function submitDamageReport() {
    const freshDb = DB.load();
    const session = DB.getUserSession();
    const user = session ? freshDb.users.find((u) => u.id === session.userId && u.isActive) : null;
    if (!user) {
      showLogin();
      return;
    }

    const summary = DB.getTenantBillingSummary(freshDb, user.id);
    if (!summary.canReportDamage) {
      showToast(summary.lockReason || "Lapor Kerusakan masih terkunci.", "warning");
      navigateTo("beranda");
      return;
    }

    const description = state.reportForm.description.trim();
    if (description.length < MIN_REPORT_DESC) {
      showToast(`Deskripsi kerusakan minimal ${MIN_REPORT_DESC} karakter.`, "warning");
      return;
    }

    if (!DB.isSafeImageSrc(state.reportForm.beforeImage)) {
      showToast("Unggah foto kondisi awal atau pakai contoh demo terlebih dahulu.", "warning");
      return;
    }

    const unit = freshDb.units.find((un) => un.id === user.unitId) || null;
    const category = state.reportForm.category || "Lainnya";
    const fallbackTitle = description.length > 42 ? `${description.slice(0, 42)}...` : description;
    const title = state.reportForm.title.trim() || fallbackTitle;
    const nowIso = new Date().toISOString();
    const reportId = DB.generateId("rep");

    freshDb.reports.unshift({
      id: reportId,
      ownerId: user.ownerId || freshDb.ownerId || DB.DEFAULT_OWNER_ID,
      tenantId: user.id,
      tenantName: user.fullName,
      unitId: user.unitId,
      unitName: unit ? unit.name : "-",
      title,
      description,
      category,
      status: "Sedang Diproses",
      beforeImage: state.reportForm.beforeImage,
      afterImage: "",
      adminNote: "",
      createdAt: nowIso,
      updatedAt: nowIso,
      resolvedAt: null
    });

    DB.addNotification(freshDb, {
      ownerId: user.ownerId || freshDb.ownerId,
      recipientRole: "tenant",
      recipientId: user.id,
      type: "report",
      title: "Laporan Kerusakan Terkirim",
      message: `Laporan "${title}" berhasil dikirim dengan status Sedang Diproses.`,
      relatedId: reportId,
      createdAt: nowIso
    });

    DB.addNotification(freshDb, {
      ownerId: user.ownerId || freshDb.ownerId,
      recipientRole: "admin",
      recipientId: null,
      type: "report",
      title: "Laporan Kerusakan Baru",
      message: `${user.fullName} (${unit ? unit.name : "-"}) melaporkan: ${title}.`,
      relatedId: reportId,
      createdAt: nowIso
    });

    try {
      DB.save(freshDb);
    } catch (err) {
      showToast(err.message || "Gagal menyimpan laporan kerusakan.", "danger");
      return;
    }

    state.reportForm = {
      category: "Saluran Air",
      title: "",
      description: "",
      beforeImage: "",
      beforeLabel: "",
      isDemoProof: false
    };

    showToast("Laporan kerusakan berhasil dikirim.", "success");
    navigateTo("riwayatLaporan");
  }

  // --------------------------------------------------------------------------
  // Render 6: Notifikasi (#notifikasiView)
  // --------------------------------------------------------------------------

  function renderNotifikasi(ctx) {
    const { db, user } = ctx;
    const esc = DB.escapeHtml;
    const allNotifs = getUserNotifications(db, user.id);
    const unreadCount = allNotifs.filter((n) => !n.isRead).length;

    const filtered = allNotifs.filter((n) => {
      if (state.notifFilter === "payment") return n.type === "payment";
      if (state.notifFilter === "report") return n.type === "report";
      if (state.notifFilter === "service") return n.type === "announcement" || n.type === "info";
      return true;
    });

    const filters = [
      { key: "all", label: "Semua" },
      { key: "payment", label: "Tagihan" },
      { key: "report", label: "Laporan" },
      { key: "service", label: "Layanan" }
    ];

    const listHtml =
      filtered.length > 0
        ? filtered
            .map((notif) => {
              const typeClass =
                notif.type === "payment"
                  ? "type-payment"
                  : notif.type === "report"
                  ? "type-report"
                  : "type-service";
              const iconSvg =
                notif.type === "payment"
                  ? ICONS.receipt
                  : notif.type === "report"
                  ? ICONS.wrench
                  : ICONS.megaphone;
              return `
                <button type="button" class="notif-card${notif.isRead ? "" : " is-unread"}" data-notif-id="${esc(notif.id)}">
                  <div class="notif-icon ${typeClass}">${iconSvg}</div>
                  <div class="notif-body">
                    <div class="notif-title-row">
                      <p class="notif-title">${esc(notif.title)}</p>
                      ${notif.isRead ? "" : `<span class="unread-dot" aria-label="Belum dibaca"></span>`}
                    </div>
                    <p class="notif-message">${esc(notif.message)}</p>
                    <p class="notif-time">${esc(DB.formatTanggal(notif.createdAt, { short: true, withTime: true }))}</p>
                  </div>
                </button>
              `;
            })
            .join("")
        : `
          <div class="empty-state">
            <div class="empty-state-icon">${ICONS.bell}</div>
            <p class="empty-state-title">Tidak Ada Notifikasi</p>
            <p class="empty-state-desc">Belum ada pembaruan untuk kategori yang dipilih.</p>
          </div>
        `;

    el.views.notifikasi.innerHTML = `
      ${getWatermarkLogoSvg()}
      <div class="notif-layer">
        <header class="page-header">
          <div>
            <h1 class="page-title">Notifikasi</h1>
            <p class="page-subtitle">${esc(unreadCount)} belum dibaca</p>
          </div>
          <button type="button" id="markAllReadBtn" class="btn btn-secondary btn-sm" ${unreadCount === 0 ? "disabled" : ""}>
            Tandai Dibaca
          </button>
        </header>

        <div class="filter-pills" role="tablist" aria-label="Filter notifikasi">
          ${filters
            .map(
              (f) => `
            <button type="button" role="tab" aria-selected="${state.notifFilter === f.key}" class="filter-pill${state.notifFilter === f.key ? " is-active" : ""}" data-filter="${esc(f.key)}">
              ${esc(f.label)}
            </button>
          `
            )
            .join("")}
        </div>

        <div class="stack-1">${listHtml}</div>

        <p class="auto-prune-note">Notifikasi berusia lebih dari 30 hari dibersihkan otomatis oleh sistem.</p>
      </div>
    `;

    el.views.notifikasi.querySelectorAll("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.notifFilter = btn.dataset.filter;
        renderNotifikasi(ctx);
      });
    });

    el.views.notifikasi.querySelectorAll("[data-notif-id]").forEach((card) => {
      card.addEventListener("click", () => {
        const notifId = card.dataset.notifId;
        const freshDb = DB.load();
        const target = freshDb.notifications.find((n) => n.id === notifId);
        if (target && !target.isRead) {
          target.isRead = true;
          try {
            DB.save(freshDb);
          } catch (err) {
            showToast(err.message || "Gagal memperbarui status notifikasi.", "danger");
          }
          renderApp();
        }
      });
    });

    document.getElementById("markAllReadBtn").addEventListener("click", () => {
      const freshDb = DB.load();
      let changed = 0;
      freshDb.notifications.forEach((n) => {
        if (n.recipientRole === "tenant" && (!n.recipientId || n.recipientId === user.id) && !n.isRead) {
          n.isRead = true;
          changed += 1;
        }
      });
      if (changed > 0) {
        DB.save(freshDb);
        showToast(`${changed} notifikasi ditandai sudah dibaca.`, "success");
        renderApp();
      }
    });
  }

  // --------------------------------------------------------------------------
  // Render 7: Profil (#profilView)
  // --------------------------------------------------------------------------

  function renderProfil(ctx) {
    const { db, user, unit } = ctx;
    const esc = DB.escapeHtml;
    const paymentCount = (db.payments || []).filter((p) => p.tenantId === user.id).length;
    const reportCount = (db.reports || []).filter((r) => r.tenantId === user.id).length;

    el.views.profil.innerHTML = `
      <header class="page-header">
        <div>
          <h1 class="page-title">Profil</h1>
          <p class="page-subtitle">Data akun penghuni dan riwayat aktivitas</p>
        </div>
      </header>

      <article class="card stack-2">
        <div class="profile-hero">
          <div class="avatar-circle" aria-hidden="true">${esc(getInitials(user.fullName))}</div>
          <div>
            <h2 class="profile-name">${esc(user.fullName)}</h2>
            <p class="profile-username">@${esc(user.username)}</p>
          </div>
        </div>

        <hr class="divider">

        <div class="info-list">
          <div class="info-row">
            <span class="info-label">Nama Lengkap</span>
            <span class="info-value">${esc(user.fullName)}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Nomor Kontak</span>
            <span class="info-value tabular">${esc(user.phone || "-")}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Unit Ditempati</span>
            <span class="info-value">${esc(unit ? unit.name : "-")}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Mulai Sewa</span>
            <span class="info-value">${esc(DB.formatTanggal(user.moveInDate))}</span>
          </div>
        </div>
        <p class="field-hint">Perubahan data akun atau nomor kontak hanya dapat dilakukan oleh pengelola kontrakan.</p>
      </article>

      <div class="menu-list">
        <button type="button" class="menu-row" data-action="go-pay-history">
          <div class="menu-row-icon">${ICONS.receipt}</div>
          <div class="menu-row-text">
            <p class="menu-row-title">Riwayat Pembayaran</p>
            <p class="menu-row-desc">${esc(paymentCount)} transaksi tercatat</p>
          </div>
          ${ICONS.chevronRight}
        </button>

        <button type="button" class="menu-row" data-action="go-rep-history">
          <div class="menu-row-icon">${ICONS.wrench}</div>
          <div class="menu-row-text">
            <p class="menu-row-title">Riwayat Laporan Kerusakan</p>
            <p class="menu-row-desc">${esc(reportCount)} laporan tercatat</p>
          </div>
          ${ICONS.chevronRight}
        </button>
      </div>

      <button type="button" id="logoutTriggerBtn" class="btn btn-danger-outline btn-block">
        ${ICONS.logout} Keluar Akun
      </button>
    `;

    el.views.profil.querySelector("[data-action='go-pay-history']").addEventListener("click", () => navigateTo("riwayatPembayaran"));
    el.views.profil.querySelector("[data-action='go-rep-history']").addEventListener("click", () => navigateTo("riwayatLaporan"));
    document.getElementById("logoutTriggerBtn").addEventListener("click", () => openLogoutModal());
  }

  // --------------------------------------------------------------------------
  // Render 8: Riwayat Pembayaran (#riwayatPembayaranView)
  // --------------------------------------------------------------------------

  function renderRiwayatPembayaran(ctx) {
    const { db, user } = ctx;
    const esc = DB.escapeHtml;
    const payments = (db.payments || [])
      .filter((p) => p.tenantId === user.id)
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    if (payments.length === 0) {
      el.views.riwayatPembayaran.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">${ICONS.receipt}</div>
          <p class="empty-state-title">Belum Ada Riwayat Pembayaran</p>
          <p class="empty-state-desc">Pembayaran yang Anda kirim maupun transaksi tunai dari pengelola akan muncul di sini.</p>
        </div>
      `;
      return;
    }

    el.views.riwayatPembayaran.innerHTML = payments
      .map((pay) => {
        const st = normalizePaymentStatus(pay.status);
        const periods = Array.isArray(pay.periods) ? [...pay.periods].sort(DB.comparePeriod) : [];
        const rangeText =
          periods.length === 1
            ? DB.formatPeriod(periods[0])
            : periods.length > 1
            ? `${DB.formatPeriod(periods[0], { short: true })} s/d ${DB.formatPeriod(periods[periods.length - 1], { short: true })}`
            : "-";
        return `
          <article class="card history-card">
            <div class="history-top">
              <div>
                <p class="history-title">${esc(rangeText)}</p>
                <p class="history-meta">${esc(pay.methodLabel || pay.method)} • ${esc(DB.formatTanggal(pay.createdAt, { short: true }))}</p>
              </div>
              <span class="badge ${st.badgeClass}">${esc(st.label)}</span>
            </div>
            <div class="history-bottom">
              <span class="history-amount tabular">${esc(DB.formatRupiah(pay.totalAmount))}</span>
              <button type="button" class="btn btn-secondary btn-sm" data-pay-detail="${esc(pay.id)}">Lihat Detail</button>
            </div>
          </article>
        `;
      })
      .join("");

    el.views.riwayatPembayaran.querySelectorAll("[data-pay-detail]").forEach((btn) => {
      btn.addEventListener("click", () => openPaymentDetailModal(btn.dataset.payDetail));
    });
  }

  // --------------------------------------------------------------------------
  // Render 9: Riwayat Laporan (#riwayatLaporanView)
  // --------------------------------------------------------------------------

  function renderRiwayatLaporan(ctx) {
    const { db, user } = ctx;
    const esc = DB.escapeHtml;
    const reports = (db.reports || [])
      .filter((r) => r.tenantId === user.id)
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    if (reports.length === 0) {
      el.views.riwayatLaporan.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">${ICONS.wrench}</div>
          <p class="empty-state-title">Belum Ada Laporan Kerusakan</p>
          <p class="empty-state-desc">Riwayat laporan beserta foto kondisi awal dan hasil perbaikan akan tampil di sini.</p>
        </div>
      `;
      return;
    }

    el.views.riwayatLaporan.innerHTML = reports
      .map((rep) => {
        const st = normalizeReportStatus(rep.status);
        return `
          <article class="card history-card">
            <div class="history-top">
              <div>
                <p class="history-title">${esc(rep.title)}</p>
                <p class="history-meta">${esc(rep.category || "Umum")} • ${esc(DB.formatTanggal(rep.createdAt, { short: true }))}</p>
              </div>
              <span class="badge ${st.badgeClass}">${esc(st.label)}</span>
            </div>
            <div class="history-bottom">
              <span class="field-hint">${st.key === "done" ? "Sudah diperbaiki" : "Menunggu penyelesaian"}</span>
              <button type="button" class="btn btn-secondary btn-sm" data-rep-detail="${esc(rep.id)}">Lihat Detail</button>
            </div>
          </article>
        `;
      })
      .join("");

    el.views.riwayatLaporan.querySelectorAll("[data-rep-detail]").forEach((btn) => {
      btn.addEventListener("click", () => openReportDetailModal(btn.dataset.repDetail));
    });
  }

  // --------------------------------------------------------------------------
  // Modal Detail Pembayaran, Laporan, Keluar, & Lightbox
  // --------------------------------------------------------------------------

  function openPaymentDetailModal(paymentId) {
    const ctx = getContext();
    const pay = (ctx.db.payments || []).find((p) => p.id === paymentId && p.tenantId === (ctx.user && ctx.user.id));
    if (!pay) {
      showToast("Data pembayaran tidak ditemukan.", "warning");
      return;
    }

    const esc = DB.escapeHtml;
    const st = normalizePaymentStatus(pay.status);
    const periods = Array.isArray(pay.periods) ? [...pay.periods].sort(DB.comparePeriod) : [];
    const periodText = periods.length > 0 ? periods.map((p) => DB.formatPeriod(p, { short: true })).join(", ") : "-";
    const isCash = pay.method === DB.CONSTANTS.PAYMENT_METHOD.CASH;
    const proofFallback = isCash ? DB.PLACEHOLDERS.cashReceipt : DB.PLACEHOLDERS.attachment;
    const hasProof = DB.isSafeImageSrc(pay.proofImage);
    const proofSrc = hasProof ? pay.proofImage : proofFallback;
    const proofLabel = isCash ? "Nota Tunai dari Pengelola" : "Bukti Lampiran Pembayaran";

    el.paymentDetailBody.innerHTML = `
      <div class="row-between">
        <span class="field-hint">Kode Referensi</span>
        <span class="badge ${st.badgeClass}">${esc(st.label)}</span>
      </div>
      <div class="card-soft">
        <div class="row-between">
          <strong class="tabular">${esc(pay.id)}</strong>
          <button type="button" class="btn btn-secondary btn-sm" id="copyPayRefBtn">${ICONS.copy} Salin</button>
        </div>
      </div>

      <div class="info-list">
        <div class="info-row">
          <span class="info-label">Tanggal</span>
          <span class="info-value">${esc(DB.formatTanggal(pay.createdAt, { withTime: true }))}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Unit</span>
          <span class="info-value">${esc(pay.unitName || "-")}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Periode (${esc(pay.monthCount || periods.length)} bln)</span>
          <span class="info-value">${esc(periodText)}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Metode</span>
          <span class="info-value">${esc(pay.methodLabel || pay.method)}${isCash ? " (Dicatat Pengelola)" : ""}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Total Nominal</span>
          <span class="info-value tabular">${esc(DB.formatRupiah(pay.totalAmount))}</span>
        </div>
      </div>

      ${
        pay.note
          ? `<div><p class="field-label">Catatan Penghuni</p><div class="detail-note-box">${esc(pay.note)}</div></div>`
          : ""
      }

      ${
        pay.adminNote
          ? `<div><p class="field-label">Catatan Pengelola</p><div class="detail-note-box${st.key === "approved" ? " is-success" : ""}">${esc(pay.adminNote)}</div></div>`
          : ""
      }

      <div class="detail-photo-card">
        <div class="detail-photo-label">${esc(proofLabel)} (ketuk untuk perbesar)</div>
        <button type="button" class="detail-photo-btn" id="openPayProofLightboxBtn">
          <img src="${esc(proofSrc)}" alt="${esc(proofLabel)}">
        </button>
      </div>
    `;

    document.getElementById("copyPayRefBtn").addEventListener("click", () => copyToClipboard(pay.id, "Kode referensi"));
    document.getElementById("openPayProofLightboxBtn").addEventListener("click", () => openLightbox(proofSrc, proofLabel));

    state.openModal = { type: "payment", id: paymentId };
    el.paymentDetailModal.hidden = false;
  }

  function openReportDetailModal(reportId) {
    const ctx = getContext();
    const rep = (ctx.db.reports || []).find((r) => r.id === reportId && r.tenantId === (ctx.user && ctx.user.id));
    if (!rep) {
      showToast("Data laporan tidak ditemukan.", "warning");
      return;
    }

    const esc = DB.escapeHtml;
    const st = normalizeReportStatus(rep.status);
    const hasBefore = DB.isSafeImageSrc(rep.beforeImage);
    const beforeSrc = getSafeImageOrFallback(rep.beforeImage, DB.PLACEHOLDERS.reportBefore);
    const hasAfter = DB.isSafeImageSrc(rep.afterImage);

    const afterSectionHtml =
      st.key === "done"
        ? `
          <div class="detail-photo-card">
            <div class="detail-photo-label">Foto Hasil Perbaikan (Pengelola)</div>
            ${
              hasAfter
                ? `<button type="button" class="detail-photo-btn" id="openAfterLightboxBtn"><img src="${esc(rep.afterImage)}" alt="Foto hasil perbaikan"></button>`
                : `<div class="detail-photo-placeholder">Foto hasil perbaikan belum dilampirkan.</div>`
            }
          </div>
          ${
            rep.adminNote
              ? `<div><p class="field-label">Catatan Penyelesaian Pengelola</p><div class="detail-note-box is-success">${esc(rep.adminNote)}</div></div>`
              : ""
          }
        `
        : `<div class="note-box-inline">Laporan masih dalam penanganan. Foto hasil perbaikan dan catatan pengelola akan tampil di sini setelah ditandai <strong>Selesai</strong>.</div>`;

    el.reportDetailBody.innerHTML = `
      <div class="row-between">
        <span class="field-hint">${esc(rep.unitName || "-")} • ${esc(rep.category || "Umum")}</span>
        <span class="badge ${st.badgeClass}">${esc(st.label)}</span>
      </div>

      <div>
        <h3 class="section-title">${esc(rep.title)}</h3>
        <p class="field-hint">Dilaporkan ${esc(DB.formatTanggal(rep.createdAt, { withTime: true }))}${rep.resolvedAt ? ` • Selesai ${esc(DB.formatTanggal(rep.resolvedAt, { withTime: true }))}` : ""}</p>
      </div>

      <div class="detail-note-box">${esc(rep.description || "-")}</div>

      <div class="detail-photo-grid">
        <div class="detail-photo-card">
          <div class="detail-photo-label">Foto Kondisi Awal (Penghuni)</div>
          ${
            hasBefore
              ? `<button type="button" class="detail-photo-btn" id="openBeforeLightboxBtn"><img src="${esc(beforeSrc)}" alt="Foto kondisi awal kerusakan"></button>`
              : `<div class="detail-photo-placeholder">Tidak ada lampiran foto awal.</div>`
          }
        </div>
        ${afterSectionHtml}
      </div>
    `;

    const beforeBtn = document.getElementById("openBeforeLightboxBtn");
    if (beforeBtn) {
      beforeBtn.addEventListener("click", () => openLightbox(beforeSrc, "Foto Kondisi Awal (Penghuni)"));
    }

    const afterBtn = document.getElementById("openAfterLightboxBtn");
    if (afterBtn && hasAfter) {
      afterBtn.addEventListener("click", () => openLightbox(rep.afterImage, "Foto Hasil Perbaikan (Pengelola)"));
    }

    state.openModal = { type: "report", id: reportId };
    el.reportDetailModal.hidden = false;
  }

  function openLogoutModal() {
    el.logoutModal.hidden = false;
  }

  function openLightbox(src, caption) {
    if (!DB.isSafeImageSrc(src)) return;
    el.lightboxImg.src = src;
    el.lightboxImg.alt = caption || "Pratinjau lampiran";
    el.lightboxCaption.textContent = caption || "";
    el.lightboxModal.hidden = false;
  }

  function closeLightbox() {
    el.lightboxModal.hidden = true;
    el.lightboxImg.src = "";
  }

  function closeAllModals() {
    el.paymentDetailModal.hidden = true;
    el.reportDetailModal.hidden = true;
    el.logoutModal.hidden = true;
    closeLightbox();
    state.openModal = { type: null, id: null };
  }

  function refreshOpenModalIfNeeded(ctx) {
    if (state.openModal.type === "payment" && !el.paymentDetailModal.hidden && state.openModal.id) {
      openPaymentDetailModal(state.openModal.id);
    } else if (state.openModal.type === "report" && !el.reportDetailModal.hidden && state.openModal.id) {
      openReportDetailModal(state.openModal.id);
    } else if (!ctx.user) {
      closeAllModals();
    }
  }

  // --------------------------------------------------------------------------
  // Inisialisasi Event Listener & Sinkronisasi Antar-Tab
  // --------------------------------------------------------------------------

  function initEvents() {
    // Tampil/sembunyikan password di login
    el.togglePasswordBtn.addEventListener("click", () => {
      const showing = el.loginPassword.type === "text";
      el.loginPassword.type = showing ? "password" : "text";
      el.togglePasswordBtn.setAttribute("aria-pressed", String(!showing));
      el.togglePasswordBtn.setAttribute("aria-label", showing ? "Tampilkan kata sandi" : "Sembunyikan kata sandi");
      el.togglePasswordBtn.innerHTML = showing ? ICONS.eyeOpen : ICONS.eyeOff;
    });

    // Klik cepat akun demo
    el.loginView.querySelectorAll(".demo-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        el.loginUsername.value = chip.dataset.username || "";
        el.loginPassword.value = chip.dataset.password || "";
        el.loginError.hidden = true;
        showToast(`Akun demo "${chip.dataset.username}" siap dipakai.`);
      });
    });

    // Submit Login
    el.loginForm.addEventListener("submit", (event) => {
      event.preventDefault();
      el.loginError.hidden = true;
      const username = el.loginUsername.value.trim();
      const password = el.loginPassword.value;

      if (!username || !password) {
        el.loginError.textContent = "Masukkan username dan kata sandi terlebih dahulu.";
        el.loginError.hidden = false;
        return;
      }

      const result = DB.authenticateUser(username, password);
      if (!result.ok) {
        el.loginError.textContent = result.message || "Gagal masuk.";
        el.loginError.hidden = false;
        return;
      }

      el.loginForm.reset();
      state.currentView = "beranda";
      state.selectedBillIds = [];
      showToast(`Selamat datang, ${result.user.nickname || result.user.fullName}!`, "success");
      renderApp();
    });

    // Navigasi bawah 4 tab
    el.bottomNav.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        navigateTo(btn.dataset.nav);
      });
    });

    // Tombol kembali di header sub-halaman
    el.subpageBackBtn.addEventListener("click", () => {
      const meta = SUBPAGE_META[state.currentView];
      const target = meta ? meta.parent : "beranda";
      navigateTo(target);
    });

    // Tutup Modal Pembayaran & Laporan
    el.closePaymentModalBtn.addEventListener("click", () => {
      el.paymentDetailModal.hidden = true;
      state.openModal = { type: null, id: null };
    });
    el.paymentDetailModal.addEventListener("click", (e) => {
      if (e.target === el.paymentDetailModal) {
        el.paymentDetailModal.hidden = true;
        state.openModal = { type: null, id: null };
      }
    });

    el.closeReportModalBtn.addEventListener("click", () => {
      el.reportDetailModal.hidden = true;
      state.openModal = { type: null, id: null };
    });
    el.reportDetailModal.addEventListener("click", (e) => {
      if (e.target === el.reportDetailModal) {
        el.reportDetailModal.hidden = true;
        state.openModal = { type: null, id: null };
      }
    });

    // Modal Keluar Akun
    el.cancelLogoutBtn.addEventListener("click", () => {
      el.logoutModal.hidden = true;
    });
    el.logoutModal.addEventListener("click", (e) => {
      if (e.target === el.logoutModal) el.logoutModal.hidden = true;
    });
    el.confirmLogoutBtn.addEventListener("click", () => {
      DB.clearUserSession();
      state.selectedBillIds = [];
      state.currentView = "beranda";
      closeAllModals();
      showToast("Anda telah keluar dari akun.");
      showLogin();
    });

    // Lightbox
    el.closeLightboxBtn.addEventListener("click", closeLightbox);
    el.lightboxModal.addEventListener("click", (e) => {
      if (e.target === el.lightboxModal) closeLightbox();
    });

    // Tombol Escape menutup lightbox atau modal teratas
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!el.lightboxModal.hidden) closeLightbox();
      else if (!el.logoutModal.hidden) el.logoutModal.hidden = true;
      else if (!el.paymentDetailModal.hidden) {
        el.paymentDetailModal.hidden = true;
        state.openModal = { type: null, id: null };
      } else if (!el.reportDetailModal.hidden) {
        el.reportDetailModal.hidden = true;
        state.openModal = { type: null, id: null };
      }
    });

    // Sinkronisasi realtime antar-tab (index.html <-> admin.html)
    DB.subscribe(() => {
      syncLoginWaLinks();
      const ctx = getContext();

      if (!ctx.user) {
        if (!el.appShell.hidden) {
          DB.clearUserSession();
          showToast("Sesi penghuni berubah dari tab lain.", "warning");
          showLogin();
        }
        return;
      }

      // Jaga fokus & draf teks saat ada perubahan latar belakang di halaman input
      const isEditingPayment =
        state.currentView === "pembayaran" &&
        document.activeElement &&
        el.views.pembayaran.contains(document.activeElement) &&
        document.activeElement.tagName === "TEXTAREA";
      const isEditingReport =
        state.currentView === "laporKerusakan" &&
        document.activeElement &&
        el.views.laporKerusakan.contains(document.activeElement) &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName);

      if (isEditingPayment || isEditingReport) {
        updateNotifBadge(ctx.db, ctx.user.id);
        return;
      }

      renderApp();
    });
  }

  function init() {
    DB.registerServiceWorker("./sw.js");
    syncLoginWaLinks();
    initEvents();

    const ctx = getContext();
    if (ctx.user) {
      renderApp();
    } else {
      if (ctx.invalidSession) DB.clearUserSession();
      showLogin();
    }
  }

  init();
})();