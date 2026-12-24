const mongoose = require('mongoose');

const INCIDENT_TYPES = [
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

const MLC_STATUSES = [
  'Draft',
  'Registered',
  'Under Examination',
  'MLR Signed',
  'Police Intimated',
  'Closed'
];

const PROVISIONAL_OPINIONS = [
  'Simple',
  'Grievous',
  'Dangerous to Life',
  'Pending Investigation'
];

const INJURY_TYPES = [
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

const INJURY_NATURES = [
  'Simple',
  'Grievous',
  'Dangerous to Life'
];

const INTIMATION_MODES = [
  'Written',
  'Phone',
  'Portal',
  'In-Person'
];

const POLICE_INTIMATION_STATUSES = [
  'Not Intimated',
  'Intimated',
  'Acknowledged'
];

const CLOSURE_REASONS = [
  'MLR Completed & Police Intimated',
  'Discharged / Referred After Police Intimation',
  'Police Intimation Not Applicable (Documented Justification)',
  'Administrative Closure',
  'Other'
];

const injurySchema = new mongoose.Schema({
  srNo: { type: Number, required: true, min: 1 },
  injuryType: { type: String, enum: INJURY_TYPES, required: true, trim: true },
  anatomicalSite: { type: String, required: true, trim: true },
  dimensions: { type: String, default: '', trim: true },
  weaponOrObject: { type: String, default: '', trim: true },
  ageOfInjury: { type: String, default: '', trim: true },
  nature: { type: String, enum: INJURY_NATURES, required: true, trim: true },
  remarks: { type: String, default: '', trim: true }
});

const amendmentSchema = new mongoose.Schema({
  version: { type: Number, required: true, min: 1 },
  fieldChanged: { type: String, required: true, trim: true },
  previousValue: { type: mongoose.Schema.Types.Mixed, default: null },
  newValue: { type: mongoose.Schema.Types.Mixed, required: true },
  reason: { type: String, required: true, trim: true },
  amendedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  amendedByName: { type: String, required: true, trim: true },
  amendedAt: { type: Date, default: Date.now, required: true }
});

const mlcCaseSchema = new mongoose.Schema({
  hospitalId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Hospital',
    required: true,
    index: true
  },
  patientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Patient',
    required: true
  },
  visitId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Visit',
    default: null
  },
  admissionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'IpdAdmission',
    default: null
  },
  mlcNumber: {
    type: String,
    required: true,
    trim: true
  },
  mlcDateTime: {
    type: Date,
    default: Date.now,
    required: true
  },
  incidentType: {
    type: String,
    enum: INCIDENT_TYPES,
    required: true,
    trim: true
  },
  incidentDateTime: {
    type: Date,
    default: null
  },
  incidentPlace: {
    type: String,
    default: '',
    trim: true
  },
  briefHistory: {
    type: String,
    default: '',
    trim: true
  },
  isUnknownPatient: {
    type: Boolean,
    default: false
  },
  isBroughtDead: {
    type: Boolean,
    default: false
  },
  identificationMarks: [{
    type: String,
    trim: true
  }],
  broughtByName: {
    type: String,
    default: '',
    trim: true
  },
  broughtByRelation: {
    type: String,
    default: '',
    trim: true
  },
  broughtByMobile: {
    type: String,
    default: '',
    trim: true
  },
  broughtByAddress: {
    type: String,
    default: '',
    trim: true
  },
  examiningDoctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  status: {
    type: String,
    enum: MLC_STATUSES,
    default: 'Registered',
    required: true,
    trim: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  idempotencyKey: {
    type: String,
    trim: true,
    default: undefined
  },
  examination: {
    examinedAt: { type: Date, default: null },
    vitalsAtArrival: {
      pulseRate: { type: Number, default: null },
      bloodPressure: { type: String, default: '', trim: true },
      temperature: { type: Number, default: null },
      respiratoryRate: { type: Number, default: null },
      spo2: { type: Number, default: null }
    },
    consciousnessLevel: { type: String, default: '', trim: true },
    gcsScore: { type: Number, min: 3, max: 15, default: null },
    pupils: { type: String, default: '', trim: true },
    intoxicationSigns: { type: Boolean, default: false },
    smellOfAlcohol: { type: Boolean, default: false },
    clothingCondition: { type: String, default: '', trim: true },
    provisionalOpinion: { type: String, enum: PROVISIONAL_OPINIONS, default: undefined },
    clinicalNotes: { type: String, default: '', trim: true },
    samplesPreserved: [{
      sampleType: { type: String, required: true, trim: true },
      sealed: { type: Boolean, default: true },
      handedOverTo: { type: String, default: '', trim: true },
      dateTime: { type: Date, default: Date.now }
    }]
  },
  injuries: {
    type: [injurySchema],
    default: []
  },
  noInjuryIdentified: {
    type: Boolean,
    default: false
  },
  clinicalVersion: {
    type: Number,
    default: 1,
    min: 1
  },
  isSigned: {
    type: Boolean,
    default: false
  },
  signedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  signedAt: {
    type: Date,
    default: null
  },
  signedSnapshot: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  amendments: {
    type: [amendmentSchema],
    default: []
  },
  policeIntimation: {
    intimationStatus: { type: String, enum: POLICE_INTIMATION_STATUSES, default: 'Not Intimated' },
    policeStation: { type: String, default: '', trim: true },
    intimationDateTime: { type: Date, default: null },
    intimationMode: { type: String, enum: INTIMATION_MODES, default: undefined },
    ioName: { type: String, default: '', trim: true },
    ioBadgeNumber: { type: String, default: '', trim: true },
    gdOrFirNumber: { type: String, default: '', trim: true },
    acknowledgmentNumber: { type: String, default: '', trim: true },
    acknowledgmentReceivedAt: { type: Date, default: null },
    intimatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    recordedAt: { type: Date, default: null }
  },
  closedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  closedAt: {
    type: Date,
    default: null
  },
  closureReason: {
    type: String,
    enum: CLOSURE_REASONS,
    default: undefined
  },
  closureRemarks: {
    type: String,
    default: '',
    trim: true
  },
  noAckJustification: {
    type: String,
    default: '',
    trim: true
  }
}, { timestamps: true });

// Compound unique index per hospital
mlcCaseSchema.index({ hospitalId: 1, mlcNumber: 1 }, { unique: true, name: 'hospital_mlc_number_unique' });
mlcCaseSchema.index(
  { hospitalId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
    name: 'hospital_mlc_idempotency_unique'
  }
);

// Tenant-scoped query indexes
mlcCaseSchema.index({ hospitalId: 1, patientId: 1 });
mlcCaseSchema.index({ hospitalId: 1, visitId: 1 });
mlcCaseSchema.index({ hospitalId: 1, admissionId: 1 });
mlcCaseSchema.index({ hospitalId: 1, status: 1 });
mlcCaseSchema.index({ hospitalId: 1, mlcDateTime: -1 });
mlcCaseSchema.index({ hospitalId: 1, incidentType: 1 });

module.exports = mongoose.model('MlcCase', mlcCaseSchema);
module.exports.INCIDENT_TYPES = INCIDENT_TYPES;
module.exports.MLC_STATUSES = MLC_STATUSES;
module.exports.PROVISIONAL_OPINIONS = PROVISIONAL_OPINIONS;
module.exports.INJURY_TYPES = INJURY_TYPES;
module.exports.INJURY_NATURES = INJURY_NATURES;
module.exports.INTIMATION_MODES = INTIMATION_MODES;
module.exports.POLICE_INTIMATION_STATUSES = POLICE_INTIMATION_STATUSES;
module.exports.CLOSURE_REASONS = CLOSURE_REASONS;
