import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, BookOpen, CalendarDays, GraduationCap, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ErrorNotice, LoadingState } from '../components/Feedback'
import { errorMessage } from '../lib/error-message'
import { getAdminRegistrations } from '../lib/registrations'
import type { StudentRegistration } from '../types/database'

function readValue(record: StudentRegistration, ...keys: string[]) {
  const data = record.data
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ''
  for (const key of keys) {
    const value = data[key]
    if (typeof value === 'string' && value.trim()) return value
  }
  return ''
}

function dateLabel(date: string) {
  return new Date(date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}

export function DashboardPage() {
  const [registrations, setRegistrations] = useState<StudentRegistration[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    getAdminRegistrations()
      .then(setRegistrations)
      .catch((cause: unknown) => setError(errorMessage(cause, 'Unable to load registrations.')))
      .finally(() => setLoading(false))
  }, [])

  const todayCount = registrations.filter((item) => new Date(item.created_at).toDateString() === new Date().toDateString()).length
  const districts = useMemo(() => {
    const counts = new Map<string, number>()
    registrations.forEach((registration) => {
      const district = readValue(registration, 'district') || 'Not specified'
      counts.set(district, (counts.get(district) ?? 0) + 1)
    })
    return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 6)
  }, [registrations])
  const courses = useMemo(() => {
    const counts = new Map<string, number>()
    registrations.forEach((registration) => {
      const course = readValue(registration, 'interested_course', 'course', 'destination') || 'Not specified'
      counts.set(course, (counts.get(course) ?? 0) + 1)
    })
    return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 6)
  }, [registrations])

  if (loading) return <LoadingState label="Loading registration analytics…" />
  return (
    <div className="page-stack">
      <div className="page-heading-row">
        <div>
          <p className="eyebrow">G-TEC GLOBAL CAMPUS</p>
          <h1>Registration overview</h1>
          <p className="page-subtitle">A live view of student interest across your forms.</p>
        </div>
        <Link className="button button-primary" to="/admin/forms">Manage QR forms <ArrowRight size={16} /></Link>
      </div>
      {error && <ErrorNotice message={error} />}
      <section className="metric-grid" aria-label="Registration totals">
        <Metric icon={Users} label="Total registrations" value={registrations.length.toLocaleString()} note="All registration forms" />
        <Metric icon={CalendarDays} label="Received today" value={todayCount.toLocaleString()} note="Based on local date" />
        <Metric icon={BookOpen} label="Courses explored" value={courses.length.toLocaleString()} note="Distinct interests" />
        <Metric icon={GraduationCap} label="Districts reached" value={districts.length.toLocaleString()} note="Distinct districts" />
      </section>
      <section className="chart-grid">
        <ChartCard title="Registrations by district" subtitle="Where students are registering from" data={districts} />
        <ChartCard title="Course interests" subtitle="Most selected G-TEC course interests" data={courses} />
      </section>
      <section className="panel recent-panel">
        <div className="panel-heading">
          <div><h2>Recent registrations</h2><p>Latest student submissions across all forms</p></div>
          <Link className="text-link" to="/admin/students">View all <ArrowRight size={15} /></Link>
        </div>
        {registrations.length === 0 ? (
          <div className="empty-state"><div className="empty-icon"><Users size={20} /></div><h3>No registrations yet</h3><p>Once a student submits an active form, the registration will appear here.</p><Link className="button button-secondary mt-4" to="/admin/forms">Set up a form</Link></div>
        ) : (
          <div className="recent-list">
            {registrations.slice(0, 6).map((registration) => (
              <div className="recent-row" key={registration.id}>
                <div className="student-avatar">{readValue(registration, 'full_name').slice(0, 1).toUpperCase() || 'S'}</div>
                <div className="recent-student"><strong>{readValue(registration, 'full_name') || 'Student registration'}</strong><span>{readValue(registration, 'interested_course', 'course', 'destination') || registration.form_title}</span></div>
                <div className="recent-meta"><strong>{readValue(registration, 'district') || 'District not provided'}</strong><span><CalendarDays size={13} /> {dateLabel(registration.created_at)}</span></div>
                <span className="source-tag">{registration.registration_source}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function Metric({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof Users
  label: string
  value: string
  note: string
}) {
  return (
    <div className="metric-card">
      <div className="metric-top"><span>{label}</span><div className="metric-icon"><Icon size={17} /></div></div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  )
}

function ChartCard({
  title,
  subtitle,
  data,
}: {
  title: string
  subtitle: string
  data: { name: string; count: number }[]
}) {
  return (
    <div className="panel chart-panel">
      <div className="panel-heading"><div><h2>{title}</h2><p>{subtitle}</p></div></div>
      {data.length === 0 ? (
        <div className="chart-empty">Charts will appear here when registrations arrive.</div>
      ) : (
        <div className="chart-container">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 6, left: -20, bottom: 2 }}>
              <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} interval={0} angle={-18} textAnchor="end" height={52} />
              <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, color: '#1e293b' }} cursor={{ fill: 'rgba(15,23,42,.04)' }} />
              <Bar dataKey="count" fill="#0b91c5" radius={[5, 5, 0, 0]} maxBarSize={38} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
