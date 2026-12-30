const mongoose = require('mongoose');

const visitSchema = new mongoose.Schema({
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
  uhid: {
    type: String,
    required: true
  },
  registrationNumber: {
    type: String,
    required: true
  },
  registrationDate: {
    type: Date,
    default: Date.now,
    required: true
  },
  visitType: {
    type: String,
    enum: ['OPD', 'IPD', 'Same Day Treatment', 'Emergency', 'Lab', 'Super Speciality OPD'],
    default: 'OPD',
    required: true
  },
  department: {
    type: String,
    required: true
  },
  doctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  doctorName: {
    type: String,
    default: ''
  },
  rmoDoctorName: {
    type: String,
    trim: true,
    default: ''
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
  appointmentDate: {
    type: String, // Format: YYYY-MM-DD
    required: true
  },
  slot: {
    type: String,
    required: true
  },
  appointmentNumber: {
    type: Number
  },
  appointmentDateSeq: {
    type: String // YYYY-MM-DD format to track which day's sequence
  },
  appointmentDept: {
    type: String
  },
  appointmentDoctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  consultationStatus: {
    type: String,
    enum: ['pending', 'completed'],
    default: 'pending'
  },
  consultationCompletedDate: {
    type: Date
  },
  demographics: {
    weight: { type: Number },
    height: { type: Number },
    bloodPressure: { type: String },
    temperature: { type: Number },
    cvs: { type: String },
    respiratoryRate: { type: Number },
    pulseRate: { type: Number },
    pulse: { type: Number },
    perAbdomen: { type: String },
    bilateralChest: { type: String },
    spo2: { type: Number },
    rbs: { type: Number }
  },
  visitNumber: {
    type: Number // Sequential visit number for this patient (1st visit, 2nd visit, etc.)
  },
  sameDayTreatmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SameDayTreatment',
    default: null
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  followUpDate: {
    type: String,
    default: null
  },
  followUpSource: {
    type: String,
    enum: ['doctor', 'reception', null],
    default: null
  },
  followUpRemarks: {
    type: String,
    default: ''
  },
  // OPD Billing Fields
  opdFee: {
    type: Number,
    default: 0
  },
  discountType: {
    type: String,
    enum: ['amount', 'percent', 'none'],
    default: 'none'
  },
  discountValue: {
    type: Number,
    default: 0
  },
  discountAmount: {
    type: Number,
    default: 0
  },
  netOpdFee: {
    type: Number,
    default: 0
  },
  paidAmount: {
    type: Number
  },
  dueAmount: {
    type: Number,
    default: 0
  },
  paymentStatus: {
    type: String,
    enum: ['Paid', 'Partial', 'Not Paid', 'Refunded'],
    default: 'Paid'
  },
  paymentMode: {
    type: String,
    enum: ['Cash', 'UPI', 'Card', 'Credit Card', 'Debit Card', 'Net Banking', 'Other', 'Pending', 'Credit', 'Partial', 'Split', 'Split Payment', 'Cash + UPI', 'Mixed Payment'],
    default: 'Cash'
  },
  splitPayments: {
    cash: { type: Number, default: 0 },
    upi: { type: Number, default: 0 },
    mode1: { type: String, default: 'Cash' },
    amount1: { type: Number, default: 0 },
    mode2: { type: String, default: 'UPI' },
    amount2: { type: Number, default: 0 }
  },
  mixedPayments: [{
    method: { type: String },
    amount: { type: Number, default: 0 }
  }],
  billNumber: {
    type: String,
    default: null
  },
  isRefunded: {
    type: Boolean,
    default: false
  },
  refundAmount: {
    type: Number,
    default: 0
  },
  refundRemarks: {
    type: String,
    default: ''
  },
  refundDate: {
    type: Date,
    default: null
  },
  refundedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  refundedByName: {
    type: String,
    default: ''
  },
  refundReceiptNo: {
    type: String,
    default: ''
  },
  refundMode: {
    type: String,
    default: 'Cash'
  },
  // OPD Slip Validity & Revisit Tracking
  isRevisit: {
    type: Boolean,
    default: false
  },
  revisitType: {
    type: String,
    enum: ['None', 'Free Revisit', 'Revisit Billed'],
    default: 'None'
  },
  daysSinceLastPaidVisit: {
    type: Number,
    default: null
  },
  validityDaysApplied: {
    type: Number,
    default: 0
  }
}, { timestamps: true });

// Indexes
visitSchema.index(
  { hospitalId: 1, registrationNumber: 1 },
  { unique: true, partialFilterExpression: { registrationNumber: { $type: "string" } } }
);
visitSchema.index({ hospitalId: 1, appointmentDateSeq: 1, appointmentDept: 1, appointmentDoctorId: 1, appointmentNumber: 1 });
// Concurrency protection: Prevent duplicate slot bookings for the same visiting specialist on a date
visitSchema.index(
  { hospitalId: 1, visitingScheduleId: 1, appointmentDate: 1, slot: 1 },
  {
    unique: true,
    partialFilterExpression: {
      isVisitingDoctor: true,
      slot: { $type: "string" }
    }
  }
);
visitSchema.index({ hospitalId: 1, patientId: 1 });
visitSchema.index({ hospitalId: 1, uhid: 1 });

module.exports = mongoose.model('Visit', visitSchema);