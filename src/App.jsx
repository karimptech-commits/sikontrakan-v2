import { useState } from 'react'
import { useLocation, useNavigate, Navigate } from 'react-router-dom'
import './App.css'
import BillsPage from './components/BillsPage.jsx'
import PaymentsPage from './components/PaymentsPage.jsx'
import ReportsPage from './components/ReportsPage.jsx'
import ProfilePage from './components/ProfilePage.jsx'
import AdminApp from './components/AdminApp.jsx'
import { initialBills, formatRupiah } from './data/mockData.js'
import { useAuth } from './context/AuthContext.jsx'
import LoginPage from './components/LoginPage.jsx'

const navItems = [
  { id: 'overview', label: 'Ringkasan', icon: 'grid' },
  { id: 'bills', label: 'Tagihan Saya', icon: 'receipt', count: '2' },
  { id: 'payments', label: 'Pembayaran', icon: 'history' },
  { id: 'reports', label: 'Laporan Kerusakan', icon: 'wrench' },
]

function Icon({ name, size = 20 }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }

  const paths = {
    grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    receipt: <><path d="M5 3.5h14v17l-3-2-4 2-4-2-3 2z" /><path d="M8.5 8h7M8.5 12h7M8.5 16h3" /></>,
    history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3.5V8h4.5M12 7v5l3.5 2" /></>,
    wrench: <><path d="M14.5 6.5a5 5 0 0 0-6.7 6.7l-4.3 4.3a2.1 2.1 0 0 0 3 3l4.3-4.3a5 5 0 0 0 6.7-6.7l-3.1 3.1-3-3z" /></>,
    help: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9a2.5 2.5 0 1 1 4.2 1.8c-1.1 1-1.8 1.3-1.8 2.7M12 17h.01" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.2 1-1.5 2.6-1.5-.6a8 8 0 0 1-1.5.9l-.3 1.6h-3l-.3-1.6a8 8 0 0 1-1.5-.9l-1.5.6-1.5-2.6 1.2-1a7 7 0 0 1 0-1.8l-1.2-1 1.5-2.6 1.5.6a8 8 0 0 1 1.5-.9l.3-1.6h3l.3 1.6a8 8 0 0 1 1.5.9l1.5-.6 1.5 2.6-1.2 1a7 7 0 0 1 0 1.7Z" /></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    calendar: <><rect x="3.5" y="5" width="17" height="16" rx="2" /><path d="M7.5 3v4M16.5 3v4M3.5 10h17" /></>,
    wallet: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 9h18M16 14h2" /><path d="M3 5.5 17 3" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    plus: <path d="M12 5v14M5 12h14" />,
  }

  return <svg {...common}>{paths[name] || paths.grid}</svg>
}

function StatusBadge({ type, children }) {
  return <span className={`status-badge status-${type}`}><span className="status-dot" />{children}</span>
}

function App() {
  const location = useLocation()
  const navigate = useNavigate()

  const { session, profile, loading, signOut } = useAuth()

  const routeToNav = {
    '/dashboard': 'overview',
    '/bills': 'bills',
    '/payments': 'payments',
    '/reports': 'reports',
    '/profile': 'profile',
  }

  const activeNav = routeToNav[location.pathname] || 'overview'
  const isAdmin = location.pathname.startsWith('/admin')

  const handleLogout = async () => {
  const { error } = await signOut()

  if (error) {
    console.error('Gagal logout:', error.message)
    alert('Logout gagal. Silakan coba kembali.')
    return
  }

  navigate('/login', { replace: true })
}
  const [activeFilter, setActiveFilter] = useState('Semua')
  const [bills, setBills] = useState(initialBills)
  const [payments, setPayments] = useState([])
  const [selectedBill, setSelectedBill] = useState(null)
  const [showNotifications, setShowNotifications] = useState(false)

  const handleApprovePayment = (paymentId, adminNote) => {
    const now = new Date().toISOString()

    const payment = payments.find((item) => item.id === paymentId)
    if (!payment || payment.status !== 'menunggu') return

    setPayments((current) =>
      current.map((item) =>
        item.id === paymentId
          ? {
              ...item,
              status: 'disetujui',
              adminNote: adminNote || 'Pembayaran telah diterima dan diverifikasi pengelola.',
              verifiedBy: 'admin-demo',
              verifiedAt: now,
            }
          : item
      )
    )

    setBills((current) =>
      current.map((bill) =>
        payment.billIds.includes(bill.id)
          ? {
              ...bill,
              status: 'Lunas',
              type: 'paid',
              paymentId,
              paidAt: now,
            }
          : bill
      )
    )
  }

  const handleRejectPayment = (paymentId, reason) => {
    const now = new Date().toISOString()

    const payment = payments.find((item) => item.id === paymentId)
    if (!payment || payment.status !== 'menunggu') return

    setPayments((current) =>
      current.map((item) =>
        item.id === paymentId
          ? {
              ...item,
              status: 'ditolak',
              adminNote: reason,
              verifiedBy: 'admin-demo',
              verifiedAt: now,
            }
          : item
      )
    )

    setBills((current) =>
      current.map((bill) =>
        payment.billIds.includes(bill.id) && bill.paymentId === paymentId
          ? {
              ...bill,
              status: 'Belum dibayar',
              type: 'unpaid',
              paymentId: null,
              paidAt: null,
            }
          : bill
      )
    )
  }

    // Tunggu sampai status autentikasi selesai diperiksa.
  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          color: 'var(--color-text-secondary)',
        }}
      >
        Memeriksa sesi akun...
      </div>
    )
  }

  // Pengguna yang belum login hanya boleh membuka halaman login.
  if (!session) {
    if (location.pathname === '/login') {
      return <LoginPage />
    }

    return <Navigate to="/login" replace />
  }

  // Session tersedia, tetapi profil belum ditemukan.
  if (!profile) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: '24px',
          textAlign: 'center',
        }}
      >
        Profil akun tidak ditemukan. Silakan hubungi pengelola.
      </div>
    )
  }

  // Arahkan pengguna berdasarkan role.
  if (profile.role === 'owner') {
    if (
      location.pathname === '/login' ||
      !location.pathname.startsWith('/admin')
    ) {
      return <Navigate to="/admin/dashboard" replace />
    }
  } else if (profile.role === 'tenant') {
    if (
      location.pathname === '/login' ||
      location.pathname.startsWith('/admin') ||
      location.pathname === '/'
    ) {
      return <Navigate to="/dashboard" replace />
    }
  } else {
    return (
      <div style={{ padding: '40px', textAlign: 'center' }}>
        Role akun tidak dikenali. Silakan hubungi administrator.
      </div>
    )
  }

  if (isAdmin) {
    return (
      <AdminApp
        payments={payments}
        bills={bills}
        onApprove={handleApprovePayment}
        onReject={handleRejectPayment}
        onLogout={handleLogout}
        activePage={location.pathname === '/admin/payments' ? 'payments' : 'dashboard'}
        onNavigate={(page) => navigate(`/admin/${page}`)}
        onBack={() => navigate('/dashboard')}
      />
    )
  }

  if (location.pathname === '/') {
    return <Navigate to="/dashboard" replace />
  }

  if (!routeToNav[location.pathname]) {
    return <Navigate to="/dashboard" replace />
  }

  const filteredBills = bills.filter((bill) => {
    if (activeFilter === 'Semua') return true
    if (activeFilter === 'Belum dibayar') return bill.type === 'unpaid'
    if (activeFilter === 'Menunggu') return bill.type === 'pending'
    if (activeFilter === 'Lunas') return bill.type === 'paid'
    return true
  })

  const activeBills = bills.filter((bill) => bill.type !== 'paid')
  const activeBillTotal = activeBills.reduce((total, bill) => total + bill.amount, 0)
  const pageTitle = navItems.find((item) => item.id === activeNav)?.label
    || (activeNav === 'profile' ? 'Profil Saya' : 'Ringkasan')

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); navigateTo('overview') }}>
          <span className="brand-mark"><span /></span>
          <span className="brand-name">si<span>kontrakan</span></span>
        </a>

        <div className="sidebar-label">MENU UTAMA</div>
        <nav className="sidebar-nav" aria-label="Navigasi utama">
          {navItems.map((item) => (
            <button
              className={`nav-item ${activeNav === item.id ? 'active' : ''}`}
              key={item.id}
              onClick={() => navigateTo(item.id)}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.count && <span className="nav-count">{item.count}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-label">LAINNYA</div>
          <button className="nav-item" onClick={() => navigateTo('help')}>
            <Icon name="help" size={19} /><span>Pusat Bantuan</span>
          </button>
          <button className="nav-item" onClick={() => navigateTo('settings')}>
            <Icon name="settings" size={19} /><span>Pengaturan</span>
          </button>

          <div className="sidebar-support">
            <div className="support-icon"><Icon name="help" size={19} /></div>
            <strong>Butuh bantuan?</strong>
            <p>Hubungi pengelola jika ada kendala dengan hunianmu.</p>
            <button onClick={() => navigateTo('help')}>Hubungi pengelola <Icon name="arrow" size={14} /></button>
          </div>

          <button className="nav-item tenant-admin-switch" onClick={() => navigate('/admin/dashboard')}>
            <Icon name="settings" size={19} />
            <span>Portal Admin</span>
            <Icon name="arrow" size={14} />
          </button>

          <button className="profile-card" onClick={() => navigateTo('profile')}>
            <span className="avatar">BD</span>
            <span className="profile-info"><strong>Bilal Dzakwan</strong><small>Penghuni · Kamar A-12</small></span>
            <Icon name="chevron" size={17} />
          </button>
          <button
            className="nav-item"
            onClick={handleLogout}
            style={{ color: '#f0b8b8' }}
          >
            <Icon name="close" size={19} />
            <span>Keluar dari akun</span>
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><Icon name="chevron" size={14} /><strong>{pageTitle}</strong></div>
          <div className="topbar-actions">
            <button className="icon-button search-button" aria-label="Cari"><Icon name="search" size={19} /></button>
            <div className="notification-wrap">
              <button className="icon-button notification-button" aria-label="Notifikasi" onClick={() => setShowNotifications(!showNotifications)}>
                <Icon name="bell" size={19} /><span className="notification-indicator" />
              </button>
              {showNotifications && (
                <div className="notification-popover">
                  <strong>Notifikasi</strong>
                  <p>Tagihan Januari 2027 sudah tersedia.</p>
                  <small>Baru saja</small>
                </div>
              )}
            </div>
            <span className="topbar-divider" />
            <span className="topbar-date"><Icon name="calendar" size={16} /> Minggu, 27 Desember 2026</span>
          </div>
        </header>

        <div className="page-content">
          {activeNav === 'bills'
            ? <BillsPage bills={bills} onNavigate={navigateTo} />
            : activeNav === 'payments'
              ? <PaymentsPage
                bills={bills}
                onNavigate={navigateTo}
                onPaymentSubmitted={(payment) => {
                  // Simpan transaksi agar dapat dibaca oleh Portal Admin.
                  setPayments((currentPayments) => [
                    payment,
                    ...currentPayments,
                  ])

                  // Hubungkan transaksi dengan tagihan terkait.
                  setBills((currentBills) =>
                    currentBills.map((bill) =>
                      payment.billIds.includes(bill.id)
                        ? {
                            ...bill,
                            status: 'Menunggu verifikasi',
                            type: 'pending',
                            paymentId: payment.id,
                          }
                        : bill
                    )
                  )
                }}
              />
              : activeNav === 'reports'
                ? <ReportsPage bills={bills} />
                : activeNav === 'profile'
                  ? <ProfilePage onNavigate={navigateTo} />
                  : <>
          <section className="welcome-section">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> PORTAL PENGHUNI</div>
              <h1>{activeNav === 'overview' ? 'Selamat pagi, Bilal' : pageTitle}<span className="heading-period">.</span></h1>
              <p className="welcome-subtitle">
                {activeNav === 'overview'
                  ? 'Semoga harimu menyenangkan. Ini ringkasan hunianmu.'
                  : 'Kelola informasi hunian dan aktivitas pembayaranmu di sini.'}
              </p>
            </div>
            <div className="welcome-date"><span>HARI INI</span><strong>27 <small>DES</small></strong><span>2026</span></div>
          </section>

          {activeNav !== 'overview' && (
            <div className="section-notice">
              <span>Halaman <strong>{pageTitle}</strong> sedang dalam tahap pengembangan.</span>
              <button onClick={() => navigateTo('overview')}>Kembali ke ringkasan</button>
            </div>
          )}

          <section className="overview-grid">
            <article className="balance-card">
              <div className="balance-top">
                <span className="card-overline">TOTAL TAGIHAN AKTIF</span>
                <span className="balance-icon"><Icon name="wallet" size={19} /></span>
              </div>
              <div className="balance-amount">{formatRupiah(activeBillTotal)}</div>
              <div className="balance-bottom">
                <span><span className="balance-dot" /> {activeBills.length} tagihan perlu perhatian</span>
                <button onClick={() => navigateTo('bills')}>Lihat tagihan <Icon name="arrow" size={15} /></button>
              </div>
              <div className="balance-decoration" />
            </article>

            <article className="metric-card">
              <div className="metric-heading"><span className="metric-icon green"><Icon name="check" size={18} /></span><span>Tagihan lunas</span></div>
              <strong className="metric-value">11 <small>/ 12</small></strong>
              <div className="metric-foot"><span className="metric-progress"><i /></span><span>92% terselesaikan</span></div>
            </article>

            <article className="metric-card">
              <div className="metric-heading"><span className="metric-icon orange"><Icon name="calendar" size={18} /></span><span>Jatuh tempo terdekat</span></div>
              <strong className="metric-value">05 <small>Jan 2027</small></strong>
              <div className="metric-foot"><span className="due-indicator" /> 9 hari lagi</div>
            </article>
          </section>

          <section className="content-grid">
            <div className="panel bills-panel">
              <div className="panel-header">
                <div>
                  <div className="panel-kicker">KEUANGAN</div>
                  <h2>Tagihan terbaru</h2>
                  <p>Pantau dan kelola pembayaran hunianmu.</p>
                </div>
                <button className="text-link" onClick={() => navigateTo('bills')}>Lihat semua <Icon name="arrow" size={15} /></button>
              </div>

              <div className="filter-tabs">
                {['Semua', 'Belum dibayar', 'Menunggu', 'Lunas'].map((filter) => (
                  <button key={filter} className={activeFilter === filter ? 'selected' : ''} onClick={() => setActiveFilter(filter)}>{filter}</button>
                ))}
              </div>

              <div className="bill-list">
                {filteredBills.map((bill) => (
                  <article className="bill-row" key={bill.id}>
                    <div className={`bill-icon ${bill.type}`}><Icon name="receipt" size={19} /></div>
                    <div className="bill-main">
                      <strong>{bill.title}</strong>
                      <span>{bill.id} <i /> {bill.category}</span>
                    </div>
                    <div className="bill-date">{bill.date}</div>
                    <div className="bill-amount">{formatRupiah(bill.amount)}</div>
                    <div className="bill-status"><StatusBadge type={bill.type}>{bill.status}</StatusBadge></div>
                    <button className="row-action" aria-label={`Detail ${bill.title}`} onClick={() => setSelectedBill(bill)}><Icon name="chevron" size={18} /></button>
                  </article>
                ))}
                {filteredBills.length === 0 && <div className="empty-state">Belum ada tagihan dengan status ini.</div>}
              </div>

              <div className="panel-footer">
                <span>Menampilkan {filteredBills.length} dari {bills.length} tagihan</span>
                <button onClick={() => navigateTo('bills')}>Buka daftar tagihan <Icon name="arrow" size={14} /></button>
              </div>
            </div>

            <div className="right-column">
              <article className="panel room-panel">
                <div className="panel-header compact">
                  <div><div className="panel-kicker">INFORMASI HUNIAN</div><h2>Detail kamar</h2></div>
                  <span className="room-status"><i /> Aktif</span>
                </div>
                <div className="room-visual">
                  <div className="room-visual-pattern" />
                  <span className="room-number">A-12</span>
                  <span className="room-caption">KAMAR PENGHUNI</span>
                </div>
                <div className="room-details">
                  <div><span>Nama penghuni</span><strong>Bilal Dzakwan</strong></div>
                  <div><span>Tipe kamar</span><strong>Standard Room</strong></div>
                  <div><span>Mulai menempati</span><strong>05 Januari 2026</strong></div>
                  <div><span>Masa sewa</span><strong>12 Bulan</strong></div>
                </div>
                <button className="outline-button" onClick={() => navigateTo('profile')}>Lihat detail hunian <Icon name="arrow" size={15} /></button>
              </article>

              <article className="notice-card">
                <div className="notice-icon"><Icon name="bell" size={18} /></div>
                <div><strong>Informasi pengelola</strong><p>Pastikan pembayaran dilakukan sebelum tanggal jatuh tempo.</p><button onClick={() => setShowNotifications(true)}>Lihat informasi <Icon name="arrow" size={14} /></button></div>
              </article>
            </div>
          </section>

          <footer className="page-footer">
            <span>© 2026 SiKontrakan. Dibuat untuk hunian yang lebih teratur.</span>
            <span>Butuh bantuan? <button onClick={() => navigateTo('help')}>Hubungi pengelola</button></span>
          </footer>
          </>}
        </div>
      </main>

      <nav className="mobile-nav" aria-label="Navigasi mobile">
        {navItems.slice(0, 4).map((item) => (
          <button key={item.id} className={activeNav === item.id ? 'active' : ''} onClick={() => navigateTo(item.id)}>
            <Icon name={item.icon} size={20} /><span>{item.label === 'Riwayat Pembayaran' ? 'Riwayat' : item.label === 'Laporan Kerusakan' ? 'Laporan' : item.label}</span>
          </button>
        ))}
      </nav>

      {selectedBill && (
        <div className="modal-backdrop" onClick={() => setSelectedBill(null)}>
          <div className="payment-modal" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelectedBill(null)} aria-label="Tutup"><Icon name="close" size={19} /></button>
            <span className="modal-icon"><Icon name="receipt" size={22} /></span>
            <div className="panel-kicker">DETAIL TAGIHAN</div>
            <h2>{selectedBill.title}</h2>
            <p className="modal-description">Ringkasan tagihan sewa kamar A-12.</p>
            <div className="modal-total"><span>Total pembayaran</span><strong>{formatRupiah(selectedBill.amount)}</strong></div>
            <div className="modal-detail"><span>Nomor tagihan</span><strong>{selectedBill.id}</strong></div>
            <div className="modal-detail"><span>Jatuh tempo</span><strong>{selectedBill.dueDate}</strong></div>
            <div className="modal-detail"><span>Status</span><StatusBadge type={selectedBill.type}>{selectedBill.status}</StatusBadge></div>
            <button
              className="primary-button modal-pay"
              onClick={() => {
                const shouldPay = selectedBill.type === 'unpaid'
                setSelectedBill(null)
                if (shouldPay) navigateTo('payments')
              }}
            >
              {selectedBill.type === 'unpaid' ? 'Lanjutkan pembayaran' : 'Mengerti'}
              <Icon name="arrow" size={16} />
            </button>
            <small className="modal-footnote">Informasi tagihan berdasarkan data akun penghuni.</small>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
