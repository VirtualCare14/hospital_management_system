const mongoose = require('mongoose');

const MLC_AUDIT_ACTIONS = [
  'CREATE',
  'VIEW',
  'UPDATE',
  'EXAMINATION_UPDATE',
  'INJURY_ADDED',
  'INJURY_UPDATED',
  'INJURY_REMOVED',
  'MLR_SIGNED',
  'MLR_AMENDED',
  'POLICE_INTIMATION_RECORDED',
  'POLICE_ACK_UPDATED',
  'DOCUMENT_UPLOADED',
  'DOCUMENT_VIEWED',
  'CUSTODY_UPDATED',
  'DOCUMENT_ARCHIVED',
  'CASE_CLOSED'
];

const mlcAuditLogSchema = new mongoose.Schema({
  hospitalId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Hospital',
    required: true,
    immutable: true,
    index: true
  },
  mlcCaseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MlcCase',
    required: true,
    immutable: true,
    index: true
  },
  action: {
    type: String,
    enum: MLC_AUDIT_ACTIONS,
    required: true,
    immutable: true
  },
  actorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    immutable: true
  },
  actorName: {
    type: String,
    required: true,
    trim: true,
    immutable: true
  },
  actorRole: {
    type: String,
    required: true,
    trim: true,
    immutable: true
  },
  summary: {
    type: String,
    default: '',
    trim: true,
    immutable: true
  },
  diff: {
    type: mongoose.Schema.Types.Mixed,
    default: null,
    immutable: true
  },
  ipAddress: {
    type: String,
    default: '',
    trim: true,
    immutable: true
  },
  userAgent: {
    type: String,
    default: '',
    trim: true,
    immutable: true
  },
  createdAt: {
    type: Date,
    default: Date.now,
    immutable: true
  }
}, {
  timestamps: false
});

mlcAuditLogSchema.index({ hospitalId: 1, mlcCaseId: 1, createdAt: 1 });

// Application/ODM-level append-only enforcement.
// Note: Mongoose hooks protect against standard ODM mutations in this service,
// but do not constitute database-engine-level immutability against direct DB shell/driver writes.
const blockMutation = function () {
  throw new Error('MlcAuditLog is append-only and cannot be updated or deleted.');
};

mlcAuditLogSchema.pre('save', function () {
  if (!this.isNew) {
    throw new Error('MlcAuditLog is append-only and existing audit entries cannot be modified.');
  }
});

mlcAuditLogSchema.pre('updateOne', blockMutation);
mlcAuditLogSchema.pre('updateMany', blockMutation);
mlcAuditLogSchema.pre('findOneAndUpdate', blockMutation);
mlcAuditLogSchema.pre('replaceOne', blockMutation);
mlcAuditLogSchema.pre('deleteOne', { document: true, query: true }, blockMutation);
mlcAuditLogSchema.pre('deleteMany', blockMutation);
mlcAuditLogSchema.pre('findOneAndDelete', blockMutation);
mlcAuditLogSchema.pre('findByIdAndUpdate', blockMutation);
mlcAuditLogSchema.pre('findByIdAndDelete', blockMutation);

module.exports = mongoose.model('MlcAuditLog', mlcAuditLogSchema);
module.exports.MLC_AUDIT_ACTIONS = MLC_AUDIT_ACTIONS;
