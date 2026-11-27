import { useEffect, useMemo, useState } from 'react'
import { Download, Eye, Filter, Search, Trash2, X } from 'lucide-react'
import { ErrorNotice, LoadingState } from '../components/Feedback'
import { errorMessage } from '../lib/error-message'
import { getAdminForms, getAdminRegistrations, updateRegistration, deleteRegistration } from '../lib/registrations'
import { makeRegistrationSchema } from '../lib/fields'
import type { Json, RegistrationField, RegistrationForm, StudentRegistration } from '../types/database'

type EditableJson = Record<string, string | boolean>

function readValues(data: Json): EditableJson {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {}
  return Object.fromEntries(
    Object.entries(data).filter((entry): entry is [string, string | boolean] => typeof entry[1] === 'string' || typeof entry[1] === 'boolean'),
  )
}

function getValue(registration: StudentRegistration, ...keys: string[]) {
  const values = readValues(registration.data)
  for (const key of keys) {
    const value = values[key]
    if (typeof value === 'string' && value.trim()) return value
  }
  return ''
}

function getExportValue(value: string | boolean | undefined) {
  if (typeof value === 'string') return value.trim() || undefined
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return undefined
}

function getWorksheetName(title: string, usedNames: Set<string>) {
  const baseName = Array.from(title, (character) => '\\/:?*[]'.includes(character) ? ' ' : character)
    .join('')
    .replace(/^'+|'+$/g, '')
    .trim()
    .slice(0, 31) || 'Registrations'
  let name = baseName
  let suffix = 2
  while (usedNames.has(name.toLowerCase())) {
    const suffixText = ` (${suffix})`
    name = `${baseName.slice(0, 31 - suffixText.length)}${suffixText}`
    suffix += 1
  }
  usedNames.add(name.toLowerCase())
  return name
}

function prettyDate(date: string) {
  return new Date(date).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function StudentsPage() {
  const [registrations, setRegistrations] = useState<StudentRegistration[]>([])
  const [forms, setForms] = useState<RegistrationForm[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [district, setDistrict] = useState('')
  const [college, setCollege] = useState('')
  const [course, setCourse] = useState('')
  const [centre, setCentre] = useState('')
  const [date, setDate] = useState('')
  const [exportFormId, setExportFormId] = useState('')
  const [selected, setSelected] = useState<StudentRegistration | null>(null)
  const [editing, setEditing] = useState(false)
  const [editValues, setEditValues] = useState<EditableJson>({})
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)

  async function refresh() {
    try {
      const [nextRegistrations, nextForms] = await Promise.all([getAdminRegistrations(), getAdminForms()])
      setRegistrations(nextRegistrations)
      setForms(nextForms)
      setError('')
    } catch (cause) {
      setError(errorMessage(cause, 'Unable to load student records.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([getAdminRegistrations(), getAdminForms()])
      .then(([nextRegistrations, nextForms]) => {
        if (active) {
          setRegistrations(nextRegistrations)
          setForms(nextForms)
          setError('')
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(errorMessage(cause, 'Unable to load student records.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const formById = useMemo(() => new Map(forms.map((form) => [form.id, form])), [forms])
  const choices = useMemo(() => ({
    district: unique(registrations.map((item) => getValue(item, 'district'))),
    college: unique(registrations.map((item) => getValue(item, 'college'))),
    course: unique(registrations.map((item) => getValue(item, 'interested_course', 'course', 'destination'))),
    centre: unique(registrations.map((item) => item.centre_identifier || getValue(item, 'preferred_centre'))),
  }), [registrations])
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return registrations.filter((item) => {
      const matchesQuery = !query || [
        getValue(item, 'full_name'),
        getValue(item, 'mobile_number', 'whatsapp_number'),
        getValue(item, 'email_address'),
      ].some((value) => value.toLowerCase().includes(query))
      return matchesQuery &&
        (!district || getValue(item, 'district') === district) &&
        (!college || getValue(item, 'college') === college) &&
        (!course || getValue(item, 'interested_course', 'course', 'destination') === course) &&
        (!centre || (item.centre_identifier || getValue(item, 'preferred_centre')) === centre) &&
        (!date || item.created_at.slice(0, 10) === date)
    })
  }, [registrations, search, district, college, course, centre, date])
  const exportFiltered = useMemo(
    () => exportFormId ? filtered.filter((record) => record.form_id === exportFormId) : filtered,
    [filtered, exportFormId],
  )

  async function exportRows() {
    setExporting(true)
    setError('')
    try {
      const { default: ExcelJS } = await import('exceljs')
      const workbook = new ExcelJS.Workbook()
      const recordsByForm = new Map<string, StudentRegistration[]>()
      exportFiltered.forEach((record) => {
        const records = recordsByForm.get(record.form_id) ?? []
        records.push(record)
        recordsByForm.set(record.form_id, records)
      })

      const usedSheetNames = new Set<string>()
      for (const [formId, records] of recordsByForm) {
        const form = formById.get(formId)
        if (!form) throw new Error(`The registration form for "${records[0].form_title}" is unavailable.`)

        const isGconForm = form.event_identifier === 'gcon-2026'
        const generatedFields = isGconForm ? new Set(['destination_code']) : new Set<string>()
        const fields = [...form.fields]
          .filter((field) => !generatedFields.has(field.key))
          .sort((left, right) => left.position - right.position)
        if (!fields.length) throw new Error(`No student-entry fields are configured for "${form.title}".`)

        const sheet = workbook.addWorksheet(getWorksheetName(form.title, usedSheetNames))
        sheet.columns = fields.map((field) => {
          const header = isGconForm && field.key === 'selected_prize' ? 'Coupon / booth perk' : field.label || field.key
          return { header, key: field.key, width: Math.min(Math.max(header.length + 2, 14), 32) }
        })
        records.forEach((record) => {
          const values = readValues(record.data)
          sheet.addRow(Object.fromEntries(fields.map((field) => [field.key, getExportValue(values[field.key])])))
        })
        sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
        sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B1F3A' } }
        sheet.views = [{ state: 'frozen', ySplit: 1 }]
      }

      const buffer = await workbook.xlsx.writeBuffer()
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      const selectedFormSlug = exportFormId ? formById.get(exportFormId)?.slug : ''
      anchor.download = `gtec-registrations${selectedFormSlug ? `-${selectedFormSlug}` : ''}-${new Date().toISOString().slice(0, 10)}.xlsx`
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (cause) {
      setError(errorMessage(cause, 'Unable to export these registrations.'))
    } finally {
      setExporting(false)
    }
  }

  function openRecord(record: StudentRegistration, edit = false) {
    setSelected(record)
    setEditing(edit)
    setEditValues(readValues(record.data))
  }

  async function saveRecord() {
    if (!selected) return
    const form = formById.get(selected.form_id)
    if (!form) {
      setError('The registration form for this record could not be found.')
      return
    }
    const parsed = makeRegistrationSchema(form.fields).safeParse(editValues)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the required fields and try again.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await updateRegistration(selected.id, parsed.data as Json)
      setEditing(false)
      setSelected(null)
      await refresh()
    } catch (cause) {
      setError(errorMessage(cause, 'Unable to update this registration.'))
    } finally {
      setSaving(false)
    }
  }

  async function removeRecord(record: StudentRegistration) {
    const name = getValue(record, 'full_name') || 'this registration'
    if (!window.confirm(`Permanently delete ${name}? This action cannot be undone.`)) return
    try {
      setError('')
      await deleteRegistration(record.id)
      setRegistrations((current) => current.filter((item) => item.id !== record.id))
      if (selected?.id === record.id) setSelected(null)
    } catch (cause) {
      setError(errorMessage(cause, 'Unable to delete this registration.'))
    }
  }

  if (loading) return <LoadingState label="Loading student registrations…" />
  return (
    <div className="page-stack">
      <div className="page-heading-row">
        <div><p className="eyebrow">STUDENT MANAGEMENT</p><h1>Registrations</h1><p className="page-subtitle">Search, filter, review, and export your student records.</p></div>
        <div className="export-controls">
          <label className="select-filter export-form-select">
            <span>Export form</span>
            <select value={exportFormId} onChange={(event) => setExportFormId(event.target.value)}>
              <option value="">All forms</option>
              {forms.map((form) => <option key={form.id} value={form.id}>{form.title}</option>)}
            </select>
          </label>
          <button className="button button-secondary" onClick={() => void exportRows()} disabled={!exportFiltered.length || exporting}><Download size={16} /> {exporting ? 'Preparing Excel…' : 'Export Excel'}</button>
        </div>
      </div>
      {error && <ErrorNotice message={error} />}
      <section className="panel filters-panel">
        <div className="filter-toolbar">
          <label className="search-control"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, phone, or email" /></label>
          <div className="filter-caption"><Filter size={15} /> FILTERS</div>
          <FilterSelect label="District" value={district} onChange={setDistrict} options={choices.district} />
          <FilterSelect label="College" value={college} onChange={setCollege} options={choices.college} />
          <FilterSelect label="Course" value={course} onChange={setCourse} options={choices.course} />
          <FilterSelect label="Centre" value={centre} onChange={setCentre} options={choices.centre} />
          <label className="date-filter"><span>Date</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
        </div>
        <div className="table-caption"><span>{filtered.length} {filtered.length === 1 ? 'registration' : 'registrations'}</span><span>{filtered.length !== registrations.length ? `Filtered from ${registrations.length} total` : 'All registration forms'}</span></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>STUDENT</th><th>CONTACT</th><th>COLLEGE / DISTRICT</th><th>COURSE</th><th>FORM / SOURCE</th><th>RECEIVED</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {filtered.map((record) => (
                <tr key={record.id}>
                  <td><div className="table-student"><div className="student-avatar">{getValue(record, 'full_name').slice(0, 1).toUpperCase() || 'S'}</div><div><strong>{getValue(record, 'full_name') || 'Student registration'}</strong><small>{getValue(record, 'email_address') || 'Email not provided'}</small></div></div></td>
                  <td>{getValue(record, 'mobile_number', 'whatsapp_number') || '—'}</td>
                  <td><strong className="table-primary">{getValue(record, 'college') || '—'}</strong><small className="table-secondary">{getValue(record, 'district') || '—'}</small></td>
                  <td>{getValue(record, 'interested_course', 'course', 'destination') || '—'}</td>
                  <td><strong className="table-primary">{record.form_title}</strong><small className="table-secondary">{record.registration_source}</small></td>
                  <td>{prettyDate(record.created_at)}</td>
                  <td><div className="table-actions"><button title="View / edit registration" aria-label="View registration" onClick={() => openRecord(record)}><Eye size={16} /></button><button title="Delete registration" aria-label="Delete registration" className="danger-action" onClick={() => void removeRecord(record)}><Trash2 size={16} /></button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <div className="table-empty"><div className="empty-icon"><Search size={18} /></div><h3>{registrations.length ? 'No matching registrations' : 'No student records yet'}</h3><p>{registrations.length ? 'Try adjusting your search or filters.' : 'Submissions to active QR forms will appear here.'}</p></div>}
        </div>
      </section>
      {selected && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}>
          <section className="modal-card detail-modal" role="dialog" aria-modal="true" aria-labelledby="student-modal-title">
            <div className="modal-heading"><div><p className="eyebrow">{editing ? 'EDIT STUDENT RECORD' : 'REGISTRATION DETAILS'}</p><h2 id="student-modal-title">{getValue(selected, 'full_name') || 'Student registration'}</h2></div><button className="icon-button" aria-label="Close dialog" onClick={() => setSelected(null)}><X size={18} /></button></div>
            <div className="record-meta"><span>{selected.form_title}</span><span>{prettyDate(selected.created_at)}</span><span>Source: {selected.registration_source}</span></div>
            <div className="detail-grid">
              {(formById.get(selected.form_id)?.fields ?? Object.entries(readValues(selected.data)).map(([key]) => ({ key, label: key, type: 'text' as const, required: false, section: 'Student information', placeholder: null, options: null, position: 0 }))).map((field) => (
                <div className="detail-item" key={field.key}>
                  {editing ? <EditableField field={field} value={editValues[field.key] ?? (field.type === 'checkbox' ? false : '')} onChange={(value) => setEditValues((current) => ({ ...current, [field.key]: value }))} /> : <><small>{field.label}</small><strong>{typeof readValues(selected.data)[field.key] === 'boolean' ? (readValues(selected.data)[field.key] ? 'Yes' : 'No') : String(readValues(selected.data)[field.key] ?? '—') || '—'}</strong></>}
                </div>
              ))}
            </div>
            <div className="modal-actions">
              {editing ? <><button className="button button-secondary" onClick={() => { setEditing(false); setEditValues(readValues(selected.data)) }}>Cancel</button><button className="button button-primary" disabled={saving} onClick={() => void saveRecord()}>{saving ? 'Saving…' : 'Save changes'}</button></> : <><button className="button button-secondary danger-outline" onClick={() => void removeRecord(selected)}><Trash2 size={15} /> Delete</button><button className="button button-primary" onClick={() => setEditing(true)}>Edit record</button></>}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function unique(items: string[]) {
  return [...new Set(items.filter(Boolean))].sort((a, b) => a.localeCompare(b))
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return <label className="select-filter"><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}><option value="">All</option>{options.map((option) => <option key={option}>{option}</option>)}</select></label>
}

function EditableField({ field, value, onChange }: { field: RegistrationField; value: string | boolean; onChange: (value: string | boolean) => void }) {
  return (
    <label className="form-label edit-label">
      {field.label}{field.required && <span className="required-mark"> *</span>}
      {field.type === 'checkbox' ? <span className="edit-checkbox"><input type="checkbox" checked={value === true} onChange={(event) => onChange(event.target.checked)} /></span> :
        field.type === 'select' ? <select className="input-control" value={String(value)} onChange={(event) => onChange(event.target.value)}><option value="">Select</option>{(field.options ?? []).map((option) => <option key={option}>{option}</option>)}</select> :
          field.type === 'textarea' ? <textarea className="input-control textarea-control" value={String(value)} onChange={(event) => onChange(event.target.value)} /> :
            <input className="input-control" type={field.type} value={String(value)} onChange={(event) => onChange(event.target.value)} />}
    </label>
  )
}
