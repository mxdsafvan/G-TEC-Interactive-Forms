import { z } from 'zod'
import type { FieldType, RegistrationField } from '../types/database'

export type RegistrationValues = Record<string, string | boolean>

export const defaultFields: RegistrationField[] = [
  { key: 'full_name', label: 'Full name', type: 'text', section: 'Personal details', required: true, placeholder: 'As shown on your documents', options: null, position: 0 },
  { key: 'date_of_birth', label: 'Date of birth', type: 'date', section: 'Personal details', required: false, placeholder: null, options: null, position: 1 },
  { key: 'gender', label: 'Gender', type: 'select', section: 'Personal details', required: false, placeholder: 'Select gender', options: ['Female', 'Male', 'Prefer not to say'], position: 2 },
  { key: 'mobile_number', label: 'Mobile number', type: 'tel', section: 'Personal details', required: true, placeholder: '10-digit Indian mobile number', options: null, position: 3 },
  { key: 'whatsapp_number', label: 'WhatsApp number', type: 'tel', section: 'Personal details', required: false, placeholder: 'If different from mobile number', options: null, position: 4 },
  { key: 'email_address', label: 'Email address', type: 'email', section: 'Personal details', required: true, placeholder: 'you@example.com', options: null, position: 5 },
  { key: 'address', label: 'Address', type: 'textarea', section: 'Personal details', required: false, placeholder: 'House name, street and town', options: null, position: 6 },
  { key: 'college', label: 'College / institution', type: 'text', section: 'Academic details', required: true, placeholder: 'Your institution', options: null, position: 7 },
  { key: 'university', label: 'University', type: 'text', section: 'Academic details', required: false, placeholder: 'Your university', options: null, position: 8 },
  { key: 'course', label: 'Current course', type: 'text', section: 'Academic details', required: true, placeholder: 'e.g. B.Com, BCA', options: null, position: 9 },
  { key: 'department', label: 'Department', type: 'text', section: 'Academic details', required: false, placeholder: 'Your department', options: null, position: 10 },
  { key: 'current_year', label: 'Current year / semester', type: 'text', section: 'Academic details', required: false, placeholder: 'e.g. 2nd year', options: null, position: 11 },
  { key: 'district', label: 'District', type: 'text', section: 'Academic details', required: true, placeholder: 'Your district', options: null, position: 12 },
  { key: 'graduation_year', label: 'Expected graduation year', type: 'number', section: 'Academic details', required: false, placeholder: 'e.g. 2027', options: null, position: 13 },
  { key: 'interested_course', label: 'Course of interest at G-TEC', type: 'text', section: 'Registration preferences', required: true, placeholder: 'Course you would like to explore', options: null, position: 14 },
  { key: 'preferred_centre', label: 'Preferred G-TEC centre', type: 'text', section: 'Registration preferences', required: true, placeholder: 'Preferred centre', options: null, position: 15 },
  { key: 'learning_mode', label: 'Preferred learning mode', type: 'select', section: 'Registration preferences', required: false, placeholder: 'Choose a mode', options: ['In person', 'Online', 'Hybrid', 'Not sure yet'], position: 16 },
  { key: 'referral_source', label: 'How did you hear about G-TEC?', type: 'select', section: 'Registration preferences', required: false, placeholder: 'Select one', options: ['College / institution', 'Friend or family', 'Social media', 'G-TEC centre', 'Event', 'Other'], position: 17 },
  { key: 'comments', label: 'Additional comments', type: 'textarea', section: 'Additional information', required: false, placeholder: 'Anything else you would like us to know?', options: null, position: 18 },
  { key: 'data_consent', label: 'I consent to G-TEC using my information to contact me about this registration.', type: 'checkbox', section: 'Additional information', required: true, placeholder: null, options: null, position: 19 },
]

export const sectionNames = [
  'Personal details',
  'Academic details',
  'Registration preferences',
  'Additional information',
]

export function makeRegistrationSchema(fields: RegistrationField[]) {
  return z.record(z.string(), z.union([z.string(), z.boolean()])).superRefine((values, ctx) => {
    for (const field of fields) {
      if (
        field.condition_key &&
        String(values[field.condition_key] ?? '') !== (field.condition_value ?? '')
      ) continue
      const value = values[field.key]
      const text = typeof value === 'string' ? value.trim() : ''

      if (field.required && (field.type === 'checkbox' ? value !== true : !text)) {
        ctx.addIssue({
          code: 'custom',
          path: [field.key],
          message: `${field.label} is required`,
        })
      }

      if (!text) continue
      if (field.type === 'tel' && !/^[6-9]\d{9}$/.test(text.replace(/\D/g, ''))) {
        ctx.addIssue({
          code: 'custom',
          path: [field.key],
          message: 'Enter a valid 10-digit Indian mobile number',
        })
      }
      if (field.type === 'email' && !z.string().email().safeParse(text).success) {
        ctx.addIssue({
          code: 'custom',
          path: [field.key],
          message: 'Enter a valid email address',
        })
      }
    }
  })
}

export function isFieldType(value: string): value is FieldType {
  return ['text', 'email', 'tel', 'date', 'number', 'select', 'textarea', 'checkbox'].includes(value)
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}
