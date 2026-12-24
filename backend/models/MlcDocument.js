const mongoose = require('mongoose');

const DOCUMENT_CATEGORIES = [
  'Wound Photo',
  'Police Intimation',
  'MLR Copy',
  'Lab Report',
  'Radiology / X-Ray',
  'Forensic Sample Memo',
  'Other'
];

const CUSTODY_EVENTS = [
  'COLLECTED',
  'SEALED',
  'TRANSFERRED_TO_IO',
  'LAB_SUBMITTED',
  'ARCHIVED'
];

const ALLOWED_EVIDENCE_MIMES = [
  'image/jpeg',
  'image/png',
  'application/pdf'
];

const custodyEntrySchema = new mongoose.Schema({
  event: {
    type: String,
    enum: CUSTODY_EVENTS,
    required: true
  },
  actorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  actorName: {
    type: String,
    required: true,
    trim: true
  },
  hospitalId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Hospital',
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now,
    required: true
  },
  recipient: {
    type: String,
    default: '',
    trim: true
  },
  remarks: {
    type: String,
    default: '',
    trim: true
  }
}, { _id: true });

const mlcDocumentSchema = new mongoose.Schema({
  hospitalId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Hospital',
    required: true,
    index: true
  },
  mlcCaseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MlcCase',
    required: true,
    index: true
  },
  category: {
    type: String,
    enum: DOCUMENT_CATEGORIES,
    default: 'Other',
    required: true
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  originalFileName: {
    type: String,
    required: true,
    trim: true
  },
  mimeType: {
    type: String,
    enum: ALLOWED_EVIDENCE_MIMES,
    required: true
  },
  fileSize: {
    type: Number,
    required: true,
    min: 1
  },
  cloudinaryPublicId: {
    type: String,
    required: true,
    trim: true
  },
  secureUrl: {
    type: String,
    required: true,
    trim: true
  },
  sha256Checksum: {
    type: String,
    required: true,
    trim: true
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  uploadedAt: {
    type: Date,
    default: Date.now,
    required: true
  },
  custodyLog: {
    type: [custodyEntrySchema],
    default: []
  },
  isArchived: {
    type: Boolean,
    default: false
  },
  archivedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  archivedAt: {
    type: Date,
    default: null
  },
  archiveReason: {
    type: String,
    default: '',
    trim: true
  }
}, { timestamps: true });

mlcDocumentSchema.index({ hospitalId: 1, mlcCaseId: 1, uploadedAt: -1 });

// Prevent permanent deletion of forensic evidence via Mongoose ODM
const blockHardDelete = function () {
  throw new Error('Forensic MLC evidence cannot be permanently deleted.');
};
mlcDocumentSchema.pre('deleteOne', { document: true, query: true }, blockHardDelete);
mlcDocumentSchema.pre('deleteMany', blockHardDelete);
mlcDocumentSchema.pre('findOneAndDelete', blockHardDelete);
mlcDocumentSchema.pre('findByIdAndDelete', blockHardDelete);

module.exports = mongoose.model('MlcDocument', mlcDocumentSchema);
module.exports.DOCUMENT_CATEGORIES = DOCUMENT_CATEGORIES;
module.exports.CUSTODY_EVENTS = CUSTODY_EVENTS;
module.exports.ALLOWED_EVIDENCE_MIMES = ALLOWED_EVIDENCE_MIMES;
