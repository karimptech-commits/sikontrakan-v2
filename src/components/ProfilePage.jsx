import { useState } from 'react'

export default function ProfilePage({ onNavigate }) {
  const [isEditing, setIsEditing] = useState(false)
  const [phone, setPhone] = useState('0812 3456 7890')
  const [email, setEmail] = useState('bilal@email.com')
  const [draftPhone, setDraftPhone] = useState(phone)
  const [draftEmail, setDraftEmail] = useState(email)
  const [saved, setSaved] = useState(false)

  const handleSave = (event) => {
    event.preventDefault()
    setPhone(draftPhone)
    setEmail(draftEmail)
    setIsEditing(false)
    setSaved(true)
  }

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
            <div className="profile-avatar">BD</div>
            <div className="profile-identity-info">
              <span className="profile-eyebrow">PENGHUNI SIKONTRAKAN</span>
              <h2>Bilal Dzakwan</h2>
              <p>Penghuni sejak 05 Januari 2026</p>
            </div>
            <span className="profile-member-id">ID · 1002250037</span>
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
                  onClick={() => {
                    setDraftPhone(phone)
                    setDraftEmail(email)
                    setIsEditing(true)
                    setSaved(false)
                  }}
                >
                  Edit informasi
                </button>
              )}
            </div>

            {saved && (
              <div className="profile-saved-message">
                Informasi berhasil diperbarui pada sesi demo ini.
              </div>
            )}

            {isEditing ? (
              <form className="profile-edit-form" onSubmit={handleSave}>
                <div className="profile-field">
                  <label htmlFor="profile-phone">Nomor telepon</label>
                  <input
                    id="profile-phone"
                    value={draftPhone}
                    onChange={(event) => setDraftPhone(event.target.value)}
                    required
                  />
                </div>

                <div className="profile-field">
                  <label htmlFor="profile-email">Email</label>
                  <input
                    id="profile-email"
                    type="email"
                    value={draftEmail}
                    onChange={(event) => setDraftEmail(event.target.value)}
                    required
                  />
                </div>

                <div className="profile-edit-actions">
                  <button
                    type="button"
                    className="profile-cancel-button"
                    onClick={() => setIsEditing(false)}
                  >
                    Batal
                  </button>
                  <button type="submit" className="profile-save-button">
                    Simpan perubahan
                  </button>
                </div>
              </form>
            ) : (
              <div className="profile-info-grid">
                <div>
                  <span>Nama lengkap</span>
                  <strong>Bilal Dzakwan</strong>
                </div>
                <div>
                  <span>Nomor penghuni</span>
                  <strong>1002250037</strong>
                </div>
                <div>
                  <span>Email</span>
                  <strong>{email}</strong>
                </div>
                <div>
                  <span>Nomor telepon</span>
                  <strong>{phone}</strong>
                </div>
                <div>
                  <span>Status akun</span>
                  <strong className="profile-account-active">Aktif</strong>
                </div>
                <div>
                  <span>Jenis akun</span>
                  <strong>Penghuni</strong>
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
              <span className="profile-room-badge">A-12</span>
            </div>

            <div className="profile-room-visual">
              <div>
                <span>KAMAR PENGHUNI</span>
                <strong>A-12</strong>
                <small>Standard Room</small>
              </div>
              <div className="profile-room-decoration">⌂</div>
            </div>

            <div className="profile-info-grid">
              <div>
                <span>Nomor kamar</span>
                <strong>A-12</strong>
              </div>
              <div>
                <span>Tipe kamar</span>
                <strong>Standard Room</strong>
              </div>
              <div>
                <span>Tanggal mulai sewa</span>
                <strong>05 Januari 2026</strong>
              </div>
              <div>
                <span>Durasi sewa</span>
                <strong>12 Bulan</strong>
              </div>
              <div>
                <span>Status hunian</span>
                <strong className="profile-account-active">Aktif</strong>
              </div>
              <div>
                <span>Jatuh tempo bulanan</span>
                <strong>Tanggal 05</strong>
              </div>
            </div>
          </section>
        </div>

        <aside className="profile-sidebar">
          <section className="profile-side-card">
            <span className="profile-eyebrow">RINGKASAN SEWA</span>
            <h2>Masa sewa</h2>

            <div className="profile-rent-progress">
              <div className="profile-rent-progress-top">
                <strong>11 dari 12 bulan</strong>
                <span>92%</span>
              </div>
              <div className="profile-rent-track">
                <i />
              </div>
              <p>Periode sewa Januari – Desember 2026</p>
            </div>

            <div className="profile-rent-date">
              <span>Akhir masa sewa</span>
              <strong>05 Januari 2027</strong>
            </div>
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
