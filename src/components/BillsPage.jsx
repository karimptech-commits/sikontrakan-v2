import { useMemo, useState } from 'react'

const filters = [
  { label: 'Semua tagihan', value: 'all' },
  { label: 'Belum dibayar', value: 'unpaid' },
  { label: 'Menunggu', value: 'pending' },
  { label: 'Lunas', value: 'paid' },
]

const rupiah = (value) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value)

function BillStatus({ type, children }) {
  return (
    <span className={`status-badge status-${type}`}>
      <span className="status-dot" />
      {children}
    </span>
  )
}

function ReceiptIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2v-17Z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  )
}

function BillsPage({ bills = [], loading = false, error = '', onNavigate }) {
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [selectedBill, setSelectedBill] = useState(null)

  const filteredBills = useMemo(() => {
  const keyword = search.trim().toLowerCase()

  return bills.filter((bill) => {
    const matchesFilter = filter === 'all' || bill.type === filter

    const matchesSearch =
      !keyword ||
      (bill.month || '').toLowerCase().includes(keyword) ||
      (bill.title || '').toLowerCase().includes(keyword) ||
      (bill.invoiceNumber || bill.id || '').toLowerCase().includes(keyword)

    return matchesFilter && matchesSearch
  })
}, [bills, filter, search])

  const unpaidTotal = bills
    .filter((bill) => bill.type === 'unpaid')
    .reduce((total, bill) => total + bill.amount, 0)

  const pendingTotal = bills
    .filter((bill) => bill.type === 'pending')
    .reduce((total, bill) => total + bill.amount, 0)

  const paidCount = bills.filter((bill) => bill.type === 'paid').length

  return (
    <>
      <section className="bills-page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> KEUANGAN PENGHUNI</div>
          <h1>Tagihan saya<span className="heading-period">.</span></h1>
          <p>Kelola tagihan sewa dan pantau status pembayaran hunianmu.</p>
        </div>
        <div className="bills-heading-note">
          <span>UNIT HUNIAN</span>
          <strong>A-12</strong>
          <small>Standard Room</small>
        </div>
      </section>

      <section className="bill-summary-grid">
        <article className="bill-summary-card">
          <div className="bill-summary-top">
            <span>Total belum dibayar</span>
            <span className="summary-symbol unpaid-symbol">!</span>
          </div>
          <strong>{rupiah(unpaidTotal)}</strong>
          <small>Tagihan yang perlu diselesaikan</small>
        </article>
        <article className="bill-summary-card">
          <div className="bill-summary-top">
            <span>Menunggu verifikasi</span>
            <span className="summary-symbol pending-symbol">◷</span>
          </div>
          <strong>{rupiah(pendingTotal)}</strong>
          <small>Pembayaran sedang diperiksa</small>
        </article>
        <article className="bill-summary-card">
          <div className="bill-summary-top">
            <span>Tagihan lunas</span>
            <span className="summary-symbol paid-symbol">✓</span>
          </div>
          <strong>{paidCount} <small className="summary-unit">tagihan</small></strong>
          <small>Pembayaran berhasil dikonfirmasi</small>
        </article>
      </section>

      <section className="panel bills-page-panel">
        <div className="bills-page-panel-header">
          <div>
            <div className="panel-kicker">DAFTAR TRANSAKSI</div>
            <h2>Semua tagihan</h2>
            <p>Riwayat tagihan sewa kamar berdasarkan periode.</p>
          </div>
          <div className="bills-total-count">{bills.length} tagihan</div>
        </div>

        <div className="bills-toolbar">
          <div className="bills-filter-tabs">
            {filters.map((item) => (
              <button
                key={item.value}
                className={filter === item.value ? 'selected' : ''}
                onClick={() => setFilter(item.value)}
              >
                {item.label}
                {item.value === 'unpaid' && <span>{bills.filter((bill) => bill.type === 'unpaid').length}</span>}
              </button>
            ))}
          </div>

          <label className="bills-search">
            <SearchIcon />
            <input
              type="search"
              placeholder="Cari tagihan..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>

        <div className="bills-table-wrap">
          {loading && (
            <div className="bills-empty-state">
              <strong>Memuat tagihan...</strong>
              <p>Sedang mengambil data tagihan dari akunmu.</p>
            </div>
          )}

          {!loading && error && (
            <div className="bills-empty-state">
              <strong>Tagihan gagal dimuat</strong>
              <p>{error}</p>
            </div>
          )}
          <table className="bills-table" style={{ display: loading || error ? 'none' : undefined }}>
            <thead>
              <tr>
                <th>TAGIHAN</th>
                <th>JATUH TEMPO</th>
                <th>NOMINAL</th>
                <th>STATUS</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filteredBills.map((bill) => (
                <tr key={bill.id}>
                  <td>
                    <div className="table-bill-info">
                      <span className={`table-bill-icon ${bill.type}`}><ReceiptIcon /></span>
                      <span>
                        <strong>{bill.month}</strong>
                        <small>{bill.invoiceNumber || bill.id}</small>
                      </span>
                    </div>
                  </td>
                  <td className="table-date">{bill.dueDate}</td>
                  <td className="table-amount">{rupiah(bill.amount)}</td>
                  <td><BillStatus type={bill.type}>{bill.status}</BillStatus></td>
                  <td>
                    <button className="bill-detail-button" onClick={() => setSelectedBill(bill)}>
                      Detail <span>↗</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filteredBills.length === 0 && (
            <div className="bills-empty-state">
              <span className="empty-receipt"><ReceiptIcon /></span>
              <strong>Tagihan tidak ditemukan</strong>
              <p>Coba gunakan kata kunci atau filter yang berbeda.</p>
              <button onClick={() => { setSearch(''); setFilter('all') }}>Reset pencarian</button>
            </div>
          )}
        </div>

        <div className="bills-table-footer">
          <span>Menampilkan {filteredBills.length} dari {bills.length} tagihan</span>
          <span>Data tagihan akun penghuni</span>
        </div>
      </section>

      <div className="bills-info-note">
        <span className="info-note-icon">i</span>
        <p>
          Pembayaran yang sudah dikirim akan berstatus <strong>Menunggu verifikasi</strong>
          sampai pengelola menyelesaikan pemeriksaan.
        </p>
      </div>

      {selectedBill && (
        <div className="modal-backdrop" onClick={() => setSelectedBill(null)}>
          <section
            className="payment-modal bill-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bill-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="modal-close" onClick={() => setSelectedBill(null)} aria-label="Tutup">×</button>
            <span className="modal-icon"><ReceiptIcon /></span>
            <div className="panel-kicker">INFORMASI TAGIHAN</div>
            <h2 id="bill-detail-title">{selectedBill.month}</h2>
            <p className="modal-description">{selectedBill.description}</p>

            <div className="modal-total">
              <span>Total tagihan</span>
              <strong>{rupiah(selectedBill.amount)}</strong>
            </div>

            <div className="bill-modal-details">
              <div>
                <span>Nomor invoice</span>
                <strong>{selectedBill.invoiceNumber || selectedBill.id}</strong>
              </div>
              <div><span>Periode</span><strong>{selectedBill.period}</strong></div>
              <div><span>Jatuh tempo</span><strong>{selectedBill.dueDate}</strong></div>
              <div><span>Status</span><BillStatus type={selectedBill.type}>{selectedBill.status}</BillStatus></div>
            </div>

            {selectedBill.type === 'unpaid' ? (
              <button
                className="primary-button modal-pay"
                onClick={() => {
                  setSelectedBill(null)
                  onNavigate('payments')
                }}
              >
                Lanjutkan pembayaran <span>→</span>
              </button>
            ) : (
              <button className="primary-button modal-pay" onClick={() => setSelectedBill(null)}>
                Tutup detail
              </button>
            )}
            <small className="modal-footnote">Informasi tagihan berdasarkan data akun penghuni.</small>
          </section>
        </div>
      )}
    </>
  )
}

export default BillsPage
