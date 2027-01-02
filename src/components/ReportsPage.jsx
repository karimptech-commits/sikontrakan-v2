
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { apiGet, apiPost } from '../lib/api.js'

const categories = [
  'Kelistrikan',
  'Plumbing',
  'Fasilitas kamar',
  'Kebersihan',
  'Internet',
  'Lainnya',
]

const formatDate = (date) =>
  new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(date))

const statusMap = {
  submitted: { label: 'Menunggu', type: 'waiting' },
  in_progress: { label: 'Diproses', type: 'processing' },
  resolved: { label: 'Selesai', type: 'completed' },
  rejected: { label: 'Ditolak', type: 'rejected' },
}

function ReportStatus({ status }) {
  const current = statusMap[status] || {
    label: status || 'Tidak diketahui',
    type: 'waiting',
  }

  return (
    <span className={`report-status ${current.type}`}>
      <i />
      {current.label}
    </span>
  )
}

export default function ReportsPage({
  bills = [],
  tenancyId,
  userId,
}) {
  const [reports, setReports] = useState([])
  const [reportsLoading, setReportsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [category, setCategory] = useState('Kelistrikan')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState(null)
  const [photoPreview, setPhotoPreview] = useState('')

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [selectedReport, setSelectedReport] = useState(null)

  // Status kelayakan laporan mengikuti data tagihan dari App.jsx.
  const hasOutstandingBill = bills.some(
    (bill) => bill.type === 'unpaid'
  )

  const hasPendingPayment = bills.some(
    (bill) => bill.type === 'pending'
  )

  const isEligible =
    !hasOutstandingBill && !hasPendingPayment

  // Mengambil riwayat laporan dari Supabase.
  useEffect(() => {
    let isMounted = true

    const fetchReports = async () => {
      if (!tenancyId) {
        setReports([])
        setReportsLoading(false)
        return
      }

      setReportsLoading(true)
      setError('')

      try {
        const data = await apiGet('damage_reports', {
          select: 'id,tenancy_id,title,category,description,photo_path,status,created_at',
          tenancy_id: `eq.${tenancyId}`,
          order: 'created_at.desc',
        })

        const normalizedReports = await Promise.all(
          (data || []).map(async (report) => {
            let photoUrl = null

            if (report.photo_path) {
              const { data: signedData, error: signedError } =
                await supabase.storage
                  .from('damage-report-photos')
                  .createSignedUrl(report.photo_path, 3600)

              if (signedError) {
                console.error(
                  'Gagal mengambil foto laporan:',
                  signedError
                )
              } else {
                photoUrl = signedData?.signedUrl || null
              }
            }

            return {
              id: report.id,
              title: report.title,
              category: report.category,
              description: report.description,
              date: formatDate(report.created_at),
              status: report.status,
              photoUrl,
            }
          })
        )

        if (isMounted) {
          setReports(normalizedReports)
        }
      } catch (fetchError) {
        console.error(
          'Gagal mengambil laporan:',
          fetchError
        )

        if (isMounted) {
          setError(
            'Riwayat laporan gagal dimuat. Silakan coba kembali.'
          )
        }
      } finally {
        if (isMounted) {
          setReportsLoading(false)
        }
      }
    }

    fetchReports()

    return () => {
      isMounted = false
    }
  }, [tenancyId])

  // Validasi dan preview foto sebelum dikirim.
  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0]

    if (!file) return

    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(
        file.type
      )
    ) {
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
    setSuccess('')
    setPhoto(file)

    const reader = new FileReader()

    reader.onload = () => {
      setPhotoPreview(reader.result)
    }

    reader.onerror = () => {
      setError('Gagal membaca foto. Silakan pilih foto lain.')
      setPhoto(null)
      setPhotoPreview('')
    }

    reader.readAsDataURL(file)
  }

  // Mengirim laporan ke database dan foto ke Supabase Storage.
  const handleSubmit = async (event) => {
    event.preventDefault()

    setError('')
    setSuccess('')

    if (!tenancyId || !userId) {
      setError(
        'Data hunian tidak ditemukan. Silakan muat ulang halaman.'
      )
      return
    }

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

    if (description.trim().length < 10) {
      setError(
        'Deskripsi laporan minimal 10 karakter agar masalah lebih jelas.'
      )
      return
    }

    setIsSubmitting(true)

    const reportId = crypto.randomUUID()

    const extension =
      photo?.name.split('.').pop()?.toLowerCase() || 'jpg'

    // Format path mengikuti kebijakan Storage:
    // user_id/report_id/filename
    const photoPath = photo
      ? `${userId}/${reportId}/${reportId}.${extension}`
      : null

    try {
      // 1. Buat record laporan terlebih dahulu.
      const insertedRows = await apiPost(
        'damage_reports',
        {
          id: reportId,
          tenancy_id: tenancyId,
          title: title.trim(),
          category,
          description: description.trim(),
          photo_path: photoPath,
          status: 'submitted',
        },
        { select: '*' }
      )

      const insertedReport = insertedRows?.[0]

      if (!insertedReport) {
        throw new Error('Laporan tidak berhasil dikonfirmasi oleh server.')
      }

      let photoUrl = null
      let photoUploadFailed = false

      // 2. Upload foto setelah record laporan tersedia.
      if (photo && photoPath) {
        const { error: uploadError } = await supabase.storage
          .from('damage-report-photos')
          .upload(photoPath, photo, {
            contentType: photo.type,
            upsert: false,
          })

        if (uploadError) {
          console.error(
            'Foto laporan gagal diunggah:',
            uploadError
          )

          photoUploadFailed = true
        } else {
          // 3. Buat signed URL untuk menampilkan foto.
          const { data: signedData, error: signedError } =
            await supabase.storage
              .from('damage-report-photos')
              .createSignedUrl(photoPath, 3600)

          if (signedError) {
            console.error(
              'Gagal membuat URL foto:',
              signedError
            )
          } else {
            photoUrl = signedData?.signedUrl || null
          }
        }
      }

      // 4. Tambahkan laporan yang berhasil disimpan ke UI.
      const newReport = {
        id: insertedReport.id,
        title: insertedReport.title,
        category: insertedReport.category,
        description: insertedReport.description,
        date: formatDate(insertedReport.created_at),
        status: insertedReport.status,
        photoUrl,
      }

      setReports((current) => [
        newReport,
        ...current,
      ])

      // 5. Bersihkan form.
      setTitle('')
      setDescription('')
      setCategory('Kelistrikan')
      setPhoto(null)
      setPhotoPreview('')

      const fileInput = document.getElementById('report-photo')

      if (fileInput) {
        fileInput.value = ''
      }

      if (photoUploadFailed) {
        setSuccess(
          'Laporan berhasil disimpan, tetapi foto gagal diunggah. Hubungi pengelola untuk menyampaikan foto.'
        )
      } else {
        setSuccess(
          'Laporan berhasil dikirim dan tersimpan.'
        )
      }
    } catch (submitError) {
      console.error(
        'Gagal mengirim laporan:',
        submitError
      )

      setError(
        submitError.message ||
        'Gagal mengirim laporan. Silakan coba kembali.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="reports-page">
      <div className="reports-heading">
        <div>
          <span className="report-eyebrow">
            PORTAL PENGHUNI / LAYANAN
          </span>

          <h1>
            Laporan Kerusakan<span>.</span>
          </h1>

          <p>
            Sampaikan kendala fasilitas hunian agar dapat segera
            ditangani.
          </p>
        </div>

        <div className="reports-heading-icon">⌂</div>
      </div>

      {!isEligible && (
        <div className="report-restriction">
          <div className="restriction-icon">!</div>

          <div>
            <strong>
              Laporan belum dapat dikirim
            </strong>

            <p>
              Untuk mengirim laporan kerusakan, pastikan seluruh
              tagihan sudah lunas dan tidak ada pembayaran yang
              menunggu verifikasi.
            </p>

            <div className="restriction-reasons">
              {hasOutstandingBill && (
                <span>
                  • Masih terdapat tagihan belum lunas
                </span>
              )}

              {hasPendingPayment && (
                <span>
                  • Terdapat pembayaran menunggu verifikasi
                </span>
              )}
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

            <span className="report-required">
              * Wajib diisi
            </span>
          </div>

          {success && (
            <div className="report-success">
              <strong>{success}</strong>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="report-field">
              <label htmlFor="report-category">
                Kategori kerusakan *
              </label>

              <select
                id="report-category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value)
                }
              >
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div className="report-field">
              <label htmlFor="report-title">
                Judul laporan *
              </label>

              <input
                id="report-title"
                type="text"
                placeholder="Contoh: AC kamar tidak dingin"
                value={title}
                onChange={(event) =>
                  setTitle(event.target.value)
                }
                maxLength={100}
              />

              <small>
                {title.length}/100 karakter
              </small>
            </div>

            <div className="report-field">
              <label htmlFor="report-description">
                Deskripsi masalah *
              </label>

              <textarea
                id="report-description"
                rows={5}
                placeholder="Jelaskan kondisi kerusakan, lokasi, dan kapan masalah mulai terjadi..."
                value={description}
                onChange={(event) =>
                  setDescription(event.target.value)
                }
                maxLength={1000}
              />

              <small>
                {description.length}/1000 karakter
              </small>
            </div>

            <div className="report-field">
              <label>Foto kerusakan (opsional)</label>

              <label
                className="report-upload"
                htmlFor="report-photo"
              >
                <span className="report-upload-icon">
                  ↑
                </span>

                <strong>
                  {photo
                    ? photo.name
                    : 'Unggah foto kerusakan'}
                </strong>

                <small>
                  JPG, PNG, WEBP · Maksimal 5 MB
                </small>

                <input
                  id="report-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoChange}
                />
              </label>

              {photoPreview && (
                <div className="report-photo-preview">
                  <img
                    src={photoPreview}
                    alt="Preview kerusakan"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      setPhoto(null)
                      setPhotoPreview('')

                      const fileInput =
                        document.getElementById('report-photo')

                      if (fileInput) {
                        fileInput.value = ''
                      }
                    }}
                  >
                    Hapus foto
                  </button>
                </div>
              )}
            </div>

            {error && (
              <div className="report-error" role="alert">
                {error}
              </div>
            )}

            <button
              className="report-submit-button"
              type="submit"
              disabled={
                !isEligible ||
                isSubmitting ||
                reportsLoading
              }
            >
              {isSubmitting
                ? 'Mengirim...'
                : 'Kirim laporan'}

              {!isSubmitting && <span>→</span>}
            </button>

            {!isEligible && (
              <p className="report-disabled-note">
                Tombol pengiriman akan dapat digunakan setelah
                persyaratan pembayaran terpenuhi.
              </p>
            )}
          </form>
        </div>

        <aside className="reports-side">
          <div className="report-guide-card">
            <span className="report-eyebrow">
              PANDUAN
            </span>

            <h2>Bagaimana laporan diproses?</h2>

            <div className="report-timeline">
              <div className="timeline-item">
                <span className="timeline-number">1</span>

                <div>
                  <strong>Laporan diterima</strong>
                  <p>
                    Pengelola menerima laporan yang kamu kirim.
                  </p>
                </div>
              </div>

              <div className="timeline-item">
                <span className="timeline-number">2</span>

                <div>
                  <strong>Dalam penanganan</strong>
                  <p>
                    Pengelola memeriksa dan menangani masalah.
                  </p>
                </div>
              </div>

              <div className="timeline-item">
                <span className="timeline-number">3</span>

                <div>
                  <strong>Masalah selesai</strong>
                  <p>
                    Status diperbarui setelah perbaikan selesai.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="report-help-card">
            <span className="report-help-icon">?</span>

            <div>
              <strong>Butuh bantuan segera?</strong>

              <p>
                Hubungi pengelola jika kerusakan membutuhkan
                penanganan mendesak.
              </p>
            </div>
          </div>
        </aside>
      </div>

      <section className="report-history-card">
        <div className="report-history-heading">
          <div>
            <span className="report-eyebrow">
              AKTIVITAS PENGHUNI
            </span>

            <h2>Riwayat laporan</h2>

            <p>
              Pantau perkembangan laporan kerusakanmu.
            </p>
          </div>

          <span className="report-history-count">
            {reports.length} laporan
          </span>
        </div>

        <div className="report-history-list">
          {reportsLoading ? (
            <div className="report-empty">
              Memuat riwayat laporan...
            </div>
          ) : reports.length === 0 ? (
            <div className="report-empty">
              Belum ada laporan kerusakan.
            </div>
          ) : (
            reports.map((report) => (
              <article
                className="report-history-row"
                key={report.id}
              >
                <div className="report-history-icon">
                  ⌂
                </div>

                <div className="report-history-info">
                  <strong>{report.title}</strong>

                  <span>
                    {report.id}
                    <i />
                    {report.category}
                  </span>
                </div>

                <span className="report-history-date">
                  {report.date}
                </span>

                <ReportStatus status={report.status} />

                <button
                  className="report-detail-button"
                  type="button"
                  onClick={() =>
                    setSelectedReport(report)
                  }
                >
                  Detail
                </button>
              </article>
            ))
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
            <span className="report-eyebrow">
              DETAIL LAPORAN
            </span>

            <h2 id="report-detail-title">
              {selectedReport.title}
            </h2>

            <div className="report-detail-content">
              <span>Nomor laporan</span>
              <strong>{selectedReport.id}</strong>

              <span>Kategori</span>
              <strong>{selectedReport.category}</strong>

              <span>Tanggal dibuat</span>
              <strong>{selectedReport.date}</strong>

              <span>Status</span>
              <ReportStatus status={selectedReport.status} />

              <span>Deskripsi</span>
              <strong>
                {selectedReport.description}
              </strong>
            </div>

            {selectedReport.photoUrl && (
              <div className="report-detail-photo">
                <img
                  src={selectedReport.photoUrl}
                  alt="Foto kerusakan"
                />
              </div>
            )}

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