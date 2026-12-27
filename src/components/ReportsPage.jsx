import { useState } from 'react'

const initialReports = [
  {
    id: 'RPT-2026-008',
    title: 'Lampu kamar mati',
    category: 'Kelistrikan',
    date: '18 Desember 2026',
    status: 'Selesai',
  },
  {
    id: 'RPT-2026-007',
    title: 'Keran kamar mandi bocor',
    category: 'Plumbing',
    date: '10 Desember 2026',
    status: 'Diproses',
  },
  {
    id: 'RPT-2026-006',
    title: 'Pintu kamar sulit dikunci',
    category: 'Fasilitas kamar',
    date: '02 Desember 2026',
    status: 'Menunggu',
  },
]

const categories = [
  'Kelistrikan',
  'Plumbing',
  'Fasilitas kamar',
  'Kebersihan',
  'Internet',
  'Lainnya',
]

const formatDate = () =>
  new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

function ReportStatus({ status }) {
  const type = {
    Menunggu: 'waiting',
    Diproses: 'processing',
    Selesai: 'completed',
  }[status]

  return (
    <span className={`report-status ${type}`}>
      <i />
      {status}
    </span>
  )
}

export default function ReportsPage({ bills = [] }) {
  const [reports, setReports] = useState(initialReports)
  const [category, setCategory] = useState('Kelistrikan')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState(null)
  const [photoPreview, setPhotoPreview] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [selectedReport, setSelectedReport] = useState(null)

  // Status kelayakan laporan mengikuti data tagihan di App.jsx.
  const hasOutstandingBill = bills.some((bill) => bill.type === 'unpaid')
  const hasPendingPayment = bills.some((bill) => bill.type === 'pending')
  const isEligible = !hasOutstandingBill && !hasPendingPayment

  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0]

    if (!file) return

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Foto harus berformat JPG, PNG, atau WEBP.')
      event.target.value = ''
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran foto maksimal 5 MB.')
      event.target.value = ''
      return
    }

    setError('')
    setPhoto(file)

    const reader = new FileReader()
    reader.onload = () => setPhotoPreview(reader.result)
    reader.readAsDataURL(file)
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    setError('')
    setSuccess(false)

    if (!isEligible) {
      setError(
        'Laporan belum dapat dikirim. Selesaikan tunggakan dan tunggu verifikasi pembayaran terlebih dahulu.'
      )
      return
    }

    if (!title.trim() || !description.trim()) {
      setError('Judul dan deskripsi laporan wajib diisi.')
      return
    }

    const newReport = {
      id: `RPT-${Date.now()}`,
      title: title.trim(),
      category,
      date: formatDate(),
      status: 'Menunggu',
    }

    setReports((current) => [newReport, ...current])
    setTitle('')
    setDescription('')
    setPhoto(null)
    setPhotoPreview('')
    setSuccess(true)
  }

  return (
    <section className="reports-page">
      <div className="reports-heading">
        <div>
          <span className="report-eyebrow">PORTAL PENGHUNI / LAYANAN</span>
          <h1>Laporan Kerusakan<span>.</span></h1>
          <p>Sampaikan kendala fasilitas hunian agar dapat segera ditangani.</p>
        </div>
        <div className="reports-heading-icon">⌂</div>
      </div>

      {!isEligible && (
        <div className="report-restriction">
          <div className="restriction-icon">!</div>
          <div>
            <strong>Laporan belum dapat dikirim</strong>
            <p>
              Untuk mengirim laporan kerusakan, pastikan seluruh tagihan
              sudah lunas dan tidak ada pembayaran yang menunggu verifikasi.
            </p>
            <div className="restriction-reasons">
              {hasOutstandingBill && <span>• Masih terdapat tagihan belum lunas</span>}
              {hasPendingPayment && <span>• Terdapat pembayaran menunggu verifikasi</span>}
            </div>
          </div>
        </div>
      )}

      <div className="reports-layout">
        <div className="reports-form-card">
          <div className="report-section-heading">
            <div>
              <span className="report-step">01</span>
              <h2>Buat laporan baru</h2>
            </div>
            <span className="report-required">* Wajib diisi</span>
          </div>

          {success && (
            <div className="report-success">
              <strong>Laporan berhasil dibuat.</strong>
              <span>Laporan demo sudah ditambahkan ke riwayat.</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="report-field">
              <label htmlFor="report-category">Kategori kerusakan *</label>
              <select
                id="report-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                {categories.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>

            <div className="report-field">
              <label htmlFor="report-title">Judul laporan *</label>
              <input
                id="report-title"
                type="text"
                placeholder="Contoh: AC kamar tidak dingin"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={100}
              />
              <small>{title.length}/100 karakter</small>
            </div>

            <div className="report-field">
              <label htmlFor="report-description">Deskripsi masalah *</label>
              <textarea
                id="report-description"
                rows={5}
                placeholder="Jelaskan kondisi kerusakan, lokasi, dan kapan masalah mulai terjadi..."
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={1000}
              />
              <small>{description.length}/1000 karakter</small>
            </div>

            <div className="report-field">
              <label>Foto kerusakan (opsional)</label>
              <label className="report-upload" htmlFor="report-photo">
                <span className="report-upload-icon">↑</span>
                <strong>{photo ? photo.name : 'Unggah foto kerusakan'}</strong>
                <small>JPG, PNG, WEBP · Maksimal 5 MB</small>
                <input
                  id="report-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoChange}
                />
              </label>

              {photoPreview && (
                <div className="report-photo-preview">
                  <img src={photoPreview} alt="Preview kerusakan" />
                  <button
                    type="button"
                    onClick={() => {
                      setPhoto(null)
                      setPhotoPreview('')
                    }}
                  >
                    Hapus foto
                  </button>
                </div>
              )}
            </div>

            {error && <div className="report-error">{error}</div>}

            <button
              className="report-submit-button"
              type="submit"
              disabled={!isEligible}
            >
              Kirim laporan <span>→</span>
            </button>

            {!isEligible && (
              <p className="report-disabled-note">
                Tombol pengiriman akan dapat digunakan setelah persyaratan
                pembayaran terpenuhi.
              </p>
            )}
          </form>
        </div>

        <aside className="reports-side">
          <div className="report-guide-card">
            <span className="report-eyebrow">PANDUAN</span>
            <h2>Bagaimana laporan diproses?</h2>

            <div className="report-timeline">
              <div className="timeline-item">
                <span className="timeline-number">1</span>
                <div>
                  <strong>Laporan diterima</strong>
                  <p>Pengelola menerima laporan yang kamu kirim.</p>
                </div>
              </div>
              <div className="timeline-item">
                <span className="timeline-number">2</span>
                <div>
                  <strong>Dalam penanganan</strong>
                  <p>Pengelola memeriksa dan menangani masalah.</p>
                </div>
              </div>
              <div className="timeline-item">
                <span className="timeline-number">3</span>
                <div>
                  <strong>Masalah selesai</strong>
                  <p>Status diperbarui setelah perbaikan selesai.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="report-help-card">
            <span className="report-help-icon">?</span>
            <div>
              <strong>Butuh bantuan segera?</strong>
              <p>Hubungi pengelola jika kerusakan membutuhkan penanganan mendesak.</p>
            </div>
          </div>
        </aside>
      </div>

      <section className="report-history-card">
        <div className="report-history-heading">
          <div>
            <span className="report-eyebrow">AKTIVITAS PENGHUNI</span>
            <h2>Riwayat laporan</h2>
            <p>Pantau perkembangan laporan kerusakanmu.</p>
          </div>
          <span className="report-history-count">{reports.length} laporan</span>
        </div>

        <div className="report-history-list">
          {reports.map((report) => (
            <article className="report-history-row" key={report.id}>
              <div className="report-history-icon">⌂</div>
              <div className="report-history-info">
                <strong>{report.title}</strong>
                <span>{report.id} <i /> {report.category}</span>
              </div>
              <span className="report-history-date">{report.date}</span>
              <ReportStatus status={report.status} />
              <button
                className="report-detail-button"
                type="button"
                onClick={() => setSelectedReport(report)}
              >
                Detail
              </button>
            </article>
          ))}

          {reports.length === 0 && (
            <div className="report-empty">
              Belum ada laporan kerusakan.
            </div>
          )}
        </div>
      </section>

      {selectedReport && (
        <div
          className="report-modal-backdrop"
          onClick={() => setSelectedReport(null)}
        >
          <div
            className="report-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="report-eyebrow">DETAIL LAPORAN</span>
            <h2 id="report-detail-title">{selectedReport.title}</h2>
            <div className="report-detail-content">
              <span>Nomor laporan</span>
              <strong>{selectedReport.id}</strong>
              <span>Kategori</span>
              <strong>{selectedReport.category}</strong>
              <span>Tanggal dibuat</span>
              <strong>{selectedReport.date}</strong>
              <span>Status</span>
              <ReportStatus status={selectedReport.status} />
            </div>
            <button
              type="button"
              className="report-submit-button"
              onClick={() => setSelectedReport(null)}
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
