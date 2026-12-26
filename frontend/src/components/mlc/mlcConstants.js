export const INCIDENT_TYPES = [
  'RTA',
  'Assault',
  'Poisoning',
  'Burn',
  'Fall',
  'Suicide/Self-Harm',
  'Animal Bite',
  'Industrial',
  'Unknown',
  'Other'
];

export const PROVISIONAL_OPINIONS = [
  'Simple',
  'Grievous',
  'Dangerous to Life',
  'Pending Investigation'
];

export const INJURY_TYPES = [
  'Laceration',
  'Abrasion',
  'Contusion',
  'Incised Wound',
  'Stab Wound',
  'Fracture',
  'Burn',
  'Gunshot',
  'Crush Injury',
  'Other'
];

export const INJURY_NATURES = [
  'Simple',
  'Grievous',
  'Dangerous to Life'
];

export const AMENDABLE_FIELDS = [
  { key: 'briefHistory', label: 'Brief Clinical History', type: 'string' },
  { key: 'identificationMarks', label: 'Identification Marks (comma-separated)', type: 'stringArray' },
  { key: 'incidentPlace', label: 'Incident Place', type: 'string' },
  { key: 'incidentDateTime', label: 'Incident Date & Time', type: 'date' },
  { key: 'examination.clinicalNotes', label: 'Examination: Clinical Notes', type: 'string' },
  { key: 'examination.provisionalOpinion', label: 'Examination: Provisional Opinion', type: 'enum', values: PROVISIONAL_OPINIONS },
  { key: 'examination.consciousnessLevel', label: 'Examination: Consciousness Level', type: 'string' },
  { key: 'examination.gcsScore', label: 'Examination: GCS Score (3–15)', type: 'number', min: 3, max: 15 },
  { key: 'examination.pupils', label: 'Examination: Pupils', type: 'string' },
  { key: 'examination.intoxicationSigns', label: 'Examination: Intoxication Signs', type: 'boolean' },
  { key: 'examination.smellOfAlcohol', label: 'Examination: Smell of Alcohol', type: 'boolean' },
  { key: 'examination.clothingCondition', label: 'Examination: Clothing Condition', type: 'string' }
];

export const INTIMATION_MODES = [
  'Written',
  'Phone',
  'Portal',
  'In-Person'
];

export const POLICE_INTIMATION_STATUSES = [
  'Not Intimated',
  'Intimated',
  'Acknowledged'
];

export const CLOSURE_REASONS = [
  'MLR Completed & Police Intimated',
  'Discharged / Referred After Police Intimation',
  'Police Intimation Not Applicable (Documented Justification)',
  'Administrative Closure',
  'Other'
];

export const DOCUMENT_CATEGORIES = [
  'Wound Photo',
  'Police Intimation',
  'MLR Copy',
  'Lab Report',
  'Radiology / X-Ray',
  'Forensic Sample Memo',
  'Other'
];

export const CUSTODY_EVENTS = [
  'COLLECTED',
  'SEALED',
  'TRANSFERRED_TO_IO',
  'LAB_SUBMITTED',
  'ARCHIVED'
];

export const ALLOWED_EVIDENCE_MIMES = [
  'image/jpeg',
  'image/png',
  'application/pdf'
];

export const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;

