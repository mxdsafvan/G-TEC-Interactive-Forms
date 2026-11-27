import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BarChart3, GraduationCap, LogOut, Menu, QrCode, X } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { Brand } from './Brand'
import { errorMessage } from '../lib/error-message'

const navigation = [
  { to: '/admin', label: 'Overview', icon: BarChart3, end: true },
  { to: '/admin/students', label: 'Students', icon: GraduationCap, end: false },
  { to: '/admin/forms', label: 'Registration forms', icon: QrCode, end: false },
]

const titles: Record<string, string> = {
  '/admin': 'Dashboard overview',
  '/admin/students': 'Student registrations',
  '/admin/forms': 'Registration forms',
}

export function AdminLayout() {
  const { user, signOut } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const location = useLocation()

  async function handleSignOut() {
    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch (cause) {
      setSidebarCollapsed(false)
      setError(errorMessage(cause, 'Unable to sign out.'))
    }
  }

  return (
    <div className={`admin-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {menuOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <aside className={`admin-sidebar ${menuOpen ? 'is-open' : ''}`} aria-hidden={sidebarCollapsed || undefined} inert={sidebarCollapsed}>
        <div className="sidebar-brand">
          <Brand />
          <button className="icon-button sidebar-close" aria-label="Close navigation" onClick={() => setMenuOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="side-nav" aria-label="Admin navigation">
          {navigation.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMenuOpen(false)}
              title={label}
              aria-label={label}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <Icon size={18} strokeWidth={1.9} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="avatar" title={user?.email ?? 'Administrator'}>{(user?.email?.[0] ?? 'A').toUpperCase()}</div>
            <div className="min-w-0">
              <div className="user-name">Administrator</div>
              <div className="user-email">{user?.email}</div>
            </div>
          </div>
          {error && <p className="sidebar-error">{error}</p>}
          <button className="signout-button" title="Sign out" aria-label="Sign out" onClick={() => void handleSignOut()}>
            <LogOut size={16} /><span>Sign out</span>
          </button>
        </div>
      </aside>
      <main className="admin-main">
        <header className="admin-topbar">
          <button
            className="icon-button sidebar-toggle"
            title={sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
            aria-label={sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
            aria-expanded={!sidebarCollapsed}
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          >
            <Menu size={20} />
          </button>
          <button className="icon-button menu-button" aria-label="Open navigation" onClick={() => { setSidebarCollapsed(false); setMenuOpen(true) }}>
            <Menu size={20} />
          </button>
          <div className="topbar-title">{titles[location.pathname] ?? 'G-TEC workspace'}</div>
        </header>
        <div className="admin-content"><Outlet /></div>
      </main>
    </div>
  )
}
