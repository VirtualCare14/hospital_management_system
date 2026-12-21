const mongoose = require('mongoose');

const patientSchema = new mongoose.Schema({
  hospitalId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Hospital',
    required: false
  },
  uhid: {
    type: String,
    required: true
  },
  patientName: {
    type: String,
    required: true,
    trim: true
  },
  mobile: {
    type: String,
    required: true,
    trim: true
  },
  address: {
    type: String,
    required: false,
    default: 'Not specified',
    trim: true
  },
  dob: {
    type: Date,
    required: false,
    default: () => new Date('1990-01-01')
  },
  gender: {
    type: String,
    required: false,
    default: 'Male'
  },
  aadhaar: {
    type: String,
    required: false,
    trim: true
  },
  category: {
    type: String,
    enum: ['General', 'Staff', 'EWS', 'Corporate', 'Insurance'],
    default: 'General',
    trim: true
  },
  referralSource: {
    type: String,
    required: false,
    default: '',
    trim: true
  },
  discountPercentage: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  // ABDM / ABHA Integration Fields
  abhaNumber: {
    type: String,
    required: false,
    trim: true
  },
  abhaAddress: {
    type: String,
    required: false,
    trim: true
  },
  abdmPatientId: {
    type: String,
    required: false,
    trim: true
  },
  abhaStatus: {
    type: String,
    enum: ['ACTIVE', 'INACTIVE', 'DEACTIVATED', 'DELETED'],
    default: 'ACTIVE',
    trim: true
  },
  abhaVerificationStatus: {
    type: String,
    enum: ['VERIFIED', 'UNVERIFIED'],
    default: 'UNVERIFIED',
    trim: true
  },
  abhaEnrolledAt: {
    type: Date,
    required: false
  },
  abhaAuthMethods: [{
    type: String,
    trim: true
  }],
  isMlc: {
    type: Boolean,
    default: false
  },
  mlcMarkedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  mlcMarkedByName: {
    type: String,
    default: ''
  },
  mlcMarkedAt: {
    type: Date,
    default: null
  }
}, { timestamps: true });

// Index for efficient Aadhaar and ABHA lookups
patientSchema.index({ hospitalId: 1, aadhaar: 1 });
patientSchema.index({ hospitalId: 1, uhid: 1 }, { unique: true });
patientSchema.index({ hospitalId: 1, abhaNumber: 1 });
patientSchema.index({ hospitalId: 1, abhaAddress: 1 });

module.exports = mongoose.model('Patient', patientSchema);