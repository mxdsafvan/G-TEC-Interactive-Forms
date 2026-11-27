import { useEffect, useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, LoaderCircle, RotateCcw, Send } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { ErrorNotice, LoadingState } from '../components/Feedback'
import { makeRegistrationSchema, type RegistrationValues } from '../lib/fields'
import { errorMessage } from '../lib/error-message'
import { getPublicForm, getSubmissionToken, submitRegistration } from '../lib/registrations'
import { isSupabaseConfigured } from '../lib/supabase'
import type { FormFieldRow } from '../types/database'
import { GconBoardingPass } from './GconBoardingPass'

function FieldControl({
  field,
  register,
  error,
}: {
  field: FormFieldRow
  register: ReturnType<typeof useForm<RegistrationValues>>['register']
  error?: string
}) {
  const common = {
    id: field.key,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? `${field.key}-error` : undefined,
    ...register(field.key),
  }

  if (field.type === 'checkbox') {
    return (
      <div className="consent-row">
        <input id={field.key} type="checkbox" aria-invalid={Boolean(error)} {...register(field.key)} />
        <label htmlFor={field.key}>{field.label}{field.required && <span className="required-mark"> *</span>}</label>
      </div>
    )
  }
  if (field.type === 'select') {
    return (
      <select className="input-control" defaultValue="" {...common}>
        <option value="" disabled>{field.placeholder || 'Choose an option'}</option>
        {(field.options ?? []).map((option) => <option value={option} key={option}>{option}</option>)}
      </select>
    )
  }
  if (field.type === 'textarea') {
    return <textarea className="input-control textarea-control" placeholder={field.placeholder ?? ''} rows={3} {...common} />
  }
  return (
    <input
      className="input-control"
      type={field.type}
      inputMode={field.type === 'tel' ? 'numeric' : undefined}
      placeholder={field.placeholder ?? ''}
      maxLength={field.type === 'tel' ? 10 : undefined}
      {...common}
    />
  )
}

export function PublicRegistrationPage() {
  const { slug = '' } = useParams()
  const [searchParams] = useSearchParams()
  const [form, setForm] = useState<Awaited<ReturnType<typeof getPublicForm>>>(null)
  const [loadedSlug, setLoadedSlug] = useState('')
  const [loadError, setLoadError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [sectionIndex, setSectionIndex] = useState(0)
  const [registrationId, setRegistrationId] = useState<string | null>(null)
  const [submittedAt, setSubmittedAt] = useState('')
  const [referenceYear, setReferenceYear] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    getPublicForm(slug)
      .then((result) => {
        if (active) {
          setForm(result)
          setLoadError('')
          setLoadedSlug(slug)
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setLoadError(errorMessage(cause, 'Unable to load this registration form.'))
          setLoadedSlug(slug)
        }
      })
    return () => { active = false }
  }, [slug])

  const fields = useMemo(() => form?.fields ?? [], [form])
  const sections = useMemo(
    () => [...new Set(fields.map((field) => field.section))],
    [fields],
  )
  const schema = useMemo(() => makeRegistrationSchema(fields), [fields])
  const {
    register,
    handleSubmit,
    trigger,
    reset,
    control,
    formState: { errors },
  } = useForm<RegistrationValues>({
    resolver: zodResolver(schema),
    defaultValues: Object.fromEntries(fields.map((field) => [field.key, field.type === 'checkbox' ? false : ''])),
    mode: 'onTouched',
  })
  useEffect(() => {
    reset(Object.fromEntries(fields.map((field) => [field.key, field.type === 'checkbox' ? false : ''])))
  }, [fields, reset])
  const watchedValues = useWatch({ control }) ?? {}

  const visibleFields = fields.filter((field) =>
    !field.condition_key ||
    String(watchedValues[field.condition_key] ?? '') === (field.condition_value ?? ''),
  )
  const currentFields = visibleFields.filter((field) => field.section === sections[sectionIndex])

  async function nextSection() {
    const valid = await trigger(currentFields.map((field) => field.key))
    if (valid) setSectionIndex((current) => Math.min(current + 1, sections.length - 1))
  }

  async function onSubmit(values: RegistrationValues) {
    if (!form || isSubmitting) return
    setIsSubmitting(true)
    setSubmitError('')
    try {
      const source = searchParams.get('source') || 'direct'
      const activeValues = Object.fromEntries(visibleFields.map((field) => [field.key, values[field.key] ?? '']))
      const id = await submitRegistration(slug, activeValues, source, getSubmissionToken(slug))
      const submitted = new Date()
      setSubmittedAt(submitted.toLocaleDateString('en-IN'))
      setReferenceYear(String(submitted.getFullYear()))
      setRegistrationId(id)
    } catch (cause) {
      setSubmitError(errorMessage(cause, 'Your registration could not be submitted. Please try again.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (loadedSlug !== slug) return <div className="public-viewport"><LoadingState label="Preparing your registration…" /></div>
  if (loadError || !form) {
    return (
      <div className="public-viewport">
        <div className="public-frame">
          <header className="public-header"><Brand /></header>
          <div className="public-body">
            <ErrorNotice message={loadError || 'This registration link is not available. Please contact G-TEC Global Campus.'} />
            {!isSupabaseConfigured && <p className="setup-hint">The registration service has not been connected to Supabase yet.</p>}
            <Link className="button button-secondary w-full mt-5" to="/login">Administrator sign in</Link>
          </div>
        </div>
      </div>
    )
  }

  if (form.slug === 'student-registration' || form.event_identifier === 'gcon-2026') {
    return <GconBoardingPass form={form} />
  }

  if (!fields.length) {
    return (
      <div className="public-viewport">
        <div className="public-frame">
          <header className="public-header"><Brand /></header>
          <div className="public-body">
            <ErrorNotice message="This registration form has not been configured yet. Please contact G-TEC Global Campus." />
          </div>
        </div>
      </div>
    )
  }

  if (registrationId) {
    const passId = `GTEC-${referenceYear}-${registrationId.slice(0, 8).toUpperCase()}`
    return (
      <div className="public-viewport">
        <div className="public-frame">
          <header className="public-header"><Brand /></header>
          <main className="public-body success-body">
            <div className="success-icon"><Check size={26} /></div>
            <span className="success-kicker">REGISTRATION CONFIRMED</span>
            <h1>You’re on your way.</h1>
            <p className="success-copy">Your details have been securely sent to G-TEC Global Campus. Keep this reference for your records.</p>
            <div className="boarding-pass">
              <div className="pass-topline">
                <Brand compact />
                <span className="pass-label">REGISTRATION PASS</span>
              </div>
              <div className="pass-route">
                <div><small>FORM</small><strong>G-TEC</strong><span>Global Campus</span></div>
                <div className="pass-route-line"><i /> <span>●</span></div>
                <div className="text-right"><small>STATUS</small><strong className="text-amber">RECEIVED</strong><span>Thank you</span></div>
              </div>
              <div className="pass-details">
                <div><small>REFERENCE</small><strong>{passId}</strong></div>
                <div><small>SUBMITTED</small><strong>{submittedAt}</strong></div>
                <div><small>EVENT</small><strong>{form.event_identifier}</strong></div>
                <div><small>CENTRE</small><strong>{form.centre_identifier || 'G-TEC GLOBAL'}</strong></div>
              </div>
              <div className="pass-barcode" aria-hidden="true" />
              <div className="pass-footer">G-TEC GLOBAL CAMPUS <span>•</span> A FUTURE OF GLOBAL SUCCESS</div>
            </div>
            <p className="success-copy">Our team may contact you using the details provided.</p>
          </main>
          <footer className="public-footer">G-TEC Global Campus <span>•</span> Student Registration</footer>
        </div>
      </div>
    )
  }

  const progress = sections.length ? ((sectionIndex + 1) / sections.length) * 100 : 0
  const fieldError = (key: string) => {
    const message = errors[key]?.message
    return typeof message === 'string' ? message : undefined
  }

  return (
    <div className="public-viewport">
      <div className="public-frame">
        <header className="public-header">
          <div className="public-brand-row"><Brand />
            <button type="button" className="icon-button reset-button" title="Reset form" onClick={() => { sessionStorage.removeItem(`gtec-submit:form:${slug}`); window.location.reload() }}>
              <RotateCcw size={15} />
            </button>
          </div>
          <div className="progress-wrap">
            <div className="progress-label"><span>Step {sectionIndex + 1}: {sections[sectionIndex]}</span><span className="progress-count">{sectionIndex + 1} / {sections.length}</span></div>
            <div className="progress-track"><div style={{ width: `${progress}%` }} /></div>
          </div>
        </header>
        <main className="public-body">
          {sectionIndex === 0 && (
            <section className="event-card">
              <span className="event-pill"><i /> {form.event_identifier} · G-TEC GLOBAL CAMPUS</span>
              <h1>Build your future<br /><strong>with G-TEC.</strong></h1>
              <p>{form.description || 'Share a few details and our team will help you find the right learning path.'}</p>
            </section>
          )}
          {submitError && <ErrorNotice message={submitError} />}
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <section className="registration-card">
              <div className="section-heading">
                <span className="section-number">0{sectionIndex + 1}</span>
                <div><h2>{sections[sectionIndex]}</h2><p>Fields marked <span className="required-mark">*</span> are required</p></div>
              </div>
              <div className="registration-fields">
                {currentFields.map((field) => (
                  <div className={`registration-field ${field.type === 'checkbox' ? 'checkbox-field' : ''}`} key={field.key}>
                    {field.type !== 'checkbox' && <label className="form-label" htmlFor={field.key}>{field.label}{field.required && <span className="required-mark"> *</span>}</label>}
                    <FieldControl field={field} register={register} error={fieldError(field.key)} />
                    {fieldError(field.key) && <span className="field-error">{fieldError(field.key)}</span>}
                  </div>
                ))}
              </div>
            </section>
            <div className="wizard-actions">
              {sectionIndex > 0 && (
                <button type="button" className="button button-secondary" onClick={() => setSectionIndex((current) => current - 1)}>
                  <ArrowLeft size={16} /> Previous
                </button>
              )}
              {sectionIndex < sections.length - 1 ? (
                <button type="button" className="button button-primary ml-auto" onClick={() => void nextSection()}>
                  Next step <ArrowRight size={16} />
                </button>
              ) : (
                <button type="submit" className="button button-primary ml-auto" disabled={isSubmitting}>
                  {isSubmitting ? <><LoaderCircle className="animate-spin" size={16} /> Sending…</> : <><Send size={16} /> Submit registration</>}
                </button>
              )}
            </div>
            <p className="privacy-note"><CheckCircle2 size={14} /> Your information is securely shared with G-TEC Global Campus only.</p>
          </form>
        </main>
        <footer className="public-footer">G-TEC Global Campus <span>•</span> Student Registration</footer>
      </div>
    </div>
  )
}
