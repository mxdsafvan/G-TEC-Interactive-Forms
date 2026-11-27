export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type FieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'date'
  | 'number'
  | 'select'
  | 'textarea'
  | 'checkbox'

export type ProfileRow = {
  id: string
  full_name: string | null
  role: 'admin' | 'staff'
  created_at: string
}

export type RegistrationFormRow = {
  id: string
  title: string
  slug: string
  description: string | null
  event_identifier: string
  centre_identifier: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type FormFieldRow = {
  id: string
  form_id: string
  key: string
  label: string
  type: FieldType
  section: string
  required: boolean
  placeholder: string | null
  options: string[] | null
  condition_key: string | null
  condition_value: string | null
  position: number
  created_at: string
}

export type StudentRegistrationRow = {
  id: string
  form_id: string
  data: Json
  registration_source: string
  event_identifier: string
  centre_identifier: string | null
  submission_token: string
  created_at: string
  updated_at: string
}

export type RegistrationEventRow = {
  id: string
  registration_id: string
  source: string
  created_at: string
}

type Table<Row, Insert, Update> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      profiles: Table<
        ProfileRow,
        Pick<ProfileRow, 'id'> & Partial<Omit<ProfileRow, 'id'>>,
        Partial<Omit<ProfileRow, 'id'>>
      >
      registration_forms: Table<
        RegistrationFormRow,
        Pick<RegistrationFormRow, 'title' | 'slug' | 'event_identifier'> &
          Partial<Omit<RegistrationFormRow, 'id' | 'title' | 'slug' | 'event_identifier'>>,
        Partial<Omit<RegistrationFormRow, 'id' | 'created_at'>>
      >
      form_fields: Table<
        FormFieldRow,
        Pick<FormFieldRow, 'form_id' | 'key' | 'label' | 'type' | 'section'> &
          Partial<Omit<FormFieldRow, 'id' | 'form_id' | 'key' | 'label' | 'type' | 'section'>>,
        Partial<Omit<FormFieldRow, 'id' | 'form_id' | 'created_at'>>
      >
      student_registrations: Table<
        StudentRegistrationRow,
        Pick<StudentRegistrationRow, 'form_id' | 'data' | 'event_identifier'> &
          Partial<Omit<StudentRegistrationRow, 'id' | 'form_id' | 'data' | 'event_identifier'>>,
        Partial<Omit<StudentRegistrationRow, 'id' | 'created_at'>>
      >
      registration_events: Table<
        RegistrationEventRow,
        Pick<RegistrationEventRow, 'registration_id' | 'source'> &
          Partial<Omit<RegistrationEventRow, 'id' | 'registration_id' | 'source'>>,
        Partial<Omit<RegistrationEventRow, 'id' | 'created_at'>>
      >
    }
    Views: Record<string, never>
    Functions: {
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      submit_public_registration: {
        Args: {
          p_slug: string
          p_data: Json
          p_source: string
          p_submission_token: string
        }
        Returns: string
      }
      submit_gcon_registration: {
        Args: {
          p_slug: string
          p_data: Json
          p_source: string
          p_submission_token: string
        }
        Returns: Json
      }
      save_registration_form: {
        Args: {
          p_form_id: string | null
          p_title: string
          p_slug: string
          p_description: string
          p_event_identifier: string
          p_centre_identifier: string
          p_is_active: boolean
          p_fields: Json
        }
        Returns: string
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

export type RegistrationField = Omit<FormFieldRow, 'id' | 'form_id' | 'created_at' | 'condition_key' | 'condition_value'> & {
  condition_key?: string | null
  condition_value?: string | null
}
export type RegistrationForm = RegistrationFormRow & { fields: FormFieldRow[]; count: number }
export type StudentRegistration = StudentRegistrationRow & {
  form_title: string
  form_slug: string
}
