import type { Json, RegistrationForm, RegistrationField, StudentRegistration } from '../types/database'
import { requireSupabase } from './supabase'

export function getSubmissionToken(slug: string, namespace = 'form') {
  const key = `gtec-submit:${namespace}:${slug}`
  const existing = sessionStorage.getItem(key)
  if (existing) return existing
  const token = crypto.randomUUID()
  sessionStorage.setItem(key, token)
  return token
}

async function getAllRows<T>(
  loadPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown | null }>,
) {
  const rows: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await loadPage(from, from + 999)
    if (error) throw error
    const page = data ?? []
    rows.push(...page)
    if (page.length < 1000) return rows
  }
}

export async function getPublicForm(slug: string) {
  const client = requireSupabase()
  const { data: form, error } = await client
    .from('registration_forms')
    .select('*')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle()
  if (error) throw error
  if (!form) return null

  const { data: fields, error: fieldsError } = await client
    .from('form_fields')
    .select('*')
    .eq('form_id', form.id)
    .order('position')
  if (fieldsError) throw fieldsError

  return { ...form, fields: fields ?? [] }
}

export async function submitRegistration(
  slug: string,
  values: Record<string, string | boolean>,
  source: string,
  submissionToken: string,
) {
  const { data, error } = await requireSupabase().rpc('submit_public_registration', {
    p_slug: slug,
    p_data: values as Json,
    p_source: source,
    p_submission_token: submissionToken,
  })
  if (error) throw error
  return data
}

export async function submitGconRegistration(
  slug: string,
  values: Record<string, string>,
  source: string,
  submissionToken: string,
) {
  const { data, error } = await requireSupabase().rpc('submit_gcon_registration', {
    p_slug: slug,
    p_data: values,
    p_source: source,
    p_submission_token: submissionToken,
  })
  if (error) throw error
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('The registration service returned an invalid response.')
  }
  const registrationId = data.id
  const savedData = data.data
  if (
    typeof registrationId !== 'string' ||
    !savedData ||
    typeof savedData !== 'object' ||
    Array.isArray(savedData)
  ) {
    throw new Error('The registration service returned an incomplete boarding pass.')
  }
  const stringValue = (key: string) => savedData[key]
  const destination = stringValue('destination')
  const destinationCode = stringValue('destination_code')
  const status = stringValue('status')
  const intake = stringValue('intake')
  const fullName = stringValue('full_name')
  const passId = stringValue('pass_id')
  const prize = stringValue('selected_prize')
  if (
    typeof destination !== 'string' ||
    typeof destinationCode !== 'string' ||
    typeof status !== 'string' ||
    typeof intake !== 'string' ||
    typeof fullName !== 'string' ||
    typeof passId !== 'string' ||
    typeof prize !== 'string'
  ) {
    throw new Error('The registration service returned incomplete boarding-pass details.')
  }

  return {
    id: registrationId,
    destination,
    destinationCode,
    status,
    intake,
    fullName,
    passId,
    prize,
  }
}

export async function getAdminForms(): Promise<RegistrationForm[]> {
  const client = requireSupabase()
  const [forms, fields, registrations] =
    await Promise.all([
      getAllRows((from, to) => client.from('registration_forms').select('*').order('created_at', { ascending: false }).order('id').range(from, to)),
      getAllRows((from, to) => client.from('form_fields').select('*').order('position').order('id').range(from, to)),
      getAllRows((from, to) => client.from('student_registrations').select('form_id').order('form_id').order('id').range(from, to)),
    ])

  const counts = new Map<string, number>()
  registrations.forEach(({ form_id }) => counts.set(form_id, (counts.get(form_id) ?? 0) + 1))
  const fieldsByForm = new Map<string, typeof fields>()
  fields.forEach((field) => {
    const formFields = fieldsByForm.get(field.form_id) ?? []
    formFields.push(field)
    fieldsByForm.set(field.form_id, formFields)
  })

  return forms.map((form) => ({
    ...form,
    fields: fieldsByForm.get(form.id) ?? [],
    count: counts.get(form.id) ?? 0,
  }))
}

export async function getAdminRegistrations(): Promise<StudentRegistration[]> {
  const client = requireSupabase()
  const [registrations, forms] = await Promise.all([
    getAllRows((from, to) => client.from('student_registrations').select('*').order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to)),
    getAllRows((from, to) => client.from('registration_forms').select('id,title,slug').order('id').range(from, to)),
  ])

  const formById = new Map(forms.map((form) => [form.id, form]))
  return registrations.map((registration) => {
    const form = formById.get(registration.form_id)
    return {
      ...registration,
      form_title: form?.title ?? 'Unknown form',
      form_slug: form?.slug ?? '',
    }
  })
}

export async function saveForm(input: {
  id?: string
  title: string
  slug: string
  description: string
  event_identifier: string
  centre_identifier: string
  is_active: boolean
  fields: RegistrationField[]
}) {
  const { data, error } = await requireSupabase().rpc('save_registration_form', {
    p_form_id: input.id ?? null,
    p_title: input.title,
    p_slug: input.slug,
    p_description: input.description,
    p_event_identifier: input.event_identifier,
    p_centre_identifier: input.centre_identifier,
    p_is_active: input.is_active,
    p_fields: input.fields.map((field, position) => ({
      ...field,
      condition_key: field.condition_key || null,
      condition_value: field.condition_value || null,
      position,
    })),
  })
  if (error) throw error
  return data
}

export async function setFormActive(id: string, isActive: boolean) {
  const { error } = await requireSupabase()
    .from('registration_forms')
    .update({ is_active: isActive })
    .eq('id', id)
  if (error) throw error
}

export async function updateRegistration(id: string, data: Json) {
  const { error } = await requireSupabase()
    .from('student_registrations')
    .update({ data })
    .eq('id', id)
  if (error) throw error
}

export async function deleteRegistration(id: string) {
  const { error } = await requireSupabase().from('student_registrations').delete().eq('id', id)
  if (error) throw error
}
