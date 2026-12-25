const mongoose = require('mongoose');

const medicinePackSchema = new mongoose.Schema({
  hospitalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true },
  medicines: [{
    medicine: { type: String, required: true, trim: true },
    dosageForm: { type: String, default: 'Tablet' },
    strength: { type: String, default: '' },
    dose: { type: String, default: '1' },
    morning: { type: Boolean, default: false },
    afternoon: { type: Boolean, default: false },
    night: { type: Boolean, default: false },
    duration: { type: String, default: '' },
    qty: { type: Number, default: 0 },
    remarks: { type: String, default: '' }
  }]
}, { timestamps: true });

medicinePackSchema.index({ hospitalId: 1, doctorId: 1, name: 1 }, { unique: true });
module.exports = mongoose.model('MedicinePack', medicinePackSchema);
