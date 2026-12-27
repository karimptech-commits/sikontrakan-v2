import { useMemo, useState } from 'react'

const methods = [
  { id: 'transfer', name: 'Transfer Bank', detail: 'BCA, BRI, BNI, Mandiri', icon: '↗' },
  { id: 'ewallet', name: 'E-Wallet', detail: 'GoPay, OVO, DANA', icon: '◈' },
  { id: 'qris', name: 'QRIS', detail: 'Scan menggunakan aplikasi pembayaran', icon: '▦' },
]

const formatRupiah = (value) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value)

export default function PaymentsPage({ bills = [], onNavigate, onPaymentSubmitted }) {
  const payableBills = bills.filter((bill) => bill.type === 'unpaid')
  const [selectedBillId, setSelectedBillId] = useState(
    () => payableBills[0]?.id ?? ''
  )
  const [method, setMethod] = useState('transfer')
  const [payerName, setPayerName] = useState('')
  const [note, setNote] = useState('')
  const [proof, setProof] = useState(null)
  const [step, setStep] = useState('form')
  const [error, setError] = useState('')
  const [submittedBill, setSubmittedBill] = useState(null)

  const selectedBill = useMemo(
    () => payableBills.find((bill) => bill.id === selectedBillId) ?? payableBills[0] ?? null,
    [payableBills, selectedBillId]
  )

  const proofPreview = useMemo(
    () => (proof ? URL.createObjectURL(proof) : null),
    [proof]
  )

  const handleProofChange = (event) => {
    const file = event.target.files?.[0]

    if (!file) return

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Format bukti harus JPG, PNG, atau WEBP.')
      event.target.value = ''
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran file maksimal 5 MB.')
      event.target.value = ''
      return
    }

    setError('')
    setProof(file)
  }

  const handleReview = (event) => {
    event.preventDefault()
    setError('')

    if (!payerName.trim()) {
      setError('Masukkan nama pengirim pembayaran.')
      return
    }

    if (!proof) {
      setError('Unggah bukti pembayaran terlebih dahulu.')
      return
    }

    setStep('review')
  }

  const handleSubmit = () => {
    if (!selectedBill || !proofPreview) return

    const now = new Date().toISOString()
    const selectedMethod = methods.find((item) => item.id === method)

    // Simpan snapshot tagihan sebelum statusnya berubah.
    setSubmittedBill({ ...selectedBill })

    // Bentuk transaksi mengikuti model data SiKontrakan original.
    const payment = {
      id: `PAY-${Date.now()}`,
      tenantId: 'tenant-bilal',
      tenantName: 'Bilal Dzakwan',
      unitId: 'unit-a12',
      unitName: 'Kamar A-12',
      billIds: [selectedBill.id],
      periods: [selectedBill.month],
      monthCount: 1,
      totalAmount: selectedBill.amount,
      method,
      methodLabel: selectedMethod?.name ?? method,
      proofImage: proofPreview,
      payerName: payerName.trim(),
      note: note.trim(),
      adminNote: '',
      status: 'menunggu',
      recordedBy: 'tenant',
      verifiedBy: null,
      createdAt: now,
      verifiedAt: null,
    }

    onPaymentSubmitted?.(payment)
    setStep('success')
  }

  return (
    <section className="payment-page">
      <div className="payment-page-heading">
        <div>
          <span className="payment-eyebrow">KEUANGAN / PEMBAYARAN</span>
          <h1>Pembayaran</h1>
          <p>Selesaikan tagihan kontrakan dan kirim bukti pembayaran.</p>
        </div>
        <button
          type="button"
          className="payment-back-button"
          onClick={() => onNavigate?.('bills')}
        >
          ← Kembali ke tagihan
        </button>
      </div>

      {step === 'success' ? (
        <div className="payment-success">
          <div className="payment-success-icon">✓</div>
          <span className="payment-eyebrow">PEMBAYARAN TERKIRIM</span>
          <h2>Bukti pembayaran berhasil dikirim</h2>
          <p>
            Pembayaran untuk {submittedBill?.period} sedang menunggu verifikasi
            pengelola. Status tagihan akan diperbarui setelah pembayaran
            diperiksa.
          </p>
          <div className="payment-success-reference">
            <span>Nomor tagihan</span>
            <strong>{submittedBill?.id}</strong>
            <span>Total pembayaran</span>
            <strong>{submittedBill ? formatRupiah(submittedBill.amount) : '-'}</strong>
            <span>Status</span>
            <strong className="payment-pending-label">Menunggu verifikasi</strong>
          </div>
          <button
            type="button"
            className="payment-primary-button"
            onClick={() => onNavigate?.('bills')}
          >
            Kembali ke tagihan
          </button>
        </div>
      ) : payableBills.length === 0 ? (
        <div className="payment-success">
          <div className="payment-success-icon">✓</div>
          <span className="payment-eyebrow">TIDAK ADA TAGIHAN</span>
          <h2>Semua tagihan sudah diproses</h2>
          <p>
            Saat ini tidak ada tagihan berstatus belum dibayar. Tagihan yang
            menunggu verifikasi dapat dilihat di halaman tagihan.
          </p>
          <button
            type="button"
            className="payment-primary-button"
            onClick={() => onNavigate?.('bills')}
          >
            Kembali ke tagihan
          </button>
        </div>
      ) : (
        <form className="payment-layout" onSubmit={handleReview}>
          <div className="payment-main-column">
            <section className="payment-card">
              <div className="payment-card-heading">
                <div>
                  <span className="payment-step">01</span>
                  <h2>Pilih tagihan</h2>
                </div>
                <span className="payment-card-caption">Tagihan belum lunas</span>
              </div>

              <div className="payment-bill-list">
                {payableBills.map((bill) => (
                  <label
                    className={`payment-bill-option ${
                      selectedBillId === bill.id ? 'is-selected' : ''
                    }`}
                    key={bill.id}
                  >
                    <input
                      type="radio"
                      name="bill"
                      value={bill.id}
                      checked={selectedBillId === bill.id}
                      onChange={() => setSelectedBillId(bill.id)}
                    />
                    <span className="payment-radio-mark" />
                    <span className="payment-bill-info">
                      <strong>{bill.period}</strong>
                      <small>{bill.id} · Jatuh tempo {bill.dueDate}</small>
                    </span>
                    <strong className="payment-bill-amount">
                      {formatRupiah(bill.amount)}
                    </strong>
                  </label>
                ))}
              </div>
            </section>

            <section className="payment-card">
              <div className="payment-card-heading">
                <div>
                  <span className="payment-step">02</span>
                  <h2>Metode pembayaran</h2>
                </div>
              </div>

              <div className="payment-method-list">
                {methods.map((item) => (
                  <label
                    className={`payment-method-option ${
                      method === item.id ? 'is-selected' : ''
                    }`}
                    key={item.id}
                  >
                    <input
                      type="radio"
                      name="method"
                      value={item.id}
                      checked={method === item.id}
                      onChange={() => setMethod(item.id)}
                    />
                    <span className="payment-method-icon">{item.icon}</span>
                    <span className="payment-method-info">
                      <strong>{item.name}</strong>
                      <small>{item.detail}</small>
                    </span>
                    <span className="payment-radio-mark" />
                  </label>
                ))}
              </div>
            </section>

            <section className="payment-card">
              <div className="payment-card-heading">
                <div>
                  <span className="payment-step">03</span>
                  <h2>Detail pembayaran</h2>
                </div>
              </div>

              <div className="payment-field">
                <label htmlFor="payer-name">Nama pengirim</label>
                <input
                  id="payer-name"
                  type="text"
                  placeholder="Nama sesuai rekening atau akun"
                  value={payerName}
                  onChange={(event) => setPayerName(event.target.value)}
                />
              </div>

              <div className="payment-field">
                <label htmlFor="payment-proof">Bukti pembayaran</label>
                <label className="payment-upload-area" htmlFor="payment-proof">
                  <span className="payment-upload-icon">↑</span>
                  <strong>{proof ? proof.name : 'Pilih bukti pembayaran'}</strong>
                  <small>JPG, PNG, atau WEBP · Maksimal 5 MB</small>
                  <input
                    id="payment-proof"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleProofChange}
                  />
                </label>
                {proofPreview && (
                  <div className="payment-proof-preview">
                    <img src={proofPreview} alt="Pratinjau bukti pembayaran" />
                    <button
                      type="button"
                      onClick={() => setProof(null)}
                      aria-label="Hapus bukti pembayaran"
                    >
                      Hapus file
                    </button>
                  </div>
                )}
              </div>

              <div className="payment-field">
                <label htmlFor="payment-note">Catatan (opsional)</label>
                <textarea
                  id="payment-note"
                  rows="3"
                  placeholder="Tambahkan catatan jika diperlukan..."
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </div>

              {error && <p className="payment-error">{error}</p>}
            </section>
          </div>

          <aside className="payment-summary-card">
            <span className="payment-eyebrow">RINGKASAN</span>
            <h2>Detail pembayaran</h2>

            <div className="payment-summary-row">
              <span>Periode</span>
              <strong>{selectedBill.period}</strong>
            </div>
            <div className="payment-summary-row">
              <span>Nomor tagihan</span>
              <strong>{selectedBill.id}</strong>
            </div>
            <div className="payment-summary-row">
              <span>Metode</span>
              <strong>{methods.find((item) => item.id === method)?.name}</strong>
            </div>
            <div className="payment-summary-divider" />
            <div className="payment-summary-total">
              <span>Total pembayaran</span>
              <strong>{formatRupiah(selectedBill.amount)}</strong>
            </div>

            <button type="submit" className="payment-primary-button">
              Tinjau pembayaran <span>→</span>
            </button>
            <p className="payment-summary-footnote">
              Pastikan nominal dan bukti pembayaran sudah sesuai sebelum
              dikirim untuk verifikasi.
            </p>
          </aside>
        </form>
      )}

      {step === 'review' && selectedBill && (
        <div className="payment-review-backdrop" role="presentation">
          <div
            className="payment-review-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-review-title"
          >
            <span className="payment-eyebrow">KONFIRMASI</span>
            <h2 id="payment-review-title">Periksa pembayaran</h2>
            <p>Pastikan informasi berikut sudah benar.</p>

            <div className="payment-review-details">
              <span>Tagihan</span>
              <strong>{selectedBill.period}</strong>
              <span>Nama pengirim</span>
              <strong>{payerName}</strong>
              <span>Metode pembayaran</span>
              <strong>{methods.find((item) => item.id === method)?.name}</strong>
              <span>Bukti pembayaran</span>
              <strong>{proof?.name}</strong>
              <span>Total</span>
              <strong>{formatRupiah(selectedBill.amount)}</strong>
            </div>

            {note && <p className="payment-review-note">Catatan: {note}</p>}

            <div className="payment-review-actions">
              <button
                type="button"
                className="payment-secondary-button"
                onClick={() => setStep('form')}
              >
                Periksa lagi
              </button>
              <button
                type="button"
                className="payment-primary-button"
                onClick={handleSubmit}
              >
                Kirim pembayaran
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
