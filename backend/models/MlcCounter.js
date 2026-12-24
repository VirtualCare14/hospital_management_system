const mongoose = require('mongoose');

const mlcCounterSchema = new mongoose.Schema({
  hospitalId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Hospital',
    required: true
  },
  year: {
    type: Number,
    required: true
  },
  prefix: {
    type: String,
    default: 'MLC',
    trim: true
  },
  sequence: {
    type: Number,
    default: 0,
    min: 0
  }
}, { timestamps: true });

// Unique compound index ensuring one atomic counter per hospital per year
mlcCounterSchema.index({ hospitalId: 1, year: 1 }, { unique: true, name: 'hospital_mlc_year_unique' });

const getIstYear = (dateInput = new Date()) => {
  const parsedDate = dateInput ? new Date(dateInput) : new Date();
  const effectiveDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
  const istDateStr = effectiveDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return Number(istDateStr.slice(0, 4));
};

/**
 * Atomically increment and generate the next hospital-specific MLC case number.
 * Format: MLC/YYYY/0001 (year computed in Asia/Kolkata timezone).
 * Retries at most once on E11000 duplicate-key error during first-of-year upsert race.
 * @param {mongoose.Types.ObjectId|string} hospitalId
 * @param {Date|string} [dateInput]
 * @returns {Promise<{ mlcNumber: string, year: number, sequence: number }>}
 */
mlcCounterSchema.statics.getNextMlcNumber = async function (hospitalId, dateInput = new Date()) {
  if (!hospitalId) {
    throw new Error('hospitalId is required to generate an MLC number.');
  }

  const year = getIstYear(dateInput);

  const runIncrement = () => this.findOneAndUpdate(
    { hospitalId, year },
    {
      $inc: { sequence: 1 },
      $setOnInsert: { prefix: 'MLC' }
    },
    {
      returnDocument: 'after',
      upsert: true,
      setDefaultsOnInsert: true
    }
  );

  let counter;
  try {
    counter = await runIncrement();
  } catch (err) {
    if (err && err.code === 11000) {
      counter = await runIncrement();
    } else {
      throw err;
    }
  }

  const prefix = counter.prefix || 'MLC';
  const paddedSeq = String(counter.sequence).padStart(4, '0');
  const mlcNumber = `${prefix}/${year}/${paddedSeq}`;

  return {
    mlcNumber,
    year,
    sequence: counter.sequence
  };
};

module.exports = mongoose.model('MlcCounter', mlcCounterSchema);
module.exports.getIstYear = getIstYear;
