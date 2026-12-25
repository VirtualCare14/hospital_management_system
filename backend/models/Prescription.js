const mongoose = require('mongoose');

const prescriptionSchema = new mongoose.Schema({
  hospitalId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Hospital',
    required: false
  },
  patientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Patient',
    required: true
  },
  doctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: function() {
      return !this.isVisitingDoctor;
    }
  },
  isVisitingDoctor: {
    type: Boolean,
    default: false
  },
  visitingScheduleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'VisitingDoctorSchedule',
    default: null
  },
  visitingDoctorName: {
    type: String,
    default: ''
  },
  prescribedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  prescribedByName: {
    type: String,
    default: ''
  },
  consultationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Consultation',
    required: false
  },
  visitId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Visit',
    required: false
  },
  medicines: [{
    medicine: { type: String, required: true },
    dosageForm: { type: String, default: 'Tablet' },
    strength: { type: String, default: '' },
    dose: { type: String, default: '' },
    morning: { type: Boolean, default: false },
    afternoon: { type: Boolean, default: false },
    night: { type: Boolean, default: false },
    duration: { type: String, default: '' },
    remarks: { type: String },
    qty: { type: Number, default: 0 }
  }],
  diagnosisRemark: {
    type: String
  },
  patientAdvice: {
    type: String,
    default: ''
  },
  language: {
    type: String,
    required: true,
    default: 'English'
  },
  pdfUrl: {
    type: String
  },
  prescriptionDateTime: {
    type: Date,
    default: null
  },
  revisionHistory: [{
    revisionNumber: { type: Number, required: true },
    updatedAt: { type: Date, default: Date.now },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedByName: { type: String, default: '' },
    previous: { type: mongoose.Schema.Types.Mixed, required: true },
    updated: { type: mongoose.Schema.Types.Mixed, required: true }
  }]
}, { timestamps: true });

module.exports = mongoose.model('Prescription', prescriptionSchema);

