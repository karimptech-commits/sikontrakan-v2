
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { apiPatch } from '../lib/api.js'
import { formatRupiah } from '../data/mockData.js'
import './AdminReportsPage.css'

const statusOptions = [
  { value: 'submitted', label: 'Menunggu' },
  { value: 'in_progress', label: 'Diproses' },
  { value: 'resolved', label: 'Selesai' },
  { value: 'rejected', label: 'Ditolak' },
]

const statusLabels = {
  submitted: 'Menunggu',
  in_progress: 'Diproses',
  resolved: 'Selesai',
  rejected: 'Ditolak',
}

const formatDate = (value) => {
  if (!value) return '-'

  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date(value))
}

export default function AdminReportsPage() {
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [selectedReport, setSelectedReport] = useState(null)
  const [selectedStatus, setSelectedStatus] = useState('')
  const [actionError, setActionError] = useState('')
  const [saving, setSaving] = useState(false)

  const fetchReports = async () => {
    setLoading(true)
    setError('')

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser()

      if (userError) throw userError

      const ownerId = userData?.user?.id

      if (!ownerId) {
        throw new Error('Sesi pengelola tidak ditemukan.')
      }

      // Ambil properti milik owner yang sedang login.
      const { data: properties, error: propertiesError } =
        await supabase
          .from('properties')
          .select('id, name')
          .eq('owner_id', ownerId)

      if (propertiesError) throw propertiesError

      if (!properties?.length) {
        setReports([])
        return
      }

      const propertyIds = properties.map((item) => item.id)

      // Ambil seluruh unit milik properti owner.
      const { data: units, error: unitsError } =
        await supabase
          .from('units')
          .select('id, unit_number, property_id')
          .in('property_id', propertyIds)

      if (unitsError) throw unitsError

      if (!units?.length) {
        setReports([])
        return
      }

      const unitIds = units.map((item) => item.id)

      // Ambil tenancy yang terhubung dengan unit.
      const { data: tenancies, error: tenanciesError } =
        await supabase
          .from('tenancies')
          .select('id, tenant_id, unit_id')
          .in('unit_id', unitIds)

      if (tenanciesError) throw tenanciesError

      if (!tenancies?.length) {
        setReports([])
        return
      }

      const tenancyIds = tenancies.map((item) => item.id)

      // Ambil laporan kerusakan dari seluruh tenancy tersebut.
      const { data: reportRows, error: reportsError } =
        await supabase
          .from('damage_reports')
          .select('*')
          .in('tenancy_id', tenancyIds)
          .order('created_at', { ascending: false })

      if (reportsError) throw reportsError

      if (!reportRows?.length) {
        setReports([])
        return
      }

      // Ambil profil penghuni.
      const tenantIds = [
        ...new Set(tenancies.map((item) => item.tenant_id)),
      ]

      const { data: profiles, error: profilesError } =
        await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', tenantIds)

      if (profilesError) throw profilesError

      // Buat lookup untuk relasi data.
      const propertyMap = new Map(
        properties.map((item) => [item.id, item])
      )

      const unitMap = new Map(
        units.map((item) => [item.id, item])
      )

      const tenancyMap = new Map(
        tenancies.map((item) => [item.id, item])
      )

      const profileMap = new Map(
        (profiles || []).map((item) => [item.id, item])
      )

      // Buat signed URL untuk foto dari bucket private.
      const normalizedReports = await Promise.all(
        reportRows.map(async (report) => {
          const tenancy = tenancyMap.get(report.tenancy_id)
          const unit = unitMap.get(tenancy?.unit_id)
          const property = propertyMap.get(unit?.property_id)
          const tenant = profileMap.get(tenancy?.tenant_id)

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
            ...report,
            tenantName: tenant?.full_name || 'Penghuni',
            unitName: unit
              ? `${property?.name || 'Properti'} · Unit ${unit.unit_number}`
              : 'Unit tidak diketahui',
            propertyName: property?.name || 'Properti',
            photoUrl,
          }
        })
      )

      setReports(normalizedReports)
    } catch (fetchError) {
      console.error('Gagal mengambil laporan kerusakan:', fetchError)
      setError(
        fetchError.message ||
        'Laporan kerusakan gagal dimuat. Silakan coba kembali.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchReports()
  }, [])

  const counts = useMemo(() => ({
    all: reports.length,
    submitted: reports.filter(
      (report) => report.status === 'submitted'
    ).length,
    in_progress: reports.filter(
      (report) => report.status === 'in_progress'
    ).length,
    resolved: reports.filter(
      (report) => report.status === 'resolved'
    ).length,
    rejected: reports.filter(
      (report) => report.status === 'rejected'
    ).length,
  }), [reports])

  const filteredReports = useMemo(() => {
    const keyword = search.trim().toLowerCase()

    return reports.filter((report) => {
      const matchesStatus =
        filter === 'all' || report.status === filter

      const matchesSearch =
        !keyword ||
        report.title?.toLowerCase().includes(keyword) ||
        report.category?.toLowerCase().includes(keyword) ||
        report.tenantName?.toLowerCase().includes(keyword) ||
        report.unitName?.toLowerCase().includes(keyword)

      return matchesStatus && matchesSearch
    })
  }, [reports, filter, search])

  const openDetail = (report) => {
    setSelectedReport(report)
    setSelectedStatus(report.status)
    setActionError('')
  }

  const closeDetail = () => {
    if (saving) return

    setSelectedReport(null)
    setSelectedStatus('')
    setActionError('')
  }

  const handleUpdateStatus = async () => {
    if (!selectedReport) return

    if (selectedStatus === selectedReport.status) {
      setActionError('Pilih status yang berbeda untuk menyimpan perubahan.')
      return
    }

    setSaving(true)
    setActionError('')

    try {
      const updatedRows = await apiPatch(
        'damage_reports',
        {
          status: selectedStatus,
          updated_at: new Date().toISOString(),
        },
        {
          id: `eq.${selectedReport.id}`,
          select: '*',
        }
      )

      const data = updatedRows?.[0]

      if (!data) {
        throw new Error(
          'Status laporan tidak berubah. Periksa hak akses atau muat ulang data.'
        )
      }

      const updatedReport = {
        ...selectedReport,
        ...data,
        status: data.status,
      }

      setReports((current) =>
        current.map((report) =>
          report.id === updatedReport.id
            ? { ...report, ...updatedReport }
            : report
        )
      )

      setSelectedReport(updatedReport)
      setSelectedStatus(updatedReport.status)
      setActionError('')
    } catch (updateError) {
      console.error('Gagal memperbarui status laporan:', updateError)
      setActionError(
        updateError.message ||
        'Status laporan gagal diperbarui.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="owner-reports">
      <section className="owner-reports-heading">
        <div>
          <span className="owner-reports-eyebrow">
            OPERASIONAL / LAPORAN
          </span>
          <h1>Laporan kerusakan</h1>
          <p>
            Pantau dan tindak lanjuti laporan kerusakan dari penghuni.
          </p>
        </div>

        <button
          className="owner-reports-refresh"
          onClick={fetchReports}
          disabled={loading}
        >
          ↻ {loading ? 'Memuat...' : 'Muat ulang'}
        </button>
      </section>

      <section className="owner-report-metrics">
        <article>
          <span>Total laporan</span>
          <strong>{counts.all}</strong>
          <small>Seluruh laporan penghuni</small>
        </article>

        <article>
          <span>Menunggu</span>
          <strong>{counts.submitted}</strong>
          <small>Belum ditindaklanjuti</small>
        </article>

        <article>
          <span>Diproses</span>
          <strong>{counts.in_progress}</strong>
          <small>Sedang ditangani</small>
        </article>

        <article>
          <span>Selesai</span>
          <strong>{counts.resolved}</strong>
          <small>Sudah diselesaikan</small>
        </article>
      </section>

      <section className="owner-reports-panel">
        <div className="owner-reports-panel-heading">
          <div>
            <span>DAFTAR LAPORAN</span>
            <h2>Aktivitas penghuni</h2>
          </div>

          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari laporan atau penghuni..."
            aria-label="Cari laporan"
          />
        </div>

        <div className="owner-report-filters">
          {[
            ['all', 'Semua', counts.all],
            ['submitted', 'Menunggu', counts.submitted],
            ['in_progress', 'Diproses', counts.in_progress],
            ['resolved', 'Selesai', counts.resolved],
            ['rejected', 'Ditolak', counts.rejected],
          ].map(([value, label, count]) => (
            <button
              key={value}
              className={filter === value ? 'active' : ''}
              onClick={() => setFilter(value)}
            >
              {label}
              <span>{count}</span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="owner-reports-empty">
            <strong>Memuat laporan...</strong>
            <p>Sedang mengambil data laporan dari Supabase.</p>
          </div>
        ) : error ? (
          <div className="owner-reports-error" role="alert">
            <strong>Gagal memuat laporan</strong>
            <p>{error}</p>
            <button onClick={fetchReports}>Coba lagi</button>
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="owner-reports-empty">
            <span className="owner-reports-empty-icon">⌂</span>
            <strong>Belum ada laporan</strong>
            <p>
              {reports.length === 0
                ? 'Laporan dari penghuni akan muncul di halaman ini.'
                : 'Tidak ada laporan yang sesuai dengan pencarian atau filter.'}
            </p>
          </div>
        ) : (
          <div className="owner-report-list">
            {filteredReports.map((report) => (
              <article className="owner-report-row" key={report.id}>
                <div className="owner-report-category-icon">⌂</div>

                <div className="owner-report-main">
                  <strong>{report.title}</strong>
                  <span>
                    {report.category} · {report.tenantName}
                  </span>
                  <small>{report.unitName}</small>
                </div>

                <div className="owner-report-date">
                  {formatDate(report.created_at)}
                </div>

                <span className={`owner-report-status ${report.status}`}>
                  {statusLabels[report.status] || report.status}
                </span>

                <button
                  className="owner-report-detail-button"
                  onClick={() => openDetail(report)}
                >
                  Detail →
                </button>
              </article>
            ))}
          </div>
        )}

        {!loading && !error && (
          <div className="owner-reports-footer">
            Menampilkan {filteredReports.length} dari {reports.length} laporan
          </div>
        )}
      </section>

      {selectedReport && (
        <div
          className="owner-report-modal-backdrop"
          onClick={closeDetail}
        >
          <section
            className="owner-report-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="owner-report-modal-header">
              <div>
                <span>DETAIL LAPORAN</span>
                <h2>{selectedReport.title}</h2>
              </div>

              <button
                onClick={closeDetail}
                disabled={saving}
                aria-label="Tutup"
              >
                ×
              </button>
            </header>

            <div className="owner-report-modal-body">
              <div className="owner-report-detail-grid">
                <div>
                  <span>Nama penghuni</span>
                  <strong>{selectedReport.tenantName}</strong>
                </div>

                <div>
                  <span>Properti / Unit</span>
                  <strong>{selectedReport.unitName}</strong>
                </div>

                <div>
                  <span>Kategori</span>
                  <strong>{selectedReport.category}</strong>
                </div>

                <div>
                  <span>Tanggal laporan</span>
                  <strong>{formatDate(selectedReport.created_at)}</strong>
                </div>

                <div className="owner-report-full-detail">
                  <span>ID laporan</span>
                  <strong>{selectedReport.id}</strong>
                </div>
              </div>

              <div className="owner-report-description">
                <span>DESKRIPSI KERUSAKAN</span>
                <p>{selectedReport.description}</p>
              </div>

              <div className="owner-report-photo-section">
                <span>FOTO KERUSAKAN</span>

                {selectedReport.photoUrl ? (
                  <a
                    href={selectedReport.photoUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <img
                      src={selectedReport.photoUrl}
                      alt={`Foto laporan ${selectedReport.title}`}
                    />
                    <small>Buka foto ukuran penuh ↗</small>
                  </a>
                ) : (
                  <p>Penghuni tidak melampirkan foto.</p>
                )}
              </div>

              <div className="owner-report-status-form">
                <label htmlFor="owner-report-status">
                  Perbarui status laporan
                </label>

                <select
                  id="owner-report-status"
                  value={selectedStatus}
                  onChange={(event) => {
                    setSelectedStatus(event.target.value)
                    setActionError('')
                  }}
                  disabled={saving}
                >
                  {statusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                {actionError && (
                  <p className="owner-report-action-error" role="alert">
                    {actionError}
                  </p>
                )}

                <div className="owner-report-modal-actions">
                  <button
                    className="owner-report-cancel"
                    onClick={closeDetail}
                    disabled={saving}
                  >
                    Tutup
                  </button>

                  <button
                    className="owner-report-save"
                    onClick={handleUpdateStatus}
                    disabled={
                      saving ||
                      selectedStatus === selectedReport.status
                    }
                  >
                    {saving ? 'Menyimpan...' : 'Simpan perubahan'}
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}