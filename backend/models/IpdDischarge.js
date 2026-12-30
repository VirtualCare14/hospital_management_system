const mongoose = require('mongoose');

const ipdDischargeSchema = new mongoose.Schema({
  hospitalId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Hospital',
    required: true
  },
  admissionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'IpdAdmission',
    required: true
  },
  patientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Patient',
    required: true
  },
  uhid: {
    type: String,
    default: ''
  },
  pidNumber: {
    type: String,
    default: ''
  },
  ipdNumber: {
    type: String,
    default: ''
  },
  // Patient Information
  patientName: {
    type: String,
    default: ''
  },
  patientCategory: {
    type: String,
    default: ''
  },
  // Admission Information
  admissionDate: {
    type: Date
  },
  reason: {
    type: String,
    default: ''
  },
  // Diagnosis Information
  diagnosisAtInternment: {
    type: String,
    default: ''
  },
  chiefComplaint: {
    type: String,
    default: ''
  },
  examinationOnAdmission: {
    type: String,
    default: ''
  },
  pastHistory: {
    type: String,
    default: ''
  },
  investigation: {
    type: String,
    default: ''
  },
  treatmentGiving: {
    type: String,
    default: ''
  },
  courseInHospital: {
    type: String,
    default: ''
  },
  treatmentInHospital: {
    type: String,
    default: ''
  },
  dischargeMedicine: {
    type: String,
    default: ''
  },
  followUp: {
    type: String,
    default: ''
  },
  // Treatment Information
  treatmentSummary: {
    type: String,
    default: ''
  },
  preparedByName: {
    type: String,
    trim: true,
    default: ''
  },
  // Discharge Information
  dischargeDate: {
    type: Date,
    default: Date.now
  },
  dischargeTime: {
    type: String,
    default: ''
  },
  // Physician Approval
  physicianApproval: {
    type: String,
    enum: ['Yes', 'No', ''],
    default: ''
  },
  // Reason for Discharge
  dischargeReason: {
    type: String,
    enum: ['Patient Deceased', 'Patient Treated', 'Patient Transferred', 'Patient Left Against Advice', 'Other', ''],
    default: ''
  },
  otherDischargeReason: {
    type: String,
    default: ''
  },
  // Future Treatment
  futureTreatmentRequired: {
    type: String,
    enum: ['Yes', 'No', ''],
    default: ''
  },
  // Medication Prescribed
  medicationPrescribed: {
    type: String,
    enum: ['Yes', 'No', ''],
    default: ''
  },
  // Discharging Physician
  dischargingPhysicianTitle: {
    type: String,
    default: ''
  },
  patientAge: {
    type: String,
    default: ''
  },
  treatingDoctor: {
    type: String,
    default: ''
  },
  dischargingPhysicianFirstName: {
    type: String,
    default: ''
  },
  dischargingPhysicianMiddleName: {
    type: String,
    default: ''
  },
  dischargingPhysicianLastName: {
    type: String,
    default: ''
  },
  dischargingPhysicianInitials: {
    type: String,
    default: ''
  },
  // Status
  status: {
    type: String,
    enum: ['Draft', 'Pending Review', 'Approved', 'Rejected', 'Completed'],
    default: 'Draft'
  },
  assignedDoctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  rejectionRemarks: {
    type: String,
    default: ''
  },
  dischargePrescription: [{
    medicineName: { type: String, required: true },
    dosage: { type: String, default: '' },
    frequency: { type: String, default: '' },
    duration: { type: String, default: '' },
    remarks: { type: String, default: '' }
  }],
  // Audit
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, { timestamps: true });

// Index for efficient querying
ipdDischargeSchema.index({ admissionId: 1, createdAt: -1 });
ipdDischargeSchema.index({ patientId: 1, createdAt: -1 });
ipdDischargeSchema.index({ hospitalId: 1 });

module.exports = mongoose.model('IpdDischarge', ipdDischargeSchema);