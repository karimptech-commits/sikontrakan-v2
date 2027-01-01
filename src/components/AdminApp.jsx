import { useMemo, useState } from 'react'
import { formatRupiah } from '../data/mockData.js'

const formatDate = (value) => {
  if (!value) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

const statusLabels = {
  menunggu: 'Menunggu verifikasi',
  disetujui: 'Terverifikasi',
  ditolak: 'Ditolak',
}

export default function AdminApp({
  payments = [],
  bills = [],
  onApprove,
  onReject,
  onBack,
  onLogout,
  activePage = 'dashboard',
  onNavigate,
}) {
  const [filter, setFilter] = useState('semua')
  const [selectedId, setSelectedId] = useState(null)
  const [adminNote, setAdminNote] = useState('')
  const [actionError, setActionError] = useState('')

  const selectedPayment = payments.find((payment) => payment.id === selectedId)

  const filteredPayments = useMemo(() => {
    if (filter === 'semua') return payments
    return payments.filter((payment) => payment.status === filter)
  }, [payments, filter])

  const pendingCount = payments.filter((payment) => payment.status === 'menunggu').length
  const approvedPayments = payments.filter((payment) => payment.status === 'disetujui')
  const pendingPayments = payments.filter((payment) => payment.status === 'menunggu')
  const approvedTotal = approvedPayments.reduce((total, payment) => total + payment.totalAmount, 0)
  const pendingTotal = pendingPayments.reduce((total, payment) => total + payment.totalAmount, 0)

  const openPayment = (payment) => {
    setSelectedId(payment.id)
    setAdminNote('')
    setActionError('')
  }

  const closePayment = () => {
    setSelectedId(null)
    setAdminNote('')
    setActionError('')
  }

  const handleApprove = () => {
    if (!selectedPayment || selectedPayment.status !== 'menunggu') return

    onApprove?.(selectedPayment.id, adminNote.trim())
    closePayment()
  }

  const handleReject = () => {
    if (!selectedPayment || selectedPayment.status !== 'menunggu') return

    if (!adminNote.trim()) {
      setActionError('Alasan penolakan wajib diisi.')
      return
    }

    onReject?.(selectedPayment.id, adminNote.trim())
    closePayment()
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <a className="admin-brand" href="#" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark"><span /></span>
          <span className="brand-name">si<span>kontrakan</span></span>
        </a>

        <div className="admin-sidebar-label">WORKSPACE PENGELOLA</div>

        <nav className="admin-nav">
          <button
            className={activePage === 'dashboard' ? 'active' : ''}
            onClick={() => onNavigate('dashboard')}
          >
            <span>▦</span> Dashboard
          </button>
          <button
            className={activePage === 'payments' ? 'active' : ''}
            onClick={() => onNavigate('payments')}
          >
            <span>▤</span> Pembayaran
            {pendingCount > 0 && <i>{pendingCount}</i>}
          </button>
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-user">
            <span className="admin-avatar">AD</span>
            <span>
              <strong>Administrator</strong>
              <small>Pengelola hunian</small>
            </span>
          </div>

          <button className="admin-back-button" onClick={onBack}>
            ← Kembali ke Portal Penghuni
          </button>

          <button
            className="admin-back-button"
            onClick={onLogout}
            style={{
              marginTop: '8px',
              color: '#b54747',
              borderColor: '#efdada',
            }}
          >
            Keluar dari akun
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <span>WORKSPACE / ADMINISTRATOR</span>
            <strong>{activePage === 'dashboard' ? 'Dashboard' : 'Pembayaran'}</strong>
          </div>
          <div className="admin-topbar-right">
            <span className="admin-live-dot" /> Data lokal · Demo
          </div>
        </header>

        <div className="admin-content">
          {activePage === 'dashboard' ? (
            <>
              <section className="admin-heading">
                <div>
                  <span className="admin-eyebrow">OVERVIEW</span>
                  <h1>Dashboard pengelola</h1>
                  <p>Pantau aktivitas pembayaran dan kondisi keuangan hunian.</p>
                </div>
                <button onClick={() => onNavigate('payments')}>
                  Lihat transaksi <span>→</span>
                </button>
              </section>

              <section className="admin-metrics">
                <article>
                  <span>Total transaksi</span>
                  <strong>{payments.length}</strong>
                  <small>Seluruh riwayat pembayaran</small>
                </article>
                <article>
                  <span>Menunggu verifikasi</span>
                  <strong>{pendingCount}</strong>
                  <small>{formatRupiah(pendingTotal)} menunggu pemeriksaan</small>
                </article>
                <article>
                  <span>Pembayaran terverifikasi</span>
                  <strong>{approvedPayments.length}</strong>
                  <small>{formatRupiah(approvedTotal)} telah disetujui</small>
                </article>
              </section>

              <section className="admin-panel">
                <div className="admin-panel-heading">
                  <div><span>PERLU TINDAKAN</span><h2>Transaksi terbaru</h2></div>
                  <button onClick={() => onNavigate('payments')}>Semua transaksi →</button>
                </div>

                {payments.length === 0 ? (
                  <div className="admin-empty">
                    <strong>Belum ada transaksi pembayaran</strong>
                    <p>Transaksi yang dikirim penghuni akan muncul di sini.</p>
                  </div>
                ) : (
                  <div className="admin-transaction-list">
                    {payments.slice(0, 5).map((payment) => (
                      <button
                        className="admin-transaction-row"
                        key={payment.id}
                        onClick={() => {
                          openPayment(payment)
                          onNavigate('payments')
                        }}
                      >
                        <span className="admin-transaction-icon">↗</span>
                        <span className="admin-transaction-info">
                          <strong>{payment.tenantName}</strong>
                          <small>{payment.id} · {payment.unitName}</small>
                        </span>
                        <strong className="admin-transaction-amount">
                          {formatRupiah(payment.totalAmount)}
                        </strong>
                        <span className={`admin-status ${payment.status}`}>
                          {statusLabels[payment.status] || payment.status}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="admin-panel admin-quick-panel">
                <div>
                  <span>STATUS TAGIHAN</span>
                  <h2>Ringkasan tagihan penghuni</h2>
                  <p>{bills.filter((bill) => bill.type === 'unpaid').length} belum dibayar · {bills.filter((bill) => bill.type === 'pending').length} menunggu · {bills.filter((bill) => bill.type === 'paid').length} lunas</p>
                </div>
                <span className="admin-quick-icon">▤</span>
              </section>
            </>
          ) : (
            <>
              <section className="admin-heading">
                <div>
                  <span className="admin-eyebrow">KEUANGAN / TRANSAKSI</span>
                  <h1>Pembayaran</h1>
                  <p>Periksa bukti transfer dan verifikasi pembayaran penghuni.</p>
                </div>
              </section>

              <section className="admin-payment-summary">
                <div><span>Semua transaksi</span><strong>{payments.length}</strong></div>
                <div><span>Menunggu</span><strong>{pendingCount}</strong></div>
                <div><span>Terverifikasi</span><strong>{approvedPayments.length}</strong></div>
                <div><span>Ditolak</span><strong>{payments.filter((payment) => payment.status === 'ditolak').length}</strong></div>
              </section>

              <section className="admin-panel">
                <div className="admin-panel-heading admin-payment-heading">
                  <div><span>DAFTAR PEMBAYARAN</span><h2>Riwayat transaksi</h2></div>
                  <div className="admin-filters">
                    {[
                      ['semua', 'Semua'],
                      ['menunggu', 'Menunggu'],
                      ['disetujui', 'Terverifikasi'],
                      ['ditolak', 'Ditolak'],
                    ].map(([value, label]) => (
                      <button
                        key={value}
                        className={filter === value ? 'active' : ''}
                        onClick={() => setFilter(value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredPayments.length === 0 ? (
                  <div className="admin-empty">
                    <strong>Tidak ada transaksi</strong>
                    <p>Belum ada transaksi pada kategori ini.</p>
                  </div>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>TRANSAKSI</th>
                          <th>PENGHUNI</th>
                          <th>PERIODE</th>
                          <th>METODE</th>
                          <th>NOMINAL</th>
                          <th>STATUS</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPayments.map((payment) => (
                          <tr key={payment.id}>
                            <td><strong>{payment.id}</strong><small>{formatDate(payment.createdAt)}</small></td>
                            <td><strong>{payment.tenantName}</strong><small>{payment.unitName}</small></td>
                            <td>{payment.periods?.join(', ') || '-'}</td>
                            <td>{payment.methodLabel}</td>
                            <td><strong>{formatRupiah(payment.totalAmount)}</strong></td>
                            <td><span className={`admin-status ${payment.status}`}>{statusLabels[payment.status] || payment.status}</span></td>
                            <td><button className="admin-detail-button" onClick={() => openPayment(payment)}>Detail</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>

      {selectedPayment && (
        <div className="admin-modal-backdrop" onClick={closePayment}>
          <section className="admin-payment-modal" onClick={(event) => event.stopPropagation()}>
            <div className="admin-modal-header">
              <div><span>DETAIL TRANSAKSI</span><h2>Verifikasi pembayaran</h2></div>
              <button onClick={closePayment} aria-label="Tutup">×</button>
            </div>

            <div className="admin-modal-body">
              <div className="admin-modal-total">
                <span>Total pembayaran</span>
                <strong>{formatRupiah(selectedPayment.totalAmount)}</strong>
              </div>

              <div className="admin-detail-grid">
                <div><span>Nomor transaksi</span><strong>{selectedPayment.id}</strong></div>
                <div><span>Nama pengirim</span><strong>{selectedPayment.payerName || selectedPayment.tenantName}</strong></div>
                <div><span>Penghuni</span><strong>{selectedPayment.tenantName}</strong></div>
                <div><span>Unit</span><strong>{selectedPayment.unitName}</strong></div>
                <div><span>Periode</span><strong>{selectedPayment.periods?.join(', ') || '-'}</strong></div>
                <div><span>Metode</span><strong>{selectedPayment.methodLabel}</strong></div>
                <div><span>Dikirim pada</span><strong>{formatDate(selectedPayment.createdAt)}</strong></div>
                <div><span>Status</span><strong>{statusLabels[selectedPayment.status]}</strong></div>
              </div>

              {selectedPayment.note && (
                <div className="admin-note-display">
                  <span>CATATAN PENGHUNI</span>
                  <p>{selectedPayment.note}</p>
                </div>
              )}

              <div className="admin-proof-section">
                <span>BUKTI PEMBAYARAN</span>
                {selectedPayment.proofImage ? (
                  <a href={selectedPayment.proofImage} target="_blank" rel="noreferrer">
                    <img src={selectedPayment.proofImage} alt="Bukti pembayaran penghuni" />
                    <small>Buka gambar ukuran penuh ↗</small>
                  </a>
                ) : (
                  <p>Bukti pembayaran tidak tersedia.</p>
                )}
              </div>

              {selectedPayment.status === 'menunggu' ? (
                <div className="admin-verification-form">
                  <label htmlFor="admin-verification-note">Catatan pengelola</label>
                  <textarea
                    id="admin-verification-note"
                    rows="3"
                    value={adminNote}
                    onChange={(event) => {
                      setAdminNote(event.target.value)
                      setActionError('')
                    }}
                    placeholder="Catatan persetujuan atau alasan penolakan..."
                  />
                  {actionError && <p className="admin-action-error">{actionError}</p>}
                  <div className="admin-verification-actions">
                    <button className="admin-reject-button" onClick={handleReject}>Tolak pembayaran</button>
                    <button className="admin-approve-button" onClick={handleApprove}>Setujui pembayaran</button>
                  </div>
                </div>
              ) : (
                <div className="admin-processed-note">
                  <strong>Transaksi sudah diproses</strong>
                  <p>{selectedPayment.adminNote || 'Tidak ada catatan pengelola.'}</p>
                  {selectedPayment.verifiedAt && <small>Diproses pada {formatDate(selectedPayment.verifiedAt)}</small>}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
