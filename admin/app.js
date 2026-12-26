/**
 * SiKontrakan V2 - Logika Panel Pengelola (admin/app.js)
 * Terhubung ke window.SiKontrakanDB (shared/db.js) dan otomatis sinkron
 * lintas tab dengan index.html melalui event "storage".
 */

(function () {
  "use strict";

  const DB = window.SiKontrakanDB;
  if (!DB) {
    console.error("shared/db.js belum dimuat sebelum admin/app.js.");
    return;
  }

  const MAX_CASH_MONTHS = 12;
  const MIN_PASSWORD_LENGTH = 6;
  const CONFIRM_WORD = "HAPUS";
  const STORAGE_QUOTA_BYTES = 5 * 1024 * 1024; // Perkiraan batas umum localStorage (±5 MB)

  const PAGE_META = {
    dashboard: {
      title: "Dashboard",
      subtitle: "Ringkasan operasional kontrakan"
    },
    payments: {
      title: "Manajemen Pembayaran",
      subtitle: "Verifikasi bukti masuk, catat tunai, dan status tagihan tiap unit"
    },
    reports: {
      title: "Laporan Kerusakan",
      subtitle: "Validasi dua arah foto kondisi awal dan hasil perbaikan"
    },
    units: {
      title: "Data Unit Sewa",
      subtitle: "Kelola ketersediaan, tarif sewa, dan detail teknis setiap unit"
    },
    tenants: {
      title: "Data Penghuni",
      subtitle: "Buat akun manual, atur unit, ubah sandi, dan bersihkan data nonaktif"
    },
    notices: {
      title: "Pengumuman Layanan",
      subtitle: "Kirim informasi ke semua penghuni atau penghuni unit tertentu"
    },
    settings: {
      title: "Pengaturan & Cadangan Data",
      subtitle: "Profil kontak WhatsApp, kanal pembayaran, QRIS, dan backup JSON"
    }
  };

  // State UI sementara (tidak disimpan di localStorage)
  const state = {
    currentView: "dashboard",
    paymentSubtab: "transactions", // "transactions" | "unitStatus"
    paymentFilter: "menunggu", // "menunggu" | "disetujui" | "ditolak" | "all"
    reportFilter: "all", // "all" | "proses" | "selesai"
    tenantFilter: "active", // "active" | "inactive" | "all"

    search: {
      payments: "",
      unitBilling: "",
      reports: "",
      units: "",
      tenants: ""
    },

    activeVerifyPaymentId: null,
    activeManageReportId: null,
    reportDraftAfterImage: "",
    reportDraftAfterLabel: "",

    cashSelectedBillIds: [],
    cashDraftReceiptImage: "",
    cashDraftReceiptLabel: "",

    settingsDraftQrImage: "",
    settingsQrDirty: false,

    pendingConfirmAction: null,
    activeLightboxCaption: ""
  };

  // Referensi elemen DOM utama
  const el = {
    toastContainer: document.getElementById("toastContainer"),

    // Login
    adminLoginView: document.getElementById("adminLoginView"),
    adminLoginForm: document.getElementById("adminLoginForm"),
    adminLoginUsername: document.getElementById("adminLoginUsername"),
    adminLoginPassword: document.getElementById("adminLoginPassword"),
    toggleAdminPasswordBtn: document.getElementById("toggleAdminPasswordBtn"),
    adminLoginError: document.getElementById("adminLoginError"),
    adminDemoFillBtn: document.getElementById("adminDemoFillBtn"),

    // Shell & Sidebar
    adminShell: document.getElementById("adminShell"),
    sidebarBackdrop: document.getElementById("sidebarBackdrop"),
    adminSidebar: document.getElementById("adminSidebar"),
    openSidebarBtn: document.getElementById("openSidebarBtn"),
    closeSidebarBtn: document.getElementById("closeSidebarBtn"),
    sidebarPendingBadge: document.getElementById("sidebarPendingBadge"),
    sidebarReportsBadge: document.getElementById("sidebarReportsBadge"),
    sidebarAdminInitials: document.getElementById("sidebarAdminInitials"),
    sidebarAdminName: document.getElementById("sidebarAdminName"),
    sidebarAdminUsername: document.getElementById("sidebarAdminUsername"),
    adminLogoutTriggerBtn: document.getElementById("adminLogoutTriggerBtn"),

    // Topbar
    topbarPageTitle: document.getElementById("topbarPageTitle"),
    topbarPageSubtitle: document.getElementById("topbarPageSubtitle"),
    topbarPeriodPill: document.getElementById("topbarPeriodPill"),

    // 7 Views
    views: {
      dashboard: document.getElementById("adminDashboardView"),
      payments: document.getElementById("adminPaymentsView"),
      reports: document.getElementById("adminReportsView"),
      units: document.getElementById("adminUnitsView"),
      tenants: document.getElementById("adminTenantsView"),
      notices: document.getElementById("adminNoticesView"),
      settings: document.getElementById("adminSettingsView")
    },

    // Dashboard
    statOccupancyValue: document.getElementById("statOccupancyValue"),
    statOccupancyMeta: document.getElementById("statOccupancyMeta"),
    statVerifiedIncomeValue: document.getElementById("statVerifiedIncomeValue"),
    statVerifiedIncomeMeta: document.getElementById("statVerifiedIncomeMeta"),
    statPendingValue: document.getElementById("statPendingValue"),
    statPendingMeta: document.getElementById("statPendingMeta"),
    statOverdueValue: document.getElementById("statOverdueValue"),
    statOverdueMeta: document.getElementById("statOverdueMeta"),
    quickVerifyHint: document.getElementById("quickVerifyHint"),
    statActiveReportsBadge: document.getElementById("statActiveReportsBadge"),
    statActiveReportsValue: document.getElementById("statActiveReportsValue"),
    dashboardActiveReportsList: document.getElementById("dashboardActiveReportsList"),
    dashboardPendingPaymentsList: document.getElementById("dashboardPendingPaymentsList"),
    dashboardOverdueUnitsList: document.getElementById("dashboardOverdueUnitsList"),

    // Pembayaran
    openCashPaymentModalBtn: document.getElementById("openCashPaymentModalBtn"),
    paymentTransactionsPanel: document.getElementById("paymentTransactionsPanel"),
    paymentSearchInput: document.getElementById("paymentSearchInput"),
    paymentStatusFilters: document.getElementById("paymentStatusFilters"),
    paymentsTableBody: document.getElementById("paymentsTableBody"),
    paymentsMobileCards: document.getElementById("paymentsMobileCards"),
    paymentUnitStatusPanel: document.getElementById("paymentUnitStatusPanel"),
    unitBillingSearchInput: document.getElementById("unitBillingSearchInput"),
    unitBillingTableBody: document.getElementById("unitBillingTableBody"),
    unitBillingMobileCards: document.getElementById("unitBillingMobileCards"),

    // Laporan
    reportSearchInput: document.getElementById("reportSearchInput"),
    reportStatusFilters: document.getElementById("reportStatusFilters"),
    reportsTableBody: document.getElementById("reportsTableBody"),
    reportsMobileCards: document.getElementById("reportsMobileCards"),

    // Unit Sewa
    unitSearchInput: document.getElementById("unitSearchInput"),
    openAddUnitModalBtn: document.getElementById("openAddUnitModalBtn"),
    unitsTableBody: document.getElementById("unitsTableBody"),
    unitsMobileCards: document.getElementById("unitsMobileCards"),

    // Penghuni
    tenantSearchInput: document.getElementById("tenantSearchInput"),
    openAddTenantModalBtn: document.getElementById("openAddTenantModalBtn"),
    tenantStatusFilters: document.getElementById("tenantStatusFilters"),
    tenantsTableBody: document.getElementById("tenantsTableBody"),
    tenantsMobileCards: document.getElementById("tenantsMobileCards"),

    // Pengumuman
    createNoticeForm: document.getElementById("createNoticeForm"),
    noticeTitleInput: document.getElementById("noticeTitleInput"),
    noticeContentInput: document.getElementById("noticeContentInput"),
    noticeActiveInput: document.getElementById("noticeActiveInput"),
    noticeCountBadge: document.getElementById("noticeCountBadge"),
    noticesListContainer: document.getElementById("noticesListContainer"),
    noticeTargetSelect: null, // Diinjeksi dinamis ke dalam #createNoticeForm

    // Pengaturan
    adminSettingsForm: document.getElementById("adminSettingsForm"),
    settingAdminName: document.getElementById("settingAdminName"),
    settingAdminPhone: document.getElementById("settingAdminPhone"),
    settingDueDay: document.getElementById("settingDueDay"),
    settingBankName: document.getElementById("settingBankName"),
    settingBankAccount: document.getElementById("settingBankAccount"),
    settingBankHolder: document.getElementById("settingBankHolder"),
    settingEwalletProvider: document.getElementById("settingEwalletProvider"),
    settingEwalletPhone: document.getElementById("settingEwalletPhone"),
    previewSettingQrBtn: document.getElementById("previewSettingQrBtn"),
    settingQrPreview: document.getElementById("settingQrPreview"),
    settingQrInput: document.getElementById("settingQrInput"),
    resetSettingQrBtn: document.getElementById("resetSettingQrBtn"),
    settingQrStatusText: document.getElementById("settingQrStatusText"),
    storageMeterFill: document.getElementById("storageMeterFill"),
    storageUsageText: document.getElementById("storageUsageText"),
    exportBackupBtn: document.getElementById("exportBackupBtn"),
    importBackupInput: document.getElementById("importBackupInput"),
    resetSeedBtn: document.getElementById("resetSeedBtn"),

    // Modal 1: Verifikasi Pembayaran
    verifyPaymentModal: document.getElementById("verifyPaymentModal"),
    verifyPaymentModalTitle: document.getElementById("verifyPaymentModalTitle"),
    verifyPaymentSubtitle: document.getElementById("verifyPaymentSubtitle"),
    verifyPaymentDetails: document.getElementById("verifyPaymentDetails"),
    verifyProofLightboxBtn: document.getElementById("verifyProofLightboxBtn"),
    verifyPaymentProofImg: document.getElementById("verifyPaymentProofImg"),
    verifyAdminNoteInput: document.getElementById("verifyAdminNoteInput"),
    rejectPaymentBtn: document.getElementById("rejectPaymentBtn"),
    approvePaymentBtn: document.getElementById("approvePaymentBtn"),

    // Modal 2: Catat Pembayaran Tunai
    cashPaymentModal: document.getElementById("cashPaymentModal"),
    cashPaymentForm: document.getElementById("cashPaymentForm"),
    cashTenantSelect: document.getElementById("cashTenantSelect"),
    cashMonthsInput: document.getElementById("cashMonthsInput"),
    cashPeriodPreview: document.getElementById("cashPeriodPreview"),
    cashTotalDisplay: document.getElementById("cashTotalDisplay"),
    cashDateInput: document.getElementById("cashDateInput"),
    cashReceiptInput: document.getElementById("cashReceiptInput"),
    useDemoCashReceiptBtn: document.getElementById("useDemoCashReceiptBtn"),
    cashReceiptPreviewWrap: document.getElementById("cashReceiptPreviewWrap"),
    cashReceiptPreviewImg: document.getElementById("cashReceiptPreviewImg"),
    cashReceiptLabel: document.getElementById("cashReceiptLabel"),
    removeCashReceiptBtn: document.getElementById("removeCashReceiptBtn"),
    cashNoteInput: document.getElementById("cashNoteInput"),
    cashBillsChecklistWrap: null, // Diinjeksi dinamis ke dalam #cashPaymentForm

    // Modal 3: Kelola Laporan Kerusakan
    manageReportModal: document.getElementById("manageReportModal"),
    manageReportForm: document.getElementById("manageReportForm"),
    manageReportModalTitle: document.getElementById("manageReportModalTitle"),
    manageReportSubtitle: document.getElementById("manageReportSubtitle"),
    manageReportDetails: document.getElementById("manageReportDetails"),
    manageReportDescBox: document.getElementById("manageReportDescBox"),
    reportBeforeLightboxBtn: document.getElementById("reportBeforeLightboxBtn"),
    manageReportBeforeImg: document.getElementById("manageReportBeforeImg"),
    reportAfterInput: document.getElementById("reportAfterInput"),
    useDemoReportAfterBtn: document.getElementById("useDemoReportAfterBtn"),
    reportAfterPreviewWrap: document.getElementById("reportAfterPreviewWrap"),
    reportAfterPreviewImg: document.getElementById("reportAfterPreviewImg"),
    reportAfterLabel: document.getElementById("reportAfterLabel"),
    removeReportAfterBtn: document.getElementById("removeReportAfterBtn"),
    manageReportStatusSelect: document.getElementById("manageReportStatusSelect"),
    manageReportNoteInput: document.getElementById("manageReportNoteInput"),

    // Modal 4: Form Unit Sewa
    unitFormModal: document.getElementById("unitFormModal"),
    unitFormModalTitle: document.getElementById("unitFormModalTitle"),
    unitForm: document.getElementById("unitForm"),
    unitFormId: document.getElementById("unitFormId"),
    unitNumberInput: document.getElementById("unitNumberInput"),
    unitNameInput: document.getElementById("unitNameInput"),
    unitPriceInput: document.getElementById("unitPriceInput"),
    unitStatusSelect: document.getElementById("unitStatusSelect"),
    unitAddressInput: document.getElementById("unitAddressInput"),
    unitMeterInput: document.getElementById("unitMeterInput"),
    unitAreaInput: document.getElementById("unitAreaInput"),
    unitPumpInput: document.getElementById("unitPumpInput"),
    unitNotesInput: document.getElementById("unitNotesInput"),

    // Modal 5: Form Penghuni
    tenantFormModal: document.getElementById("tenantFormModal"),
    tenantFormModalTitle: document.getElementById("tenantFormModalTitle"),
    tenantForm: document.getElementById("tenantForm"),
    tenantFormId: document.getElementById("tenantFormId"),
    tenantFullNameInput: document.getElementById("tenantFullNameInput"),
    tenantNicknameInput: document.getElementById("tenantNicknameInput"),
    tenantPhoneInput: document.getElementById("tenantPhoneInput"),
    tenantMoveInInput: document.getElementById("tenantMoveInInput"),
    tenantUsernameInput: document.getElementById("tenantUsernameInput"),
    tenantPasswordFieldGroup: document.getElementById("tenantPasswordFieldGroup"),
    tenantPasswordInput: document.getElementById("tenantPasswordInput"),
    tenantUnitSelect: document.getElementById("tenantUnitSelect"),

    // Modal 6: Ubah Kata Sandi Penghuni
    changePasswordModal: document.getElementById("changePasswordModal"),
    changePasswordForm: document.getElementById("changePasswordForm"),
    pwTenantId: document.getElementById("pwTenantId"),
    pwTenantLabel: document.getElementById("pwTenantLabel"),
    newTenantPasswordInput: document.getElementById("newTenantPasswordInput"),
    confirmTenantPasswordInput: document.getElementById("confirmTenantPasswordInput"),

    // Modal 7: Edit Pengumuman
    editNoticeModal: document.getElementById("editNoticeModal"),
    editNoticeForm: document.getElementById("editNoticeForm"),
    editNoticeId: document.getElementById("editNoticeId"),
    editNoticeTitleInput: document.getElementById("editNoticeTitleInput"),
    editNoticeContentInput: document.getElementById("editNoticeContentInput"),
    editNoticeActiveInput: document.getElementById("editNoticeActiveInput"),
    editNoticeTargetSelect: null, // Diinjeksi dinamis ke dalam #editNoticeForm

    // Modal 8: Konfirmasi Hapus ketik "HAPUS"
    confirmDeleteModal: document.getElementById("confirmDeleteModal"),
    confirmDeleteModalTitle: document.getElementById("confirmDeleteModalTitle"),
    confirmDeleteMessage: document.getElementById("confirmDeleteMessage"),
    confirmDeleteInput: document.getElementById("confirmDeleteInput"),
    confirmDeleteExecuteBtn: document.getElementById("confirmDeleteExecuteBtn"),

    // Modal 9: Logout
    adminLogoutModal: document.getElementById("adminLogoutModal"),
    confirmAdminLogoutBtn: document.getElementById("confirmAdminLogoutBtn"),

    // Lightbox
    lightboxModal: document.getElementById("lightboxModal"),
    closeLightboxBtn: document.getElementById("closeLightboxBtn"),
    lightboxImg: document.getElementById("lightboxImg"),
    lightboxCaption: document.getElementById("lightboxCaption")
  };

  const ICONS = {
    eyeOpen: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
    eyeOff: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.94 10.94 0 0 1 12 5c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`,
    wa: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`
  };

  // --------------------------------------------------------------------------
  // Helper Utilitas: Toast, Format, Normalisasi Status & Konteks Admin
  // --------------------------------------------------------------------------

  function esc(val) {
    return DB.escapeHtml(val);
  }

  function showToast(message, type) {
    const toast = document.createElement("div");
    const variant =
      type === "success" || type === "warning" || type === "danger"
        ? ` is-${type}`
        : "";
    toast.className = `toast${variant}`;
    toast.setAttribute("role", "status");
    toast.textContent = String(message || "");
    el.toastContainer.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add("is-leaving");
      window.setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  function localDateString(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function dateInputToIso(dateStr) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || "").trim());
    if (!match) return new Date().toISOString();
    const now = new Date();
    const parsed = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      now.getHours(),
      now.getMinutes(),
      now.getSeconds()
    );
    return Number.isNaN(parsed.getTime())
      ? new Date().toISOString()
      : parsed.toISOString();
  }

  function getInitials(name) {
    const parts = String(name || "AD").trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "AD";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  function normalizePaymentStatus(rawStatus) {
    const val = String(rawStatus || "").toLowerCase();
    if (val === "disetujui" || val === "approved" || val === "lunas") {
      return { key: "disetujui", label: "Terverifikasi", badgeClass: "badge-success" };
    }
    if (val === "ditolak" || val === "rejected") {
      return { key: "ditolak", label: "Ditolak", badgeClass: "badge-danger" };
    }
    return { key: "menunggu", label: "Menunggu", badgeClass: "badge-warning" };
  }

  function normalizeReportStatus(rawStatus) {
    const val = String(rawStatus || "").toLowerCase();
    if (val === "selesai" || val === "done") {
      return { key: "selesai", label: "Selesai", badgeClass: "badge-success" };
    }
    return { key: "proses", label: "Sedang Diproses", badgeClass: "badge-warning" };
  }

  function formatPeriodRange(periods) {
    if (!Array.isArray(periods) || periods.length === 0) return "-";
    const sorted = [...periods].sort(DB.comparePeriod);
    if (sorted.length === 1) return DB.formatPeriod(sorted[0], { short: true });
    return `${DB.formatPeriod(sorted[0], { short: true })} s/d ${DB.formatPeriod(sorted[sorted.length - 1], { short: true })}`;
  }

  function safeImg(src, fallback) {
    return DB.isSafeImageSrc(src) ? src : fallback;
  }

  function getAdminContext() {
    const db = DB.load();
    const session = DB.getAdminSession();
    if (!session || !session.adminId) {
      return { db, session: null, admin: null };
    }
    const admin =
      (db.admins || []).find(
        (a) => a.id === session.adminId && a.isActive !== false
      ) || null;
    if (!admin) {
      return { db, session, admin: null, invalidSession: true };
    }
    return { db, session, admin };
  }

  function saveDbSafe(db) {
    try {
      DB.save(db);
      return true;
    } catch (err) {
      showToast(err.message || "Gagal menyimpan data ke browser.", "danger");
      return false;
    }
  }

  function setTableMobileMode(tbodyEl, mobileWrapEl) {
    if (tbodyEl && tbodyEl.closest(".table-scroll")) {
      tbodyEl.closest(".table-scroll").classList.add("has-mobile-cards");
    }
    if (mobileWrapEl) {
      mobileWrapEl.classList.add("is-populated");
    }
  }

  function getCashEligibleBills(db, tenant) {
    if (!tenant || !tenant.unitId) return [];
    return (db.bills || [])
      .filter(
        (b) =>
          b.unitId === tenant.unitId &&
          b.status === DB.CONSTANTS.BILL_STATUS.UNPAID &&
          (!b.tenantId || b.tenantId === tenant.id)
      )
      .sort((a, b) => DB.comparePeriod(a.period, b.period));
  }

  function getStorageUsageBytes() {
    try {
      const raw = window.localStorage.getItem(DB.STORAGE_KEY) || "";
      if (typeof Blob === "function") {
        return new Blob([raw]).size;
      }
      return raw.length * 2;
    } catch (err) {
      return 0;
    }
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  // --------------------------------------------------------------------------
  // Injeksi Kontrol Tambahan Tanpa Mengubah admin.html
  // 1) Target pengiriman pengumuman (Semua Penghuni / Unit tertentu)
  // 2) Daftar centang bulan berurutan di modal Catat Pembayaran Tunai
  // --------------------------------------------------------------------------

  function enhanceDynamicControls() {
    // 1. Target Pengumuman di #createNoticeForm
    if (el.createNoticeForm && !el.noticeTargetSelect) {
      const field = document.createElement("div");
      field.className = "field";
      field.innerHTML = `
        <label class="field-label" for="noticeTargetSelect">Target Penerima</label>
        <select id="noticeTargetSelect" class="select"></select>
        <span class="field-hint">Pilih Semua Penghuni atau unit tertentu untuk mengirim notifikasi terarah.</span>
      `;
      const checkboxRow = el.createNoticeForm.querySelector(".checkbox-row");
      if (checkboxRow && checkboxRow.parentNode) {
        checkboxRow.parentNode.insertBefore(field, checkboxRow);
      } else {
        el.createNoticeForm.appendChild(field);
      }
      el.noticeTargetSelect = field.querySelector("#noticeTargetSelect");
    }

    // 2. Target Pengumuman di #editNoticeForm
    if (el.editNoticeForm && !el.editNoticeTargetSelect) {
      const field = document.createElement("div");
      field.className = "field";
      field.innerHTML = `
        <label class="field-label" for="editNoticeTargetSelect">Target Penerima</label>
        <select id="editNoticeTargetSelect" class="select"></select>
      `;
      const checkboxRow = el.editNoticeForm.querySelector(".checkbox-row");
      if (checkboxRow && checkboxRow.parentNode) {
        checkboxRow.parentNode.insertBefore(field, checkboxRow);
      } else {
        el.editNoticeForm.appendChild(field);
      }
      el.editNoticeTargetSelect = field.querySelector("#editNoticeTargetSelect");
    }

    // 3. Centang berurutan bulan tagihan di #cashPaymentForm
    if (el.cashPaymentForm && !el.cashBillsChecklistWrap) {
      const wrap = document.createElement("div");
      wrap.className = "field";
      wrap.innerHTML = `
        <span class="field-label">Centang Bulan Berurutan (Sinkron dengan Pilih Cepat)</span>
        <div id="cashBillsChecklist" style="max-height:168px;overflow-y:auto;border:1px solid #D5E2DF;border-radius:12px;background:#F7FAF9;padding:8px;display:flex;flex-direction:column;gap:8px;"></div>
      `;
      const dateField = el.cashDateInput ? el.cashDateInput.closest(".field") : null;
      if (dateField && dateField.parentNode) {
        dateField.parentNode.insertBefore(wrap, dateField);
      }
      el.cashBillsChecklistWrap = wrap.querySelector("#cashBillsChecklist");
    }
  }

  function populateNoticeTargetSelect(selectEl, db, selectedValue) {
    if (!selectEl) return;
    const units = [...(db.units || [])].sort((a, b) =>
      String(a.unitNumber || a.name).localeCompare(String(b.unitNumber || b.name), "id", { numeric: true })
    );
    const options = [`<option value="">Semua Penghuni</option>`];
    units.forEach((unit) => {
      const tenant = unit.currentTenantId
        ? db.users.find((u) => u.id === unit.currentTenantId && u.isActive)
        : null;
      const suffix = tenant ? ` — ${tenant.fullName}` : " (Kosong)";
      options.push(`<option value="${esc(unit.id)}">${esc(unit.name + suffix)}</option>`);
    });
    selectEl.innerHTML = options.join("");
    selectEl.value = selectedValue || "";
  }

  // --------------------------------------------------------------------------
  // Navigasi Shell, Sidebar Drawer, & Modal Helper
  // --------------------------------------------------------------------------

  function openSidebar() {
    el.adminSidebar.classList.add("is-open");
    el.sidebarBackdrop.hidden = false;
    el.openSidebarBtn.setAttribute("aria-expanded", "true");
  }

  function closeSidebar() {
    el.adminSidebar.classList.remove("is-open");
    el.sidebarBackdrop.hidden = true;
    el.openSidebarBtn.setAttribute("aria-expanded", "false");
  }

  function showLogin() {
    closeSidebar();
    closeAllModals();
    el.adminShell.hidden = true;
    el.adminLoginView.hidden = false;
  }

  function openModal(modalEl) {
    if (!modalEl) return;
    modalEl.hidden = false;
  }

  function closeModal(modalEl) {
    if (!modalEl) return;
    modalEl.hidden = true;
    if (modalEl === el.verifyPaymentModal) state.activeVerifyPaymentId = null;
    if (modalEl === el.manageReportModal) {
      state.activeManageReportId = null;
      state.reportDraftAfterImage = "";
      state.reportDraftAfterLabel = "";
    }
    if (modalEl === el.confirmDeleteModal) {
      state.pendingConfirmAction = null;
      el.confirmDeleteInput.value = "";
      el.confirmDeleteExecuteBtn.disabled = true;
    }
  }

  function closeAllModals() {
    [
      el.verifyPaymentModal,
      el.cashPaymentModal,
      el.manageReportModal,
      el.unitFormModal,
      el.tenantFormModal,
      el.changePasswordModal,
      el.editNoticeModal,
      el.confirmDeleteModal,
      el.adminLogoutModal,
      el.lightboxModal
    ].forEach((m) => closeModal(m));
    el.lightboxImg.src = "";
  }

  function openLightbox(src, caption) {
    if (!DB.isSafeImageSrc(src)) return;
    el.lightboxImg.src = src;
    el.lightboxImg.alt = caption || "Pratinjau lampiran";
    el.lightboxCaption.textContent = caption || "";
    state.activeLightboxCaption = caption || "";
    el.lightboxModal.hidden = false;
  }

  function openConfirmDialog(options) {
    const opts = options || {};
    el.confirmDeleteModalTitle.textContent = opts.title || "Konfirmasi Tindakan Penting";
    el.confirmDeleteMessage.textContent =
      opts.message || "Tindakan ini bersifat permanen dan tidak dapat dibatalkan.";
    el.confirmDeleteExecuteBtn.textContent = opts.buttonLabel || "Konfirmasi Hapus";
    el.confirmDeleteInput.value = "";
    el.confirmDeleteExecuteBtn.disabled = true;
    state.pendingConfirmAction = typeof opts.onConfirm === "function" ? opts.onConfirm : null;
    openModal(el.confirmDeleteModal);
    window.setTimeout(() => el.confirmDeleteInput.focus(), 50);
  }

  function navigateTo(viewName, options) {
    const opts = options || {};
    if (!el.views[viewName]) viewName = "dashboard";
    state.currentView = viewName;
    if (opts.paymentSubtab) state.paymentSubtab = opts.paymentSubtab;
    if (opts.paymentFilter) state.paymentFilter = opts.paymentFilter;
    if (opts.reportFilter) state.reportFilter = opts.reportFilter;
    closeSidebar();
    renderApp();
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function updateSidebarBadges(db) {
    const pendingCount = (db.payments || []).filter(
      (p) => normalizePaymentStatus(p.status).key === "menunggu"
    ).length;
    const activeReportCount = (db.reports || []).filter(
      (r) => normalizeReportStatus(r.status).key !== "selesai"
    ).length;

    if (pendingCount > 0) {
      el.sidebarPendingBadge.textContent = String(pendingCount);
      el.sidebarPendingBadge.hidden = false;
    } else {
      el.sidebarPendingBadge.hidden = true;
    }

    if (activeReportCount > 0) {
      el.sidebarReportsBadge.textContent = String(activeReportCount);
      el.sidebarReportsBadge.hidden = false;
    } else {
      el.sidebarReportsBadge.hidden = true;
    }
  }

  // --------------------------------------------------------------------------
  // Render Utama Aplikasi Pengelola
  // --------------------------------------------------------------------------

  function renderApp() {
    const ctx = getAdminContext();
    if (ctx.invalidSession) {
      DB.clearAdminSession();
      showToast("Sesi pengelola sudah berakhir.", "warning");
      showLogin();
      return;
    }
    if (!ctx.admin) {
      showLogin();
      return;
    }

    el.adminLoginView.hidden = true;
    el.adminShell.hidden = false;

    el.sidebarAdminName.textContent = ctx.admin.name || "Pengelola";
    el.sidebarAdminUsername.textContent = `@${ctx.admin.username}`;
    el.sidebarAdminInitials.textContent = getInitials(ctx.admin.name || ctx.admin.username);
    el.topbarPeriodPill.textContent = DB.formatPeriod(DB.getCurrentPeriod());

    const meta = PAGE_META[state.currentView] || PAGE_META.dashboard;
    el.topbarPageTitle.textContent = meta.title;
    el.topbarPageSubtitle.textContent = meta.subtitle;

    document.querySelectorAll("[data-admin-nav]").forEach((btn) => {
      const active = btn.dataset.adminNav === state.currentView;
      btn.classList.toggle("is-active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });

    Object.keys(el.views).forEach((key) => {
      el.views[key].hidden = key !== state.currentView;
    });

    updateSidebarBadges(ctx.db);

    switch (state.currentView) {
      case "dashboard":
        renderDashboard(ctx.db);
        break;
      case "payments":
        renderPaymentsView(ctx.db);
        break;
      case "reports":
        renderReportsView(ctx.db);
        break;
      case "units":
        renderUnitsView(ctx.db);
        break;
      case "tenants":
        renderTenantsView(ctx.db);
        break;
      case "notices":
        renderNoticesView(ctx.db);
        break;
      case "settings":
        renderSettingsView(ctx.db);
        break;
      default:
        renderDashboard(ctx.db);
    }
  }

  // --------------------------------------------------------------------------
  // 1. Render Dashboard (#adminDashboardView)
  // --------------------------------------------------------------------------

  function renderDashboard(db) {
    const units = db.units || [];
    const occupiedUnits = units.filter((u) => u.status === DB.CONSTANTS.UNIT_STATUS.OCCUPIED);
    const vacantUnits = units.filter((u) => u.status !== DB.CONSTANTS.UNIT_STATUS.OCCUPIED);

    const payments = db.payments || [];
    const approvedPayments = payments.filter((p) => normalizePaymentStatus(p.status).key === "disetujui");
    const pendingPayments = payments
      .filter((p) => normalizePaymentStatus(p.status).key === "menunggu")
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    const totalVerifiedIncome = approvedPayments.reduce((s, p) => s + (Number(p.totalAmount) || 0), 0);
    const totalPendingIncome = pendingPayments.reduce((s, p) => s + (Number(p.totalAmount) || 0), 0);

    const overdueItems = [];
    occupiedUnits.forEach((unit) => {
      const tenant = unit.currentTenantId
        ? db.users.find((u) => u.id === unit.currentTenantId && u.isActive)
        : null;
      if (!tenant) return;
      const summary = DB.getTenantBillingSummary(db, tenant.id);
      if (summary.totalDueAmount > 0) {
        overdueItems.push({ unit, tenant, summary });
      }
    });
    const totalOverdueAmount = overdueItems.reduce((s, item) => s + item.summary.totalDueAmount, 0);

    const activeReports = (db.reports || [])
      .filter((r) => normalizeReportStatus(r.status).key !== "selesai")
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    el.statOccupancyValue.textContent = `${occupiedUnits.length} / ${vacantUnits.length}`;
    el.statOccupancyMeta.textContent = `Total ${units.length} unit terdaftar`;
    el.statVerifiedIncomeValue.textContent = DB.formatRupiah(totalVerifiedIncome);
    el.statVerifiedIncomeMeta.textContent = `${approvedPayments.length} transaksi disetujui`;
    el.statPendingValue.textContent = String(pendingPayments.length);
    el.statPendingMeta.textContent = `${DB.formatRupiah(totalPendingIncome)} dalam antrean`;
    el.statOverdueValue.textContent = `${overdueItems.length} Unit`;
    el.statOverdueMeta.textContent = `Total tunggakan ${DB.formatRupiah(totalOverdueAmount)}`;

    el.quickVerifyHint.textContent =
      pendingPayments.length > 0
        ? `${pendingPayments.length} pembayaran perlu diverifikasi`
        : "Tidak ada antrean saat ini";

    el.statActiveReportsBadge.textContent = `${activeReports.length} Aktif`;
    el.statActiveReportsBadge.className = `badge tabular ${activeReports.length > 0 ? "badge-danger" : "badge-success"}`;
    el.statActiveReportsValue.textContent =
      activeReports.length > 0
        ? `${activeReports.length} laporan sedang diproses`
        : "Semua laporan sudah selesai";

    // Daftar laporan aktif
    el.dashboardActiveReportsList.innerHTML =
      activeReports.length > 0
        ? activeReports
            .slice(0, 4)
            .map(
              (rep) => `
          <div class="mini-list-item">
            <div class="mini-list-main">
              <p class="mini-list-title">${esc(rep.title)}</p>
              <p class="mini-list-meta">${esc(rep.unitName || "-")} • ${esc(rep.tenantName || "-")} • ${esc(DB.formatTanggal(rep.createdAt, { short: true }))}</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-dash-report="${esc(rep.id)}">Kelola</button>
          </div>
        `
            )
            .join("")
        : `<div class="empty-inline">Belum ada laporan kerusakan aktif.</div>`;

    el.dashboardActiveReportsList.querySelectorAll("[data-dash-report]").forEach((btn) => {
      btn.addEventListener("click", () => openManageReportModal(btn.dataset.dashReport));
    });

    // Antrean verifikasi pembayaran
    el.dashboardPendingPaymentsList.innerHTML =
      pendingPayments.length > 0
        ? pendingPayments
            .slice(0, 4)
            .map(
              (pay) => `
          <div class="mini-list-item">
            <div class="mini-list-main">
              <p class="mini-list-title">${esc(pay.tenantName || "-")} (${esc(pay.unitName || "-")})</p>
              <p class="mini-list-meta tabular">${esc(formatPeriodRange(pay.periods))} • ${esc(DB.formatRupiah(pay.totalAmount))}</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-dash-verify="${esc(pay.id)}">Tinjau</button>
          </div>
        `
            )
            .join("")
        : `<div class="empty-inline">Tidak ada pembayaran menunggu verifikasi.</div>`;

    el.dashboardPendingPaymentsList.querySelectorAll("[data-dash-verify]").forEach((btn) => {
      btn.addEventListener("click", () => openVerifyPaymentModal(btn.dataset.dashVerify));
    });

    // Ringkasan unit menunggak
    el.dashboardOverdueUnitsList.innerHTML =
      overdueItems.length > 0
        ? overdueItems
            .map(({ unit, tenant, summary }) => {
              const waUrl = buildReminderWaUrl(db.settings, tenant, unit, summary);
              return `
          <div class="mini-list-item">
            <div class="mini-list-main">
              <p class="mini-list-title">${esc(unit.name)} — ${esc(tenant.fullName)}</p>
              <p class="mini-list-meta tabular">${esc(summary.dueBills.length)} bulan (${esc(formatPeriodRange(summary.dueBills.map((b) => b.period)))}) • ${esc(DB.formatRupiah(summary.totalDueAmount))}</p>
            </div>
            <a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-soft btn-sm">${ICONS.wa} Ingatkan</a>
          </div>
        `;
            })
            .join("")
        : `<div class="empty-inline">Seluruh unit terisi sudah lunas bulan ini.</div>`;
  }

  // --------------------------------------------------------------------------
  // 2. Render Manajemen Pembayaran & Status Tagihan Unit
  // --------------------------------------------------------------------------

  function buildReminderWaUrl(settings, tenant, unit, summary) {
    const periodsText = summary.dueBills.map((b) => DB.formatPeriod(b.period)).join(", ");
    const bankLine = settings.bankAccount
      ? `\nTransfer: ${settings.bankName || "Bank"} ${settings.bankAccount} a.n. ${settings.bankHolder || "-"}`
      : "";
    const msg =
      `Halo ${tenant.nickname || tenant.fullName}, pengingat tagihan sewa ${unit.name} SiKontrakan.\n` +
      `Periode belum dibayar: ${periodsText}.\n` +
      `Total tagihan: ${DB.formatRupiah(summary.totalDueAmount)}.${bankLine}\n` +
      `Jika sudah membayar, silakan unggah bukti lewat portal penghuni. Terima kasih.`;
    return DB.buildWhatsAppUrl(tenant.phone, msg);
  }

  function renderPaymentsView(db) {
    // Sub-tab aktif
    document.querySelectorAll("[data-payment-subtab]").forEach((btn) => {
      const active = btn.dataset.paymentSubtab === state.paymentSubtab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    el.paymentTransactionsPanel.hidden = state.paymentSubtab !== "transactions";
    el.paymentUnitStatusPanel.hidden = state.paymentSubtab !== "unitStatus";

    // Filter pills
    el.paymentStatusFilters.querySelectorAll("[data-payment-filter]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.paymentFilter === state.paymentFilter);
    });

    renderPaymentsTable(db);
    renderUnitBillingTable(db);
  }

  function renderPaymentsTable(db) {
    const query = state.search.payments.trim().toLowerCase();
    const payments = [...(db.payments || [])]
      .filter((pay) => {
        const st = normalizePaymentStatus(pay.status);
        if (state.paymentFilter !== "all" && st.key !== state.paymentFilter) return false;
        if (!query) return true;
        const periodLabel = formatPeriodRange(pay.periods).toLowerCase();
        const hay = `${pay.id} ${pay.tenantName} ${pay.unitName} ${pay.methodLabel} ${periodLabel}`.toLowerCase();
        return hay.includes(query);
      })
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    setTableMobileMode(el.paymentsTableBody, el.paymentsMobileCards);

    if (payments.length === 0) {
      el.paymentsTableBody.innerHTML = `<tr><td colspan="7" class="table-empty">Tidak ada transaksi sesuai filter atau pencarian.</td></tr>`;
      el.paymentsMobileCards.innerHTML = `<div class="empty-inline">Tidak ada transaksi sesuai filter atau pencarian.</div>`;
      return;
    }

    el.paymentsTableBody.innerHTML = payments
      .map((pay) => {
        const st = normalizePaymentStatus(pay.status);
        const btnLabel = st.key === "menunggu" ? "Verifikasi" : "Detail";
        const btnClass = st.key === "menunggu" ? "btn-primary" : "btn-secondary";
        return `
          <tr>
            <td>
              <span class="cell-primary tabular">${esc(pay.id)}</span>
              <span class="cell-sub">${esc(DB.formatTanggal(pay.createdAt, { short: true, withTime: true }))}</span>
            </td>
            <td>
              <span class="cell-primary">${esc(pay.tenantName || "-")}</span>
              <span class="cell-sub">${esc(pay.unitName || "-")}</span>
            </td>
            <td>
              <span class="cell-primary">${esc(formatPeriodRange(pay.periods))}</span>
              <span class="cell-sub">${esc(pay.monthCount || (pay.periods || []).length)} bulan</span>
            </td>
            <td>${esc(pay.methodLabel || pay.method)}</td>
            <td class="text-right tabular"><strong>${esc(DB.formatRupiah(pay.totalAmount))}</strong></td>
            <td><span class="badge ${st.badgeClass}">${esc(st.label)}</span></td>
            <td class="text-right">
              <div class="row-actions">
                <button type="button" class="btn ${btnClass} btn-sm" data-verify-pay="${esc(pay.id)}">${esc(btnLabel)}</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");

    el.paymentsMobileCards.innerHTML = payments
      .map((pay) => {
        const st = normalizePaymentStatus(pay.status);
        const btnLabel = st.key === "menunggu" ? "Verifikasi" : "Lihat Detail";
        const btnClass = st.key === "menunggu" ? "btn-primary" : "btn-secondary";
        return `
          <article class="mobile-item-card">
            <div class="mobile-item-head">
              <div>
                <p class="cell-primary">${esc(pay.tenantName || "-")} — ${esc(pay.unitName || "-")}</p>
                <span class="cell-sub tabular">${esc(pay.id)} • ${esc(DB.formatTanggal(pay.createdAt, { short: true }))}</span>
              </div>
              <span class="badge ${st.badgeClass}">${esc(st.label)}</span>
            </div>
            <div class="mobile-item-meta">
              <div>
                <span class="mobile-meta-label">Periode</span>
                <span>${esc(formatPeriodRange(pay.periods))}</span>
              </div>
              <div>
                <span class="mobile-meta-label">Nominal</span>
                <strong class="tabular">${esc(DB.formatRupiah(pay.totalAmount))}</strong>
              </div>
              <div>
                <span class="mobile-meta-label">Metode</span>
                <span>${esc(pay.methodLabel || pay.method)}</span>
              </div>
              <div>
                <span class="mobile-meta-label">Durasi</span>
                <span>${esc(pay.monthCount || (pay.periods || []).length)} bulan</span>
              </div>
            </div>
            <div class="mobile-item-actions">
              <button type="button" class="btn ${btnClass} btn-sm" data-verify-pay="${esc(pay.id)}">${esc(btnLabel)}</button>
            </div>
          </article>
        `;
      })
      .join("");

    [el.paymentsTableBody, el.paymentsMobileCards].forEach((container) => {
      container.querySelectorAll("[data-verify-pay]").forEach((btn) => {
        btn.addEventListener("click", () => openVerifyPaymentModal(btn.dataset.verifyPay));
      });
    });
  }

  function renderUnitBillingTable(db) {
    const query = state.search.unitBilling.trim().toLowerCase();
    const units = [...(db.units || [])].sort((a, b) =>
      String(a.unitNumber || a.name).localeCompare(String(b.unitNumber || b.name), "id", { numeric: true })
    );

    const rows = units
      .map((unit) => {
        const tenant = unit.currentTenantId
          ? db.users.find((u) => u.id === unit.currentTenantId && u.isActive)
          : null;
        const summary = tenant ? DB.getTenantBillingSummary(db, tenant.id) : null;
        const paidSorted =
          summary && summary.paidBills.length > 0
            ? [...summary.paidBills].sort((a, b) => DB.comparePeriod(a.period, b.period))
            : [];
        const lastPaid = paidSorted.length > 0 ? paidSorted[paidSorted.length - 1].period : null;
        return { unit, tenant, summary, lastPaid };
      })
      .filter(({ unit, tenant }) => {
        if (!query) return true;
        const hay = `${unit.name} ${unit.address} ${tenant ? tenant.fullName : "kosong"}`.toLowerCase();
        return hay.includes(query);
      });

    setTableMobileMode(el.unitBillingTableBody, el.unitBillingMobileCards);

    if (rows.length === 0) {
      el.unitBillingTableBody.innerHTML = `<tr><td colspan="7" class="table-empty">Tidak ada unit yang cocok dengan pencarian.</td></tr>`;
      el.unitBillingMobileCards.innerHTML = `<div class="empty-inline">Tidak ada unit yang cocok dengan pencarian.</div>`;
      return;
    }

    el.unitBillingTableBody.innerHTML = rows
      .map(({ unit, tenant, summary, lastPaid }) => {
        if (!tenant || !summary) {
          return `
            <tr>
              <td><span class="cell-primary">${esc(unit.name)}</span><span class="cell-sub tabular">${esc(DB.formatRupiah(unit.rentPrice))}/bln</span></td>
              <td class="cell-sub">Belum berpenghuni</td>
              <td><span class="badge badge-neutral">Kosong</span></td>
              <td>-</td>
              <td>-</td>
              <td class="text-right tabular">Rp 0</td>
              <td class="text-right">-</td>
            </tr>
          `;
        }
        const badge =
          summary.billingState === DB.CONSTANTS.BILL_STATUS.UNPAID
            ? `<span class="badge badge-danger">Belum Bayar</span>`
            : summary.billingState === DB.CONSTANTS.BILL_STATUS.PENDING
            ? `<span class="badge badge-warning">Dalam Antrean</span>`
            : `<span class="badge badge-success">Lunas</span>`;
        const dueCountText =
          summary.dueBills.length > 0
            ? `${summary.dueBills.length} bln (${formatPeriodRange(summary.dueBills.map((b) => b.period))})`
            : "-";
        const waUrl = buildReminderWaUrl(db.settings, tenant, unit, summary);
        const actions = [];
        if (summary.dueBills.length > 0) {
          actions.push(
            `<a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-soft btn-sm">${ICONS.wa} Ingatkan WA</a>`
          );
        }
        actions.push(
          `<button type="button" class="btn btn-secondary btn-sm" data-cash-tenant="${esc(tenant.id)}">Catat Tunai</button>`
        );

        return `
          <tr>
            <td><span class="cell-primary">${esc(unit.name)}</span><span class="cell-sub tabular">${esc(DB.formatRupiah(unit.rentPrice))}/bln</span></td>
            <td><span class="cell-primary">${esc(tenant.fullName)}</span><span class="cell-sub tabular">${esc(tenant.phone || "-")}</span></td>
            <td>${badge}</td>
            <td>${esc(lastPaid ? DB.formatPeriod(lastPaid, { short: true }) : "-")}</td>
            <td>${esc(dueCountText)}</td>
            <td class="text-right tabular"><strong>${esc(DB.formatRupiah(summary.totalDueAmount))}</strong></td>
            <td class="text-right"><div class="row-actions">${actions.join("")}</div></td>
          </tr>
        `;
      })
      .join("");

    el.unitBillingMobileCards.innerHTML = rows
      .map(({ unit, tenant, summary, lastPaid }) => {
        if (!tenant || !summary) {
          return `
            <article class="mobile-item-card">
              <div class="mobile-item-head">
                <div>
                  <p class="cell-primary">${esc(unit.name)}</p>
                  <span class="cell-sub tabular">${esc(DB.formatRupiah(unit.rentPrice))}/bulan</span>
                </div>
                <span class="badge badge-neutral">Kosong</span>
              </div>
            </article>
          `;
        }
        const badge =
          summary.billingState === DB.CONSTANTS.BILL_STATUS.UNPAID
            ? `<span class="badge badge-danger">Belum Bayar</span>`
            : summary.billingState === DB.CONSTANTS.BILL_STATUS.PENDING
            ? `<span class="badge badge-warning">Dalam Antrean</span>`
            : `<span class="badge badge-success">Lunas</span>`;
        const waUrl = buildReminderWaUrl(db.settings, tenant, unit, summary);
        return `
          <article class="mobile-item-card">
            <div class="mobile-item-head">
              <div>
                <p class="cell-primary">${esc(unit.name)} — ${esc(tenant.fullName)}</p>
                <span class="cell-sub tabular">${esc(tenant.phone || "-")}</span>
              </div>
              ${badge}
            </div>
            <div class="mobile-item-meta">
              <div>
                <span class="mobile-meta-label">Lunas s/d</span>
                <span>${esc(lastPaid ? DB.formatPeriod(lastPaid, { short: true }) : "-")}</span>
              </div>
              <div>
                <span class="mobile-meta-label">Tunggakan</span>
                <strong class="tabular">${esc(DB.formatRupiah(summary.totalDueAmount))}</strong>
              </div>
            </div>
            <div class="mobile-item-actions">
              ${
                summary.dueBills.length > 0
                  ? `<a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-soft btn-sm">${ICONS.wa} Ingatkan WA</a>`
                  : ""
              }
              <button type="button" class="btn btn-secondary btn-sm" data-cash-tenant="${esc(tenant.id)}">Catat Tunai</button>
            </div>
          </article>
        `;
      })
      .join("");

    [el.unitBillingTableBody, el.unitBillingMobileCards].forEach((container) => {
      container.querySelectorAll("[data-cash-tenant]").forEach((btn) => {
        btn.addEventListener("click", () => openCashPaymentModal(btn.dataset.cashTenant));
      });
    });
  }

  // --------------------------------------------------------------------------
  // Modal Verifikasi Pembayaran
  // --------------------------------------------------------------------------

  function openVerifyPaymentModal(paymentId) {
    const ctx = getAdminContext();
    const pay = (ctx.db.payments || []).find((p) => p.id === paymentId);
    if (!pay) {
      showToast("Data pembayaran tidak ditemukan.", "warning");
      return;
    }

    state.activeVerifyPaymentId = paymentId;
    const st = normalizePaymentStatus(pay.status);
    const isPending = st.key === "menunggu";
    const isCash = pay.method === DB.CONSTANTS.PAYMENT_METHOD.CASH;
    const proofSrc = safeImg(
      pay.proofImage,
      isCash ? DB.PLACEHOLDERS.cashReceipt : DB.PLACEHOLDERS.attachment
    );

    el.verifyPaymentModalTitle.textContent = isPending
      ? "Verifikasi Pembayaran Masuk"
      : "Detail Pembayaran";
    el.verifyPaymentSubtitle.textContent = `Kode referensi: ${pay.id} (${st.label})`;

    el.verifyPaymentDetails.innerHTML = `
      <div class="info-summary-item">
        <span class="info-summary-label">Penghuni</span>
        <span class="info-summary-value">${esc(pay.tenantName || "-")}</span>
      </div>
      <div class="info-summary-item">
        <span class="info-summary-label">Unit</span>
        <span class="info-summary-value">${esc(pay.unitName || "-")}</span>
      </div>
      <div class="info-summary-item">
        <span class="info-summary-label">Periode (${esc(pay.monthCount || (pay.periods || []).length)} bln)</span>
        <span class="info-summary-value">${esc(formatPeriodRange(pay.periods))}</span>
      </div>
      <div class="info-summary-item">
        <span class="info-summary-label">Total Nominal</span>
        <span class="info-summary-value tabular">${esc(DB.formatRupiah(pay.totalAmount))}</span>
      </div>
      <div class="info-summary-item">
        <span class="info-summary-label">Metode</span>
        <span class="info-summary-value">${esc(pay.methodLabel || pay.method)}</span>
      </div>
      <div class="info-summary-item">
        <span class="info-summary-label">Catatan Penghuni</span>
        <span class="info-summary-value">${esc(pay.note || "-")}</span>
      </div>
    `;

    el.verifyPaymentProofImg.src = proofSrc;
    el.verifyAdminNoteInput.value = pay.adminNote || "";
    el.verifyAdminNoteInput.readOnly = !isPending;
    el.rejectPaymentBtn.hidden = !isPending;
    el.approvePaymentBtn.hidden = !isPending;

    openModal(el.verifyPaymentModal);
  }

  function handleApprovePayment() {
    if (!state.activeVerifyPaymentId) return;
    const ctx = getAdminContext();
    if (!ctx.admin) return showLogin();

    const db = ctx.db;
    const pay = db.payments.find((p) => p.id === state.activeVerifyPaymentId);
    if (!pay || normalizePaymentStatus(pay.status).key !== "menunggu") {
      showToast("Pembayaran ini sudah diproses sebelumnya.", "warning");
      closeModal(el.verifyPaymentModal);
      renderApp();
      return;
    }

    const nowIso = new Date().toISOString();
    const adminNote =
      el.verifyAdminNoteInput.value.trim() ||
      "Pembayaran telah diterima dan diverifikasi pengelola.";

    pay.status = DB.CONSTANTS.PAYMENT_STATUS.APPROVED;
    pay.adminNote = adminNote;
    pay.verifiedBy = ctx.admin.id;
    pay.verifiedAt = nowIso;

    // Gunakan konstanta "lunas" dari shared/db.js agar sinkron langsung dengan Portal Penghuni
    (pay.billIds || []).forEach((billId) => {
      const bill = db.bills.find((b) => b.id === billId);
      if (bill) {
        bill.status = DB.CONSTANTS.BILL_STATUS.PAID;
        bill.paymentId = pay.id;
        bill.paidAt = nowIso;
        bill.tenantId = pay.tenantId;
      }
    });

    if (pay.unitId) {
      DB.ensureFutureBills(db, pay.unitId, 14);
    }

    DB.addNotification(db, {
      ownerId: pay.ownerId || db.ownerId,
      recipientRole: "tenant",
      recipientId: pay.tenantId,
      type: "payment",
      title: "Pembayaran Disetujui",
      message: `Pembayaran ${formatPeriodRange(pay.periods)} sebesar ${DB.formatRupiah(pay.totalAmount)} telah disetujui dan tagihan dinyatakan Lunas.`,
      relatedId: pay.id,
      createdAt: nowIso
    });

    if (!saveDbSafe(db)) return;
    closeModal(el.verifyPaymentModal);
    showToast("Pembayaran berhasil disetujui & tagihan ditandai Lunas.", "success");
    renderApp();
  }

  function handleRejectPayment() {
    if (!state.activeVerifyPaymentId) return;
    const reason = el.verifyAdminNoteInput.value.trim();
    if (!reason) {
      showToast("Alasan penolakan wajib diisi pada kolom Catatan Pengelola.", "warning");
      el.verifyAdminNoteInput.focus();
      return;
    }

    const ctx = getAdminContext();
    if (!ctx.admin) return showLogin();

    const db = ctx.db;
    const pay = db.payments.find((p) => p.id === state.activeVerifyPaymentId);
    if (!pay || normalizePaymentStatus(pay.status).key !== "menunggu") {
      showToast("Pembayaran ini sudah diproses sebelumnya.", "warning");
      closeModal(el.verifyPaymentModal);
      renderApp();
      return;
    }

    const nowIso = new Date().toISOString();
    pay.status = DB.CONSTANTS.PAYMENT_STATUS.REJECTED;
    pay.adminNote = reason;
    pay.verifiedBy = ctx.admin.id;
    pay.verifiedAt = nowIso;

    (pay.billIds || []).forEach((billId) => {
      const bill = db.bills.find((b) => b.id === billId);
      if (bill && (bill.paymentId === pay.id || bill.status === DB.CONSTANTS.BILL_STATUS.PENDING)) {
        bill.status = DB.CONSTANTS.BILL_STATUS.UNPAID;
        bill.paymentId = null;
        bill.paidAt = null;
      }
    });

    DB.addNotification(db, {
      ownerId: pay.ownerId || db.ownerId,
      recipientRole: "tenant",
      recipientId: pay.tenantId,
      type: "payment",
      title: "Pembayaran Ditolak",
      message: `Pembayaran ${formatPeriodRange(pay.periods)} (${DB.formatRupiah(pay.totalAmount)}) ditolak. Alasan: ${reason}`,
      relatedId: pay.id,
      createdAt: nowIso
    });

    if (!saveDbSafe(db)) return;
    closeModal(el.verifyPaymentModal);
    showToast("Pembayaran ditolak & status tagihan dikembalikan.", "warning");
    renderApp();
  }

  // --------------------------------------------------------------------------
  // Modal Catat Pembayaran Tunai (Cash)
  // --------------------------------------------------------------------------

  function openCashPaymentModal(preselectedTenantId) {
    const ctx = getAdminContext();
    const db = ctx.db;
    const activeTenants = (db.users || []).filter((u) => u.isActive && u.unitId);

    if (activeTenants.length === 0) {
      showToast("Belum ada penghuni aktif yang terhubung ke unit.", "warning");
      return;
    }

    el.cashTenantSelect.innerHTML = activeTenants
      .map((t) => {
        const unit = db.units.find((u) => u.id === t.unitId);
        return `<option value="${esc(t.id)}">${esc(t.fullName)} — ${esc(unit ? unit.name : "-")}</option>`;
      })
      .join("");

    if (preselectedTenantId && activeTenants.some((t) => t.id === preselectedTenantId)) {
      el.cashTenantSelect.value = preselectedTenantId;
    }

    el.cashDateInput.value = localDateString(new Date());
    el.cashNoteInput.value = "";
    el.cashReceiptInput.value = "";
    state.cashDraftReceiptImage = "";
    state.cashDraftReceiptLabel = "";
    syncCashReceiptPreview();

    syncCashModalBills(db, 1);
    openModal(el.cashPaymentModal);
  }

  function syncCashReceiptPreview() {
    if (DB.isSafeImageSrc(state.cashDraftReceiptImage)) {
      el.cashReceiptPreviewImg.src = state.cashDraftReceiptImage;
      el.cashReceiptLabel.textContent = state.cashDraftReceiptLabel || "Foto nota siap disimpan";
      el.cashReceiptPreviewWrap.hidden = false;
    } else {
      el.cashReceiptPreviewWrap.hidden = true;
      el.cashReceiptPreviewImg.src = "";
    }
  }

  function syncCashModalBills(db, desiredCount) {
    const tenant = db.users.find((u) => u.id === el.cashTenantSelect.value && u.isActive);
    const eligible = getCashEligibleBills(db, tenant);
    const maxCount = Math.min(MAX_CASH_MONTHS, eligible.length);

    if (maxCount === 0) {
      state.cashSelectedBillIds = [];
      el.cashMonthsInput.value = "0";
      el.cashMonthsInput.max = "0";
      el.cashPeriodPreview.textContent = "Tidak ada tagihan belum bayar (cek pembayaran menunggu).";
      el.cashTotalDisplay.value = DB.formatRupiah(0);
      if (el.cashBillsChecklistWrap) {
        el.cashBillsChecklistWrap.innerHTML = `<span class="field-hint">Seluruh bulan tersedia sudah lunas atau sedang menunggu verifikasi.</span>`;
      }
      document.querySelectorAll("[data-cash-preset]").forEach((btn) => {
        btn.disabled = true;
        btn.classList.remove("is-active");
      });
      return;
    }

    const safeCount = Math.max(1, Math.min(maxCount, Number(desiredCount) || 1));
    const chosen = eligible.slice(0, safeCount);
    state.cashSelectedBillIds = chosen.map((b) => b.id);

    el.cashMonthsInput.min = "1";
    el.cashMonthsInput.max = String(maxCount);
    el.cashMonthsInput.value = String(safeCount);
    el.cashPeriodPreview.textContent = `Periode: ${formatPeriodRange(chosen.map((b) => b.period))}`;
    const total = chosen.reduce((s, b) => s + (Number(b.amount) || 0), 0);
    el.cashTotalDisplay.value = DB.formatRupiah(total);

    document.querySelectorAll("[data-cash-preset]").forEach((btn) => {
      const m = Number(btn.dataset.cashPreset);
      btn.disabled = m > maxCount;
      btn.classList.toggle("is-active", m === safeCount);
    });

    if (el.cashBillsChecklistWrap) {
      const chosenSet = new Set(state.cashSelectedBillIds);
      const currentPeriod = DB.getCurrentPeriod();
      el.cashBillsChecklistWrap.innerHTML = eligible
        .slice(0, MAX_CASH_MONTHS)
        .map((bill, idx) => {
          const isOverdue = DB.comparePeriod(bill.period, currentPeriod) <= 0;
          return `
            <label class="checkbox-row" style="justify-content:space-between;background:#fff;padding:8px 10px;border:1px solid #D5E2DF;border-radius:10px;">
              <span style="display:inline-flex;align-items:center;gap:8px;">
                <input type="checkbox" class="checkbox-input" data-cash-bill-idx="${esc(idx)}" ${chosenSet.has(bill.id) ? "checked" : ""}>
                <span>${esc(DB.formatPeriod(bill.period))}</span>
                ${isOverdue ? `<span class="badge badge-danger">Tunggakan</span>` : `<span class="badge badge-neutral">Dimuka</span>`}
              </span>
              <span class="tabular" style="font-size:0.8125rem;color:#1B3B36;">${esc(DB.formatRupiah(bill.amount))}</span>
            </label>
          `;
        })
        .join("");

      el.cashBillsChecklistWrap.querySelectorAll("[data-cash-bill-idx]").forEach((cb) => {
        cb.addEventListener("change", () => {
          const idx = Number(cb.dataset.cashBillIdx);
          const nextCount = cb.checked ? idx + 1 : Math.max(0, idx);
          if (nextCount === 0) {
            cb.checked = true;
            showToast("Minimal 1 bulan wajib dipilih.", "warning");
            return;
          }
          syncCashModalBills(DB.load(), nextCount);
        });
      });
    }
  }

  function handleSubmitCashPayment(event) {
    event.preventDefault();
    const ctx = getAdminContext();
    if (!ctx.admin) return showLogin();

    const db = ctx.db;
    const tenant = db.users.find((u) => u.id === el.cashTenantSelect.value && u.isActive);
    if (!tenant || !tenant.unitId) {
      showToast("Pilih penghuni aktif yang valid.", "warning");
      return;
    }

    const unit = db.units.find((u) => u.id === tenant.unitId);
    const eligible = getCashEligibleBills(db, tenant);
    const chosenBills = eligible.filter((b) => state.cashSelectedBillIds.includes(b.id));
    if (chosenBills.length === 0) {
      showToast("Tidak ada tagihan bulan yang dipilih.", "warning");
      return;
    }

    const paidIso = dateInputToIso(el.cashDateInput.value);
    const totalAmount = chosenBills.reduce((s, b) => s + (Number(b.amount) || 0), 0);
    const periods = chosenBills.map((b) => b.period);
    const billIds = chosenBills.map((b) => b.id);
    const paymentId = DB.generateId("pay");
    const hasUploadedReceipt = DB.isSafeImageSrc(state.cashDraftReceiptImage);
    const receiptImg = hasUploadedReceipt
      ? state.cashDraftReceiptImage
      : DB.PLACEHOLDERS.cashReceipt;
    const note = el.cashNoteInput.value.trim();

    db.payments.unshift({
      id: paymentId,
      ownerId: tenant.ownerId || db.ownerId,
      tenantId: tenant.id,
      tenantName: tenant.fullName,
      unitId: tenant.unitId,
      unitName: unit ? unit.name : "-",
      billIds,
      periods,
      monthCount: chosenBills.length,
      totalAmount,
      method: DB.CONSTANTS.PAYMENT_METHOD.CASH,
      methodLabel: "Tunai (Cash)",
      proofImage: receiptImg,
      note: note || "Pembayaran tunai diterima langsung oleh pengelola.",
      adminNote: hasUploadedReceipt
        ? "Pembayaran tunai dicatat beserta foto nota oleh pengelola."
        : "Pembayaran tunai dicatat oleh pengelola (placeholder nota otomatis).",
      status: DB.CONSTANTS.PAYMENT_STATUS.APPROVED,
      recordedBy: ctx.admin.id,
      verifiedBy: ctx.admin.id,
      createdAt: paidIso,
      verifiedAt: paidIso
    });

    db.bills.forEach((bill) => {
      if (billIds.includes(bill.id)) {
        bill.status = DB.CONSTANTS.BILL_STATUS.PAID;
        bill.paymentId = paymentId;
        bill.paidAt = paidIso;
        bill.tenantId = tenant.id;
      }
    });

    if (unit) {
      DB.ensureFutureBills(db, unit.id, 14);
    }

    DB.addNotification(db, {
      ownerId: tenant.ownerId || db.ownerId,
      recipientRole: "tenant",
      recipientId: tenant.id,
      type: "payment",
      title: "Pembayaran Tunai Tercatat",
      message: `Pembayaran tunai ${chosenBills.length} bulan (${formatPeriodRange(periods)}) sebesar ${DB.formatRupiah(totalAmount)} telah dicatat & diverifikasi pengelola.`,
      relatedId: paymentId,
      createdAt: new Date().toISOString()
    });

    if (!saveDbSafe(db)) return;
    closeModal(el.cashPaymentModal);
    showToast("Pembayaran tunai berhasil dicatat & langsung terverifikasi.", "success");
    renderApp();
  }

  // --------------------------------------------------------------------------
  // 3. Render Laporan Kerusakan (#adminReportsView)
  // --------------------------------------------------------------------------

  function renderReportsView(db) {
    el.reportStatusFilters.querySelectorAll("[data-report-filter]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.reportFilter === state.reportFilter);
    });

    const query = state.search.reports.trim().toLowerCase();
    const reports = [...(db.reports || [])]
      .filter((rep) => {
        const st = normalizeReportStatus(rep.status);
        if (state.reportFilter !== "all" && st.key !== state.reportFilter) return false;
        if (!query) return true;
        const hay = `${rep.title} ${rep.category} ${rep.unitName} ${rep.tenantName} ${rep.description}`.toLowerCase();
        return hay.includes(query);
      })
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    setTableMobileMode(el.reportsTableBody, el.reportsMobileCards);

    if (reports.length === 0) {
      el.reportsTableBody.innerHTML = `<tr><td colspan="6" class="table-empty">Tidak ada laporan kerusakan sesuai filter.</td></tr>`;
      el.reportsMobileCards.innerHTML = `<div class="empty-inline">Tidak ada laporan kerusakan sesuai filter.</div>`;
      return;
    }

    el.reportsTableBody.innerHTML = reports
      .map((rep) => {
        const st = normalizeReportStatus(rep.status);
        const beforeSrc = safeImg(rep.beforeImage, DB.PLACEHOLDERS.reportBefore);
        const hasAfter = DB.isSafeImageSrc(rep.afterImage);
        return `
          <tr>
            <td>
              <span class="cell-primary">${esc(DB.formatTanggal(rep.createdAt, { short: true }))}</span>
              ${rep.resolvedAt ? `<span class="cell-sub">Selesai ${esc(DB.formatTanggal(rep.resolvedAt, { short: true }))}</span>` : ""}
            </td>
            <td>
              <span class="cell-primary">${esc(rep.unitName || "-")}</span>
              <span class="cell-sub">${esc(rep.tenantName || "-")}</span>
            </td>
            <td>
              <span class="cell-primary">${esc(rep.title)}</span>
              <span class="cell-sub">${esc(rep.category || "Umum")}</span>
            </td>
            <td>
              <div class="row-actions" style="justify-content:flex-start;">
                <button type="button" class="table-thumb-btn" data-zoom-src="${esc(beforeSrc)}" data-zoom-cap="Foto Kondisi Awal - ${esc(rep.title)}" title="Lihat foto kondisi awal">
                  <img src="${esc(beforeSrc)}" alt="Kondisi awal">
                </button>
                ${
                  hasAfter
                    ? `<button type="button" class="table-thumb-btn" data-zoom-src="${esc(rep.afterImage)}" data-zoom-cap="Foto Hasil Perbaikan - ${esc(rep.title)}" title="Lihat foto hasil perbaikan"><img src="${esc(rep.afterImage)}" alt="Hasil perbaikan"></button>`
                    : `<span class="cell-sub">Belum ada foto akhir</span>`
                }
              </div>
            </td>
            <td><span class="badge ${st.badgeClass}">${esc(st.label)}</span></td>
            <td class="text-right">
              <button type="button" class="btn ${st.key === "selesai" ? "btn-secondary" : "btn-primary"} btn-sm" data-manage-report="${esc(rep.id)}">
                ${st.key === "selesai" ? "Lihat Detail" : "Kelola / Selesaikan"}
              </button>
            </td>
          </tr>
        `;
      })
      .join("");

    el.reportsMobileCards.innerHTML = reports
      .map((rep) => {
        const st = normalizeReportStatus(rep.status);
        return `
          <article class="mobile-item-card">
            <div class="mobile-item-head">
              <div>
                <p class="cell-primary">${esc(rep.title)}</p>
                <span class="cell-sub">${esc(rep.unitName || "-")} • ${esc(rep.tenantName || "-")}</span>
              </div>
              <span class="badge ${st.badgeClass}">${esc(st.label)}</span>
            </div>
            <div class="mobile-item-meta">
              <div>
                <span class="mobile-meta-label">Kategori</span>
                <span>${esc(rep.category || "Umum")}</span>
              </div>
              <div>
                <span class="mobile-meta-label">Tanggal</span>
                <span>${esc(DB.formatTanggal(rep.createdAt, { short: true }))}</span>
              </div>
            </div>
            <div class="mobile-item-actions">
              <button type="button" class="btn ${st.key === "selesai" ? "btn-secondary" : "btn-primary"} btn-sm" data-manage-report="${esc(rep.id)}">
                ${st.key === "selesai" ? "Lihat Detail" : "Kelola / Selesaikan"}
              </button>
            </div>
          </article>
        `;
      })
      .join("");

    [el.reportsTableBody, el.reportsMobileCards].forEach((container) => {
      container.querySelectorAll("[data-manage-report]").forEach((btn) => {
        btn.addEventListener("click", () => openManageReportModal(btn.dataset.manageReport));
      });
      container.querySelectorAll("[data-zoom-src]").forEach((btn) => {
        btn.addEventListener("click", () => openLightbox(btn.dataset.zoomSrc, btn.dataset.zoomCap));
      });
    });
  }

  function openManageReportModal(reportId) {
    const db = DB.load();
    const rep = (db.reports || []).find((r) => r.id === reportId);
    if (!rep) {
      showToast("Laporan tidak ditemukan.", "warning");
      return;
    }

    state.activeManageReportId = reportId;
    const st = normalizeReportStatus(rep.status);
    const beforeSrc = safeImg(rep.beforeImage, DB.PLACEHOLDERS.reportBefore);

    el.manageReportModalTitle.textContent =
      st.key === "selesai" ? "Detail Laporan Selesai" : "Kelola Laporan Kerusakan";
    el.manageReportSubtitle.textContent = `${rep.unitName || "-"} • Dilaporkan ${DB.formatTanggal(rep.createdAt, { withTime: true })}`;
    el.manageReportDetails.innerHTML = `
      <div class="info-summary-item">
        <span class="info-summary-label">Penghuni</span>
        <span class="info-summary-value">${esc(rep.tenantName || "-")}</span>
      </div>
      <div class="info-summary-item">
        <span class="info-summary-label">Kategori</span>
        <span class="info-summary-value">${esc(rep.category || "Umum")}</span>
      </div>
      <div class="info-summary-item">
        <span class="info-summary-label">Judul Laporan</span>
        <span class="info-summary-value">${esc(rep.title)}</span>
      </div>
      <div class="info-summary-item">
        <span class="info-summary-label">Status Saat Ini</span>
        <span class="info-summary-value">${esc(st.label)}</span>
      </div>
    `;
    el.manageReportDescBox.textContent = rep.description || "-";
    el.manageReportBeforeImg.src = beforeSrc;

    el.manageReportStatusSelect.value = st.key === "selesai" ? "Selesai" : "Sedang Diproses";
    el.manageReportNoteInput.value = rep.adminNote || "";
    el.reportAfterInput.value = "";

    state.reportDraftAfterImage = DB.isSafeImageSrc(rep.afterImage) ? rep.afterImage : "";
    state.reportDraftAfterLabel = state.reportDraftAfterImage
      ? "Foto hasil perbaikan tersimpan"
      : "";
    syncReportAfterPreview();

    openModal(el.manageReportModal);
  }

  function syncReportAfterPreview() {
    if (DB.isSafeImageSrc(state.reportDraftAfterImage)) {
      el.reportAfterPreviewImg.src = state.reportDraftAfterImage;
      el.reportAfterLabel.textContent = state.reportDraftAfterLabel || "Foto perbaikan siap";
      el.reportAfterPreviewWrap.hidden = false;
    } else {
      el.reportAfterPreviewWrap.hidden = true;
      el.reportAfterPreviewImg.src = "";
    }
  }

  function handleSaveReportChanges(event) {
    event.preventDefault();
    if (!state.activeManageReportId) return;

    const db = DB.load();
    const rep = db.reports.find((r) => r.id === state.activeManageReportId);
    if (!rep) {
      closeModal(el.manageReportModal);
      return;
    }

    const nextStatus = el.manageReportStatusSelect.value; // "Sedang Diproses" | "Selesai"
    const note = el.manageReportNoteInput.value.trim();
    const prevKey = normalizeReportStatus(rep.status).key;

    if (nextStatus === "Selesai") {
      if (!DB.isSafeImageSrc(state.reportDraftAfterImage)) {
        showToast("Lampirkan foto hasil perbaikan (atau pakai contoh) sebelum menandai Selesai.", "warning");
        return;
      }
      if (!note) {
        showToast("Isi catatan penyelesaian perbaikan sebelum menandai Selesai.", "warning");
        el.manageReportNoteInput.focus();
        return;
      }
    }

    const nowIso = new Date().toISOString();
    rep.status = nextStatus;
    rep.adminNote = note;
    rep.afterImage = state.reportDraftAfterImage || "";
    rep.updatedAt = nowIso;

    if (nextStatus === "Selesai") {
      rep.resolvedAt = prevKey === "selesai" && rep.resolvedAt ? rep.resolvedAt : nowIso;
      DB.addNotification(db, {
        ownerId: rep.ownerId || db.ownerId,
        recipientRole: "tenant",
        recipientId: rep.tenantId,
        type: "report",
        title: "Laporan Kerusakan Selesai",
        message: `Laporan "${rep.title}" telah ditandai Selesai. Catatan pengelola: ${note}`,
        relatedId: rep.id,
        createdAt: nowIso
      });
    } else {
      rep.resolvedAt = null;
      DB.addNotification(db, {
        ownerId: rep.ownerId || db.ownerId,
        recipientRole: "tenant",
        recipientId: rep.tenantId,
        type: "report",
        title: "Pembaruan Laporan Kerusakan",
        message: `Laporan "${rep.title}" berstatus Sedang Diproses.${note ? ` Catatan: ${note}` : ""}`,
        relatedId: rep.id,
        createdAt: nowIso
      });
    }

    if (!saveDbSafe(db)) return;
    closeModal(el.manageReportModal);
    showToast(`Laporan diperbarui menjadi "${nextStatus}".`, "success");
    renderApp();
  }

  // --------------------------------------------------------------------------
  // 4. Render Unit Sewa (#adminUnitsView)
  // --------------------------------------------------------------------------

  function renderUnitsView(db) {
    const query = state.search.units.trim().toLowerCase();
    const units = [...(db.units || [])]
      .filter((unit) => {
        if (!query) return true;
        const hay = `${unit.name} ${unit.unitNumber} ${unit.address} ${unit.meterNumber} ${unit.waterPump} ${unit.area}`.toLowerCase();
        return hay.includes(query);
      })
      .sort((a, b) =>
        String(a.unitNumber || a.name).localeCompare(String(b.unitNumber || b.name), "id", { numeric: true })
      );

    setTableMobileMode(el.unitsTableBody, el.unitsMobileCards);

    if (units.length === 0) {
      el.unitsTableBody.innerHTML = `<tr><td colspan="6" class="table-empty">Tidak ada unit yang cocok dengan pencarian.</td></tr>`;
      el.unitsMobileCards.innerHTML = `<div class="empty-inline">Tidak ada unit yang cocok dengan pencarian.</div>`;
      return;
    }

    el.unitsTableBody.innerHTML = units
      .map((unit) => {
        const isOccupied = unit.status === DB.CONSTANTS.UNIT_STATUS.OCCUPIED;
        const tenant = unit.currentTenantId
          ? db.users.find((u) => u.id === unit.currentTenantId && u.isActive)
          : null;
        return `
          <tr>
            <td>
              <span class="cell-primary">${esc(unit.name)}</span>
              <span class="cell-sub">${esc(unit.address)}</span>
            </td>
            <td><span class="badge ${isOccupied ? "badge-success" : "badge-neutral"}">${isOccupied ? "Terisi" : "Kosong"}</span></td>
            <td class="tabular"><strong>${esc(DB.formatRupiah(unit.rentPrice))}</strong></td>
            <td>${tenant ? `<span class="cell-primary">${esc(tenant.fullName)}</span><span class="cell-sub">@${esc(tenant.username)}</span>` : `<span class="cell-sub">-</span>`}</td>
            <td>
              <span class="cell-sub">Meteran: ${esc(unit.meterNumber || "-")}</span>
              <span class="cell-sub">Luas: ${esc(unit.area || "-")} • ${esc(unit.waterPump || "-")}</span>
            </td>
            <td class="text-right">
              <button type="button" class="btn btn-secondary btn-sm" data-edit-unit="${esc(unit.id)}">Ubah Unit</button>
            </td>
          </tr>
        `;
      })
      .join("");

    el.unitsMobileCards.innerHTML = units
      .map((unit) => {
        const isOccupied = unit.status === DB.CONSTANTS.UNIT_STATUS.OCCUPIED;
        const tenant = unit.currentTenantId
          ? db.users.find((u) => u.id === unit.currentTenantId && u.isActive)
          : null;
        return `
          <article class="mobile-item-card">
            <div class="mobile-item-head">
              <div>
                <p class="cell-primary">${esc(unit.name)}</p>
                <span class="cell-sub">${esc(unit.address)}</span>
              </div>
              <span class="badge ${isOccupied ? "badge-success" : "badge-neutral"}">${isOccupied ? "Terisi" : "Kosong"}</span>
            </div>
            <div class="mobile-item-meta">
              <div>
                <span class="mobile-meta-label">Tarif / Bln</span>
                <strong class="tabular">${esc(DB.formatRupiah(unit.rentPrice))}</strong>
              </div>
              <div>
                <span class="mobile-meta-label">Penghuni</span>
                <span>${esc(tenant ? tenant.fullName : "Kosong")}</span>
              </div>
              <div>
                <span class="mobile-meta-label">Meteran</span>
                <span class="tabular">${esc(unit.meterNumber || "-")}</span>
              </div>
              <div>
                <span class="mobile-meta-label">Luas &amp; Pompa</span>
                <span>${esc(unit.area || "-")}</span>
              </div>
            </div>
            <div class="mobile-item-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-edit-unit="${esc(unit.id)}">Ubah Unit</button>
            </div>
          </article>
        `;
      })
      .join("");

    [el.unitsTableBody, el.unitsMobileCards].forEach((container) => {
      container.querySelectorAll("[data-edit-unit]").forEach((btn) => {
        btn.addEventListener("click", () => openUnitFormModal(btn.dataset.editUnit));
      });
    });
  }

  function openUnitFormModal(unitId) {
    el.unitForm.reset();
    if (!unitId) {
      el.unitFormModalTitle.textContent = "Tambah Unit Sewa";
      el.unitFormId.value = "";
      el.unitStatusSelect.value = DB.CONSTANTS.UNIT_STATUS.VACANT;
      el.unitStatusSelect.disabled = false;
      el.unitAddressInput.value = "Jalan Raya Setia Budi Blok A, Tangerang Selatan";
      openModal(el.unitFormModal);
      return;
    }

    const db = DB.load();
    const unit = db.units.find((u) => u.id === unitId);
    if (!unit) return;

    el.unitFormModalTitle.textContent = `Ubah ${unit.name}`;
    el.unitFormId.value = unit.id;
    el.unitNumberInput.value = unit.unitNumber || "";
    el.unitNameInput.value = unit.name || "";
    el.unitPriceInput.value = String(unit.rentPrice || 0);
    el.unitStatusSelect.value = unit.status || DB.CONSTANTS.UNIT_STATUS.VACANT;
    el.unitStatusSelect.disabled = Boolean(unit.currentTenantId);
    el.unitAddressInput.value = unit.address || "";
    el.unitMeterInput.value = unit.meterNumber || "";
    el.unitAreaInput.value = unit.area || "";
    el.unitPumpInput.value = unit.waterPump || "";
    el.unitNotesInput.value = unit.notes || "";
    openModal(el.unitFormModal);
  }

  function handleSaveUnit(event) {
    event.preventDefault();
    const db = DB.load();
    const unitId = el.unitFormId.value.trim();
    const unitNumber = el.unitNumberInput.value.trim();
    const name = el.unitNameInput.value.trim() || `Unit No. ${unitNumber}`;
    const rentPrice = Math.max(0, Math.round(Number(el.unitPriceInput.value) || 0));
    const address = el.unitAddressInput.value.trim();
    const meterNumber = el.unitMeterInput.value.trim();
    const area = el.unitAreaInput.value.trim();
    const waterPump = el.unitPumpInput.value.trim();
    const notes = el.unitNotesInput.value.trim();

    if (!unitNumber || !address || rentPrice <= 0) {
      showToast("Nomor unit, alamat, dan tarif sewa wajib diisi dengan benar.", "warning");
      return;
    }

    const duplicate = db.units.some(
      (u) => u.id !== unitId && String(u.unitNumber).toLowerCase() === unitNumber.toLowerCase()
    );
    if (duplicate) {
      showToast(`Unit nomor "${unitNumber}" sudah terdaftar.`, "warning");
      return;
    }

    if (!unitId) {
      const newUnitId = DB.generateId("unit");
      db.units.push({
        id: newUnitId,
        ownerId: db.ownerId || DB.DEFAULT_OWNER_ID,
        unitNumber,
        name,
        status: el.unitStatusSelect.value || DB.CONSTANTS.UNIT_STATUS.VACANT,
        rentPrice,
        address,
        meterNumber,
        area,
        waterPump,
        currentTenantId: null,
        notes
      });
      DB.ensureFutureBills(db, newUnitId, 14);
      if (!saveDbSafe(db)) return;
      closeModal(el.unitFormModal);
      showToast(`${name} berhasil ditambahkan dengan 14 bulan tagihan mendatang.`, "success");
      renderApp();
      return;
    }

    const unit = db.units.find((u) => u.id === unitId);
    if (!unit) return;

    const oldPrice = Number(unit.rentPrice) || 0;
    unit.unitNumber = unitNumber;
    unit.name = name;
    unit.rentPrice = rentPrice;
    unit.address = address;
    unit.meterNumber = meterNumber;
    unit.area = area;
    unit.waterPump = waterPump;
    unit.notes = notes;
    if (!unit.currentTenantId) {
      unit.status = el.unitStatusSelect.value || DB.CONSTANTS.UNIT_STATUS.VACANT;
    }

    // Perbarui tarif tagihan yang belum dibayar maupun mendatang ("belum_bayar")
    let updatedBillCount = 0;
    if (oldPrice !== rentPrice) {
      db.bills.forEach((bill) => {
        if (bill.unitId === unit.id && bill.status === DB.CONSTANTS.BILL_STATUS.UNPAID) {
          bill.amount = rentPrice;
          updatedBillCount += 1;
        }
      });
    }

    // Sinkronkan nama unit pada label pembayaran/laporan jika berubah
    db.payments.forEach((p) => {
      if (p.unitId === unit.id) p.unitName = name;
    });
    db.reports.forEach((r) => {
      if (r.unitId === unit.id) r.unitName = name;
    });

    DB.ensureFutureBills(db, unit.id, 14);
    if (!saveDbSafe(db)) return;
    closeModal(el.unitFormModal);
    showToast(
      updatedBillCount > 0
        ? `${name} diperbarui. ${updatedBillCount} tagihan belum bayar/mendatang ikut disesuaikan ke ${DB.formatRupiah(rentPrice)}.`
        : `${name} berhasil diperbarui.`,
      "success"
    );
    renderApp();
  }

  // --------------------------------------------------------------------------
  // 5. Render Data Penghuni (#adminTenantsView)
  // --------------------------------------------------------------------------

  function renderTenantsView(db) {
    el.tenantStatusFilters.querySelectorAll("[data-tenant-filter]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.tenantFilter === state.tenantFilter);
    });

    const query = state.search.tenants.trim().toLowerCase();
    const tenants = [...(db.users || [])]
      .filter((u) => {
        if (state.tenantFilter === "active" && !u.isActive) return false;
        if (state.tenantFilter === "inactive" && u.isActive) return false;
        if (!query) return true;
        const unit = db.units.find((un) => un.id === u.unitId);
        const hay = `${u.fullName} ${u.nickname} ${u.username} ${u.phone} ${unit ? unit.name : u.lastUnitName || ""}`.toLowerCase();
        return hay.includes(query);
      })
      .sort((a, b) => Number(b.isActive) - Number(a.isActive) || String(a.fullName).localeCompare(String(b.fullName)));

    setTableMobileMode(el.tenantsTableBody, el.tenantsMobileCards);

    if (tenants.length === 0) {
      el.tenantsTableBody.innerHTML = `<tr><td colspan="5" class="table-empty">Tidak ada data penghuni sesuai filter.</td></tr>`;
      el.tenantsMobileCards.innerHTML = `<div class="empty-inline">Tidak ada data penghuni sesuai filter.</div>`;
      return;
    }

    const buildActions = (u) => {
      if (u.isActive) {
        return `
          <button type="button" class="btn btn-secondary btn-sm" data-edit-tenant="${esc(u.id)}">Ubah</button>
          <button type="button" class="btn btn-soft btn-sm" data-pw-tenant="${esc(u.id)}">Ubah Sandi</button>
          <button type="button" class="btn btn-danger-outline btn-sm" data-deactivate-tenant="${esc(u.id)}">Nonaktifkan</button>
        `;
      }
      return `
        <button type="button" class="btn btn-danger btn-sm" data-purge-tenant="${esc(u.id)}">Bersihkan Riwayat</button>
      `;
    };

    el.tenantsTableBody.innerHTML = tenants
      .map((u) => {
        const unit = db.units.find((un) => un.id === u.unitId);
        const unitText = unit ? unit.name : u.lastUnitName ? `${u.lastUnitName} (eks)` : "Belum ada unit";
        const payCount = (db.payments || []).filter((p) => p.tenantId === u.id).length;
        const repCount = (db.reports || []).filter((r) => r.tenantId === u.id).length;
        return `
          <tr>
            <td>
              <span class="cell-primary">${esc(u.fullName)}</span>
              <span class="cell-sub">@${esc(u.username)} • Panggilan: ${esc(u.nickname || "-")}</span>
            </td>
            <td class="tabular">${esc(u.phone || "-")}</td>
            <td>
              <span class="cell-primary">${esc(unitText)}</span>
              <span class="cell-sub">Masuk ${esc(DB.formatTanggal(u.moveInDate, { short: true }))}${!u.isActive ? ` • ${esc(payCount)} bayar, ${esc(repCount)} laporan` : ""}</span>
            </td>
            <td><span class="badge ${u.isActive ? "badge-success" : "badge-neutral"}">${u.isActive ? "Aktif" : "Nonaktif"}</span></td>
            <td class="text-right"><div class="row-actions">${buildActions(u)}</div></td>
          </tr>
        `;
      })
      .join("");

    el.tenantsMobileCards.innerHTML = tenants
      .map((u) => {
        const unit = db.units.find((un) => un.id === u.unitId);
        const unitText = unit ? unit.name : u.lastUnitName ? `${u.lastUnitName} (eks)` : "Belum ada unit";
        return `
          <article class="mobile-item-card">
            <div class="mobile-item-head">
              <div>
                <p class="cell-primary">${esc(u.fullName)}</p>
                <span class="cell-sub">@${esc(u.username)} • ${esc(u.phone || "-")}</span>
              </div>
              <span class="badge ${u.isActive ? "badge-success" : "badge-neutral"}">${u.isActive ? "Aktif" : "Nonaktif"}</span>
            </div>
            <div class="mobile-item-meta">
              <div>
                <span class="mobile-meta-label">Unit</span>
                <span>${esc(unitText)}</span>
              </div>
              <div>
                <span class="mobile-meta-label">Tanggal Masuk</span>
                <span>${esc(DB.formatTanggal(u.moveInDate, { short: true }))}</span>
              </div>
            </div>
            <div class="mobile-item-actions">${buildActions(u)}</div>
          </article>
        `;
      })
      .join("");

    [el.tenantsTableBody, el.tenantsMobileCards].forEach((container) => {
      container.querySelectorAll("[data-edit-tenant]").forEach((btn) => {
        btn.addEventListener("click", () => openTenantFormModal(btn.dataset.editTenant));
      });
      container.querySelectorAll("[data-pw-tenant]").forEach((btn) => {
        btn.addEventListener("click", () => openChangePasswordModal(btn.dataset.pwTenant));
      });
      container.querySelectorAll("[data-deactivate-tenant]").forEach((btn) => {
        btn.addEventListener("click", () => confirmDeactivateTenant(btn.dataset.deactivateTenant));
      });
      container.querySelectorAll("[data-purge-tenant]").forEach((btn) => {
        btn.addEventListener("click", () => confirmPurgeTenant(btn.dataset.purgeTenant));
      });
    });
  }

  function populateTenantUnitSelect(db, currentUnitId) {
    const options = [];
    const availableUnits = (db.units || []).filter(
      (u) =>
        u.id === currentUnitId ||
        (u.status === DB.CONSTANTS.UNIT_STATUS.VACANT && !u.currentTenantId)
    );
    if (availableUnits.length === 0) {
      options.push(`<option value="">-- Tidak ada unit kosong --</option>`);
    } else {
      availableUnits.forEach((u) => {
        const tag = u.id === currentUnitId ? " (Saat ini)" : " (Kosong)";
        options.push(`<option value="${esc(u.id)}">${esc(u.name + tag)} — ${esc(DB.formatRupiah(u.rentPrice))}/bln</option>`);
      });
    }
    el.tenantUnitSelect.innerHTML = options.join("");
    if (currentUnitId) {
      el.tenantUnitSelect.value = currentUnitId;
    }
  }

  function openTenantFormModal(tenantId) {
    const db = DB.load();
    el.tenantForm.reset();

    if (!tenantId) {
      el.tenantFormModalTitle.textContent = "Tambah Akun Penghuni";
      el.tenantFormId.value = "";
      el.tenantMoveInInput.value = localDateString(new Date());
      el.tenantPasswordFieldGroup.hidden = false;
      el.tenantPasswordInput.required = true;
      populateTenantUnitSelect(db, null);
      openModal(el.tenantFormModal);
      return;
    }

    const user = db.users.find((u) => u.id === tenantId);
    if (!user) return;

    el.tenantFormModalTitle.textContent = `Ubah Data ${user.fullName}`;
    el.tenantFormId.value = user.id;
    el.tenantFullNameInput.value = user.fullName || "";
    el.tenantNicknameInput.value = user.nickname || "";
    el.tenantPhoneInput.value = user.phone || "";
    el.tenantMoveInInput.value = user.moveInDate || localDateString(new Date());
    el.tenantUsernameInput.value = user.username || "";
    el.tenantPasswordFieldGroup.hidden = true;
    el.tenantPasswordInput.required = false;
    populateTenantUnitSelect(db, user.unitId);
    openModal(el.tenantFormModal);
  }

  function handleSaveTenant(event) {
    event.preventDefault();
    const db = DB.load();
    const tenantId = el.tenantFormId.value.trim();
    const fullName = el.tenantFullNameInput.value.trim();
    const nickname = el.tenantNicknameInput.value.trim() || fullName.split(/\s+/)[0] || fullName;
    const phone = DB.normalizePhone(el.tenantPhoneInput.value.trim());
    const moveInDate = el.tenantMoveInInput.value || localDateString(new Date());
    const username = el.tenantUsernameInput.value.trim().toLowerCase();
    const unitId = el.tenantUnitSelect.value;

    if (!fullName || !username || !phone) {
      showToast("Nama lengkap, nomor kontak, dan username wajib diisi.", "warning");
      return;
    }
    if (/\s/.test(username)) {
      showToast("Username tidak boleh mengandung spasi.", "warning");
      return;
    }
    if (!unitId) {
      showToast("Pilih unit kosong untuk penghuni ini (tambah unit baru jika penuh).", "warning");
      return;
    }

    const duplicateUsername =
      db.users.some((u) => u.id !== tenantId && u.username.toLowerCase() === username) ||
      db.admins.some((a) => a.username.toLowerCase() === username);
    if (duplicateUsername) {
      showToast(`Username "${username}" sudah digunakan. Gunakan username lain.`, "warning");
      return;
    }

    if (!tenantId) {
      const password = el.tenantPasswordInput.value;
      if (password.length < MIN_PASSWORD_LENGTH) {
        showToast(`Kata sandi awal minimal ${MIN_PASSWORD_LENGTH} karakter.`, "warning");
        return;
      }

      const unit = db.units.find((u) => u.id === unitId);
      if (!unit || (unit.currentTenantId && unit.status === DB.CONSTANTS.UNIT_STATUS.OCCUPIED)) {
        showToast("Unit yang dipilih sudah terisi.", "warning");
        return;
      }

      const newUserId = DB.generateId("user");
      db.users.push({
        id: newUserId,
        ownerId: db.ownerId || DB.DEFAULT_OWNER_ID,
        username,
        password,
        fullName,
        nickname,
        phone,
        unitId: unit.id,
        role: "tenant",
        isActive: true,
        moveInDate,
        createdAt: new Date().toISOString()
      });

      unit.status = DB.CONSTANTS.UNIT_STATUS.OCCUPIED;
      unit.currentTenantId = newUserId;

      DB.ensureFutureBills(db, unit.id, 14);
      // Kaitkan tagihan belum bayar tanpa pemilik ke penghuni baru
      db.bills.forEach((b) => {
        if (b.unitId === unit.id && b.status === DB.CONSTANTS.BILL_STATUS.UNPAID && !b.tenantId) {
          b.tenantId = newUserId;
        }
      });

      if (!saveDbSafe(db)) return;
      closeModal(el.tenantFormModal);
      showToast(`Akun "${username}" berhasil dibuat untuk ${unit.name}.`, "success");
      renderApp();
      return;
    }

    // Mode edit penghuni
    const user = db.users.find((u) => u.id === tenantId);
    if (!user) return;
    const oldUnitId = user.unitId;

    user.fullName = fullName;
    user.nickname = nickname;
    user.phone = phone;
    user.moveInDate = moveInDate;
    user.username = username;

    if (oldUnitId !== unitId) {
      const oldUnit = db.units.find((u) => u.id === oldUnitId);
      if (oldUnit && oldUnit.currentTenantId === user.id) {
        oldUnit.status = DB.CONSTANTS.UNIT_STATUS.VACANT;
        oldUnit.currentTenantId = null;
        db.bills.forEach((b) => {
          if (
            b.unitId === oldUnit.id &&
            b.tenantId === user.id &&
            b.status === DB.CONSTANTS.BILL_STATUS.UNPAID
          ) {
            b.tenantId = null;
          }
        });
      }

      const newUnit = db.units.find((u) => u.id === unitId);
      if (newUnit) {
        newUnit.status = DB.CONSTANTS.UNIT_STATUS.OCCUPIED;
        newUnit.currentTenantId = user.id;
        user.unitId = newUnit.id;
        DB.ensureFutureBills(db, newUnit.id, 14);
      }
    }

    if (!saveDbSafe(db)) return;
    closeModal(el.tenantFormModal);
    showToast(`Data penghuni ${fullName} berhasil diperbarui.`, "success");
    renderApp();
  }

  function openChangePasswordModal(tenantId) {
    const db = DB.load();
    const user = db.users.find((u) => u.id === tenantId);
    if (!user) return;

    el.changePasswordForm.reset();
    el.pwTenantId.value = user.id;
    el.pwTenantLabel.textContent = `Akun: ${user.fullName} (@${user.username})`;
    openModal(el.changePasswordModal);
  }

  function handleSaveNewPassword(event) {
    event.preventDefault();
    const tenantId = el.pwTenantId.value;
    const newPass = el.newTenantPasswordInput.value;
    const confirmPass = el.confirmTenantPasswordInput.value;

    if (newPass.length < MIN_PASSWORD_LENGTH) {
      showToast(`Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter.`, "warning");
      return;
    }
    if (newPass !== confirmPass) {
      showToast("Konfirmasi kata sandi tidak sama.", "warning");
      return;
    }

    const db = DB.load();
    const user = db.users.find((u) => u.id === tenantId);
    if (!user) return;

    user.password = newPass;
    if (!saveDbSafe(db)) return;
    closeModal(el.changePasswordModal);
    showToast(`Kata sandi akun @${user.username} berhasil diubah.`, "success");
  }

  function confirmDeactivateTenant(tenantId) {
    const db = DB.load();
    const user = db.users.find((u) => u.id === tenantId && u.isActive);
    if (!user) return;

    const hasPending = db.payments.some(
      (p) => p.tenantId === user.id && normalizePaymentStatus(p.status).key === "menunggu"
    );
    if (hasPending) {
      showToast("Selesaikan verifikasi pembayaran yang menunggu sebelum menonaktifkan penghuni ini.", "warning");
      return;
    }

    const unit = db.units.find((u) => u.id === user.unitId);
    openConfirmDialog({
      title: `Nonaktifkan ${user.fullName}?`,
      message: `${unit ? `${unit.name} akan dikembalikan ke status Kosong.` : "Akun akan dinonaktifkan."} Seluruh riwayat pembayaran dan laporan lama tetap disimpan aman sampai Anda membersihkannya manual.`,
      buttonLabel: "Nonaktifkan Penghuni",
      onConfirm: () => {
        const freshDb = DB.load();
        const target = freshDb.users.find((u) => u.id === tenantId);
        if (!target) return;

        const targetUnit = freshDb.units.find((u) => u.id === target.unitId);
        target.isActive = false;
        target.deactivatedAt = new Date().toISOString();
        target.lastUnitId = target.unitId;
        target.lastUnitName = targetUnit ? targetUnit.name : "";
        target.unitId = null;

        if (targetUnit && targetUnit.currentTenantId === target.id) {
          targetUnit.status = DB.CONSTANTS.UNIT_STATUS.VACANT;
          targetUnit.currentTenantId = null;
          // Lepas tautan tagihan belum bayar agar siap untuk penghuni baru
          freshDb.bills.forEach((b) => {
            if (
              b.unitId === targetUnit.id &&
              b.tenantId === target.id &&
              b.status === DB.CONSTANTS.BILL_STATUS.UNPAID
            ) {
              b.tenantId = null;
            }
          });
        }

        if (!saveDbSafe(freshDb)) return;
        showToast(`${target.fullName} dinonaktifkan. Unit kini berstatus Kosong.`, "success");
        renderApp();
      }
    });
  }

  function confirmPurgeTenant(tenantId) {
    const db = DB.load();
    const user = db.users.find((u) => u.id === tenantId && !u.isActive);
    if (!user) return;

    const payCount = db.payments.filter((p) => p.tenantId === user.id).length;
    const repCount = db.reports.filter((r) => r.tenantId === user.id).length;
    const notifCount = db.notifications.filter((n) => n.recipientId === user.id).length;

    openConfirmDialog({
      title: `Bersihkan Riwayat ${user.fullName}?`,
      message: `Tindakan permanen ini akan menghapus akun nonaktif @${user.username}, ${payCount} riwayat pembayaran beserta foto buktinya, ${repCount} laporan kerusakan beserta fotonya, dan ${notifCount} notifikasi untuk menghemat ruang penyimpanan. Unit sewa tetap aman.`,
      buttonLabel: "Hapus Permanen",
      onConfirm: () => {
        const freshDb = DB.load();
        freshDb.payments = freshDb.payments.filter((p) => p.tenantId !== tenantId);
        freshDb.reports = freshDb.reports.filter((r) => r.tenantId !== tenantId);
        freshDb.notifications = freshDb.notifications.filter((n) => n.recipientId !== tenantId);
        freshDb.bills = freshDb.bills.filter((b) => {
          if (b.tenantId !== tenantId) return true;
          return b.status === DB.CONSTANTS.BILL_STATUS.UNPAID;
        });
        freshDb.bills.forEach((b) => {
          if (b.tenantId === tenantId) b.tenantId = null;
        });
        freshDb.users = freshDb.users.filter((u) => u.id !== tenantId);

        if (!saveDbSafe(freshDb)) return;
        showToast(`Seluruh riwayat & lampiran ${user.fullName} berhasil dibersihkan.`, "success");
        renderApp();
      }
    });
  }

  // --------------------------------------------------------------------------
  // 6. Render Pengumuman Layanan (#adminNoticesView)
  // --------------------------------------------------------------------------

  function renderNoticesView(db) {
    populateNoticeTargetSelect(el.noticeTargetSelect, db, el.noticeTargetSelect ? el.noticeTargetSelect.value : "");

    const notices = [...(db.announcements || [])].sort((a, b) =>
      String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""))
    );

    el.noticeCountBadge.textContent = `${notices.length} Pengumuman`;

    if (notices.length === 0) {
      el.noticesListContainer.innerHTML = `<div class="empty-inline">Belum ada pengumuman layanan.</div>`;
      return;
    }

    el.noticesListContainer.innerHTML = notices
      .map((ann) => {
        const targetLabel = ann.targetUnitName || "Semua Penghuni";
        return `
          <article class="notice-card${ann.isActive === false ? " is-inactive" : ""}">
            <div class="notice-card-head">
              <div>
                <h3 class="notice-card-title">${esc(ann.title || "Pengumuman")}</h3>
                <span class="cell-sub">Target: ${esc(targetLabel)} • ${esc(DB.formatTanggal(ann.updatedAt || ann.createdAt, { short: true, withTime: true }))}</span>
              </div>
              <span class="badge ${ann.isActive === false ? "badge-neutral" : "badge-success"}">${ann.isActive === false ? "Nonaktif" : "Aktif"}</span>
            </div>
            <p class="notice-card-body">${esc(ann.content)}</p>
            <div class="notice-card-foot">
              <button type="button" class="btn btn-soft btn-sm" data-toggle-notice="${esc(ann.id)}">
                ${ann.isActive === false ? "Aktifkan" : "Nonaktifkan"}
              </button>
              <div class="btn-row-wrap">
                <button type="button" class="btn btn-secondary btn-sm" data-edit-notice="${esc(ann.id)}">Edit</button>
                <button type="button" class="btn btn-danger-outline btn-sm" data-delete-notice="${esc(ann.id)}">Hapus</button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    el.noticesListContainer.querySelectorAll("[data-toggle-notice]").forEach((btn) => {
      btn.addEventListener("click", () => toggleNoticeStatus(btn.dataset.toggleNotice));
    });
    el.noticesListContainer.querySelectorAll("[data-edit-notice]").forEach((btn) => {
      btn.addEventListener("click", () => openEditNoticeModal(btn.dataset.editNotice));
    });
    el.noticesListContainer.querySelectorAll("[data-delete-notice]").forEach((btn) => {
      btn.addEventListener("click", () => confirmDeleteNotice(btn.dataset.deleteNotice));
    });
  }

  function dispatchAnnouncementNotifications(db, ann) {
    const nowIso = new Date().toISOString();
    const targetTenants = ann.targetUnitId
      ? db.users.filter((u) => u.isActive && u.unitId === ann.targetUnitId)
      : db.users.filter((u) => u.isActive);

    targetTenants.forEach((tenant) => {
      DB.addNotification(db, {
        ownerId: ann.ownerId || db.ownerId,
        recipientRole: "tenant",
        recipientId: tenant.id,
        type: "announcement",
        title: ann.title || "Pengumuman Layanan",
        message: ann.content,
        relatedId: ann.id,
        createdAt: nowIso
      });
    });
    return targetTenants.length;
  }

  function handleCreateNotice(event) {
    event.preventDefault();
    const title = el.noticeTitleInput.value.trim();
    const content = el.noticeContentInput.value.trim();
    const isActive = el.noticeActiveInput.checked;
    const targetUnitId = el.noticeTargetSelect ? el.noticeTargetSelect.value || null : null;

    if (!title || !content) {
      showToast("Judul dan isi pengumuman wajib diisi.", "warning");
      return;
    }

    const db = DB.load();
    const targetUnit = targetUnitId ? db.units.find((u) => u.id === targetUnitId) : null;
    const nowIso = new Date().toISOString();
    const ann = {
      id: DB.generateId("ann"),
      ownerId: db.ownerId || DB.DEFAULT_OWNER_ID,
      title,
      content,
      targetUnitId: targetUnit ? targetUnit.id : null,
      targetUnitName: targetUnit ? targetUnit.name : "Semua Penghuni",
      isActive,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    db.announcements.unshift(ann);
    const notifiedCount = isActive ? dispatchAnnouncementNotifications(db, ann) : 0;

    if (!saveDbSafe(db)) return;
    el.createNoticeForm.reset();
    el.noticeActiveInput.checked = true;
    showToast(
      isActive
        ? `Pengumuman dikirim ke ${notifiedCount} penghuni aktif.`
        : "Pengumuman disimpan sebagai draf nonaktif.",
      "success"
    );
    renderNoticesView(db);
  }

  function toggleNoticeStatus(noticeId) {
    const db = DB.load();
    const ann = db.announcements.find((a) => a.id === noticeId);
    if (!ann) return;
    ann.isActive = ann.isActive === false;
    ann.updatedAt = new Date().toISOString();
    if (!saveDbSafe(db)) return;
    showToast(`Pengumuman ${ann.isActive ? "diaktifkan" : "dinonaktifkan"}.`);
    renderNoticesView(db);
  }

  function openEditNoticeModal(noticeId) {
    const db = DB.load();
    const ann = db.announcements.find((a) => a.id === noticeId);
    if (!ann) return;
    el.editNoticeId.value = ann.id;
    el.editNoticeTitleInput.value = ann.title || "";
    el.editNoticeContentInput.value = ann.content || "";
    el.editNoticeActiveInput.checked = ann.isActive !== false;
    populateNoticeTargetSelect(el.editNoticeTargetSelect, db, ann.targetUnitId || "");
    openModal(el.editNoticeModal);
  }

  function handleSaveEditedNotice(event) {
    event.preventDefault();
    const id = el.editNoticeId.value;
    const title = el.editNoticeTitleInput.value.trim();
    const content = el.editNoticeContentInput.value.trim();
    const isActive = el.editNoticeActiveInput.checked;
    const targetUnitId = el.editNoticeTargetSelect ? el.editNoticeTargetSelect.value || null : null;

    if (!title || !content) {
      showToast("Judul dan isi pengumuman tidak boleh kosong.", "warning");
      return;
    }

    const db = DB.load();
    const ann = db.announcements.find((a) => a.id === id);
    if (!ann) return;
    const targetUnit = targetUnitId ? db.units.find((u) => u.id === targetUnitId) : null;

    ann.title = title;
    ann.content = content;
    ann.isActive = isActive;
    ann.targetUnitId = targetUnit ? targetUnit.id : null;
    ann.targetUnitName = targetUnit ? targetUnit.name : "Semua Penghuni";
    ann.updatedAt = new Date().toISOString();

    if (!saveDbSafe(db)) return;
    closeModal(el.editNoticeModal);
    showToast("Pengumuman berhasil diperbarui.", "success");
    renderNoticesView(db);
  }

  function confirmDeleteNotice(noticeId) {
    const db = DB.load();
    const ann = db.announcements.find((a) => a.id === noticeId);
    if (!ann) return;

    openConfirmDialog({
      title: "Hapus Pengumuman?",
      message: `Pengumuman "${ann.title}" akan dihapus permanen dari daftar pengumuman pengelola dan portal penghuni.`,
      buttonLabel: "Hapus Pengumuman",
      onConfirm: () => {
        const freshDb = DB.load();
        freshDb.announcements = freshDb.announcements.filter((a) => a.id !== noticeId);
        if (!saveDbSafe(freshDb)) return;
        showToast("Pengumuman berhasil dihapus.", "success");
        renderApp();
      }
    });
  }

  // --------------------------------------------------------------------------
  // 7. Render Pengaturan & Cadangan Data (#adminSettingsView)
  // --------------------------------------------------------------------------

  function renderSettingsView(db) {
    const s = db.settings || {};
    el.settingAdminName.value = s.adminName || "";
    el.settingAdminPhone.value = s.adminPhone || "";
    el.settingDueDay.value = String(s.defaultDueDay || 10);
    el.settingBankName.value = s.bankName || "";
    el.settingBankAccount.value = s.bankAccount || "";
    el.settingBankHolder.value = s.bankHolder || "";
    el.settingEwalletProvider.value = s.ewalletProvider || "";
    el.settingEwalletPhone.value = s.ewalletPhone || "";

    if (!state.settingsQrDirty) {
      state.settingsDraftQrImage = DB.isSafeImageSrc(s.qrisImage) ? s.qrisImage : "";
    }
    syncSettingsQrPreview();
    renderStorageMeter();
  }

  function syncSettingsQrPreview() {
    const hasCustom = DB.isSafeImageSrc(state.settingsDraftQrImage);
    el.settingQrPreview.src = hasCustom ? state.settingsDraftQrImage : DB.PLACEHOLDERS.qris;
    el.settingQrStatusText.textContent = hasCustom
      ? "Gambar QRIS kustom aktif. Tekan Simpan Pengaturan untuk menerapkannya."
      : "Saat ini memakai placeholder QR demo. Gambar unggahan otomatis dikompresi maks. 800px.";
  }

  function renderStorageMeter() {
    const usedBytes = getStorageUsageBytes();
    const pct = Math.min(100, Math.max(2, Math.round((usedBytes / STORAGE_QUOTA_BYTES) * 100)));
    el.storageMeterFill.style.width = `${pct}%`;
    el.storageMeterFill.classList.toggle("is-warning", pct >= 65 && pct < 85);
    el.storageMeterFill.classList.toggle("is-danger", pct >= 85);
    el.storageUsageText.textContent = `${formatBytes(usedBytes)} terpakai dari estimasi ${formatBytes(STORAGE_QUOTA_BYTES)} (${pct}%)`;
  }

  function handleSaveSettings(event) {
    event.preventDefault();
    const adminName = el.settingAdminName.value.trim();
    const adminPhone = DB.normalizePhone(el.settingAdminPhone.value.trim());
    const dueDay = Math.max(1, Math.min(28, Math.round(Number(el.settingDueDay.value) || 10)));

    if (!adminName || !adminPhone) {
      showToast("Nama pengelola dan nomor WhatsApp wajib diisi.", "warning");
      return;
    }

    const db = DB.load();
    db.settings = {
      ...db.settings,
      ownerId: db.ownerId || DB.DEFAULT_OWNER_ID,
      adminName,
      adminPhone,
      defaultDueDay: dueDay,
      bankName: el.settingBankName.value.trim() || "Bank Contoh",
      bankAccount: el.settingBankAccount.value.trim(),
      bankHolder: el.settingBankHolder.value.trim(),
      ewalletProvider: el.settingEwalletProvider.value.trim() || "E-Wallet Contoh",
      ewalletPhone: el.settingEwalletPhone.value.trim(),
      qrisImage: DB.isSafeImageSrc(state.settingsDraftQrImage) ? state.settingsDraftQrImage : "",
      updatedAt: new Date().toISOString()
    };

    if (!saveDbSafe(db)) return;
    state.settingsQrDirty = false;
    showToast("Pengaturan berhasil disimpan dan tersinkron ke Portal Penghuni.", "success");
    renderSettingsView(db);
  }

  function handleExportBackup() {
    const db = DB.load();
    const jsonString = JSON.stringify(db, null, 2);
    const blob = new Blob([jsonString], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sikontrakan-v2-backup-${localDateString(new Date())}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("File cadangan JSON berhasil diunduh.", "success");
  }

  function handleImportBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => showToast("Gagal membaca file backup JSON.", "danger");
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        if (
          !parsed ||
          typeof parsed !== "object" ||
          !Array.isArray(parsed.units) ||
          !Array.isArray(parsed.users) ||
          !Array.isArray(parsed.admins) ||
          !parsed.settings
        ) {
          throw new Error("Struktur file JSON tidak sesuai format SiKontrakan V2.");
        }

        if (!parsed.ownerId) parsed.ownerId = DB.DEFAULT_OWNER_ID;
        if (!Array.isArray(parsed.bills)) parsed.bills = [];
        if (!Array.isArray(parsed.payments)) parsed.payments = [];
        if (!Array.isArray(parsed.reports)) parsed.reports = [];
        if (!Array.isArray(parsed.announcements)) parsed.announcements = [];
        if (!Array.isArray(parsed.notifications)) parsed.notifications = [];

        parsed.units.forEach((u) => DB.ensureFutureBills(parsed, u.id, 14));
        DB.pruneOldNotifications(parsed, 30);

        if (!saveDbSafe(parsed)) return;
        state.settingsQrDirty = false;
        showToast("Data backup JSON berhasil diimpor dan disinkronkan.", "success");
        renderApp();
      } catch (err) {
        showToast(err.message || "File JSON tidak valid.", "danger");
      } finally {
        el.importBackupInput.value = "";
      }
    };
    reader.readAsText(file, "utf-8");
  }

  function confirmResetSeedData() {
    openConfirmDialog({
      title: "Reset ke Data Contoh Awal?",
      message:
        "Seluruh perubahan data lokal (pembayaran baru, laporan, unit tambahan, penghuni baru, dan pengaturan QRIS) akan dihapus dan dikembalikan ke data contoh demo awal.",
      buttonLabel: "Reset Data Demo",
      onConfirm: () => {
        try {
          DB.reset();
          state.settingsQrDirty = false;
          showToast("Data berhasil dikembalikan ke kondisi contoh awal.", "success");
          renderApp();
        } catch (err) {
          showToast(err.message || "Gagal mereset data.", "danger");
        }
      }
    });
  }

  // --------------------------------------------------------------------------
  // Inisialisasi Event Listener & Sinkronisasi Antar-Tab
  // --------------------------------------------------------------------------

  function initEvents() {
    // Login & Toggle Sandi
    el.toggleAdminPasswordBtn.addEventListener("click", () => {
      const showing = el.adminLoginPassword.type === "text";
      el.adminLoginPassword.type = showing ? "password" : "text";
      el.toggleAdminPasswordBtn.setAttribute("aria-pressed", String(!showing));
      el.toggleAdminPasswordBtn.setAttribute("aria-label", showing ? "Tampilkan kata sandi" : "Sembunyikan kata sandi");
      el.toggleAdminPasswordBtn.innerHTML = showing ? ICONS.eyeOpen : ICONS.eyeOff;
    });

    el.adminDemoFillBtn.addEventListener("click", () => {
      el.adminLoginUsername.value = el.adminDemoFillBtn.dataset.username || "admin";
      el.adminLoginPassword.value = el.adminDemoFillBtn.dataset.password || "admin-demo";
      el.adminLoginError.hidden = true;
      showToast("Akun demo pengelola siap dipakai.");
    });

    el.adminLoginForm.addEventListener("submit", (event) => {
      event.preventDefault();
      el.adminLoginError.hidden = true;
      const username = el.adminLoginUsername.value.trim();
      const password = el.adminLoginPassword.value;

      if (!username || !password) {
        el.adminLoginError.textContent = "Masukkan username dan kata sandi pengelola.";
        el.adminLoginError.hidden = false;
        return;
      }

      const result = DB.authenticateAdmin(username, password);
      if (!result.ok) {
        el.adminLoginError.textContent = result.message || "Gagal masuk.";
        el.adminLoginError.hidden = false;
        return;
      }

      el.adminLoginForm.reset();
      state.currentView = "dashboard";
      showToast(`Selamat datang, ${result.admin.name || "Pengelola"}!`, "success");
      renderApp();
    });

    // Sidebar Drawer & Navigasi 7 Menu
    el.openSidebarBtn.addEventListener("click", openSidebar);
    el.closeSidebarBtn.addEventListener("click", closeSidebar);
    el.sidebarBackdrop.addEventListener("click", closeSidebar);

    document.querySelectorAll("[data-admin-nav]").forEach((btn) => {
      btn.addEventListener("click", () => navigateTo(btn.dataset.adminNav));
    });

    // Logout
    el.adminLogoutTriggerBtn.addEventListener("click", () => openModal(el.adminLogoutModal));
    el.confirmAdminLogoutBtn.addEventListener("click", () => {
      DB.clearAdminSession();
      closeAllModals();
      showToast("Anda telah keluar dari Panel Pengelola.");
      showLogin();
    });

    // Dashboard Quick Actions
    document.querySelectorAll("[data-quick-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.quickAction;
        if (action === "open-cash") openCashPaymentModal();
        else if (action === "goto-payments") navigateTo("payments", { paymentSubtab: "transactions", paymentFilter: "menunggu" });
        else if (action === "goto-unit-billing") navigateTo("payments", { paymentSubtab: "unitStatus" });
        else if (action === "open-add-tenant") {
          navigateTo("tenants");
          openTenantFormModal(null);
        } else if (action === "goto-notices") navigateTo("notices");
        else if (action === "goto-reports") navigateTo("reports", { reportFilter: "proses" });
      });
    });

    // Pembayaran Sub-tab & Filter & Search
    document.querySelectorAll("[data-payment-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.paymentSubtab = btn.dataset.paymentSubtab;
        renderPaymentsView(DB.load());
      });
    });

    el.paymentStatusFilters.querySelectorAll("[data-payment-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.paymentFilter = btn.dataset.paymentFilter;
        renderPaymentsView(DB.load());
      });
    });

    el.paymentSearchInput.addEventListener("input", () => {
      state.search.payments = el.paymentSearchInput.value;
      renderPaymentsTable(DB.load());
    });

    el.unitBillingSearchInput.addEventListener("input", () => {
      state.search.unitBilling = el.unitBillingSearchInput.value;
      renderUnitBillingTable(DB.load());
    });

    el.openCashPaymentModalBtn.addEventListener("click", () => openCashPaymentModal());

    // Modal Verifikasi Pembayaran
    el.verifyProofLightboxBtn.addEventListener("click", () => {
      openLightbox(el.verifyPaymentProofImg.src, "Bukti Lampiran / Nota Pembayaran");
    });
    el.approvePaymentBtn.addEventListener("click", handleApprovePayment);
    el.rejectPaymentBtn.addEventListener("click", handleRejectPayment);

    // Modal Catat Pembayaran Tunai
    el.cashTenantSelect.addEventListener("change", () => syncCashModalBills(DB.load(), 1));
    document.querySelectorAll("[data-cash-preset]").forEach((btn) => {
      btn.addEventListener("click", () => syncCashModalBills(DB.load(), Number(btn.dataset.cashPreset)));
    });
    el.cashMonthsInput.addEventListener("input", () => {
      const val = Math.round(Number(el.cashMonthsInput.value) || 1);
      syncCashModalBills(DB.load(), val);
    });
    el.cashReceiptInput.addEventListener("change", async () => {
      const file = el.cashReceiptInput.files && el.cashReceiptInput.files[0];
      if (!file) return;
      try {
        state.cashDraftReceiptImage = await DB.compressImageToBase64(file, { maxWidth: 800, quality: 0.72 });
        state.cashDraftReceiptLabel = file.name || "Foto nota terkompresi";
        syncCashReceiptPreview();
        showToast("Foto nota berhasil dikompresi.", "success");
      } catch (err) {
        showToast(err.message || "Gagal memproses foto nota.", "danger");
      }
    });
    el.useDemoCashReceiptBtn.addEventListener("click", () => {
      state.cashDraftReceiptImage = DB.PLACEHOLDERS.cashReceipt;
      state.cashDraftReceiptLabel = "Contoh Nota Tunai (Demo)";
      syncCashReceiptPreview();
      showToast("Placeholder nota tunai dipasang.");
    });
    el.cashReceiptPreviewImg.addEventListener("click", () => {
      openLightbox(state.cashDraftReceiptImage, "Pratinjau Nota Tunai");
    });
    el.removeCashReceiptBtn.addEventListener("click", () => {
      state.cashDraftReceiptImage = "";
      state.cashDraftReceiptLabel = "";
      el.cashReceiptInput.value = "";
      syncCashReceiptPreview();
    });
    el.cashPaymentForm.addEventListener("submit", handleSubmitCashPayment);

    // Laporan Kerusakan
    el.reportStatusFilters.querySelectorAll("[data-report-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.reportFilter = btn.dataset.reportFilter;
        renderReportsView(DB.load());
      });
    });
    el.reportSearchInput.addEventListener("input", () => {
      state.search.reports = el.reportSearchInput.value;
      renderReportsView(DB.load());
    });
    el.reportBeforeLightboxBtn.addEventListener("click", () => {
      openLightbox(el.manageReportBeforeImg.src, "Foto Kondisi Awal (Penghuni)");
    });
    el.reportAfterInput.addEventListener("change", async () => {
      const file = el.reportAfterInput.files && el.reportAfterInput.files[0];
      if (!file) return;
      try {
        state.reportDraftAfterImage = await DB.compressImageToBase64(file, { maxWidth: 800, quality: 0.72 });
        state.reportDraftAfterLabel = file.name || "Foto hasil perbaikan terkompresi";
        syncReportAfterPreview();
        showToast("Foto hasil perbaikan berhasil dikompresi.", "success");
      } catch (err) {
        showToast(err.message || "Gagal memproses foto perbaikan.", "danger");
      }
    });
    el.useDemoReportAfterBtn.addEventListener("click", () => {
      state.reportDraftAfterImage = DB.PLACEHOLDERS.reportAfter;
      state.reportDraftAfterLabel = "Contoh Hasil Perbaikan (Demo)";
      syncReportAfterPreview();
      showToast("Foto contoh hasil perbaikan dipasang.");
    });
    el.reportAfterPreviewImg.addEventListener("click", () => {
      openLightbox(state.reportDraftAfterImage, "Foto Hasil Perbaikan (Pengelola)");
    });
    el.removeReportAfterBtn.addEventListener("click", () => {
      state.reportDraftAfterImage = "";
      state.reportDraftAfterLabel = "";
      el.reportAfterInput.value = "";
      syncReportAfterPreview();
    });
    el.manageReportForm.addEventListener("submit", handleSaveReportChanges);

    // Unit Sewa
    el.openAddUnitModalBtn.addEventListener("click", () => openUnitFormModal(null));
    el.unitSearchInput.addEventListener("input", () => {
      state.search.units = el.unitSearchInput.value;
      renderUnitsView(DB.load());
    });
    el.unitForm.addEventListener("submit", handleSaveUnit);

    // Penghuni
    el.openAddTenantModalBtn.addEventListener("click", () => openTenantFormModal(null));
    el.tenantStatusFilters.querySelectorAll("[data-tenant-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tenantFilter = btn.dataset.tenantFilter;
        renderTenantsView(DB.load());
      });
    });
    el.tenantSearchInput.addEventListener("input", () => {
      state.search.tenants = el.tenantSearchInput.value;
      renderTenantsView(DB.load());
    });
    el.tenantForm.addEventListener("submit", handleSaveTenant);
    el.changePasswordForm.addEventListener("submit", handleSaveNewPassword);

    // Pengumuman
    el.createNoticeForm.addEventListener("submit", handleCreateNotice);
    el.editNoticeForm.addEventListener("submit", handleSaveEditedNotice);

    // Pengaturan & Backup
    el.adminSettingsForm.addEventListener("submit", handleSaveSettings);
    el.previewSettingQrBtn.addEventListener("click", () => {
      openLightbox(el.settingQrPreview.src, "Pratinjau Gambar QRIS");
    });
    el.settingQrInput.addEventListener("change", async () => {
      const file = el.settingQrInput.files && el.settingQrInput.files[0];
      if (!file) return;
      try {
        state.settingsDraftQrImage = await DB.compressImageToBase64(file, { maxWidth: 800, quality: 0.72 });
        state.settingsQrDirty = true;
        syncSettingsQrPreview();
        showToast("Gambar QRIS berhasil dikompresi. Jangan lupa tekan Simpan Pengaturan.", "success");
      } catch (err) {
        showToast(err.message || "Gagal memproses gambar QRIS.", "danger");
      } finally {
        el.settingQrInput.value = "";
      }
    });
    el.resetSettingQrBtn.addEventListener("click", () => {
      state.settingsDraftQrImage = "";
      state.settingsQrDirty = true;
      syncSettingsQrPreview();
      showToast("QRIS diatur ulang ke placeholder. Tekan Simpan Pengaturan untuk menerapkan.");
    });
    el.exportBackupBtn.addEventListener("click", handleExportBackup);
    el.importBackupInput.addEventListener("change", () => {
      handleImportBackup(el.importBackupInput.files && el.importBackupInput.files[0]);
    });
    el.resetSeedBtn.addEventListener("click", confirmResetSeedData);

    // Konfirmasi Ketik "HAPUS"
    el.confirmDeleteInput.addEventListener("input", () => {
      const valid = el.confirmDeleteInput.value.trim().toUpperCase() === CONFIRM_WORD;
      el.confirmDeleteExecuteBtn.disabled = !valid;
    });
    el.confirmDeleteExecuteBtn.addEventListener("click", () => {
      if (el.confirmDeleteInput.value.trim().toUpperCase() !== CONFIRM_WORD) return;
      const fn = state.pendingConfirmAction;
      closeModal(el.confirmDeleteModal);
      if (typeof fn === "function") fn();
    });

    // Tutup Modal Umum & Klik Backdrop
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const modal = document.getElementById(btn.dataset.closeModal);
        closeModal(modal);
      });
    });

    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeModal(backdrop);
      });
    });

    // Lightbox & Escape
    el.closeLightboxBtn.addEventListener("click", () => closeModal(el.lightboxModal));
    el.lightboxModal.addEventListener("click", (e) => {
      if (e.target === el.lightboxModal) closeModal(el.lightboxModal);
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!el.lightboxModal.hidden) {
        closeModal(el.lightboxModal);
      } else {
        const openModals = Array.from(document.querySelectorAll(".modal-backdrop")).filter((m) => !m.hidden);
        if (openModals.length > 0) {
          closeModal(openModals[openModals.length - 1]);
        } else if (el.adminSidebar.classList.contains("is-open")) {
          closeSidebar();
        }
      }
    });

    // Sinkronisasi Realtime Lintas Tab (index.html <-> admin.html)
    DB.subscribe(
      () => {
        const ctx = getAdminContext();
        if (!ctx.admin) {
          if (!el.adminShell.hidden) {
            DB.clearAdminSession();
            showToast("Sesi pengelola berubah dari tab lain.", "warning");
            showLogin();
          }
          return;
        }

        // Jangan mengganggu admin yang sedang mengetik di modal atau form pengaturan/pengumuman
        const active = document.activeElement;
        const isTypingInForm =
          active &&
          ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName) &&
          (Boolean(active.closest(".modal-backdrop:not([hidden])")) ||
            active.closest("#adminSettingsForm") ||
            active.closest("#createNoticeForm"));

        if (isTypingInForm) {
          updateSidebarBadges(ctx.db);
          return;
        }

        renderApp();
      },
      { keys: [DB.STORAGE_KEY, DB.ADMIN_SESSION_KEY] }
    );
  }

  function init() {
    DB.registerServiceWorker("./sw.js");
    enhanceDynamicControls();
    initEvents();

    const ctx = getAdminContext();
    if (ctx.admin) {
      renderApp();
    } else {
      if (ctx.invalidSession) DB.clearAdminSession();
      showLogin();
    }
  }

  init();
})();