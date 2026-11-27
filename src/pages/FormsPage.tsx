import { useEffect, useState } from 'react'
import { Check, Copy, Download, ExternalLink, Plus, QrCode, ToggleLeft, ToggleRight, Trash2, X } from 'lucide-react'
import QRCode from 'qrcode'
import { ErrorNotice, LoadingState } from '../components/Feedback'
import { errorMessage } from '../lib/error-message'
import { defaultFields, isFieldType, slugify } from '../lib/fields'
import { getAdminForms, saveForm, setFormActive } from '../lib/registrations'
import type { RegistrationField, RegistrationForm } from '../types/database'

type FormDraft = {
  id?: string
  title: string
  slug: string
  description: string
  event_identifier: string
  centre_identifier: string
  is_active: boolean
  fields: RegistrationField[]
}

const emptyDraft = (): FormDraft => ({
  title: '',
  slug: '',
  description: '',
  event_identifier: 'student-enquiry',
  centre_identifier: '',
  is_active: true,
  fields: defaultFields.map((field) => ({ ...field })),
})

export function FormsPage() {
  const [forms, setForms] = useState<RegistrationForm[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<FormDraft | null>(null)
  const [saving, setSaving] = useState(false)
  const [qrForm, setQrForm] = useState<RegistrationForm | null>(null)
  const [qrData, setQrData] = useState('')
  const [copied, setCopied] = useState(false)

  async function refresh() {
    try {
      setForms(await getAdminForms())
      setError('')
    } catch (cause) {
      setError(errorMessage(cause, 'Unable to load registration forms.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    getAdminForms()
      .then((result) => {
        if (active) {
          setForms(result)
          setError('')
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(errorMessage(cause, 'Unable to load registration forms.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!qrForm) return
    const registrationUrl = `${window.location.origin}/register/${encodeURIComponent(qrForm.slug)}?source=qr`
    QRCode.toDataURL(registrationUrl, { width: 280, margin: 1, color: { dark: '#0B1F3A', light: '#FFFFFF' } })
      .then(setQrData)
      .catch((cause: unknown) => setError(errorMessage(cause, 'Unable to generate QR code.')))
  }, [qrForm])

  const qrUrl = qrForm
    ? `${window.location.origin}/register/${encodeURIComponent(qrForm.slug)}?source=qr`
    : ''

  function openEditor(form?: RegistrationForm) {
    setError('')
    setDraft(form ? {
      id: form.id,
      title: form.title,
      slug: form.slug,
      description: form.description ?? '',
      event_identifier: form.event_identifier,
      centre_identifier: form.centre_identifier ?? '',
      is_active: form.is_active,
      fields: form.fields.map((field) => ({
        key: field.key,
        label: field.label,
        type: field.type,
        section: field.section,
        required: field.required,
        placeholder: field.placeholder,
        options: field.options,
        position: field.position,
      })),
    } : emptyDraft())
  }

  function updateField(index: number, patch: Partial<RegistrationField>) {
    setDraft((current) => current ? {
      ...current,
      fields: current.fields.map((field, position) => position === index ? { ...field, ...patch } : field),
    } : current)
  }

  function addField() {
    setDraft((current) => current ? {
      ...current,
      fields: [...current.fields, {
        key: `custom_field_${current.fields.length + 1}`,
        label: 'New field',
        type: 'text',
        section: 'Additional information',
        required: false,
        placeholder: null,
        options: null,
        position: current.fields.length,
      }],
    } : current)
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    if (!draft.title.trim() || !draft.slug.trim() || !draft.event_identifier.trim() || draft.fields.length === 0) {
      setError('Add a form title, public URL slug, event identifier, and at least one field.')
      return
    }
    const keys = draft.fields.map((field) => field.key)
    if (keys.some((key) => !/^[a-z][a-z0-9_]*$/.test(key)) || new Set(keys).size !== keys.length) {
      setError('Field keys must be unique and use lowercase letters, numbers, and underscores.')
      return
    }
    if (draft.fields.some((field) => !field.label.trim() || !field.section.trim())) {
      setError('Every field needs a label and a section name.')
      return
    }
    if (draft.fields.some((field) =>
      field.condition_key &&
      (!keys.includes(field.condition_key) || field.condition_key === field.key || !field.condition_value),
    )) {
      setError('Conditional fields need a different existing field and a matching value.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await saveForm({
        ...draft,
        title: draft.title.trim(),
        slug: slugify(draft.slug),
        event_identifier: slugify(draft.event_identifier),
        centre_identifier: slugify(draft.centre_identifier),
        fields: draft.fields.map((field, position) => ({ ...field, position })),
      })
      setDraft(null)
      await refresh()
    } catch (cause) {
      setError(errorMessage(cause, 'Unable to save this registration form.'))
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(form: RegistrationForm) {
    try {
      setError('')
      await setFormActive(form.id, !form.is_active)
      setForms((current) => current.map((item) => item.id === form.id ? { ...item, is_active: !item.is_active } : item))
    } catch (cause) {
      setError(errorMessage(cause, 'Unable to update form status.'))
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/register/${encodeURIComponent(qrForm?.slug ?? '')}?source=link`)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Clipboard access is unavailable. Copy the registration URL manually.')
    }
  }

  if (loading) return <LoadingState label="Loading QR registration forms…" />
  return (
    <div className="page-stack">
      <div className="page-heading-row">
        <div><p className="eyebrow">QR CODE MANAGEMENT</p><h1>Registration forms</h1><p className="page-subtitle">Create public registration links for events and G-TEC centres.</p></div>
        <button className="button button-primary" onClick={() => openEditor()}><Plus size={17} /> Create a form</button>
      </div>
      {error && <ErrorNotice message={error} />}
      {forms.length === 0 ? (
        <section className="panel empty-state"><div className="empty-icon"><QrCode size={21} /></div><h3>No registration forms</h3><p>Create your first form to get a shareable registration URL and QR code.</p><button className="button button-primary mt-4" onClick={() => openEditor()}><Plus size={16} /> Create form</button></section>
      ) : (
        <section className="forms-grid">
          {forms.map((form) => (
            <article className="form-card" key={form.id}>
              <div className="form-card-top"><div className="form-icon"><QrCode size={20} /></div><span className={`status-badge ${form.is_active ? 'status-active' : 'status-paused'}`}><i />{form.is_active ? 'Active' : 'Paused'}</span></div>
              <h2>{form.title}</h2>
              <p className="form-description">{form.description || 'Student registration form'}</p>
              <div className="form-slug"><span>PUBLIC URL</span><code>/register/{form.slug}</code></div>
              <div className="form-card-stats"><div><strong>{form.count}</strong><span>Registrations</span></div><div><strong>{form.fields.length}</strong><span>Form fields</span></div><div><strong>{form.centre_identifier || 'All centres'}</strong><span>Centre</span></div></div>
              <div className="form-card-actions">
                <button className="button button-secondary" onClick={() => setQrForm(form)}><QrCode size={15} /> QR code</button>
                <button className="button button-secondary" onClick={() => openEditor(form)}>Edit form</button>
                <button className="icon-button" title={form.is_active ? 'Deactivate form' : 'Activate form'} onClick={() => void toggleActive(form)}>{form.is_active ? <ToggleRight size={20} className="text-emerald-400" /> : <ToggleLeft size={20} />}</button>
              </div>
              <a className="form-open-link" href={`${window.location.origin}/register/${encodeURIComponent(form.slug)}`} target="_blank" rel="noreferrer">Open public form <ExternalLink size={13} /></a>
            </article>
          ))}
        </section>
      )}
      {draft && <FormEditor draft={draft} setDraft={setDraft} updateField={updateField} addField={addField} onSave={handleSave} onClose={() => setDraft(null)} saving={saving} error={error} />}
      {qrForm && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setQrForm(null) }}><section className="modal-card qr-modal" role="dialog" aria-modal="true" aria-labelledby="qr-title">
        <div className="modal-heading"><div><p className="eyebrow">PUBLIC REGISTRATION</p><h2 id="qr-title">{qrForm.title}</h2></div><button className="icon-button" aria-label="Close dialog" onClick={() => { setQrForm(null); setQrData('') }}><X size={18} /></button></div>
        {qrData ? <img className="qr-image" src={qrData} alt={`QR code for ${qrForm.title}`} /> : <div className="qr-placeholder">Preparing QR code…</div>}
        <p className="qr-instructions">Scan to open the public form. QR scans are recorded as the registration source.</p>
        <div className="qr-url">{qrUrl}</div>
        <div className="modal-actions">
          <button className="button button-secondary" onClick={() => void copyLink()}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Copied' : 'Copy link'}</button>
          <a className={`button button-primary ${!qrData ? 'disabled-link' : ''}`} href={qrData || undefined} download={`${qrForm.slug}-qr.png`}><Download size={15} /> Download PNG</a>
        </div>
      </section></div>}
    </div>
  )
}

function FormEditor({
  draft,
  setDraft,
  updateField,
  addField,
  onSave,
  onClose,
  saving,
  error,
}: {
  draft: FormDraft
  setDraft: React.Dispatch<React.SetStateAction<FormDraft | null>>
  updateField: (index: number, patch: Partial<RegistrationField>) => void
  addField: () => void
  onSave: (event: React.FormEvent<HTMLFormElement>) => void
  onClose: () => void
  saving: boolean
  error: string
}) {
  return (
    <div className="modal-backdrop editor-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="modal-card editor-modal" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <form onSubmit={onSave}>
          <div className="modal-heading"><div><p className="eyebrow">{draft.id ? 'FORM CONFIGURATION' : 'NEW REGISTRATION FORM'}</p><h2 id="editor-title">{draft.id ? 'Edit form' : 'Create a form'}</h2></div><button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div>
          {error && <ErrorNotice message={error} />}
          <div className="editor-metadata">
            <label className="form-label">Form title<input className="input-control" value={draft.title} onChange={(event) => setDraft((current) => current && { ...current, title: event.target.value, slug: current.id ? current.slug : slugify(event.target.value) })} placeholder="e.g. G-CON 2026 Registration" /></label>
            <label className="form-label">Public URL slug<input className="input-control" value={draft.slug} onChange={(event) => setDraft((current) => current && { ...current, slug: slugify(event.target.value) })} placeholder="student-registration" /></label>
            <label className="form-label">Event identifier<input className="input-control" value={draft.event_identifier} onChange={(event) => setDraft((current) => current && { ...current, event_identifier: event.target.value })} placeholder="college-event-2026" /></label>
            <label className="form-label">G-TEC centre identifier <span className="optional-text">optional</span><input className="input-control" value={draft.centre_identifier} onChange={(event) => setDraft((current) => current && { ...current, centre_identifier: event.target.value })} placeholder="kochi-centre" /></label>
            <label className="form-label editor-full">Description<textarea className="input-control textarea-control" rows={2} value={draft.description} onChange={(event) => setDraft((current) => current && { ...current, description: event.target.value })} placeholder="A short message shown above the student form" /></label>
            <label className="editor-toggle"><input type="checkbox" checked={draft.is_active} onChange={(event) => setDraft((current) => current && { ...current, is_active: event.target.checked })} /> Form is active and accepting submissions</label>
          </div>
          <div className="field-builder-heading"><div><h3>Registration fields</h3><p>Organize fields into sections to create the step-by-step form.</p></div><button type="button" className="button button-secondary" onClick={addField}><Plus size={15} /> Add field</button></div>
          <div className="field-builder">
            {draft.fields.map((field, index) => (
              <div className="builder-field" key={`${field.key}-${index}`}>
                <div className="builder-field-main">
                  <label className="form-label">Field label<input className="input-control" value={field.label} onChange={(event) => updateField(index, { label: event.target.value })} /></label>
                  <label className="form-label">Field key<input className="input-control code-input" value={field.key} onChange={(event) => updateField(index, { key: event.target.value })} /></label>
                  <label className="form-label">Type<select className="input-control" value={field.type} onChange={(event) => { const type = event.target.value; if (isFieldType(type)) updateField(index, { type }) }}><option value="text">Text</option><option value="email">Email</option><option value="tel">Mobile</option><option value="date">Date</option><option value="number">Number</option><option value="select">Dropdown</option><option value="textarea">Long text</option><option value="checkbox">Consent checkbox</option></select></label>
                  <label className="form-label">Section<input className="input-control" value={field.section} onChange={(event) => updateField(index, { section: event.target.value })} placeholder="Personal details" /></label>
                  <label className="form-label builder-condition">Show when<select className="input-control" value={field.condition_key ?? ''} onChange={(event) => updateField(index, { condition_key: event.target.value || null, condition_value: event.target.value ? field.condition_value ?? '' : null })}><option value="">Always visible</option>{draft.fields.filter((candidate) => candidate.key !== field.key).map((candidate) => <option value={candidate.key} key={candidate.key}>{candidate.label}</option>)}</select></label>
                  {field.condition_key && <label className="form-label builder-condition-value">Equals<input className="input-control" value={field.condition_value ?? ''} onChange={(event) => updateField(index, { condition_value: event.target.value })} placeholder="Value to match" /></label>}
                  {field.type === 'select' && <label className="form-label builder-options">Options (one per line)<textarea className="input-control textarea-control" rows={2} value={(field.options ?? []).join('\n')} onChange={(event) => updateField(index, { options: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean) })} /></label>}
                  <label className="builder-required"><input type="checkbox" checked={field.required} onChange={(event) => updateField(index, { required: event.target.checked })} /> Required</label>
                  <button type="button" className="icon-button remove-field" aria-label={`Remove ${field.label}`} onClick={() => setDraft((current) => current && ({ ...current, fields: current.fields.filter((_, position) => position !== index) }))}><Trash2 size={16} /></button>
                </div>
              </div>
            ))}
          </div>
          <div className="modal-actions editor-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save registration form'}</button></div>
        </form>
      </section>
    </div>
  )
}
