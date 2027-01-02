
import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { supabase } from '../lib/supabase.js'

function getInitials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean)

  if (words.length === 0) return 'P'

  return words
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('')
}

function formatDate(date) {
  if (!date) return '-'

  return new Date(`${date}T00:00:00`).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
}

function formatCurrency(amount) {
  if (amount == null) return '-'

  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount)
}

function getDuration(startDate, endDate) {
  if (!startDate || !endDate) return null

  const start = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)

  let months =
    (end.getFullYear() - start.getFullYear()) * 12 +
    (end.getMonth() - start.getMonth())

  if (end.getDate() < start.getDate()) {
    months--
  }

  if (months <= 0) return 'Kurang dari 1 bulan'

  const years = Math.floor(months / 12)
  const remainingMonths = months % 12

  const parts = []

  if (years > 0) parts.push(`${years} tahun`)
  if (remainingMonths > 0) parts.push(`${remainingMonths} bulan`)

  return parts.join(' ')
}

function getRentProgress(startDate, endDate) {
  if (!startDate || !endDate) return 0

  const start = new Date(`${startDate}T00:00:00`).getTime()
  const end = new Date(`${endDate}T00:00:00`).getTime()
  const now = new Date().setHours(0, 0, 0, 0)

  if (end <= start) return 100

  const progress = ((now - start) / (end - start)) * 100

  return Math.min(100, Math.max(0, Math.round(progress)))
}

export default function ProfilePage({ onNavigate }) {
  const { profile, updateProfile } = useAuth()

  const [isEditing, setIsEditing] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftPhone, setDraftPhone] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState(null)

  const [tenancy, setTenancy] = useState(null)
  const [isLoadingTenancy, setIsLoadingTenancy] = useState(true)
  const [tenancyError, setTenancyError] = useState('')

  useEffect(() => {
    if (profile) {
      setDraftName(profile.full_name || '')
      setDraftPhone(profile.phone || '')
    }
  }, [profile])

  useEffect(() => {
    let isMounted = true

    const loadTenancy = async () => {
      if (!profile?.id || profile.role !== 'tenant') {
        setTenancy(null)
        setIsLoadingTenancy(false)
        return
      }

      setIsLoadingTenancy(true)
      setTenancyError('')

      try {
        // 1. Ambil tenancy aktif milik tenant
        const { data: tenancyData, error: tenancyFetchError } =
          await supabase
            .from('tenancies')
            .select(
              'id, start_date, end_date, monthly_rent, status, unit_id'
            )
            .eq('tenant_id', profile.id)
            .eq('status', 'active')
            .limit(1)
            .maybeSingle()

        if (tenancyFetchError) throw tenancyFetchError

        if (!tenancyData) {
          if (isMounted) {
            setTenancy(null)
            setIsLoadingTenancy(false)
          }
          return
        }

        // 2. Ambil informasi unit
        const { data: unitData, error: unitFetchError } =
          await supabase
            .from('units')
            .select('id, unit_number, description, property_id')
            .eq('id', tenancyData.unit_id)
            .single()

        if (unitFetchError) throw unitFetchError

        // 3. Ambil informasi properti
        const { data: propertyData, error: propertyFetchError } =
          await supabase
            .from('properties')
            .select('id, name, address')
            .eq('id', unitData.property_id)
            .single()

        if (propertyFetchError) throw propertyFetchError

        if (isMounted) {
          setTenancy({
            ...tenancyData,
            unit: unitData,
            property: propertyData,
          })
        }
      } catch (error) {
        console.error('Gagal mengambil informasi hunian:', error)

        if (isMounted) {
          setTenancyError(
            'Gagal mengambil informasi hunian. Silakan muat ulang halaman.'
          )
          setTenancy(null)
        }
      } finally {
        if (isMounted) {
          setIsLoadingTenancy(false)
        }
      }
    }

    loadTenancy()

    return () => {
      isMounted = false
    }
  }, [profile?.id, profile?.role])

  const handleEdit = () => {
    setDraftName(profile?.full_name || '')
    setDraftPhone(profile?.phone || '')
    setMessage(null)
    setIsEditing(true)
  }

  const handleCancel = () => {
    setDraftName(profile?.full_name || '')
    setDraftPhone(profile?.phone || '')
    setMessage(null)
    setIsEditing(false)
  }

  const handleSave = async (event) => {
    event.preventDefault()

    const fullName = draftName.trim()
    const phone = draftPhone.trim()

    if (!fullName) {
      setMessage({
        type: 'error',
        text: 'Nama lengkap tidak boleh kosong.',
      })
      return
    }

    setIsSaving(true)
    setMessage(null)

    const { error } = await updateProfile({
      full_name: fullName,
      phone,
    })

    setIsSaving(false)

    if (error) {
      console.error('Gagal memperbarui profil:', error)

      setMessage({
        type: 'error',
        text: 'Gagal menyimpan perubahan. Silakan coba kembali.',
      })
      return
    }

    setIsEditing(false)
    setMessage({
      type: 'success',
      text: 'Profil berhasil diperbarui.',
    })
  }

  if (!profile) {
    return (
      <section className="profile-page">
        <p>Data profil belum tersedia.</p>
      </section>
    )
  }

  const roleLabel =
    profile.role === 'owner' ? 'Pemilik hunian' : 'Penghuni'

  const unitNumber = tenancy?.unit?.unit_number
  const endDate = tenancy?.end_date
  const rentProgress = getRentProgress(tenancy?.start_date, endDate)

  return (
    <section className="profile-page">
      <div className="profile-page-heading">
        <div>
          <span className="profile-eyebrow">AKUN / PROFIL PENGHUNI</span>
          <h1>Profil Penghuni<span>.</span></h1>
          <p>Kelola informasi pribadi dan lihat detail hunianmu.</p>
        </div>

        <div className="profile-active-status">
          <i /> Penghuni aktif
        </div>
      </div>

      <div className="profile-layout">
        <div className="profile-main">
          <section className="profile-identity-card">
            <div className="profile-avatar">
              {getInitials(profile.full_name)}
            </div>

            <div className="profile-identity-info">
              <span className="profile-eyebrow">
                {profile.role === 'owner'
                  ? 'PENGELOLA SIKONTRAKAN'
                  : 'PENGHUNI SIKONTRAKAN'}
              </span>

              <h2>{profile.full_name || 'Nama belum diatur'}</h2>
              <p>{roleLabel}</p>
            </div>

            <span className="profile-member-id">
              ID · {profile.id.slice(0, 8).toUpperCase()}
            </span>
          </section>

          <section className="profile-detail-card">
            <div className="profile-card-heading">
              <div>
                <span className="profile-eyebrow">INFORMASI DASAR</span>
                <h2>Informasi pribadi</h2>
              </div>

              {!isEditing && (
                <button
                  className="profile-edit-button"
                  onClick={handleEdit}
                >
                  Edit informasi
                </button>
              )}
            </div>

            {message && (
              <div
                className="profile-saved-message"
                role="status"
                style={
                  message.type === 'error'
                    ? {
                        background: '#fff0f0',
                        color: '#b54747',
                      }
                    : undefined
                }
              >
                {message.text}
              </div>
            )}

            {isEditing ? (
              <form
                className="profile-edit-form"
                onSubmit={handleSave}
              >
                <div className="profile-field">
                  <label htmlFor="profile-name">Nama lengkap</label>
                  <input
                    id="profile-name"
                    type="text"
                    value={draftName}
                    onChange={(event) =>
                      setDraftName(event.target.value)
                    }
                    maxLength={100}
                    required
                    disabled={isSaving}
                  />
                </div>

                <div className="profile-field">
                  <label htmlFor="profile-phone">Nomor telepon</label>
                  <input
                    id="profile-phone"
                    type="tel"
                    value={draftPhone}
                    onChange={(event) =>
                      setDraftPhone(event.target.value)
                    }
                    maxLength={20}
                    disabled={isSaving}
                  />
                </div>

                <div className="profile-field">
                  <label htmlFor="profile-email">Email</label>
                  <input
                    id="profile-email"
                    type="email"
                    value={profile.email || ''}
                    disabled
                    readOnly
                  />
                  <small>
                    Email akun belum dapat diubah melalui halaman ini.
                  </small>
                </div>

                <div className="profile-edit-actions">
                  <button
                    type="button"
                    className="profile-cancel-button"
                    onClick={handleCancel}
                    disabled={isSaving}
                  >
                    Batal
                  </button>

                  <button
                    type="submit"
                    className="profile-save-button"
                    disabled={isSaving}
                  >
                    {isSaving ? 'Menyimpan...' : 'Simpan perubahan'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="profile-info-grid">
                <div>
                  <span>Nama lengkap</span>
                  <strong>{profile.full_name || '-'}</strong>
                </div>

                <div>
                  <span>ID akun</span>
                  <strong>{profile.id.slice(0, 8).toUpperCase()}</strong>
                </div>

                <div>
                  <span>Email</span>
                  <strong>{profile.email || '-'}</strong>
                </div>

                <div>
                  <span>Nomor telepon</span>
                  <strong>{profile.phone || '-'}</strong>
                </div>

                <div>
                  <span>Status akun</span>
                  <strong className="profile-account-active">
                    Aktif
                  </strong>
                </div>

                <div>
                  <span>Jenis akun</span>
                  <strong>{roleLabel}</strong>
                </div>
              </div>
            )}
          </section>

          <section className="profile-detail-card">
            <div className="profile-card-heading">
              <div>
                <span className="profile-eyebrow">INFORMASI HUNIAN</span>
                <h2>Detail kamar</h2>
              </div>

              {tenancy && (
                <span className="profile-room-badge">
                  Unit {unitNumber}
                </span>
              )}
            </div>

            {isLoadingTenancy ? (
              <p>Memuat informasi hunian...</p>
            ) : tenancyError ? (
              <p role="alert">{tenancyError}</p>
            ) : !tenancy ? (
              <p>Belum ada data hunian aktif yang terhubung dengan akun ini.</p>
            ) : (
              <>
                <div className="profile-room-visual">
                  <div>
                    <span>{tenancy.property.name}</span>
                    <strong>{unitNumber}</strong>
                    <small>
                      {tenancy.unit.description || 'Tipe unit tidak tersedia'}
                    </small>
                  </div>

                  <div className="profile-room-decoration">⌂</div>
                </div>

                <div className="profile-info-grid">
                  <div>
                    <span>Nama hunian</span>
                    <strong>{tenancy.property.name}</strong>
                  </div>

                  <div>
                    <span>Nomor unit</span>
                    <strong>{unitNumber}</strong>
                  </div>

                  <div>
                    <span>Tipe kamar</span>
                    <strong>{tenancy.unit.description || '-'}</strong>
                  </div>

                  <div>
                    <span>Harga sewa bulanan</span>
                    <strong>{formatCurrency(tenancy.monthly_rent)}</strong>
                  </div>

                  <div>
                    <span>Tanggal mulai sewa</span>
                    <strong>{formatDate(tenancy.start_date)}</strong>
                  </div>

                  <div>
                    <span>Akhir masa sewa</span>
                    <strong>
                      {endDate ? formatDate(endDate) : 'Belum ditentukan'}
                    </strong>
                  </div>

                  <div>
                    <span>Durasi sewa</span>
                    <strong>
                      {getDuration(tenancy.start_date, endDate) ||
                        'Masih berjalan'}
                    </strong>
                  </div>

                  <div>
                    <span>Status hunian</span>
                    <strong className="profile-account-active">
                      Aktif
                    </strong>
                  </div>

                  <div>
                    <span>Alamat hunian</span>
                    <strong>{tenancy.property.address || '-'}</strong>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>

        <aside className="profile-sidebar">
          <section className="profile-side-card">
            <span className="profile-eyebrow">RINGKASAN SEWA</span>
            <h2>Masa sewa</h2>

            {isLoadingTenancy ? (
              <p>Memuat ringkasan sewa...</p>
            ) : tenancyError ? (
              <p>Ringkasan sewa belum dapat dimuat.</p>
            ) : !tenancy ? (
              <p>Belum ada informasi masa sewa aktif.</p>
            ) : (
              <>
                {endDate ? (
                  <div className="profile-rent-progress">
                    <div className="profile-rent-progress-top">
                      <strong>
                        {getDuration(tenancy.start_date, endDate)}
                      </strong>
                      <span>{rentProgress}%</span>
                    </div>

                    <div className="profile-rent-track">
                      <i style={{ width: `${rentProgress}%` }} />
                    </div>

                    <p>
                      Periode {formatDate(tenancy.start_date)} –{' '}
                      {formatDate(endDate)}
                    </p>
                  </div>
                ) : (
                  <div className="profile-rent-progress">
                    <div className="profile-rent-progress-top">
                      <strong>Masa sewa berjalan</strong>
                      <span>Aktif</span>
                    </div>

                    <p>
                      Dimulai sejak {formatDate(tenancy.start_date)}.
                      Tanggal akhir sewa belum ditentukan.
                    </p>
                  </div>
                )}

                <div className="profile-rent-date">
                  <span>Akhir masa sewa</span>
                  <strong>
                    {endDate ? formatDate(endDate) : 'Belum ditentukan'}
                  </strong>
                </div>
              </>
            )}
          </section>

          <section className="profile-side-card">
            <span className="profile-eyebrow">BANTUAN</span>
            <h2>Butuh bantuan?</h2>
            <p className="profile-help-description">
              Hubungi pengelola jika ada perubahan informasi atau kendala
              terkait hunianmu.
            </p>

            <div className="profile-contact">
              <span className="profile-contact-icon">☎</span>
              <div>
                <strong>Pengelola SiKontrakan</strong>
                <small>Hubungi melalui pengelola hunian</small>
              </div>
            </div>
          </section>

          <section className="profile-side-card profile-quick-links">
            <span className="profile-eyebrow">AKSES CEPAT</span>
            <button onClick={() => onNavigate?.('bills')}>
              <span>Tagihan Saya</span><span>→</span>
            </button>
            <button onClick={() => onNavigate?.('payments')}>
              <span>Pembayaran</span><span>→</span>
            </button>
            <button onClick={() => onNavigate?.('reports')}>
              <span>Laporan Kerusakan</span><span>→</span>
            </button>
          </section>
        </aside>
      </div>
    </section>
  )
}
