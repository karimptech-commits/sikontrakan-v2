
import { useEffect, useMemo, useState } from 'react'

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

  const formatPaymentDate = (value) => {
  if (!value) return '-'

  return new Date(value).toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

const getPaymentStatusClass = (status) => {
  const statusClasses = {
    'Menunggu Verifikasi': 'is-pending',
    Disetujui: 'is-approved',
    Ditolak: 'is-rejected',
  }

  return statusClasses[status] || ''
}

export default function PaymentsPage({
  bills = [],
  payments = [],
  profile,
  onNavigate,
  onPaymentSubmitted,
}) {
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
  const [isSubmitting, setIsSubmitting] = useState(false)

  const selectedBill = useMemo(
    () =>
      payableBills.find((bill) => bill.id === selectedBillId) ??
      payableBills[0] ??
      null,
    [payableBills, selectedBillId]
  )

  const proofPreview = useMemo(
    () => (proof ? URL.createObjectURL(proof) : null),
    [proof]
  )

  // Bersihkan object URL ketika preview berubah atau komponen dilepas.
  useEffect(() => {
    if (!proofPreview) return

    return () => URL.revokeObjectURL(proofPreview)
  }, [proofPreview])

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

    if (!selectedBill) {
      setError('Pilih tagihan yang ingin dibayar.')
      return
    }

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

  const handleSubmit = async () => {
    if (!selectedBill || !proof || isSubmitting) return

    setError('')
    setIsSubmitting(true)

    try {
      if (!onPaymentSubmitted) {
        throw new Error('Fungsi pengiriman pembayaran belum tersedia.')
      }

      // Kirim data asli ke App.jsx untuk diproses oleh Supabase.
      await onPaymentSubmitted({
        bill: { ...selectedBill },
        method,
        payerName: payerName.trim(),
        note: note.trim(),
        proof,
      })

      // Halaman sukses hanya ditampilkan setelah proses berhasil.
      setSubmittedBill({ ...selectedBill })
      setStep('success')
    } catch (err) {
      console.error('Gagal mengirim pembayaran:', err)

      setError(
        err?.message ||
        'Pembayaran gagal dikirim. Silakan coba kembali.'
      )
    } finally {
      setIsSubmitting(false)
    }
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
            <strong>
              {submittedBill?.invoiceNumber || submittedBill?.id}
            </strong>

            <span>Total pembayaran</span>
            <strong>
              {submittedBill
                ? formatRupiah(submittedBill.amount)
                : '-'}
            </strong>

            <span>Status</span>
            <strong className="payment-pending-label">
              Menunggu verifikasi
            </strong>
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
                <span className="payment-card-caption">
                  Tagihan belum lunas
                </span>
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
                      <small>
                        {bill.invoiceNumber || bill.id} · Jatuh tempo {bill.dueDate}
                      </small>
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

                    <span className="payment-method-icon">
                      {item.icon}
                    </span>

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

                <label
                  className="payment-upload-area"
                  htmlFor="payment-proof"
                >
                  <span className="payment-upload-icon">↑</span>
                  <strong>
                    {proof ? proof.name : 'Pilih bukti pembayaran'}
                  </strong>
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
                    <img
                      src={proofPreview}
                      alt="Pratinjau bukti pembayaran"
                    />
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

              {error && (
                <p className="payment-error" role="alert">
                  {error}
                </p>
              )}
            </section>
          </div>

          <aside className="payment-summary-card">
            <span className="payment-eyebrow">RINGKASAN</span>
            <h2>Detail pembayaran</h2>

            <div className="payment-summary-row">
              <span>Periode</span>
              <strong>{selectedBill?.period}</strong>
            </div>

            <div className="payment-summary-row">
              <span>Nomor tagihan</span>
              <strong>
                {selectedBill?.invoiceNumber || selectedBill?.id}
              </strong>
            </div>

            <div className="payment-summary-row">
              <span>Metode</span>
              <strong>
                {methods.find((item) => item.id === method)?.name}
              </strong>
            </div>

            <div className="payment-summary-divider" />

            <div className="payment-summary-total">
              <span>Total pembayaran</span>
              <strong>
                {formatRupiah(selectedBill?.amount || 0)}
              </strong>
            </div>

            <button
              type="submit"
              className="payment-primary-button"
              disabled={isSubmitting}
            >
              Tinjau pembayaran <span>→</span>
            </button>

            <p className="payment-summary-footnote">
              Pastikan nominal dan bukti pembayaran sudah sesuai sebelum
              dikirim untuk verifikasi.
            </p>
          </aside>
        </form>
      )}

      <section className="payment-history payment-card">
  <div className="payment-card-heading">
    <div>
      <span className="payment-step">04</span>
      <h2>Riwayat pembayaran</h2>
    </div>

    <span className="payment-card-caption">
      {payments.length} transaksi
    </span>
  </div>

  {payments.length === 0 ? (
    <div className="payment-history-empty">
      <p>Belum ada riwayat pembayaran.</p>
      <span>
        Transaksi yang sudah dikirim akan muncul di sini.
      </span>
    </div>
  ) : (
    <div className="payment-history-list">
      {payments.map((payment) => (
        <article
          className="payment-history-item"
          key={payment.id}
        >
          <div className="payment-history-top">
            <div>
              <strong className="payment-history-amount">
                {formatRupiah(payment.totalAmount)}
              </strong>

              <span className="payment-history-date">
                {formatPaymentDate(payment.createdAt)}
              </span>
            </div>

            <span
              className={`payment-history-status ${getPaymentStatusClass(
                payment.status
              )}`}
            >
              {payment.status}
            </span>
          </div>

          <div className="payment-history-details">
            <div>
              <span>Periode</span>
              <strong>
                {payment.periods?.join(', ') || '-'}
              </strong>
            </div>

            <div>
              <span>Nomor tagihan</span>
              <strong>
                {payment.invoiceNumbers?.join(', ') || '-'}
              </strong>
            </div>

            <div>
              <span>Metode pembayaran</span>
              <strong>{payment.methodLabel || '-'}</strong>
            </div>

            <div>
              <span>Nama pengirim</span>
              <strong>{payment.payerName || '-'}</strong>
            </div>
          </div>

          {payment.note && (
            <p className="payment-history-note">
              Catatan: {payment.note}
            </p>
          )}

          {payment.adminNote && (
            <div className="payment-history-admin-note">
              <strong>
                {payment.status === 'Ditolak'
                  ? 'Alasan penolakan'
                  : 'Catatan pengelola'}
              </strong>
              <p>{payment.adminNote}</p>
            </div>
          )}

          {payment.status === 'Menunggu Verifikasi' && (
            <p className="payment-history-information">
              Pembayaran sedang diperiksa oleh pengelola.
            </p>
          )}

          {payment.verifiedAt && (
            <span className="payment-history-verified">
              Diperiksa: {formatPaymentDate(payment.verifiedAt)}
            </span>
          )}

          {payment.proofImage && (
            <a
              className="payment-history-proof"
              href={payment.proofImage}
              target="_blank"
              rel="noreferrer"
            >
              Lihat bukti pembayaran →
            </a>
          )}
        </article>
      ))}
    </div>
  )}
</section>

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
              <strong>
                {methods.find((item) => item.id === method)?.name}
              </strong>

              <span>Bukti pembayaran</span>
              <strong>{proof?.name}</strong>

              <span>Total</span>
              <strong>{formatRupiah(selectedBill.amount)}</strong>
            </div>

            {note && (
              <p className="payment-review-note">
                Catatan: {note}
              </p>
            )}

            {error && (
              <p className="payment-error" role="alert">
                {error}
              </p>
            )}

            <div className="payment-review-actions">
              <button
                type="button"
                className="payment-secondary-button"
                disabled={isSubmitting}
                onClick={() => {
                  setError('')
                  setStep('form')
                }}
              >
                Periksa lagi
              </button>

              <button
                type="button"
                className="payment-primary-button"
                disabled={isSubmitting}
                onClick={handleSubmit}
              >
                {isSubmitting ? 'Mengirim...' : 'Kirim pembayaran'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
