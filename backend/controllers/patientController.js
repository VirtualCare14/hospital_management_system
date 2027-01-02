const mongoose = require('mongoose');
const Patient = require('../models/Patient');
const Visit = require('../models/Visit');
const { doctorOwnsPatient, getDoctorVisitFilter, getDoctorConsultationFilter } = require('../utils/doctorAccess');
const User = require('../models/User');
const Hospital = require('../models/Hospital');
const HospitalSettings = require('../models/HospitalSettings');
const SameDayTreatment = require('../models/SameDayTreatment');
const IpdAdminSettings = require('../models/IpdAdminSettings');
const IpdAdmission = require('../models/IpdAdmission');
const VisitingDoctorSchedule = require('../models/VisitingDoctorSchedule');
const generateUhid = require('../utils/generateUhid');
const { isSamePatientName, normalizePatientName } = require('../utils/patientUtils');

const tenantQuery = (req, extra = {}) => (
  req?.user?.hospitalId ? { ...extra, hospitalId: req.user.hospitalId } : extra
);

const computeSlipValidityStatus = async (hospitalId, patientId, uhid = null) => {
  const settings = hospitalId ? await HospitalSettings.findOne({ hospitalId }).lean() : null;
  const validityDays = Math.max(0, Number(settings?.slipValidityDays || 0));

  const patientMatch = uhid
    ? { $or: [{ patientId }, { uhid }] }
    : { patientId };

  const lastPaidVisit = await Visit.findOne({
    ...(hospitalId ? { hospitalId } : {}),
    ...patientMatch,
    visitType: 'OPD',
    revisitType: { $ne: 'Free Revisit' },
    isRefunded: { $ne: true },
    paymentStatus: { $ne: 'Refunded' }
  }).sort({ registrationDate: -1, createdAt: -1 }).lean();

  if (!lastPaidVisit) {
    return {
      validityDays,
      hasPreviousPaidVisit: false,
      daysSinceLastPaidVisit: null,
      slipStatus: 'NEW',
      isFreeRevisit: false,
      isRevisitBilled: false,
      lastPaidVisitDate: null
    };
  }

  const refDate = new Date(lastPaidVisit.registrationDate || lastPaidVisit.createdAt);
  const now = new Date();
  const refDay = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysDiff = Math.max(0, Math.floor((today - refDay) / (1000 * 60 * 60 * 24)));

  if (validityDays <= 0) {
    return {
      validityDays: 0,
      hasPreviousPaidVisit: true,
      daysSinceLastPaidVisit: daysDiff,
      slipStatus: 'REVISIT_BILLED',
      isFreeRevisit: false,
      isRevisitBilled: true,
      lastPaidVisitDate: refDate
    };
  }

  const isFreeRevisit = daysDiff <= validityDays;
  return {
    validityDays,
    hasPreviousPaidVisit: true,
    daysSinceLastPaidVisit: daysDiff,
    slipStatus: isFreeRevisit ? 'FREE_REVISIT' : 'REVISIT_BILLED',
    isFreeRevisit,
    isRevisitBilled: !isFreeRevisit,
    lastPaidVisitDate: refDate
  };
};

// Parse time string ("10:00", "10:00 AM", "02:30 PM", "14:30") to minutes from midnight
const parseTimeToMinutes = (timeStr) => {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const trimmed = timeStr.trim().toUpperCase();
  const ampmMatch = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/);
  if (ampmMatch) {
    let hours = parseInt(ampmMatch[1], 10);
    const minutes = parseInt(ampmMatch[2], 10);
    const modifier = ampmMatch[3];
    if (modifier === 'PM' && hours < 12) hours += 12;
    if (modifier === 'AM' && hours === 12) hours = 0;
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return hours * 60 + minutes;
  }
  return null;
};

// Parse slot string into start and end minutes
const parseSlotTimeRange = (slotStr, defaultDuration = 15) => {
  if (!slotStr || typeof slotStr !== 'string') return null;
  const parts = slotStr.split('-').map(s => s.trim());
  const startMins = parseTimeToMinutes(parts[0]);
  if (startMins === null) return null;
  let endMins;
  if (parts.length > 1) {
    endMins = parseTimeToMinutes(parts[1]);
    if (endMins === null) return null;
  } else {
    endMins = startMins + defaultDuration;
  }
  return { startMins, endMins };
};

// Format minutes from midnight to 12h string (e.g. 600 => "10:00 AM")
const formatMinutesTo12h = (totalMinutes) => {
  let hours = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const strHours = hours < 10 ? '0' + hours : '' + hours;
  const strMinutes = minutes < 10 ? '0' + minutes : '' + minutes;
  return `${strHours}:${strMinutes} ${ampm}`;
};

// Resolve hospital ID helper strictly enforcing tenant isolation and authorization
const resolveHospitalId = async (req) => {
  // 1. Authenticated user's hospital is strictly authoritative when present
  if (req?.user?.hospitalId) {
    return req.user.hospitalId;
  }
  if (req?.hospital?._id && req.hospital.isActive !== false) {
    return req.hospital._id;
  }

  // 2. Explicit target hospital allowed ONLY for authorized superadmin
  if (req?.user?.role === 'superadmin' && req?.body?.hospitalId) {
    try {
      if (mongoose.Types.ObjectId.isValid(req.body.hospitalId)) {
        const targetHosp = await Hospital.findById(req.body.hospitalId).select('_id isActive');
        if (targetHosp && targetHosp.isActive) {
          return targetHosp._id;
        }
      }
    } catch (err) {
      console.warn('Superadmin target hospital lookup error:', err.message);
    }
    return null;
  }

  // 3. Single-tenant development/test fallback only when NOT in production
  // NEVER auto-create hospitals and NEVER silently select arbitrary hospitals in production
  if (process.env.NODE_ENV !== 'production') {
    try {
      const defaultHosp = await Hospital.findOne({ isActive: true }).select('_id');
      if (defaultHosp) return defaultHosp._id;
    } catch (hospErr) {
      console.warn('Development fallback hospital lookup error:', hospErr.message);
    }
  }

  return null;
};

// Helper to get patient IDs strictly belonging to this clinic
const getClinicPatientIds = async (req) => {
  if (!req?.user || req.user.role !== 'clinic') return null;
  const hFilter = req.user.hospitalId ? { hospitalId: req.user.hospitalId } : {};
  const [visitPatientIds, directPatientIds] = await Promise.all([
    Visit.find({
      ...hFilter,
      $or: [{ createdBy: req.user._id }, { doctorId: req.user._id }]
    }).distinct('patientId'),
    Patient.find({
      ...hFilter,
      createdBy: req.user._id
    }).distinct('_id')
  ]);
  return [...new Set([...visitPatientIds.map(id => id.toString()), ...directPatientIds.map(id => id.toString())])];
};

// @desc    Generate unique Registration Number format: REG-YYYYMMDD-XXXX
const generateRegistrationNumber = async (hospitalId) => {
  const today = new Date();
  const datePart = today.toISOString().split('T')[0].replace(/-/g, ''); // YYYYMMDD

  const prefix = `REG-${datePart}-`;

  // Find the last registration number for today
  const lastVisit = await Visit.findOne(
    tenantQuery({ user: { hospitalId } }, { registrationNumber: { $regex: `^${prefix}` } })
  ).sort({ registrationNumber: -1 });

  let seq = 1;
  if (lastVisit) {
    const lastSeq = parseInt(lastVisit.registrationNumber.split('-').pop(), 10);
    seq = lastSeq + 1;
  }

  return `${prefix}${String(seq).padStart(4, '0')}`;
};

// @desc    Generate next appointment number for today (per doctor + department)
const generateAppointmentNumber = async (hospitalId, doctorId, department, appointmentDate) => {
  const dateStr = appointmentDate || new Date().toISOString().split('T')[0]; // YYYY-MM-DD
  const filter = {
    appointmentDateSeq: dateStr,
    appointmentDept: department,
    appointmentDoctorId: doctorId
  };
  if (hospitalId) filter.hospitalId = hospitalId;

  const lastVisit = await Visit.findOne(filter).sort({ appointmentNumber: -1 });
  const nextNumber = (lastVisit?.appointmentNumber || 0) + 1;
  return { appointmentNumber: nextNumber, appointmentDateSeq: dateStr };
};

// @desc    Look up existing patient by Aadhaar number
// @route   GET /api/patients/aadhaar/:aadhaar
// @access  Private
const getPatientByAadhaar = async (req, res) => {
  try {
    const { aadhaar } = req.params;
    if (!aadhaar || aadhaar.trim().length < 4) {
      return res.status(400).json({ message: 'Valid Aadhaar number is required' });
    }

    let query = tenantQuery(req, { aadhaar: aadhaar.trim() });
    if (req.user.role === 'clinic') {
      const clinicPatientIds = await getClinicPatientIds(req);
      if (!clinicPatientIds || clinicPatientIds.length === 0) {
        return res.status(200).json({ message: 'No patient found in clinic records', found: false });
      }
      query._id = { $in: clinicPatientIds };
    }

    const patient = await Patient.findOne(query);

    if (!patient) {
      return res.status(200).json({ message: 'No patient found with this Aadhaar number', found: false });
    }

    // Get the latest visit for this patient (for clinic role, only clinic's latest visit)
    let visitQuery = { patientId: patient._id };
    if (req.user.hospitalId) visitQuery.hospitalId = req.user.hospitalId;
    if (req.user.role === 'clinic') {
      visitQuery.$or = [{ createdBy: req.user._id }, { doctorId: req.user._id }];
    }

    const [latestVisit, firstVisit, totalVisits] = await Promise.all([
      Visit.findOne(visitQuery)
        .populate('doctorId', 'doctorName username department')
        .sort({ createdAt: -1 }),
      Visit.findOne(visitQuery)
        .select('registrationDate registrationNumber department doctorName')
        .sort({ registrationDate: 1, createdAt: 1 })
        .lean(),
      Visit.countDocuments(visitQuery)
    ]);

    res.status(200).json({ found: true, patient, latestVisit });
  } catch (error) {
    console.error('Get Patient By Aadhaar Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Register a new patient (or new visit for existing Aadhaar)
// @route   POST /api/patients/create
// @access  Private
const createPatient = async (req, res) => {
  try {
    const {
      patientName,
      mobile,
      address,
      dob,
      gender,
      aadhaar,
      category,
      referralSource,
      department,
      doctorId,
      isVisitingDoctor: reqIsVisitingDoctor,
      visitingScheduleId: reqVisitingScheduleId,
      appointmentDate,
      slot,
      visitType,
      weight,
      height,
      bloodPressure,
      temperature,
      cvs,
      respiratoryRate,
      rr,
      pulseRate,
      pulse,
      pr,
      perAbdomen,
      pa,
      bilateralChest,
      spo2,
      rbs,
      opdFee: reqOpdFee,
      discountType: reqDiscountType,
      discountValue: reqDiscountValue,
      paymentStatus: reqPaymentStatus,
      paymentMode: reqPaymentMode,
      splitPayments: reqSplitPayments,
      mixedPayments: reqMixedPayments
    } = req.body;

    const cleanAddress = (address && typeof address === 'string' && address.trim()) ? address.trim() : 'Not specified';
    const cleanGender = gender || 'Male';
    let cleanDob = dob ? new Date(dob) : null;
    if (!cleanDob || isNaN(cleanDob.getTime())) {
      const parsedAge = parseInt(req.body.age || req.body.ageYears, 10) || 30;
      const birthYear = new Date().getFullYear() - parsedAge;
      cleanDob = new Date(`${birthYear}-01-01`);
    }

    const isLab = visitType === 'Lab' || req.body.isLab || (department && (department === 'Laboratory' || department === 'Diagnostics' || department.toLowerCase().includes('lab')));
    const isEmergency = req.body.isEmergency || (!department && !slot && !isLab);
    const isVisiting = Boolean(reqIsVisitingDoctor && reqVisitingScheduleId);

    if (!patientName || !mobile) {
      return res.status(400).json({ message: 'Patient Name and Mobile are required.' });
    }

    if (!isEmergency && !isLab) {
      if (isVisiting) {
        if (!department || !appointmentDate || !slot) {
          return res.status(400).json({ message: 'Department, Appointment Date, and Slot are required for Super Speciality appointments' });
        }
      } else if (!department || !doctorId || !appointmentDate) {
        return res.status(400).json({ message: 'All required registration fields must be provided for OPD appointments' });
      }
    }

    const finalDepartment = department || (isLab ? 'Laboratory' : (isEmergency ? 'Emergency' : 'General'));
    const finalAppointmentDate = appointmentDate || new Date().toISOString().split('T')[0];
    const finalSlot = slot || (isLab ? 'Lab Walk-in' : (isEmergency ? 'Emergency' : 'Walk-in'));

    // Resolve hospital ID early to ensure consistency across schedule verification, slot checks, and visit creation
    const resolvedHospitalId = await resolveHospitalId(req);
    if (!resolvedHospitalId) {
      return res.status(403).json({
        message: 'Unable to resolve authorized hospital tenant context. Access denied.'
      });
    }

    req.hospitalId = resolvedHospitalId;
    if (req.user && !req.user.hospitalId) {
      req.user.hospitalId = resolvedHospitalId;
    }

    // Visiting Specialist verification & duplicate slot check
    // Validate appointment date against server authoritative current date in hospital timezone
    const now = new Date();
    const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const timeStr = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });
    const [h, m] = timeStr.split(':').map(Number);
    const currentMinutes = h * 60 + m;

    if (finalAppointmentDate < todayStr) {
      return res.status(400).json({ message: 'Cannot book appointments for past dates.' });
    }

    let visitingSchedule = null;
    if (isVisiting) {
      visitingSchedule = await VisitingDoctorSchedule.findOne({
        _id: reqVisitingScheduleId,
        hospitalId: resolvedHospitalId
      });
      if (!visitingSchedule || visitingSchedule.status !== 'Active') {
        return res.status(400).json({ message: 'Selected doctor schedule not found or is no longer active.' });
      }
      if (!isEmergency && !isLab && finalSlot !== 'Emergency' && finalSlot !== 'Lab Walk-in') {
        const slotBooked = await Visit.findOne({
          visitingScheduleId: visitingSchedule._id,
          appointmentDate: finalAppointmentDate,
          hospitalId: resolvedHospitalId,
          consultationStatus: { $ne: 'cancelled' },
          slot: finalSlot
        });

        if (slotBooked) {
          return res.status(400).json({ message: 'This slot is already booked for this doctor on the selected date.' });
        }
      }
    }

    // Permanent doctor verification & duplicate slot check
    let doctor = null;
    let docIdForAppt = null;
    if (!isVisiting) {
      if (doctorId) {
        doctor = await User.findOne(tenantQuery(req, { _id: doctorId }));
      }
      if (!doctor) {
        doctor = await User.findOne(tenantQuery(req, { _id: req.user._id }));
      }
      docIdForAppt = doctor?._id || req.user._id;

      if (!isEmergency && !isLab && doctorId && finalSlot !== 'Emergency' && finalSlot !== 'Lab Walk-in') {
        const slotBooked = await Visit.findOne({
          doctorId,
          appointmentDate: finalAppointmentDate,
          slot: finalSlot,
          hospitalId: resolvedHospitalId
        });

        if (slotBooked) {
          return res.status(400).json({ message: 'This slot is already booked for the selected doctor and date.' });
        }
      }
    }

    // Check if patient with this Aadhaar or Mobile number already exists (scoped to clinic if clinic role)
    const cleanAadhaar = aadhaar ? aadhaar.trim() : '';
    const cleanMobile = mobile ? mobile.trim() : '';

    let existingPatient = null;
    let clinicPatientIds = null;
    if (req.user.role === 'clinic') {
      clinicPatientIds = await getClinicPatientIds(req);
    }

    const buildExistingQuery = (baseCond) => {
      let q = tenantQuery(req, baseCond);
      if (req.user.role === 'clinic') {
        if (!clinicPatientIds || clinicPatientIds.length === 0) {
          return null;
        }
        q._id = { $in: clinicPatientIds };
      }
      return q;
    };

    // Check if patient with this Aadhaar, Mobile, or explicit ID matches existing records
    if (cleanAadhaar && cleanAadhaar.length >= 4) {
      const q = buildExistingQuery({ aadhaar: cleanAadhaar });
      if (q) {
        const aadhaarCandidates = await Patient.find(q).sort({ createdAt: -1 });
        existingPatient = aadhaarCandidates.find(p => isSamePatientName(p.patientName, patientName)) || null;
      }
    }
    if (!existingPatient && cleanMobile && cleanMobile.length >= 4) {
      const q = buildExistingQuery({ mobile: cleanMobile });
      if (q) {
        const mobileCandidates = await Patient.find(q).sort({ createdAt: -1 });
        existingPatient = mobileCandidates.find(p => isSamePatientName(p.patientName, patientName)) || null;
      }
    }
    if (!existingPatient && req.body.patientId && mongoose.Types.ObjectId.isValid(req.body.patientId)) {
      const q = buildExistingQuery({ _id: req.body.patientId });
      if (q) {
        const directPatient = await Patient.findOne(q);
        if (directPatient && isSamePatientName(directPatient.patientName, patientName)) {
          existingPatient = directPatient;
        }
      }
    }
    if (!existingPatient && req.body.uhid) {
      const q = buildExistingQuery({ uhid: req.body.uhid.trim() });
      if (q) {
        const directPatient = await Patient.findOne(q);
        if (directPatient && isSamePatientName(directPatient.patientName, patientName)) {
          existingPatient = directPatient;
        }
      }
    }

    let patient;
    let uhid;
    let isExistingPatient = false;
    let visitNumber = 1;



    if (existingPatient) {
      patient = existingPatient;
      let updated = false;
      if (category && patient.category !== category) { patient.category = category; updated = true; }
      if (referralSource && patient.referralSource !== String(referralSource).trim()) { patient.referralSource = String(referralSource).trim(); updated = true; }
      if (cleanMobile && patient.mobile !== cleanMobile) { patient.mobile = cleanMobile; updated = true; }
      if (cleanAddress && (!patient.address || patient.address === 'Not specified')) { patient.address = cleanAddress; updated = true; }
      if (cleanAadhaar && patient.aadhaar !== cleanAadhaar) { patient.aadhaar = cleanAadhaar; updated = true; }
      if (!patient.hospitalId && resolvedHospitalId) { patient.hospitalId = resolvedHospitalId; updated = true; }
      if (updated) await patient.save();

      uhid = existingPatient.uhid;
      isExistingPatient = true;

      const visitCount = await Visit.countDocuments(
        tenantQuery(req, { patientId: existingPatient._id })
      );
      visitNumber = visitCount + 1;
    } else {
      uhid = await generateUhid(cleanAadhaar);

      const mlcFlag = Boolean(req.body?.isMlc);
      const mlcMarkerName = req.user?.doctorName || req.user?.username || 'Staff';

      patient = new Patient({
        hospitalId: resolvedHospitalId,
        uhid,
        patientName,
        mobile: cleanMobile,
        address: cleanAddress,
        dob: cleanDob,
        gender: cleanGender,
        aadhaar: cleanAadhaar,
        category: category || 'General',
        referralSource: referralSource ? String(referralSource).trim() : '',
        createdBy: req.user._id,
        isMlc: mlcFlag,
        mlcMarkedBy: mlcFlag ? req.user._id : null,
        mlcMarkedByName: mlcFlag ? mlcMarkerName : '',
        mlcMarkedAt: mlcFlag ? new Date() : null
      });

      await patient.save();
      visitNumber = 1;
    }

    if (req.body.skipVisit === true) {
      return res.status(201).json({
        message: isExistingPatient ? 'Existing patient resolved' : 'Patient created successfully',
        patient: {
          ...patient.toObject(),
          patientId: patient._id,
          uhid: patient.uhid
        },
        isExistingPatient
      });
    }

    // Generate registration number
    const registrationNumber = await generateRegistrationNumber(resolvedHospitalId);

    // Generate appointment number (per doctor/specialist + department + date)
    const apptDoctorId = isVisiting ? visitingSchedule._id : docIdForAppt;
    const { appointmentNumber, appointmentDateSeq } = await generateAppointmentNumber(
      resolvedHospitalId, apptDoctorId, finalDepartment, finalAppointmentDate
    );

    // Determine visit type
    let finalVisitType = isEmergency ? 'Emergency' : (visitType || (isLab ? 'Lab' : 'OPD'));
    if (finalVisitType === 'Super Speciality OPD') {
      finalVisitType = 'OPD';
    }
    if (department && department.toLowerCase().trim() === 'same day care') {
      finalVisitType = 'Same Day Treatment';
    } else if (isLab) {
      finalVisitType = 'Lab';
    }

    // Process OPD Billing fields (allow custom OPD fee for both regular and visiting specialists)
    const defaultDoctorFee = isVisiting ? (visitingSchedule.consultationFee !== undefined && Number(visitingSchedule.consultationFee) >= 0 ? Number(visitingSchedule.consultationFee) : 0) : (doctor?.opdFees || 0);
    let parsedGrossFee = (reqOpdFee !== undefined && reqOpdFee !== null && reqOpdFee !== '')
      ? Math.max(0, Number(reqOpdFee) || 0)
      : defaultDoctorFee;

    let discountType = ['amount', 'percent'].includes(reqDiscountType) ? reqDiscountType : 'none';
    let discountValue = Math.max(0, Number(reqDiscountValue) || 0);

    let calculatedDiscountAmount = 0;
    if (discountType === 'percent') {
      calculatedDiscountAmount = Number(((parsedGrossFee * Math.min(100, discountValue)) / 100).toFixed(2));
    } else if (discountType === 'amount') {
      calculatedDiscountAmount = Math.min(parsedGrossFee, discountValue);
    }

    let netOpdFee = Math.max(0, Number((parsedGrossFee - calculatedDiscountAmount).toFixed(2)));
    let paymentStatus = reqPaymentStatus === 'Not Paid' ? 'Not Paid' : 'Paid';
    const paymentMode = paymentStatus === 'Not Paid' ? 'Pending' : (reqPaymentMode || 'Cash');
    const billNumber = `OPD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    let splitPaymentsData = undefined;
    let mixedPaymentsData = undefined;
    if (paymentStatus === 'Paid' && (paymentMode === 'Split' || paymentMode === 'Split Payment' || paymentMode === 'Cash + UPI' || paymentMode === 'Mixed Payment')) {
      const mode1 = reqSplitPayments?.mode1 || (Array.isArray(reqMixedPayments) && reqMixedPayments[0]?.method) || 'Cash';
      const amount1 = parseFloat(reqSplitPayments?.amount1 !== undefined ? reqSplitPayments.amount1 : (Array.isArray(reqMixedPayments) && reqMixedPayments[0]?.amount)) || 0;
      const mode2 = reqSplitPayments?.mode2 || (Array.isArray(reqMixedPayments) && reqMixedPayments[1]?.method) || 'UPI';
      const amount2 = parseFloat(reqSplitPayments?.amount2 !== undefined ? reqSplitPayments.amount2 : (Array.isArray(reqMixedPayments) && reqMixedPayments[1]?.amount)) || 0;

      const cashAmt = parseFloat(reqSplitPayments?.cash !== undefined ? reqSplitPayments.cash : (Array.isArray(reqMixedPayments) ? reqMixedPayments.find(p => p.method === 'Cash')?.amount : 0)) || (mode1 === 'Cash' ? amount1 : (mode2 === 'Cash' ? amount2 : 0));
      const upiAmt = parseFloat(reqSplitPayments?.upi !== undefined ? reqSplitPayments.upi : (Array.isArray(reqMixedPayments) ? reqMixedPayments.find(p => p.method === 'UPI')?.amount : 0)) || (mode1 === 'UPI' ? amount1 : (mode2 === 'UPI' ? amount2 : 0));

      splitPaymentsData = {
        cash: cashAmt,
        upi: upiAmt,
        mode1,
        amount1,
        mode2,
        amount2
      };
      mixedPaymentsData = (Array.isArray(reqMixedPayments) && reqMixedPayments.length > 0) ? reqMixedPayments : [
        { method: mode1, amount: amount1 },
        { method: mode2, amount: amount2 }
      ];
    }

    // Create a Visit record
    // Evaluate OPD Slip Validity & Revisit status for returning patients
    let visitIsRevisit = false;
    let visitRevisitType = 'None';
    let visitDaysSinceLastPaid = null;
    let visitValidityDaysApplied = 0;

    if (isExistingPatient && finalVisitType === 'OPD') {
      const slipValidity = await computeSlipValidityStatus(resolvedHospitalId, patient._id, patient.uhid);
      visitValidityDaysApplied = slipValidity.validityDays;
      visitDaysSinceLastPaid = slipValidity.daysSinceLastPaidVisit;
      if (slipValidity.isFreeRevisit) {
        visitIsRevisit = true;
        visitRevisitType = 'Free Revisit';
        parsedGrossFee = 0;
        discountType = 'none';
        discountValue = 0;
        calculatedDiscountAmount = 0;
        netOpdFee = 0;
        paymentStatus = 'Paid';
      } else if (slipValidity.hasPreviousPaidVisit) {
        visitIsRevisit = true;
        visitRevisitType = 'Revisit Billed';
      }
    }

    const visit = new Visit({
      hospitalId: resolvedHospitalId,
      patientId: patient._id,
      uhid: patient.uhid,
      registrationNumber,
      registrationDate: new Date(),
      visitType: finalVisitType,
      department: finalDepartment,
      doctorId: isVisiting ? null : docIdForAppt,
      isVisitingDoctor: isVisiting,
      visitingScheduleId: isVisiting ? visitingSchedule._id : null,
      visitingDoctorName: isVisiting ? visitingSchedule.doctorName : '',
      doctorName: isVisiting ? visitingSchedule.doctorName : (doctor?.doctorName || doctor?.username || ''),
      rmoDoctorName: req.body?.rmoDoctorName ? String(req.body.rmoDoctorName).trim() : '',
      appointmentDate: finalAppointmentDate,
      slot: finalSlot,
      appointmentNumber,
      appointmentDateSeq,
      appointmentDept: finalDepartment,
      appointmentDoctorId: apptDoctorId,
      visitNumber,
      demographics: {
        weight: weight || undefined,
        height: height || undefined,
        bloodPressure: bloodPressure ? String(bloodPressure).replace(/[^0-9/]/g, '').trim() || undefined : undefined,
        temperature: temperature || undefined,
        cvs: (cvs && typeof cvs === 'string' && cvs.trim()) ? cvs.trim() : undefined,
        respiratoryRate: (respiratoryRate !== undefined && respiratoryRate !== '' && respiratoryRate !== null) ? Number(respiratoryRate) : ((rr !== undefined && rr !== '' && rr !== null) ? Number(rr) : undefined),
        pulseRate: (pulseRate !== undefined && pulseRate !== '' && pulseRate !== null) ? Number(pulseRate) : ((pr !== undefined && pr !== '' && pr !== null) ? Number(pr) : ((pulse !== undefined && pulse !== '' && pulse !== null) ? Number(pulse) : undefined)),
        pulse: (pulseRate !== undefined && pulseRate !== '' && pulseRate !== null) ? Number(pulseRate) : ((pr !== undefined && pr !== '' && pr !== null) ? Number(pr) : ((pulse !== undefined && pulse !== '' && pulse !== null) ? Number(pulse) : undefined)),
        perAbdomen: (perAbdomen && typeof perAbdomen === 'string' && perAbdomen.trim()) ? perAbdomen.trim() : ((pa && typeof pa === 'string' && pa.trim()) ? pa.trim() : undefined),
        bilateralChest: (bilateralChest && typeof bilateralChest === 'string' && bilateralChest.trim()) ? bilateralChest.trim() : undefined,
        spo2: (spo2 !== undefined && spo2 !== '' && spo2 !== null) ? Number(spo2) : undefined,
        rbs: (rbs !== undefined && rbs !== '' && rbs !== null) ? Number(rbs) : undefined
      },
      opdFee: parsedGrossFee,
      discountType,
      discountValue,
      discountAmount: calculatedDiscountAmount,
      netOpdFee,
      paymentStatus,
      paymentMode,
      splitPayments: splitPaymentsData,
      mixedPayments: mixedPaymentsData,
      billNumber,
      isRevisit: visitIsRevisit,
      revisitType: visitRevisitType,
      daysSinceLastPaidVisit: visitDaysSinceLastPaid,
      validityDaysApplied: visitValidityDaysApplied,
      createdBy: req.user._id
    });

    await visit.save();

    // If Same Day Treatment, also create an SDT record
    let sameDayTreatmentRecord = null;
    if (finalVisitType === 'Same Day Treatment') {
      const age = dob ? Math.floor((new Date() - new Date(dob)) / (365.25 * 24 * 60 * 60 * 1000)) : null;

      // Get default price from settings
      let defaultPrice = 300; // default fallback for 'Minor Injury'
      try {
        const settings = await IpdAdminSettings.findOne(tenantQuery(req));
        let foundPrice = null;
        if (settings?.sameDayCareCategories) {
          for (const cat of settings.sameDayCareCategories) {
            const sub = cat.subServices.find(s => s.name.toLowerCase() === 'minor injury');
            if (sub) {
              foundPrice = sub.price;
              break;
            }
          }
        }
        if (foundPrice === null && settings?.sameDayTreatmentPrices) {
          const service = settings.sameDayTreatmentPrices.find(s => s.name === 'Minor Injury');
          if (service) foundPrice = service.price;
        }
        if (foundPrice !== null) defaultPrice = foundPrice;
      } catch (e) { /* ignore */ }

      sameDayTreatmentRecord = new SameDayTreatment({
        hospitalId: resolvedHospitalId,
        patientId: patient._id,
        patientName: patient.patientName,
        uhid: patient.uhid,
        mobile: patient.mobile,
        gender: patient.gender,
        age,
        treatmentType: '', // Empty, no longer default to 'Minor Injury'
        treatmentDate: new Date(),
        diagnosis: '',
        status: 'Draft',
        price: 0,
        isFixedPrice: true,
        createdBy: req.user._id,
        updatedBy: req.user._id,
        assignedStaffId: doctor._id,
        assignedStaffName: doctor.doctorName || doctor.username
      });

      await sameDayTreatmentRecord.save();

      // Link SDT record to the visit
      visit.sameDayTreatmentId = sameDayTreatmentRecord._id;
      await visit.save();
    }

    // Build a combined response object for the frontend
    const responseData = {
      _id: visit._id,
      uhid: patient.uhid,
      hospitalId: patient.hospitalId,
      patientName: patient.patientName,
      mobile: patient.mobile,
      address: patient.address,
      dob: patient.dob,
      gender: patient.gender,
      aadhaar: patient.aadhaar,
      department: visit.department,
      doctorName: isVisiting ? visitingSchedule.doctorName : (doctor?.doctorName || doctor?.username || ''),
      rmoDoctorName: visit.rmoDoctorName || '',
      isVisitingDoctor: isVisiting,
      visitingScheduleId: isVisiting ? visitingSchedule._id : null,
      visitingDoctorName: isVisiting ? visitingSchedule.doctorName : '',
      doctorId: isVisiting ? {
        _id: visitingSchedule._id,
        doctorName: visitingSchedule.doctorName,
        username: visitingSchedule.doctorName,
        opdFees: visitingSchedule.consultationFee,
        isVisitingDoctor: true
      } : (doctor ? {
        _id: doctor._id,
        doctorName: doctor.doctorName,
        username: doctor.username,
        opdFees: doctor.opdFees
      } : visit.doctorId),
      appointmentDate: visit.appointmentDate,
      slot: visit.slot,
      appointmentNumber: visit.appointmentNumber,
      registrationNumber: visit.registrationNumber,
      registrationDate: visit.registrationDate,
      visitType: visit.visitType,
      consultationStatus: visit.consultationStatus,
      demographics: visit.demographics,
      visitNumber: visit.visitNumber,
      patientId: patient._id,
      createdAt: visit.createdAt,
      isExistingPatient,
      sameDayTreatmentId: sameDayTreatmentRecord?._id || null,
      opdFee: visit.opdFee,
      discountType: visit.discountType,
      discountValue: visit.discountValue,
      discountAmount: visit.discountAmount,
      netOpdFee: visit.netOpdFee,
      paymentStatus: visit.paymentStatus,
      paymentMode: visit.paymentMode,
      splitPayments: visit.splitPayments,
      mixedPayments: visit.mixedPayments,
      billNumber: visit.billNumber
    };

    const message = isExistingPatient
      ? `Patient registered under existing UHID: ${uhid} — ${finalVisitType} Visit #${visitNumber} (${registrationNumber})`
      : `New patient registered with UHID: ${uhid} — ${finalVisitType} (${registrationNumber})`;

    res.status(201).json({
      message,
      patient: responseData,
      isExistingPatient,
      existingUhid: isExistingPatient ? uhid : null
    });
  } catch (error) {
    console.error('Create Patient Error:', error);
    if (error.code === 11000) {
      if (error.keyPattern?.visitingScheduleId || (error.message && error.message.includes('visitingScheduleId'))) {
        return res.status(409).json({ message: 'This slot was just booked by another patient. Please select another slot.' });
      }
      if (error.keyPattern?.registrationNumber) {
        return res.status(409).json({ message: 'Registration number collision occurred. Please retry registration.' });
      }
    }
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Get all patients or search patients (with role-based filtering)
// @route   GET /api/patients
// @access  Private
const getPatients = async (req, res) => {
  try {
    const { search, excludeCompleted, sameDayCareOnly, page = 1, limit = 20 } = req.query;
    let query = tenantQuery(req);

    // Role-based filtering
    if (req.user.role === 'doctor') {
      const doctorVisits = await Visit.find(tenantQuery(req, await getDoctorVisitFilter(req)))
        .select('patientId');
      const pendingIpdPatientIds = await require('../models/IpdReferral').distinct('patientId', tenantQuery(req, {
        referredByDoctor: req.user._id,
        status: 'Pending'
      }));
      const pendingIpdPatientIdSet = new Set(pendingIpdPatientIds.map(id => String(id)));
      const patientIds = [...new Set(doctorVisits.map(v => v.patientId.toString()))]
        .filter(id => !pendingIpdPatientIdSet.has(id));
      query = { ...query, _id: { $in: patientIds } };
    } else if (req.user.role === 'clinic') {
      const clinicPatientIds = await getClinicPatientIds(req);
      query = { ...query, _id: { $in: clinicPatientIds || [] } };
    }

    if (sameDayCareOnly === 'true') {
      let sdtQuery = tenantQuery(req);
      let visitQuery = {
        $or: [
          { department: { $regex: /^same day care$/i } },
          { visitType: 'Same Day Treatment' }
        ]
      };

      if (req.user.role === 'doctor') {
        sdtQuery.assignedStaffId = req.user._id;
        visitQuery = { $and: [visitQuery, await getDoctorVisitFilter(req)] };
      }

      const sdtPatientIds = await SameDayTreatment.find(sdtQuery).distinct('patientId');
      const sdtVisitPatientIds = await Visit.find(tenantQuery(req, visitQuery)).distinct('patientId');

      const allowedPatientIds = [...new Set([
        ...sdtPatientIds.map(id => id.toString()),
        ...sdtVisitPatientIds.map(id => id.toString())
      ])];

      if (query._id) {
        const intersection = query._id.$in.filter(id => allowedPatientIds.includes(id));
        query._id = { $in: intersection };
      } else {
        query._id = { $in: allowedPatientIds };
      }
    }

    if (search) {
      query = {
        ...query,
        $or: [
          { uhid: { $regex: search, $options: 'i' } },
          { mobile: { $regex: search, $options: 'i' } },
          { patientName: { $regex: search, $options: 'i' } }
        ]
      };
    }

    const patients = await Patient.find(query).sort({ createdAt: -1 });

    const MlcCase = require('../models/MlcCase');
    const patIds = patients.map(p => p._id);
    const mlcCases = patIds.length > 0
      ? await MlcCase.find({ hospitalId: req.user.hospitalId, patientId: { $in: patIds } })
        .select('patientId status isSigned mlcNumber')
        .lean()
      : [];
    const mlcByPatient = new Map();
    for (const mc of mlcCases) {
      if (mc.patientId && !mlcByPatient.has(String(mc.patientId))) {
        mlcByPatient.set(String(mc.patientId), mc);
      }
    }

    const patientsWithVisits = await Promise.all(
      patients.map(async (pat) => {
        const linkedMlc = mlcByPatient.get(String(pat._id)) || null;
        const isMlcFlagged = Boolean(pat.isMlc || linkedMlc);
        let mlcDocStatus = null;
        if (linkedMlc) {
          mlcDocStatus = (linkedMlc.isSigned || linkedMlc.status === 'Closed') ? 'Completed' : 'In Progress';
        } else if (isMlcFlagged) {
          mlcDocStatus = 'Documentation Pending';
        }
        const latestVisitQuery = { patientId: pat._id, ...(req.user.role === 'doctor' ? await getDoctorVisitFilter(req) : {}) };
        const latestVisit = await Visit.findOne(tenantQuery(req, latestVisitQuery))
          .populate('doctorId', 'doctorName username department opdFees')
          .populate('createdBy', 'username doctorName role')
          .sort({ createdAt: -1 });

        const Prescription = require('../models/Prescription');
        const hasPrescription = latestVisit
          ? await Prescription.exists(tenantQuery(req, { patientId: pat._id, visitId: latestVisit._id }))
          : false;

        const pDoc = latestVisit?.doctorId;
        const grossFee = latestVisit?.opdFee !== undefined && latestVisit?.opdFee !== null && latestVisit?.opdFee > 0
          ? latestVisit.opdFee
          : (pDoc?.opdFees !== undefined && pDoc?.opdFees !== null ? pDoc.opdFees : 0);
        const discountAmount = latestVisit?.discountAmount !== undefined && latestVisit?.discountAmount !== null ? latestVisit.discountAmount : 0;
        const netFee = latestVisit?.netOpdFee !== undefined && latestVisit?.netOpdFee !== null && latestVisit?.netOpdFee > 0
          ? latestVisit.netOpdFee
          : (grossFee > 0 ? Math.max(0, grossFee - discountAmount) : (latestVisit?.netOpdFee || 0));

        return {
          ...pat.toObject(),
          isMlc: isMlcFlagged,
          mlcDocStatus,
          department: latestVisit?.department || '',
          doctorId: latestVisit?.doctorId || null,
          appointmentDate: latestVisit?.appointmentDate || '',
          slot: latestVisit?.slot || '',
          appointmentNumber: latestVisit?.appointmentNumber || null,
          registrationNumber: latestVisit?.registrationNumber || '',
          visitType: latestVisit?.visitType || 'OPD',
          consultationStatus: latestVisit?.consultationStatus || 'pending',
          hasPrescription: !!hasPrescription,
          registeredBy: latestVisit?.createdBy ? (latestVisit.createdBy.doctorName || latestVisit.createdBy.username) : 'N/A',
          opdFee: grossFee,
          discountType: latestVisit?.discountType || 'none',
          discountValue: latestVisit?.discountValue || 0,
          discountAmount: discountAmount,
          netOpdFee: netFee,
          paymentStatus: latestVisit?.paymentStatus || 'Paid',
          paymentMode: latestVisit?.paymentMode || 'Cash',
          splitPayments: latestVisit?.splitPayments || null,
          mixedPayments: latestVisit?.mixedPayments || [],
          billNumber: latestVisit?.billNumber || null
        };
      })
    );

    let result = patientsWithVisits;
    if (excludeCompleted === 'true') {
      result = patientsWithVisits.filter(pat => pat.consultationStatus !== 'completed');
    }

    if (req.query.page || req.query.limit) {
      if (serviceCategory && String(serviceCategory).trim()) {
      const catTerm = String(serviceCategory).trim();
      const catRegex = { $regex: `^${catTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' };
      const LabBill = require('../models/LabBill');
      const matchingCatBills = await LabBill.find(tenantQuery(req, {
        status: { $ne: 'Cancelled' },
        'items.category': catRegex
      })).select('billNo labId patientId').lean();

      const catBillNos = matchingCatBills.flatMap(b => [b.billNo, b.labId].filter(Boolean));
      const catPatientIds = matchingCatBills.map(b => b.patientId).filter(Boolean);
      const catOr = [];
      if (catBillNos.length > 0) catOr.push({ billNumber: { $in: catBillNos } });
      if (catPatientIds.length > 0) catOr.push({ patientId: { $in: catPatientIds } });
      if (catOr.length === 0) {
        return res.status(200).json({
          registrations: [],
          totalRecords: 0,
          totalPages: 1,
          currentPage: 1,
          stats: { totalToday: 0, totalMonth: 0, totalFiltered: 0 }
        });
      }
      query.$and = query.$and || [];
      query.$and.push({
        $or: [{ visitType: 'Lab' }, { slot: 'Lab Walk-in' }, { department: { $regex: /lab/i } }],
        $or_cat: undefined
      });
      // Replace dummy $or_cat cleanly:
      query.$and.pop();
      query.$and.push({ $or: [{ visitType: 'Lab' }, { slot: 'Lab Walk-in' }, { department: { $regex: /lab/i } }] });
      query.$and.push({ $or: catOr });
    }

    const currentPage = Math.max(1, parseInt(page) || 1);
      const limitVal = Math.max(1, parseInt(limit) || 20);
      const totalRecords = result.length;
      const totalPages = Math.ceil(totalRecords / limitVal) || 1;
      const paginated = result.slice((currentPage - 1) * limitVal, currentPage * limitVal);

      return res.status(200).json({
        patients: paginated,
        page: currentPage,
        pageSize: limitVal,
        totalRecords,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1
      });
    }

    res.status(200).json(result);
  } catch (error) {
    console.error('Get Patients Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get patient by ID
// @route   GET /api/patients/:id
// @access  Private
const getPatientById = async (req, res) => {
  try {
    const patient = await Patient.findOne(tenantQuery(req, { _id: req.params.id }));
    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    if (req.user.role === 'doctor') {
      if (!await doctorOwnsPatient(req, patient._id)) {
        return res.status(403).json({ message: 'You are not authorized to access this patient' });
      }
    }

    const latestVisitQuery = { patientId: patient._id, ...(req.user.role === 'doctor' ? await getDoctorVisitFilter(req) : {}) };
    const latestVisit = await Visit.findOne(tenantQuery(req, latestVisitQuery))
      .populate('doctorId', 'doctorName username department')
      .populate('createdBy', 'username doctorName role')
      .sort({ createdAt: -1 });

    const IpdAdmission = require('../models/IpdAdmission');
    const latestIpdAdmission = await IpdAdmission.findOne(
      tenantQuery(req, { patientId: patient._id })
    ).sort({ createdAt: -1 });
    const isDischarged = latestIpdAdmission?.status === 'Discharged';

    let patientAge = patient.age ?? '';
    if (patient.dob) {
      const d = new Date(patient.dob);
      if (!isNaN(d.getTime())) {
        const nowD = new Date();
        let yrs = nowD.getFullYear() - d.getFullYear();
        let mos = nowD.getMonth() - d.getMonth();
        if (nowD.getDate() < d.getDate()) mos -= 1;
        if (mos < 0) {
          yrs -= 1;
        }
        patientAge = Math.max(0, yrs);
      }
    }

    const responseData = {
      ...patient.toObject(),
      age: patientAge,
      department: latestVisit?.department || '',
      doctorId: latestVisit?.doctorId || (latestVisit?.isVisitingDoctor ? {
        _id: latestVisit.visitingScheduleId,
        doctorName: latestVisit.doctorName || latestVisit.visitingDoctorName,
        username: latestVisit.doctorName || latestVisit.visitingDoctorName,
        opdFees: latestVisit.consultationFee || latestVisit.opdFee || 0,
        isVisitingDoctor: true
      } : null),
      doctorName: latestVisit?.isVisitingDoctor ? (latestVisit.doctorName || latestVisit.visitingDoctorName) : (latestVisit?.doctorId?.doctorName || latestVisit?.doctorId?.username || latestVisit?.doctorName || ''),
      isVisitingDoctor: latestVisit?.isVisitingDoctor || false,
      visitingScheduleId: latestVisit?.visitingScheduleId || null,
      visitingDoctorName: latestVisit?.visitingDoctorName || '',
      speciality: latestVisit?.speciality || '',
      appointmentDate: latestVisit?.appointmentDate || '',
      slot: latestVisit?.slot || '',
      appointmentNumber: latestVisit?.appointmentNumber || null,
      registrationNumber: latestVisit?.registrationNumber || '',
      visitType: latestVisit?.visitType || 'OPD',
      consultationStatus: latestVisit?.consultationStatus || 'pending',
      demographics: latestVisit?.demographics || null,
      isDischarged,
      registeredBy: latestVisit?.createdBy ? (latestVisit.createdBy.doctorName || latestVisit.createdBy.username) : 'N/A',
      opdFee: latestVisit?.opdFee !== undefined ? latestVisit.opdFee : (latestVisit?.doctorId?.opdFees || 0),
      discountType: latestVisit?.discountType || 'none',
      discountValue: latestVisit?.discountValue || 0,
      discountAmount: latestVisit?.discountAmount || 0,
      netOpdFee: latestVisit?.netOpdFee !== undefined ? latestVisit.netOpdFee : (latestVisit?.opdFee || 0),
      paymentStatus: latestVisit?.paymentStatus || 'Paid',
      paymentMode: latestVisit?.paymentMode || 'Cash',
      splitPayments: latestVisit?.splitPayments || null,
      mixedPayments: latestVisit?.mixedPayments || [],
      billNumber: latestVisit?.billNumber || null
    };

    res.status(200).json(responseData);
  } catch (error) {
    console.error('Get Patient By ID Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get visits for a patient (visit history)
// @route   GET /api/patients/:id/visits
// @access  Private
const getPatientVisits = async (req, res) => {
  try {
    if (!await doctorOwnsPatient(req, req.params.id)) {
      return res.status(403).json({ message: 'You are not authorized to access this patient' });
    }
    const visitsQuery = { patientId: req.params.id, ...(req.user.role === 'doctor' ? await getDoctorVisitFilter(req) : {}) };
    const visits = await Visit.find(tenantQuery(req, visitsQuery))
      .populate('doctorId', 'doctorName username department')
      .sort({ createdAt: -1 });

    const formattedVisits = visits.map(v => {
      const vObj = v.toObject();
      if (v.isVisitingDoctor) {
        vObj.doctorId = vObj.doctorId || {
          _id: v.visitingScheduleId,
          doctorName: v.doctorName || v.visitingDoctorName,
          username: v.doctorName || v.visitingDoctorName,
          isVisitingDoctor: true
        };
      }
      return vObj;
    });

    res.status(200).json(formattedVisits);
  } catch (error) {
    console.error('Get Patient Visits Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get all registrations/visits with filters and statistics
// @route   GET /api/patients/registrations/list
// @access  Private
const getRegistrations = async (req, res) => {
  try {
    const { fromDate, toDate, uhid, registrationNumber, patientName, department, doctorId, search, filter, paymentMode, visitType, serviceCategory, referralSource, creditFilter, page = 1, limit = 20 } = req.query;
    let query = tenantQuery(req);

    const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
    const formatLocalYmd = (dt) => {
      const ist = new Date(dt.getTime() + IST_OFFSET_MS);
      const y = ist.getUTCFullYear();
      const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
      const day = String(ist.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };
    const parseLocalDayStart = (str) => {
      const clean = String(str || '').trim().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
        return new Date(`${clean}T00:00:00.000+05:30`);
      }
      return new Date(str);
    };
    const parseLocalDayEnd = (str) => {
      const clean = String(str || '').trim().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
        return new Date(`${clean}T23:59:59.999+05:30`);
      }
      return new Date(str + 'T23:59:59.999');
    };

    const d = new Date();
    const todayStr = formatLocalYmd(d);
    d.setDate(d.getDate() + 1);
    const tomorrowStr = formatLocalYmd(d);

    if (filter === 'previous') {
      query.appointmentDate = { $lt: todayStr };
    } else if (filter === 'today') {
      query.appointmentDate = { $regex: `^${todayStr}` };
    } else if (filter === 'upcoming') {
      query.appointmentDate = { $gte: tomorrowStr };
    } else if (filter === 'completed') {
      query.consultationStatus = 'completed';
    } else if (fromDate || toDate) {
      query.registrationDate = {};
      if (fromDate) query.registrationDate.$gte = parseLocalDayStart(fromDate);
      if (toDate) query.registrationDate.$lte = parseLocalDayEnd(toDate);
    }

    if (uhid) query.uhid = { $regex: uhid.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    if (registrationNumber) query.registrationNumber = { $regex: registrationNumber.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    if (department) query.department = department;
    if (creditFilter === 'credit') {
      query.paymentStatus = 'Not Paid';
    } else if (creditFilter === 'partial') {
      query.paymentStatus = 'Partial';
    } else if (creditFilter === 'settled') {
      query.paymentStatus = 'Paid';
    } else if (creditFilter === 'collections') {
      query.paymentStatus = { $in: ['Paid', 'Partial'] };
    }
    if (visitType) {
      const vt = visitType.trim().toLowerCase();
      if (vt === 'lab') {
        query.$and = (query.$and || []).concat([{
          $or: [{ visitType: 'Lab' }, { department: /^Laboratory$/i }]
        }]);
      } else if (vt === 'opd') {
        query.$and = (query.$and || []).concat([{
          visitType: { $in: ['OPD', 'Super Speciality OPD'] },
          department: { $not: /^Laboratory$/i }
        }]);
      }
    }
    if (referralSource) {
      const refPatients = await Patient.find(
        tenantQuery(req, { referralSource: referralSource.trim() })
      ).select('_id');
      const refPatientIds = refPatients.map((p) => p._id);
      query.$and = (query.$and || []).concat([{ patientId: { $in: refPatientIds } }]);
    }
    if (paymentMode) {
      const mode = paymentMode.trim();
      if (/^split/i.test(mode)) {
        query.paymentMode = { $in: ['Split', 'Split Payment', 'Cash + UPI', 'Mixed Payment', /^split/i] };
      } else {
        query.paymentMode = { $regex: `^${mode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' };
      }
    }
    if (doctorId) query.doctorId = doctorId;
    if (req.user.role === 'clinic') {
      query.$or = [{ createdBy: req.user._id }, { doctorId: req.user._id }];
    }

    // Unified search across Patient Name, UHID, and Registration Number (or legacy patientName)
    if (search || patientName) {
      const searchTerm = (search || patientName || '').trim();
      const escapedTerm = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      let pQuery = tenantQuery(req, {
        $or: [
          { patientName: { $regex: escapedTerm, $options: 'i' } },
          { uhid: { $regex: escapedTerm, $options: 'i' } },
          { mobile: { $regex: escapedTerm, $options: 'i' } }
        ]
      });
      if (req.user.role === 'clinic') {
        const clinicPatientIds = await getClinicPatientIds(req);
        pQuery._id = { $in: clinicPatientIds || [] };
      }
      const matchingPatients = await Patient.find(pQuery).select('_id');
      const matchedPatientIds = matchingPatients.map(p => p._id);

      if (search) {
        // Multi-field search for single search bar: matches Registration #, UHID, or Patient ID
        const searchConditions = [
          { registrationNumber: { $regex: escapedTerm, $options: 'i' } },
          { uhid: { $regex: escapedTerm, $options: 'i' } }
        ];
        if (matchedPatientIds.length > 0) {
          searchConditions.push({ patientId: { $in: matchedPatientIds } });
        }

        if (query.$or) {
          const existingOr = query.$or;
          delete query.$or;
          query.$and = (query.$and || []).concat([
            { $or: existingOr },
            { $or: searchConditions }
          ]);
        } else {
          query.$or = searchConditions;
        }
      } else {
        query.patientId = { $in: matchedPatientIds };
      }
    }

    // Statistics (IST-aligned so 12:00 AM - 5:30 AM IST registrations are included on UTC servers)
    const today = parseLocalDayStart(todayStr);
    const tomorrow = parseLocalDayStart(tomorrowStr);
    const monthStart = parseLocalDayStart(`${todayStr.slice(0, 7)}-01`);

    const tenantQ = req.user.hospitalId ? { hospitalId: req.user.hospitalId } : {};
    if (req.user.role === 'clinic') {
      tenantQ.$or = [{ createdBy: req.user._id }, { doctorId: req.user._id }];
    }

    const statsBaseQuery = { ...tenantQ };
    if (doctorId) statsBaseQuery.doctorId = doctorId;
    if (department) statsBaseQuery.department = department;
    if (paymentMode) statsBaseQuery.paymentMode = query.paymentMode;
    if (uhid) statsBaseQuery.uhid = query.uhid;
    if (registrationNumber) statsBaseQuery.registrationNumber = query.registrationNumber;
    if (query.patientId) statsBaseQuery.patientId = query.patientId;
    if (query.$or) statsBaseQuery.$or = query.$or;
    if (query.$and) statsBaseQuery.$and = query.$and;

    const castAggregateMatch = (m) => {
      const casted = { ...m };
      if (casted.hospitalId && typeof casted.hospitalId === 'string' && mongoose.Types.ObjectId.isValid(casted.hospitalId)) {
        casted.hospitalId = new mongoose.Types.ObjectId(casted.hospitalId);
      }
      if (casted.doctorId && typeof casted.doctorId === 'string' && mongoose.Types.ObjectId.isValid(casted.doctorId)) {
        casted.doctorId = new mongoose.Types.ObjectId(casted.doctorId);
      }
      return casted;
    };

    const countDistinctUhid = async (matchQuery) => {
      const resAgg = await Visit.aggregate([
        { $match: castAggregateMatch(matchQuery) },
        {
          $group: {
            _id: {
              $cond: [
                { $and: [{ $ne: ['$uhid', null] }, { $ne: ['$uhid', ''] }] },
                '$uhid',
                '$_id'
              ]
            }
          }
        },
        { $count: 'count' }
      ]);
      return resAgg[0]?.count || 0;
    };

    const [totalToday, totalMonth, totalUniqueFiltered, totalCount, revisitFreeToday, revisitBilledToday, revisitFreeTotal, revisitBilledTotal] = await Promise.all([
      countDistinctUhid({ ...statsBaseQuery, registrationDate: { $gte: today, $lt: tomorrow } }),
      countDistinctUhid({ ...statsBaseQuery, registrationDate: { $gte: monthStart } }),
      countDistinctUhid(query),
      Visit.countDocuments(query),
      Visit.countDocuments({ ...statsBaseQuery, registrationDate: { $gte: today, $lt: tomorrow }, revisitType: 'Free Revisit' }),
      Visit.countDocuments({ ...statsBaseQuery, registrationDate: { $gte: today, $lt: tomorrow }, revisitType: 'Revisit Billed' }),
      Visit.countDocuments({ ...query, revisitType: 'Free Revisit' }),
      Visit.countDocuments({ ...query, revisitType: 'Revisit Billed' })
    ]);

    if (serviceCategory && String(serviceCategory).trim()) {
      const catTerm = String(serviceCategory).trim();
      const catRegex = { $regex: `^${catTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' };
      const LabBill = require('../models/LabBill');
      const matchingCatBills = await LabBill.find(tenantQuery(req, {
        status: { $ne: 'Cancelled' },
        'items.category': catRegex
      })).select('billNo labId patientId').lean();

      const catBillNos = matchingCatBills.flatMap(b => [b.billNo, b.labId].filter(Boolean));
      const catPatientIds = matchingCatBills.map(b => b.patientId).filter(Boolean);
      const catOr = [];
      if (catBillNos.length > 0) catOr.push({ billNumber: { $in: catBillNos } });
      if (catPatientIds.length > 0) catOr.push({ patientId: { $in: catPatientIds } });
      if (catOr.length === 0) {
        return res.status(200).json({
          registrations: [],
          totalRecords: 0,
          totalPages: 1,
          currentPage: 1,
          stats: { totalToday: 0, totalMonth: 0, totalFiltered: 0 }
        });
      }
      query.$and = query.$and || [];
      query.$and.push({
        $or: [{ visitType: 'Lab' }, { slot: 'Lab Walk-in' }, { department: { $regex: /lab/i } }],
        $or_cat: undefined
      });
      // Replace dummy $or_cat cleanly:
      query.$and.pop();
      query.$and.push({ $or: [{ visitType: 'Lab' }, { slot: 'Lab Walk-in' }, { department: { $regex: /lab/i } }] });
      query.$and.push({ $or: catOr });
    }

    const currentPage = Math.max(1, parseInt(page) || 1);
    const limitVal = Math.max(1, parseInt(limit) || 20);
    const skip = (currentPage - 1) * limitVal;
    const visits = await Visit.find(query)
      .populate('patientId', 'patientName mobile gender aadhaar category address dob')
      .populate('doctorId', 'doctorName username opdFees department')
      .sort({ registrationDate: -1 })
      .skip(skip)
      .limit(limitVal);

    // Fetch linked consultation follow-up dates for doctor-assigned follow-ups
    const Consultation = require('../models/Consultation');
    const visitIds = visits.map(v => v._id);
    const consultations = await Consultation.find(
      tenantQuery(req, { visitId: { $in: visitIds } })
    ).select('visitId followUpDate');

    const consultationMap = {};
    consultations.forEach(c => {
      if (c.visitId && c.followUpDate) {
        consultationMap[c.visitId.toString()] = c.followUpDate;
      }
    });

    const unlinkedVisitPatientIds = visits
      .filter(v => !v.followUpDate && !consultationMap[v._id.toString()] && v.patientId?._id)
      .map(v => v.patientId._id);

    let patientConsultationMap = {};
    if (unlinkedVisitPatientIds.length > 0) {
      const patientConsults = await Consultation.find(
        tenantQuery(req, { patientId: { $in: unlinkedVisitPatientIds }, followUpDate: { $exists: true, $ne: null, $ne: '' } })
      ).sort({ createdAt: -1 });
      patientConsults.forEach(c => {
        if (c.patientId && !patientConsultationMap[c.patientId.toString()]) {
          patientConsultationMap[c.patientId.toString()] = c.followUpDate;
        }
      });
    }

    // Fetch patient due balances from Billing
    const Billing = require('../models/Billing');
    const patientIds = visits.map(v => v.patientId?._id).filter(Boolean);
    const uhids = visits.map(v => v.uhid).filter(Boolean);

    const firstVisitDateMap = {};
    if (patientIds.length > 0) {
      const firstVisits = await Visit.aggregate([
        { $match: tenantQuery(req, { patientId: { $in: patientIds } }) },
        { $group: { _id: '$patientId', firstVisitDate: { $min: '$registrationDate' } } }
      ]);
      firstVisits.forEach(fv => {
        if (fv._id) firstVisitDateMap[fv._id.toString()] = fv.firstVisitDate;
      });
    }

    const patientDueMap = {};
    if (patientIds.length > 0 || uhids.length > 0) {
      const dues = await Billing.aggregate([
        {
          $match: tenantQuery(req, {
            $or: [
              { patientId: { $in: patientIds } },
              { uhid: { $in: uhids } }
            ],
            status: 'Final',
            dueAmount: { $gt: 0 }
          })
        },
        {
          $group: {
            _id: '$patientId',
            uhid: { $first: '$uhid' },
            totalDue: { $sum: '$dueAmount' }
          }
        }
      ]);

      dues.forEach(d => {
        if (d._id) patientDueMap[d._id.toString()] = d.totalDue;
        if (d.uhid) patientDueMap[d.uhid] = d.totalDue;
      });
    }

    // Resolve lab bill amounts for Laboratory visits
    const LabBill = require('../models/LabBill');
    const labVisits = visits.filter(v =>
      v.visitType === 'Lab' ||
      v.slot === 'Lab Walk-in' ||
      (v.department && v.department.toLowerCase().includes('lab'))
    );

    const labBillLookup = {};
    if (labVisits.length > 0) {
      try {
        const labPatientIds = labVisits.map(v => v.patientId?._id || v.patientId).filter(Boolean);
        const labBillNos = labVisits.map(v => v.billNumber).filter(Boolean);

        const [matchedBilling, matchedLabBills] = await Promise.all([
          Billing.find(tenantQuery(req, {
            $or: [
              ...(labBillNos.length > 0 ? [{ billNo: { $in: labBillNos } }, { invoiceNo: { $in: labBillNos } }] : []),
              { patientId: { $in: labPatientIds }, billType: 'Lab' }
            ]
          })).sort({ createdAt: -1 }).lean(),
          LabBill.find(tenantQuery(req, {
            $or: [
              ...(labBillNos.length > 0 ? [{ billNo: { $in: labBillNos } }, { labId: { $in: labBillNos } }] : []),
              { patientId: { $in: labPatientIds } }
            ]
          })).sort({ createdAt: -1 }).lean()
        ]);

        labVisits.forEach(v => {
          const vKey = v._id.toString();
          const pIdStr = (v.patientId?._id || v.patientId)?.toString();
          const vBillNo = v.billNumber;
          const vDateStr = v.appointmentDate || (v.registrationDate ? new Date(v.registrationDate).toISOString().split('T')[0] : null);

          let foundBill = null;
          if (vBillNo) {
            foundBill = matchedBilling.find(b => b.billNo === vBillNo || b.invoiceNo === vBillNo) ||
              matchedLabBills.find(b => b.billNo === vBillNo || b.labId === vBillNo);
          }
          if (!foundBill && pIdStr) {
            foundBill = matchedBilling.find(b => {
              if (b.patientId?.toString() !== pIdStr) return false;
              const bDateStr = b.createdAt ? new Date(b.createdAt).toISOString().split('T')[0] : null;
              return bDateStr === vDateStr;
            }) || matchedLabBills.find(b => {
              if (b.patientId?.toString() !== pIdStr) return false;
              const bDateStr = b.createdAt ? new Date(b.createdAt).toISOString().split('T')[0] : null;
              return bDateStr === vDateStr;
            });

            if (!foundBill) {
              foundBill = matchedBilling.find(b => b.patientId?.toString() === pIdStr) ||
                matchedLabBills.find(b => b.patientId?.toString() === pIdStr);
            }
          }

          if (foundBill) {
            const amt = foundBill.grandTotal !== undefined ? foundBill.grandTotal : (foundBill.totalAmount !== undefined ? foundBill.totalAmount : (foundBill.amountPaid || 0));
            const gross = foundBill.subtotal !== undefined ? foundBill.subtotal : (foundBill.baseAmount || amt);
            const resolvedBillNo = foundBill.billNo || foundBill.invoiceNo || foundBill.labId || null;
            const matchedLb = matchedLabBills.find(lb =>
              lb._id.toString() === foundBill._id?.toString() ||
              (resolvedBillNo && (lb.billNo === resolvedBillNo || lb.labId === resolvedBillNo))
            );
            const resolvedPaid = Number(
              matchedLb?.paidAmount ?? foundBill.paidAmount ?? foundBill.amountPaid ?? (v.paidAmount !== undefined ? v.paidAmount : 0)
            ) || 0;
            const resolvedDue = Number(
              matchedLb?.dueAmount !== undefined
                ? matchedLb.dueAmount
                : (foundBill.dueAmount !== undefined ? foundBill.dueAmount : Math.max(0, Number(amt || 0) - resolvedPaid))
            ) || 0;
            const resolvedPayStatus = resolvedDue <= 0 ? 'Paid' : (resolvedPaid > 0 ? 'Partial' : 'Unpaid');
            const rawItems = Array.isArray(foundBill.testDetails) && foundBill.testDetails.length > 0
              ? foundBill.testDetails
              : (Array.isArray(foundBill.tests) && foundBill.tests.length > 0
                ? foundBill.tests
                : (Array.isArray(foundBill.items) ? foundBill.items : []));
            const investigations = rawItems.map(item => (
              typeof item === 'string'
                ? item
                : (item.testName || item.title || item.itemName || item.name || item.description || '')
            )).filter(Boolean);
            const itemizedTests = rawItems.map((item, idx) => {
              if (typeof item === 'string') return { sno: idx + 1, name: item, amount: 0 };
              return {
                sno: idx + 1,
                name: item.testName || item.title || item.itemName || item.name || item.description || 'Investigation',
                amount: Number(item.finalPrice ?? item.totalAmount ?? item.basePrice ?? item.price ?? item.amount ?? item.total ?? 0)
              };
            });
            const labCategories = Array.from(new Set(
              rawItems.map(it => (typeof it === 'object' && it?.category ? String(it.category).trim().toUpperCase() : '')).filter(Boolean)
            ));
            labBillLookup[vKey] = {
              netFee: amt,
              grossFee: gross,
              paidAmount: resolvedPaid,
              dueAmount: resolvedDue,
              paymentStatus: resolvedPayStatus,
              labBillId: matchedLb?._id || null,
              isIpd: Boolean(matchedLb?.isIpd),
              ipdNumber: matchedLb?.ipdNumber || '',
              billNumber: resolvedBillNo,
              paymentMode: (resolvedPaid <= 0 && resolvedDue > 0) ? 'Credit' : (foundBill.paymentMode || null),
              investigations,
              labCategories,
              billDetails: {
                billNo: resolvedBillNo,
                labBillId: matchedLb?._id || null,
                tests: itemizedTests,
                totalAmount: Number(amt) || 0,
                grossAmount: Number(gross) || 0,
                discountAmount: Number(foundBill.discountAmount ?? foundBill.discount ?? 0),
                amountPaid: resolvedPaid,
                balanceDue: resolvedDue,
                paymentStatus: resolvedPayStatus,
                paymentMode: (resolvedPaid <= 0 && resolvedDue > 0) ? 'Credit' : (foundBill.paymentMode || 'Cash'),
                referredBy: foundBill.referredBy || v.doctorName || 'Self',
                receivedBy: foundBill.receivedByName || foundBill.createdByName || '',
                billDate: foundBill.createdAt || foundBill.billDate || v.registrationDate
              }
            };

            // Auto-heal legacy lab visits with 0 net fee in database
            if ((!v.netOpdFee || v.netOpdFee === 0) && amt > 0) {
              Visit.updateOne(
                { _id: v._id, netOpdFee: 0 },
                {
                  $set: {
                    netOpdFee: amt,
                    opdFee: gross,
                    grossOpdFee: gross,
                    ...(resolvedBillNo ? { billNumber: resolvedBillNo } : {})
                  }
                }
              ).exec().catch(() => { });
            }
          }
        });
      } catch (err) {
        console.warn('Lab bills enrichment error:', err.message);
      }
    }

    // Enrich with patient data & follow-up information
    const enriched = visits.map(v => {
      let effectiveFollowUpDate = v.followUpDate || null;
      let effectiveFollowUpSource = v.followUpSource || null;
      let effectiveFollowUpRemarks = v.followUpRemarks || '';

      if (v.followUpSource === 'reception') {
        effectiveFollowUpDate = v.followUpDate || null;
        effectiveFollowUpSource = v.followUpDate ? 'reception' : null;
        effectiveFollowUpRemarks = v.followUpRemarks || '';
      } else {
        const docFollowUp = consultationMap[v._id.toString()] || (v.patientId?._id ? patientConsultationMap[v.patientId._id.toString()] : null);
        if (docFollowUp) {
          effectiveFollowUpDate = docFollowUp;
          effectiveFollowUpSource = 'doctor';
        } else if (v.followUpDate) {
          effectiveFollowUpDate = v.followUpDate;
          effectiveFollowUpSource = v.followUpSource || 'doctor';
        }
      }

      const pIdStr = v.patientId?._id ? v.patientId._id.toString() : null;
      const dueAmt = (pIdStr && patientDueMap[pIdStr] !== undefined) ? patientDueMap[pIdStr] : (patientDueMap[v.uhid] || 0);

      const isLab = (v.visitType === 'Lab' || v.slot === 'Lab Walk-in' || (v.department && v.department.toLowerCase().includes('lab')));
      const labInfo = isLab ? labBillLookup[v._id.toString()] : null;

      const pDoc = v.doctorId;
      const isFreeRev = v.revisitType === 'Free Revisit';
      let grossFee = isFreeRev
        ? 0
        : (v.opdFee !== undefined && v.opdFee !== null && v.opdFee > 0
            ? v.opdFee
            : (pDoc?.opdFees !== undefined && pDoc?.opdFees !== null ? pDoc.opdFees : 0));
      const discountAmount = isFreeRev ? 0 : (v.discountAmount !== undefined && v.discountAmount !== null ? v.discountAmount : 0);
      let netFee = isFreeRev
        ? 0
        : (v.netOpdFee !== undefined && v.netOpdFee !== null && v.netOpdFee > 0
            ? v.netOpdFee
            : (grossFee > 0 ? Math.max(0, grossFee - discountAmount) : (v.netOpdFee || 0)));

      if (isLab && netFee <= 0 && labInfo && labInfo.netFee > 0) {
        netFee = labInfo.netFee;
        if (grossFee <= 0) grossFee = labInfo.grossFee;
      }

      const resolvedPaidAmount = isLab && labInfo
        ? labInfo.paidAmount
        : (v.paymentStatus === 'Paid'
            ? netFee
            : v.paymentStatus === 'Partial'
              ? Number(v.paidAmount || 0)
              : 0);
      const resolvedBillDueAmount = isLab && labInfo
        ? labInfo.dueAmount
        : (v.paymentStatus === 'Not Paid'
            ? netFee
            : v.paymentStatus === 'Partial'
              ? Math.max(0, netFee - resolvedPaidAmount)
              : 0);
      const resolvedBillPayStatus = (v.isRefunded || v.paymentStatus === 'Refunded')
        ? 'Refunded'
        : (resolvedBillDueAmount <= 0 ? 'Paid' : (resolvedPaidAmount > 0 ? 'Partial' : 'Unpaid'));

      const paymentModeVal = (resolvedPaidAmount <= 0 && resolvedBillDueAmount > 0)
        ? 'Credit'
        : ((isLab && labInfo?.paymentMode && (!v.paymentMode || v.paymentMode === 'Pending' || v.paymentMode === 'Credit'))
            ? labInfo.paymentMode
            : (v.paymentMode || 'Cash'));

      const billNoVal = v.billNumber || (isLab && labInfo?.billNumber) || null;

      return {
        _id: v._id,
        registrationNumber: v.registrationNumber,
        registrationDate: v.registrationDate,
        visitType: v.visitType,
        uhid: v.uhid,
        patientName: v.patientId?.patientName || '',
        mobile: v.patientId?.mobile || '',
        gender: v.patientId?.gender || '',
        category: v.patientId?.category || 'General',
        address: v.patientId?.address || '',
        dob: v.patientId?.dob || null,
        department: isLab
          ? 'Laboratory'
          : (v.department || (v.visitType === 'Emergency' ? 'Emergency' : 'General')),
        investigations: isLab ? (labInfo?.investigations || []) : [],
        labCategories: isLab ? (labInfo?.labCategories || []) : [],
        labBillData: isLab ? (labInfo?.billDetails || null) : null,
        appointmentDate: v.appointmentDate,
        slot: v.slot,
        appointmentNumber: v.appointmentNumber,
        consultationStatus: v.consultationStatus,
        patientId: v.patientId?._id || v.patientId,
        doctorName: v.isVisitingDoctor ? (v.visitingDoctorName || v.doctorName) : (pDoc?.doctorName || pDoc?.username || v.doctorName || ''),
        isVisitingDoctor: Boolean(v.isVisitingDoctor),
        visitingScheduleId: v.visitingScheduleId || null,
        visitingDoctorName: v.visitingDoctorName || '',
        doctorId: v.isVisitingDoctor ? {
          _id: v.visitingScheduleId,
          doctorName: v.visitingDoctorName || v.doctorName,
          username: v.visitingDoctorName || v.doctorName,
          opdFees: grossFee,
          isVisitingDoctor: true
        } : (pDoc || v.doctorId),
        demographics: v.demographics,
        opdFee: grossFee,
        discountType: v.discountType || 'none',
        discountValue: v.discountValue || 0,
        discountAmount: discountAmount,
        netOpdFee: netFee,
        labFee: netFee,
        paidAmount: resolvedPaidAmount,
        billDueAmount: resolvedBillDueAmount,
        billPaymentStatus: resolvedBillPayStatus,
        labBillId: isLab ? (labInfo?.labBillId || null) : null,
        isIpdLab: isLab ? Boolean(labInfo?.isIpd) : false,
        ipdNumber: isLab ? (labInfo?.ipdNumber || '') : '',
        paymentStatus: v.paymentStatus || 'Paid',
        paymentMode: paymentModeVal,
        splitPayments: v.splitPayments || null,
        mixedPayments: v.mixedPayments || [],
        billNumber: billNoVal,
        isRefunded: Boolean(v.isRefunded || v.paymentStatus === 'Refunded'),
        refundAmount: v.refundAmount || 0,
        refundRemarks: v.refundRemarks || '',
        refundDate: v.refundDate || null,
        refundedByName: v.refundedByName || '',
        refundReceiptNo: v.refundReceiptNo || '',
        refundMode: v.refundMode || 'Cash',
        followUpDate: effectiveFollowUpDate,
        followUpSource: effectiveFollowUpSource,
        followUpRemarks: effectiveFollowUpRemarks,
        dueAmount: dueAmt,
        visitNumber: v.visitNumber || 1,
        firstVisitDate: (pIdStr && firstVisitDateMap[pIdStr]) ? firstVisitDateMap[pIdStr] : v.registrationDate,
        isRevisit: Boolean(v.isRevisit),
        revisitType: v.revisitType || 'None',
        daysSinceLastPaidVisit: v.daysSinceLastPaidVisit ?? null,
        validityDaysApplied: v.validityDaysApplied || 0
      };
    });

    const totalPages = Math.ceil(totalCount / limitVal) || 1;

    res.json({
      registrations: enriched,
      stats: {
        totalToday,
        totalMonth,
        totalFiltered: totalUniqueFiltered,
        revisitFreeToday,
        revisitBilledToday,
        revisitFreeTotal,
        revisitBilledTotal
      },
      page: currentPage,
      pageSize: limitVal,
      limit: limitVal,
      totalRecords: totalCount,
      total: totalCount,
      totalPages,
      hasNextPage: currentPage < totalPages,
      hasPreviousPage: currentPage > 1
    });
  } catch (error) {
    console.error('Get Registrations Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get visit history for a patient by UHID
// @route   GET /api/patients/registrations/history/:uhid
// @access  Private
const getVisitHistory = async (req, res) => {
  try {
    const { uhid } = req.params;
    let visitQuery = tenantQuery(req, { uhid });
    if (req.user.role === 'clinic') {
      visitQuery.$or = [{ createdBy: req.user._id }, { doctorId: req.user._id }];
    }
    const visits = await Visit.find(visitQuery)
      .populate('patientId', 'patientName mobile gender aadhaar dob address')
      .populate('doctorId', 'doctorName username')
      .sort({ registrationDate: -1 });

    const Consultation = require('../models/Consultation');
    const visitIds = visits.map(v => v._id);
    const consultations = await Consultation.find(
      tenantQuery(req, { visitId: { $in: visitIds } })
    ).select('visitId followUpDate followUpRemarks');

    const consultationMap = {};
    consultations.forEach(c => {
      if (c.visitId) {
        consultationMap[c.visitId.toString()] = c;
      }
    });

    const enrichedVisits = visits.map(v => {
      const docConsult = consultationMap[v._id.toString()];
      const effectiveDate = v.followUpDate || docConsult?.followUpDate || null;
      const effectiveSource = v.followUpSource || (docConsult?.followUpDate ? 'doctor' : null);
      const effectiveRemarks = v.followUpRemarks || docConsult?.followUpRemarks || '';

      return {
        ...v.toObject(),
        followUpDate: effectiveDate,
        followUpSource: effectiveSource,
        followUpRemarks: effectiveRemarks
      };
    });

    res.json({ visits: enrichedVisits });
  } catch (error) {
    console.error('Get Visit History Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get booked slots for a doctor on a specific date
// @route   GET /api/patients/booked-slots
// @access  Private
const getBookedSlots = async (req, res) => {
  try {
    const { doctorId, visitingScheduleId, date } = req.query;
    if ((!doctorId && !visitingScheduleId) || !date) {
      return res.status(400).json({ message: 'doctorId or visitingScheduleId, and date query parameters are required' });
    }

    const query = visitingScheduleId
      ? { visitingScheduleId, appointmentDate: date }
      : { doctorId, appointmentDate: date };

    const bookings = await Visit.find(tenantQuery(req, query)).select('slot');
    const bookedSlots = bookings.map(b => b.slot);

    res.status(200).json(bookedSlots);
  } catch (error) {
    console.error('Get Booked Slots Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Delete a patient and associated records
// @route   DELETE /api/patients/:id
// @access  Private
const deletePatient = async (req, res) => {
  try {
    const rawId = req.params.id;
    let patient = null;

    if (mongoose.Types.ObjectId.isValid(rawId)) {
      patient = await Patient.findOne(tenantQuery(req, { _id: rawId }));
      if (!patient) {
        const visit = await Visit.findOne(tenantQuery(req, { _id: rawId }));
        if (visit && visit.patientId) {
          patient = await Patient.findOne(tenantQuery(req, { _id: visit.patientId }));
        }
      }
    }

    if (!patient) {
      patient = await Patient.findOne(tenantQuery(req, { uhid: rawId }));
    }

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    const patientId = patient._id;
    const visits = await Visit.find(tenantQuery(req, { patientId }));
    const visitIds = visits.map(v => v._id);

    const deleteQuery = { patientId: { $in: [patientId, ...visitIds] } };
    const tenantDeleteQuery = tenantQuery(req, deleteQuery);

    const safeDelete = async (modelPath, query) => {
      try {
        const model = require(modelPath);
        if (model && typeof model.deleteMany === 'function') {
          await model.deleteMany(query);
        }
      } catch (e) { }
    };

    await safeDelete('../models/Consultation', tenantDeleteQuery);
    await safeDelete('../models/Prescription', tenantDeleteQuery);
    await safeDelete('../models/LabRequest', tenantDeleteQuery);
    await safeDelete('../models/LabBill', tenantDeleteQuery);
    await safeDelete('../models/Billing', tenantDeleteQuery);
    await safeDelete('../models/SameDayTreatment', tenantDeleteQuery);
    await safeDelete('../models/SdtItem', tenantDeleteQuery);
    await safeDelete('../models/PharmacyDispense', tenantDeleteQuery);
    await safeDelete('../models/PatientHistory', tenantDeleteQuery);
    await safeDelete('../models/IpdAdmission', tenantDeleteQuery);
    await safeDelete('../models/IpdDischarge', tenantDeleteQuery);
    await safeDelete('../models/IpdConsumable', tenantDeleteQuery);
    await safeDelete('../models/IpdMedicine', tenantDeleteQuery);
    await safeDelete('../models/IpdLabTest', tenantDeleteQuery);
    await safeDelete('../models/IpdReferral', tenantDeleteQuery);
    await safeDelete('../models/IpdActivityTimeline', tenantDeleteQuery);
    await safeDelete('../models/IpdOtRecord', tenantDeleteQuery);
    await safeDelete('../models/OtBooking', tenantDeleteQuery);
    await safeDelete('../models/OtDocument', tenantDeleteQuery);

    try {
      const Bed = require('../models/Bed');
      await Bed.updateMany(tenantQuery(req, { patientId }), {
        $set: {
          patientId: null,
          admissionId: null,
          status: 'Available',
          reservedAt: null,
          reservedFor: null
        }
      });
    } catch (e) { }

    await Visit.deleteMany(tenantQuery(req, { patientId }));
    await Patient.deleteOne(tenantQuery(req, { _id: patientId }));

    res.status(200).json({ message: 'Patient and related records deleted successfully' });
  } catch (error) {
    console.error('Delete Patient Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Get patient with latest prescription
// @route   GET /api/patients/:id/with-prescription
// @access  Private
const getPatientWithPrescription = async (req, res) => {
  try {
    const patient = await Patient.findOne(tenantQuery(req, { _id: req.params.id }));
    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    if (!await doctorOwnsPatient(req, patient._id)) {
      return res.status(403).json({ message: 'You are not authorized to access this patient' });
    }

    const latestVisitQuery = { patientId: req.params.id, ...(req.user.role === 'doctor' ? await getDoctorVisitFilter(req) : {}) };
    const latestVisit = await Visit.findOne(tenantQuery(req, latestVisitQuery))
      .populate('doctorId', 'doctorName username department')
      .sort({ createdAt: -1 });

    const Prescription = require('../models/Prescription');
    const Consultation = require('../models/Consultation');

    const prescriptionQuery = { patientId: req.params.id, ...(req.user.role === 'doctor' ? { $or: [{ doctorId: req.user._id }, { prescribedBy: req.user._id }] } : {}) };
    const prescription = await Prescription.findOne(tenantQuery(req, prescriptionQuery))
      .sort({ createdAt: -1 });

    const consultationQuery = { patientId: req.params.id, ...(req.user.role === 'doctor' ? await getDoctorConsultationFilter(req) : {}) };
    const consultation = await Consultation.findOne(tenantQuery(req, consultationQuery))
      .sort({ createdAt: -1 });

    const prescriptionData = prescription ? {
      diagnosisRemark: consultation?.diagnosisRemark || '',
      medicines: prescription.medicines || [],
      symptoms: consultation?.symptoms || [],
      followUpDate: consultation?.followUpDate || null
    } : null;

    const responseData = {
      ...patient.toObject(),
      department: latestVisit?.department || '',
      doctorId: latestVisit?.doctorId || null,
      appointmentDate: latestVisit?.appointmentDate || '',
      slot: latestVisit?.slot || '',
      appointmentNumber: latestVisit?.appointmentNumber || null,
      registrationNumber: latestVisit?.registrationNumber || '',
      visitType: latestVisit?.visitType || 'OPD',
      consultationStatus: latestVisit?.consultationStatus || 'pending'
    };

    res.status(200).json({ patient: responseData, prescription: prescriptionData });
  } catch (error) {
    console.error('Get Patient With Prescription Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const updatePatientDiscount = async (req, res) => {
  try {
    const { discountPercentage } = req.body;
    const { id } = req.params;

    if (discountPercentage === undefined || isNaN(discountPercentage)) {
      return res.status(400).json({ message: 'Discount percentage is required' });
    }

    const pct = parseFloat(discountPercentage);
    if (pct < 0 || pct > 100) {
      return res.status(400).json({ message: 'Discount percentage must be between 0 and 100' });
    }

    const patient = await Patient.findOneAndUpdate(
      tenantQuery(req, { _id: id }),
      { $set: { discountPercentage: pct } },
      { returnDocument: 'after' }
    );

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    res.status(200).json({
      message: 'Patient discount percentage updated successfully',
      patient
    });
  } catch (error) {
    console.error('Update Patient Discount Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Look up existing patient by Aadhaar, Mobile, or Search query
// @route   GET /api/patients/lookup
// @access  Private
const lookupPatient = async (req, res) => {
  try {
    const { aadhaar, mobile, search, pid, uhid, patientName } = req.query;
    const term = (search || '').trim();
    const cleanPid = (pid || uhid || '').trim();
    if ((!aadhaar || aadhaar.trim().length < 4) && (!mobile || mobile.trim().length < 4) && (!term || term.length < 3) && (!cleanPid || cleanPid.length < 2)) {
      return res.status(400).json({ message: 'Valid Aadhaar, Mobile number, PID, or Search term is required' });
    }

    const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const conditions = [];
    let matchedAdmission = null;

    if (cleanPid) {
      // Search by PID (admitted patients) or UHID within the logged-in hospital only (never globally)
      const pidQuery = tenantQuery(req, {
        $or: [
          { pidNumber: { $regex: escapeRegex(cleanPid), $options: 'i' } },
          { ipdNumber: { $regex: escapeRegex(cleanPid), $options: 'i' } }
        ]
      });
      const pidMatches = await IpdAdmission.find(pidQuery).sort({ createdAt: -1 }).limit(10);
      matchedAdmission = pidMatches.find(a =>
        String(a.pidNumber || '').trim().toLowerCase() === cleanPid.toLowerCase() ||
        String(a.ipdNumber || '').trim().toLowerCase() === cleanPid.toLowerCase()
      ) || pidMatches[0] || null;

      if (matchedAdmission?.patientId) {
        conditions.push({ _id: matchedAdmission.patientId });
      }
      conditions.push({ uhid: { $regex: `^${escapeRegex(cleanPid)}$`, $options: 'i' } });
      conditions.push({ uhid: { $regex: escapeRegex(cleanPid), $options: 'i' } });
    } else {
      if (aadhaar && aadhaar.trim().length >= 4) {
        conditions.push({ aadhaar: aadhaar.trim() });
      }
      if (mobile && mobile.trim().length >= 4) {
        conditions.push({ mobile: mobile.trim() });
      }
      if (term && term.length >= 3) {
        conditions.push({ uhid: { $regex: term, $options: 'i' } });
        conditions.push({ patientName: { $regex: term, $options: 'i' } });
        conditions.push({ mobile: { $regex: term, $options: 'i' } });
        matchedAdmission = await IpdAdmission.findOne(tenantQuery(req, {
          $or: [
            { ipdNumber: { $regex: term, $options: 'i' } },
            { pidNumber: { $regex: term, $options: 'i' } }
          ]
        })).sort({ createdAt: -1 });
        if (matchedAdmission?.patientId) {
          conditions.push({ _id: matchedAdmission.patientId });
        }
      }
    }

    let query = tenantQuery(req, { $or: conditions });
    if (req.user.role === 'clinic') {
      const clinicPatientIds = await getClinicPatientIds(req);
      if (!clinicPatientIds || clinicPatientIds.length === 0) {
        return res.status(200).json({ message: 'No patient found in clinic records', found: false });
      }
      query._id = { $in: clinicPatientIds };
    }

    const patients = await Patient.find(query).sort({ createdAt: -1 }).limit(10);

    if (!patients || patients.length === 0) {
      return res.status(200).json({ message: 'No patient found in records', found: false });
    }

    let patient = patients[0];
    if (patientName && patientName.trim()) {
      const exactMatch = patients.find(p => isSamePatientName(p.patientName, patientName));
      if (exactMatch) patient = exactMatch;
    }

    // Get the latest visit for this patient (for clinic role, only clinic's latest visit)
    let visitQuery = { patientId: patient._id };
    if (req.user.hospitalId) visitQuery.hospitalId = req.user.hospitalId;
    if (req.user.role === 'clinic') {
      visitQuery.$or = [{ createdBy: req.user._id }, { doctorId: req.user._id }];
    }

    const [latestVisit, firstVisit, totalVisits] = await Promise.all([
      Visit.findOne(visitQuery)
        .populate('doctorId', 'doctorName username department')
        .sort({ createdAt: -1 }),
      Visit.findOne(visitQuery)
        .select('registrationDate registrationNumber department doctorName')
        .sort({ registrationDate: 1, createdAt: 1 })
        .lean(),
      Visit.countDocuments(visitQuery)
    ]);

    const slipValidity = await computeSlipValidityStatus(req.user?.hospitalId || patient.hospitalId, patient._id, patient.uhid);

    const activeAdmission = matchedAdmission || await IpdAdmission.findOne(tenantQuery(req, {
      patientId: patient._id
    })).sort({ createdAt: -1 });
    const patientObj = patient.toObject ? patient.toObject() : { ...patient };
    if (activeAdmission) {
      patientObj.ipdNumber = activeAdmission.ipdNumber || '';
      patientObj.pidNumber = activeAdmission.pidNumber || '';
      patientObj.admissionStatus = activeAdmission.status || '';
      patientObj.isAdmitted = activeAdmission.status !== 'Discharged';
    }

    res.status(200).json({ found: true, patient: patientObj, patients, latestVisit, firstVisit, totalVisits, slipValidity });
  } catch (error) {
    console.error('Lookup Patient Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update patient details (and optional visit details)
// @route   PUT /api/patients/:id
// @access  Private
const updatePatient = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      patientName,
      mobile,
      address,
      dob,
      gender,
      aadhaar,
      category,
      referralSource,
      department,
      doctorId,
      appointmentDate,
      slot,
      visitId,
      paymentStatus,
      paymentMode,
      opdFee,
      netOpdFee,
      splitPayments,
      weight,
      height,
      bloodPressure,
      temperature,
      cvs,
      respiratoryRate,
      rr,
      pulseRate,
      pulse,
      pr,
      perAbdomen,
      pa,
      bilateralChest,
      spo2,
      rbs,
      vitals,
      demographics
    } = req.body;

    const patient = await Patient.findOne(tenantQuery(req, { _id: id }));
    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    if (patientName !== undefined) patient.patientName = patientName.trim();
    if (mobile !== undefined) patient.mobile = mobile.trim();
    if (address !== undefined) patient.address = address;
    if (dob !== undefined && dob !== '') {
      patient.dob = dob;
    } else if (req.body.age !== undefined && req.body.age !== '') {
      const parsedAge = parseInt(req.body.age, 10);
      if (!isNaN(parsedAge)) {
        const birthYear = new Date().getFullYear() - parsedAge;
        patient.dob = new Date(`${birthYear}-01-01`);
      }
    }
    if (gender !== undefined) patient.gender = gender;
    if (aadhaar !== undefined) patient.aadhaar = aadhaar ? aadhaar.trim() : '';
    if (category !== undefined) patient.category = category;

    await patient.save();

    // If visitId or visit details / vitals provided, update Visit record as well
    let targetVisit = null;
    if (visitId) {
      targetVisit = await Visit.findOne(tenantQuery(req, { _id: visitId }));
    } else {
      targetVisit = await Visit.findOne(tenantQuery(req, { patientId: id })).sort({ registrationDate: -1 });
    }

    if (targetVisit) {
      if (department !== undefined) targetVisit.department = department;
      if (doctorId !== undefined) targetVisit.doctorId = doctorId;
      if (appointmentDate !== undefined) targetVisit.appointmentDate = appointmentDate;
      if (slot !== undefined) targetVisit.slot = slot;

      if (paymentStatus !== undefined) {
        targetVisit.paymentStatus = paymentStatus;
      }
      if (paymentMode !== undefined) {
        targetVisit.paymentMode = (targetVisit.paymentStatus === 'Not Paid') ? 'Pending' : paymentMode;
      } else if (paymentStatus === 'Not Paid') {
        targetVisit.paymentMode = 'Pending';
      }
      if (opdFee !== undefined && opdFee !== '' && !isNaN(Number(opdFee))) {
        targetVisit.opdFee = Number(opdFee);
      }
      if (netOpdFee !== undefined && netOpdFee !== '' && !isNaN(Number(netOpdFee))) {
        targetVisit.netOpdFee = Number(netOpdFee);
      }
      if (targetVisit.paymentMode === 'Split' && splitPayments && typeof splitPayments === 'object') {
        const mode1 = splitPayments.mode1 || 'Cash';
        const amount1 = Number(splitPayments.amount1 || 0);
        const mode2 = splitPayments.mode2 || 'UPI';
        const amount2 = Number(splitPayments.amount2 || 0);
        targetVisit.splitPayments = {
          mode1,
          amount1,
          mode2,
          amount2,
          cash: (mode1 === 'Cash' ? amount1 : 0) + (mode2 === 'Cash' ? amount2 : 0),
          upi: (mode1 === 'UPI' ? amount1 : 0) + (mode2 === 'UPI' ? amount2 : 0)
        };
      } else if (paymentMode !== undefined && targetVisit.paymentMode !== 'Split') {
        targetVisit.splitPayments = { cash: 0, upi: 0, mode1: 'Cash', amount1: 0, mode2: 'UPI', amount2: 0 };
      }

      const rawVitals = vitals || demographics || {};
      const newWeight = weight !== undefined ? weight : rawVitals.weight;
      const newHeight = height !== undefined ? height : rawVitals.height;
      const newBP = bloodPressure !== undefined ? bloodPressure : rawVitals.bloodPressure;
      const newTemp = temperature !== undefined ? temperature : rawVitals.temperature;
      const newCvs = cvs !== undefined ? cvs : rawVitals.cvs;
      const newRR = respiratoryRate !== undefined ? respiratoryRate : (rr !== undefined ? rr : rawVitals.respiratoryRate);
      const newPR = pulseRate !== undefined ? pulseRate : (pr !== undefined ? pr : (pulse !== undefined ? pulse : (rawVitals.pulseRate || rawVitals.pulse)));
      const newPA = perAbdomen !== undefined ? perAbdomen : (pa !== undefined ? pa : rawVitals.perAbdomen);
      const newChest = bilateralChest !== undefined ? bilateralChest : rawVitals.bilateralChest;
      const newSpO2 = spo2 !== undefined ? spo2 : rawVitals.spo2;
      const newRbs = rbs !== undefined ? rbs : rawVitals.rbs;

      if (!targetVisit.demographics) targetVisit.demographics = {};
      let demographicsChanged = false;

      if (newWeight !== undefined) {
        targetVisit.demographics.weight = (newWeight !== '' && newWeight !== null) ? Number(newWeight) : undefined;
        demographicsChanged = true;
      }
      if (newHeight !== undefined) {
        targetVisit.demographics.height = (newHeight !== '' && newHeight !== null) ? Number(newHeight) : undefined;
        demographicsChanged = true;
      }
      if (newBP !== undefined) {
        targetVisit.demographics.bloodPressure = (newBP !== '' && newBP !== null)
          ? String(newBP).replace(/[^0-9/]/g, '').trim() || undefined
          : undefined;
        demographicsChanged = true;
      }
      if (newTemp !== undefined) {
        targetVisit.demographics.temperature = (newTemp !== '' && newTemp !== null) ? Number(newTemp) : undefined;
        demographicsChanged = true;
      }
      if (newCvs !== undefined) {
        targetVisit.demographics.cvs = (newCvs !== '' && newCvs !== null) ? String(newCvs).trim() : undefined;
        demographicsChanged = true;
      }
      if (newRR !== undefined) {
        targetVisit.demographics.respiratoryRate = (newRR !== '' && newRR !== null) ? Number(newRR) : undefined;
        demographicsChanged = true;
      }
      if (newPR !== undefined) {
        const parsedPR = (newPR !== '' && newPR !== null) ? Number(newPR) : undefined;
        targetVisit.demographics.pulseRate = parsedPR;
        targetVisit.demographics.pulse = parsedPR;
        demographicsChanged = true;
      }
      if (newPA !== undefined) {
        targetVisit.demographics.perAbdomen = (newPA !== '' && newPA !== null) ? String(newPA).trim() : undefined;
        demographicsChanged = true;
      }
      if (newChest !== undefined) {
        targetVisit.demographics.bilateralChest = (newChest !== '' && newChest !== null) ? String(newChest).trim() : undefined;
        demographicsChanged = true;
      }
      if (newSpO2 !== undefined) {
        targetVisit.demographics.spo2 = (newSpO2 !== '' && newSpO2 !== null) ? Number(newSpO2) : undefined;
        demographicsChanged = true;
      }
      if (newRbs !== undefined) {
        targetVisit.demographics.rbs = (newRbs !== '' && newRbs !== null) ? Number(newRbs) : undefined;
        demographicsChanged = true;
      }

      if (demographicsChanged) {
        targetVisit.markModified('demographics');
      }

      await targetVisit.save();
    }

    res.status(200).json({
      message: 'Patient details and vitals updated successfully',
      patient,
      visit: targetVisit
    });
  } catch (error) {
    console.error('Update Patient Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update visit follow-up date (set by reception)
// @route   PUT /api/patients/registrations/:id/follow-up
// @access  Private
const updateFollowUpDate = async (req, res) => {
  try {
    const { id } = req.params; // Visit ID
    const { followUpDate, followUpRemarks, noFollowUp } = req.body;

    const visit = await Visit.findOne(tenantQuery(req, { _id: id }));
    if (!visit) {
      return res.status(404).json({ message: 'Registration visit not found' });
    }

    if (noFollowUp || !followUpDate) {
      visit.followUpDate = null;
      visit.followUpSource = 'reception';
      visit.followUpRemarks = '';
    } else {
      visit.followUpDate = followUpDate.trim();
      visit.followUpSource = 'reception';
      if (followUpRemarks !== undefined) {
        visit.followUpRemarks = followUpRemarks.trim();
      }
    }

    await visit.save();

    res.status(200).json({
      message: 'Follow-up date updated successfully',
      visit: {
        _id: visit._id,
        followUpDate: visit.followUpDate,
        followUpSource: visit.followUpSource,
        followUpRemarks: visit.followUpRemarks
      }
    });
  } catch (error) {
    console.error('Update Follow Up Date Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get follow-up patients list with filtering (today, upcoming, date range, search)
// @route   GET /api/patients/registrations/follow-ups
// @access  Private
const getFollowUpPatients = async (req, res) => {
  try {
    const { filter = 'today', fromDate, toDate, search, department, page = 1, limit = 20 } = req.query;

    const todayStr = new Date().toISOString().split('T')[0];

    let visitQuery = tenantQuery(req);
    if (department) visitQuery.department = department;
    if (req.user.role === 'clinic') {
      visitQuery.createdBy = req.user._id;
    }

    const visits = await Visit.find(visitQuery)
      .populate('patientId', 'patientName mobile gender aadhaar dob address')
      .populate('doctorId', 'doctorName username')
      .sort({ registrationDate: -1 });

    const Consultation = require('../models/Consultation');
    const visitIds = visits.map(v => v._id);
    const consultations = await Consultation.find(
      tenantQuery(req, { visitId: { $in: visitIds } })
    ).select('visitId followUpDate followUpRemarks doctorId').populate('doctorId', 'doctorName username');

    const consultationMap = {};
    consultations.forEach(c => {
      if (c.visitId && c.followUpDate) {
        consultationMap[c.visitId.toString()] = {
          date: c.followUpDate,
          remarks: c.followUpRemarks || '',
          doctorName: c.doctorId?.doctorName || c.doctorId?.username || ''
        };
      }
    });

    const unlinkedVisitPatientIds = visits
      .filter(v => !v.followUpDate && !consultationMap[v._id.toString()] && v.patientId?._id)
      .map(v => v.patientId._id);

    let patientConsultationMap = {};
    if (unlinkedVisitPatientIds.length > 0) {
      const patientConsults = await Consultation.find(
        tenantQuery(req, { patientId: { $in: unlinkedVisitPatientIds }, followUpDate: { $exists: true, $ne: null, $ne: '' } })
      ).populate('doctorId', 'doctorName username').sort({ createdAt: -1 });

      patientConsults.forEach(c => {
        if (c.patientId && !patientConsultationMap[c.patientId.toString()]) {
          patientConsultationMap[c.patientId.toString()] = {
            date: c.followUpDate,
            remarks: c.followUpRemarks || '',
            doctorName: c.doctorId?.doctorName || c.doctorId?.username || ''
          };
        }
      });
    }

    let list = [];
    visits.forEach(v => {
      let fDate = null;
      let fSource = null;
      let fRemarks = '';
      let setterName = '';

      if (v.followUpSource === 'reception') {
        fDate = v.followUpDate || null;
        fSource = v.followUpDate ? 'reception' : null;
        fRemarks = v.followUpRemarks || '';
        setterName = 'Reception';
      } else {
        const docConsult = consultationMap[v._id.toString()] || (v.patientId?._id ? patientConsultationMap[v.patientId._id.toString()] : null);
        if (docConsult?.date) {
          fDate = docConsult.date;
          fSource = 'doctor';
          fRemarks = docConsult.remarks || v.followUpRemarks || '';
          setterName = docConsult.doctorName ? `Dr. ${docConsult.doctorName}` : 'Doctor';
        } else if (v.followUpDate) {
          fDate = v.followUpDate;
          fSource = v.followUpSource || 'doctor';
          fRemarks = v.followUpRemarks || '';
          setterName = v.doctorId?.doctorName ? `Dr. ${v.doctorId.doctorName}` : 'Doctor';
        }
      }

      if (fDate) {
        list.push({
          _id: v._id,
          registrationNumber: v.registrationNumber,
          registrationDate: v.registrationDate,
          uhid: v.uhid,
          patientId: v.patientId?._id,
          patientName: v.patientId?.patientName || '',
          mobile: v.patientId?.mobile || '',
          gender: v.patientId?.gender || '',
          aadhaar: v.patientId?.aadhaar || '',
          address: v.patientId?.address || '',
          department: v.department,
          doctorId: v.doctorId?._id,
          doctorName: v.doctorId?.doctorName || v.doctorId?.username || '',
          followUpDate: fDate,
          followUpSource: fSource,
          followUpRemarks: fRemarks,
          setterName: setterName,
          consultationStatus: v.consultationStatus
        });
      }
    });

    // Remove duplicates (keep latest per patient)
    const uniqueMap = {};
    list.forEach(item => {
      const key = item.patientId ? item.patientId.toString() : item.uhid;
      if (!uniqueMap[key] || new Date(item.registrationDate) > new Date(uniqueMap[key].registrationDate)) {
        uniqueMap[key] = item;
      }
    });

    let result = Object.values(uniqueMap);

    const normalizeDate = (d) => {
      if (!d) return '';
      if (typeof d === 'string') return d.split('T')[0];
      if (d instanceof Date) return d.toISOString().split('T')[0];
      try {
        return new Date(d).toISOString().split('T')[0];
      } catch (e) {
        return String(d).split('T')[0];
      }
    };

    // Calculate stats
    const todayCount = result.filter(item => normalizeDate(item.followUpDate) === todayStr).length;
    const upcomingCount = result.filter(item => normalizeDate(item.followUpDate) >= todayStr).length;
    const totalCount = result.length;

    // Apply Filter
    if (filter === 'today') {
      result = result.filter(item => normalizeDate(item.followUpDate) === todayStr);
    } else if (filter === 'upcoming') {
      result = result.filter(item => normalizeDate(item.followUpDate) >= todayStr);
    } else if (filter === 'range' && (fromDate || toDate)) {
      result = result.filter(item => {
        const itemDateStr = normalizeDate(item.followUpDate);
        if (fromDate && itemDateStr < fromDate) return false;
        if (toDate && itemDateStr > toDate) return false;
        return true;
      });
    }

    if (search && search.trim() !== '') {
      const q = search.trim().toLowerCase();
      result = result.filter(item =>
        item.patientName.toLowerCase().includes(q) ||
        item.uhid.toLowerCase().includes(q) ||
        item.mobile.includes(q) ||
        item.doctorName.toLowerCase().includes(q) ||
        item.setterName.toLowerCase().includes(q)
      );
    }

    result.sort((a, b) => new Date(a.followUpDate) - new Date(b.followUpDate));

    if (serviceCategory && String(serviceCategory).trim()) {
      const catTerm = String(serviceCategory).trim();
      const catRegex = { $regex: `^${catTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' };
      const LabBill = require('../models/LabBill');
      const matchingCatBills = await LabBill.find(tenantQuery(req, {
        status: { $ne: 'Cancelled' },
        'items.category': catRegex
      })).select('billNo labId patientId').lean();

      const catBillNos = matchingCatBills.flatMap(b => [b.billNo, b.labId].filter(Boolean));
      const catPatientIds = matchingCatBills.map(b => b.patientId).filter(Boolean);
      const catOr = [];
      if (catBillNos.length > 0) catOr.push({ billNumber: { $in: catBillNos } });
      if (catPatientIds.length > 0) catOr.push({ patientId: { $in: catPatientIds } });
      if (catOr.length === 0) {
        return res.status(200).json({
          registrations: [],
          totalRecords: 0,
          totalPages: 1,
          currentPage: 1,
          stats: { totalToday: 0, totalMonth: 0, totalFiltered: 0 }
        });
      }
      query.$and = query.$and || [];
      query.$and.push({
        $or: [{ visitType: 'Lab' }, { slot: 'Lab Walk-in' }, { department: { $regex: /lab/i } }],
        $or_cat: undefined
      });
      // Replace dummy $or_cat cleanly:
      query.$and.pop();
      query.$and.push({ $or: [{ visitType: 'Lab' }, { slot: 'Lab Walk-in' }, { department: { $regex: /lab/i } }] });
      query.$and.push({ $or: catOr });
    }

    const currentPage = Math.max(1, parseInt(page) || 1);
    const limitVal = Math.max(1, parseInt(limit) || 20);
    const totalRecords = result.length;
    const totalPages = Math.ceil(totalRecords / limitVal) || 1;
    const paginated = result.slice((currentPage - 1) * limitVal, currentPage * limitVal);

    res.json({
      followUps: paginated,
      stats: {
        todayCount,
        upcomingCount,
        totalCount
      },
      page: currentPage,
      pageSize: limitVal,
      totalRecords,
      totalPages,
      hasNextPage: currentPage < totalPages,
      hasPreviousPage: currentPage > 1
    });
  } catch (error) {
    console.error('Get Follow Up Patients Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get patient's linked ABDM care contexts and consent status
// @route   GET /api/patients/:id/abdm-care-contexts
const getPatientAbdmCareContexts = async (req, res) => {
  try {
    const patient = await Patient.findById(req.params.id);
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient not found' });
    }

    const AbdmCareContext = require('../models/AbdmCareContext');
    const AbdmConsent = require('../models/AbdmConsent');

    const careContexts = await AbdmCareContext.find({
      $or: [
        { patientId: patient._id },
        { patientUhid: patient.uhid }
      ]
    }).sort({ linkedAt: -1, createdAt: -1 }).lean();

    const consents = await AbdmConsent.find({
      $or: [
        { patientAbha: patient.abhaAddress },
        { patientUhid: patient.uhid }
      ]
    }).sort({ grantedAt: -1, createdAt: -1 }).lean();

    res.json({
      success: true,
      patient: {
        uhid: patient.uhid,
        patientName: patient.patientName,
        abhaNumber: patient.abhaNumber,
        abhaAddress: patient.abhaAddress,
        abhaStatus: patient.abhaStatus,
        abhaVerificationStatus: patient.abhaVerificationStatus
      },
      careContexts,
      consents
    });
  } catch (error) {
    console.error('Error fetching ABDM care contexts:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Trigger HIP Care Context Linking for Patient
// @route   POST /api/patients/:id/abdm-link
const triggerPatientAbdmLink = async (req, res) => {
  try {
    const patient = await Patient.findById(req.params.id);
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient not found' });
    }

    if (!patient.abhaAddress && !patient.abhaNumber) {
      return res.status(400).json({ success: false, message: 'Patient does not have an ABHA Address or ABHA Number' });
    }

    const { visitRegNumber } = req.body;
    if (!visitRegNumber) {
      return res.status(400).json({ success: false, message: 'visitRegNumber / record reference is required' });
    }

    const m2HipLinkingService = require('../modules/abdm-m2/services/m2HipLinkingService');
    const birthYear = patient.dob ? new Date(patient.dob).getFullYear() : 1990;

    const result = await m2HipLinkingService.requestLinkToken({
      abhaNumber: patient.abhaNumber,
      abhaAddress: patient.abhaAddress,
      name: patient.patientName,
      gender: patient.gender,
      yearOfBirth: birthYear,
      patientUhid: patient.uhid,
      visitRegNumber
    });

    res.json({
      success: true,
      message: 'HIP Care Context linking initiated with ABDM Gateway',
      result
    });
  } catch (error) {
    console.error('Error triggering ABDM link:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Process refund for patient registration/visit at reception
// @route   POST /api/patients/registrations/:id/refund
// @access  Private
const refundPatientRegistration = async (req, res) => {
  try {
    const { id } = req.params;
    const { remark, refundAmount, refundMode } = req.body;

    if (!remark || !remark.trim()) {
      return res.status(400).json({ message: 'Refund remark / reason is required.' });
    }

    const visit = await Visit.findOne(tenantQuery(req, { _id: id }))
      .populate('patientId', 'patientName mobile uhid address gender dob aadhaar category')
      .populate('doctorId', 'doctorName username opdFees department');

    if (!visit) {
      return res.status(404).json({ message: 'Registration record not found.' });
    }

    if (visit.isRefunded || visit.paymentStatus === 'Refunded') {
      return res.status(400).json({ message: 'This registration has already been refunded.' });
    }

    const maxFee = visit.netOpdFee !== undefined && visit.netOpdFee !== null
      ? visit.netOpdFee
      : (visit.opdFee || 0);

    let parsedAmount = refundAmount !== undefined && refundAmount !== null && refundAmount !== ''
      ? Number(refundAmount)
      : maxFee;

    if (isNaN(parsedAmount) || parsedAmount < 0) {
      return res.status(400).json({ message: 'Valid refund amount is required.' });
    }

    if (maxFee > 0 && parsedAmount > maxFee) {
      return res.status(400).json({ message: `Refund amount cannot exceed the paid OPD fee of ₹${maxFee}.` });
    }

    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomSeq = Math.floor(1000 + Math.random() * 9000);
    const refundReceiptNo = `REF-${todayStr}-${randomSeq}`;
    const userStaffName = req.user.doctorName || req.user.username || 'Receptionist';

    visit.paymentStatus = 'Refunded';
    visit.isRefunded = true;
    visit.refundAmount = parsedAmount;
    visit.refundRemarks = remark.trim();
    visit.refundDate = new Date();
    visit.refundedBy = req.user._id;
    visit.refundedByName = userStaffName;
    visit.refundReceiptNo = refundReceiptNo;
    visit.refundMode = refundMode || visit.paymentMode || 'Cash';

    await visit.save();

    // Check if an associated Billing document exists to adjust amountPaid and audit trail
    const Billing = require('../models/Billing');
    const linkedBill = await Billing.findOne(tenantQuery(req, {
      $or: [
        { 'items.sourceId': visit._id },
        { billNo: visit.billNumber },
        { invoiceNo: visit.billNumber }
      ]
    }));

    if (linkedBill) {
      linkedBill.amountPaid = Math.max(0, (linkedBill.amountPaid || 0) - parsedAmount);
      if (parsedAmount >= (linkedBill.grandTotal || 0)) {
        linkedBill.paymentStatus = 'Cancelled';
      }
      linkedBill.auditTrail = linkedBill.auditTrail || [];
      linkedBill.auditTrail.push({
        action: 'Reception Refund Processed',
        performedBy: req.user._id,
        performedByName: userStaffName,
        timestamp: new Date(),
        remarks: `Refund of ₹${parsedAmount} issued at reception. Reason: ${remark.trim()}`
      });
      await linkedBill.save();
    }

    res.status(200).json({
      success: true,
      message: `Refund of ₹${parsedAmount.toFixed(2)} processed successfully`,
      visit,
      refundDetails: {
        refundReceiptNo,
        refundAmount: parsedAmount,
        refundRemarks: remark.trim(),
        refundDate: visit.refundDate,
        refundMode: visit.refundMode,
        refundedByName: userStaffName,
        patientName: visit.patientId?.patientName,
        uhid: visit.uhid,
        registrationNumber: visit.registrationNumber,
        billNumber: visit.billNumber,
        originalFee: maxFee,
        department: visit.department,
        doctorName: visit.doctorId?.doctorName || visit.doctorId?.username
      }
    });
  } catch (error) {
    console.error('Process Refund Error:', error);
    res.status(500).json({ message: error.message || 'Server error while processing refund' });
  }
};

// @desc    Get Daily Cash Closing summary (actual received money only; unpaid credit excluded)
// @route   GET /api/patients/daily-cash-closing
// @access  Private
const getDailyCashClosing = async (req, res) => {
  try {
    const AdvancePayment = require('../models/AdvancePayment');
    const LabBill = require('../models/LabBill');

    const todayStr = new Date().toLocaleDateString('sv-SE');
    const fromDateStr = (req.query.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(req.query.fromDate))
      ? req.query.fromDate
      : ((req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)) ? req.query.date : todayStr);
    const toDateStr = (req.query.toDate && /^\d{4}-\d{2}-\d{2}$/.test(req.query.toDate))
      ? req.query.toDate
      : fromDateStr;

    const parseTime = (tStr, defH, defM) => {
      if (tStr && /^\d{1,2}:\d{2}$/.test(String(tStr).trim())) {
        const [h, m] = String(tStr).trim().split(':').map(Number);
        if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return [h, m];
      }
      return [defH, defM];
    };

    const [fH, fM] = parseTime(req.query.fromTime, 0, 0);
    const [tH, tM] = parseTime(req.query.toTime, 23, 59);

    const [fy, fm, fd] = fromDateStr.split('-').map(Number);
    const [ty, tm, td] = toDateStr.split('-').map(Number);
    const parsedStartIso = req.query.startIso ? new Date(req.query.startIso) : null;
    const parsedEndIso = req.query.endIso ? new Date(req.query.endIso) : null;
    const startOfDay = (parsedStartIso && !isNaN(parsedStartIso.getTime()))
      ? parsedStartIso
      : new Date(fy, fm - 1, fd, fH, fM, 0, 0);
    const endOfDay = (parsedEndIso && !isNaN(parsedEndIso.getTime()))
      ? parsedEndIso
      : new Date(ty, tm - 1, td, tH, tM, 59, 999);

    const baseTenant = tenantQuery(req);

    const [opdVisits, advances, labBills] = await Promise.all([
      Visit.find({
        ...baseTenant,
        visitType: { $ne: 'Lab' },
        registrationDate: { $gte: startOfDay, $lte: endOfDay }
      }).lean(),
      AdvancePayment.find({
        ...baseTenant,
        createdAt: { $gte: startOfDay, $lte: endOfDay }
      }).lean(),
      LabBill.find({
        ...baseTenant,
        status: { $ne: 'Cancelled' },
        $or: [
          { createdAt: { $gte: startOfDay, $lte: endOfDay } },
          { 'payments.date': { $gte: startOfDay, $lte: endOfDay } }
        ]
      }).lean()
    ]);

    const classify = (mode) => {
      const m = String(mode || '').toLowerCase();
      if (m.includes('upi')) return 'upi';
      if (m.includes('cash')) return 'cash';
      return 'other';
    };

    const makeBucket = () => ({ cash: 0, upi: 0, other: 0, total: 0 });
    const opd = makeBucket();
    const advance = makeBucket();
    const lab = makeBucket();

    const addToBucket = (bucket, mode, amt) => {
      const val = Number(amt || 0);
      if (val <= 0) return;
      const key = classify(mode);
      bucket[key] += val;
      bucket.total += val;
    };

    opdVisits.forEach((v) => {
      if (v.slot === 'Lab Walk-in' || (v.department && v.department.toLowerCase().includes('lab'))) return;
      let netPaid = 0;
      if (v.paymentStatus === 'Paid') {
        netPaid = Number(v.netOpdFee || 0);
      } else if (v.paymentStatus === 'Partial') {
        netPaid = Number(v.paidAmount || 0);
      } else if (v.paymentStatus === 'Refunded' || v.isRefunded) {
        const paidFee = Number(v.netOpdFee || 0);
        const refAmt = v.refundAmount !== undefined && v.refundAmount !== null ? Number(v.refundAmount) : paidFee;
        netPaid = Math.max(0, paidFee - refAmt);
      }
      if (netPaid <= 0) return;

      if (v.splitPayments && (Number(v.splitPayments.cash || 0) > 0 || Number(v.splitPayments.upi || 0) > 0)) {
        addToBucket(opd, 'Cash', v.splitPayments.cash);
        addToBucket(opd, 'UPI', v.splitPayments.upi);
      } else {
        addToBucket(opd, v.paymentMode || 'Cash', netPaid);
      }
    });

    advances.forEach((adv) => {
      addToBucket(advance, adv.paymentMode || 'Cash', adv.amount);
    });

    let creditPendingTotal = 0;
    let creditBillsCount = 0;

    labBills.forEach((lb) => {
      const createdInDay = lb.createdAt && new Date(lb.createdAt) >= startOfDay && new Date(lb.createdAt) <= endOfDay;
      if (createdInDay && Number(lb.dueAmount || 0) > 0) {
        creditPendingTotal += Number(lb.dueAmount || 0);
        creditBillsCount += 1;
      }

      if (Array.isArray(lb.payments) && lb.payments.length > 0) {
        lb.payments.forEach((p) => {
          const pDate = p.date ? new Date(p.date) : new Date(lb.createdAt);
          if (pDate >= startOfDay && pDate <= endOfDay) {
            addToBucket(lab, p.paymentMethod || 'Cash', p.amount);
          }
        });
      } else if (createdInDay && Number(lb.paidAmount || 0) > 0) {
        addToBucket(lab, 'Cash', lb.paidAmount);
      }
    });

    const roundBucket = (b) => ({
      cash: Number(b.cash.toFixed(2)),
      upi: Number(b.upi.toFixed(2)),
      other: Number(b.other.toFixed(2)),
      total: Number(b.total.toFixed(2))
    });

    const rOpd = roundBucket(opd);
    const rAdv = roundBucket(advance);
    const rLab = roundBucket(lab);

    const byMode = {
      cash: Number((rOpd.cash + rAdv.cash + rLab.cash).toFixed(2)),
      upi: Number((rOpd.upi + rAdv.upi + rLab.upi).toFixed(2)),
      other: Number((rOpd.other + rAdv.other + rLab.other).toFixed(2))
    };
    const actualCollectionTotal = Number((rOpd.total + rAdv.total + rLab.total).toFixed(2));

    res.json({
      date: fromDateStr,
      fromDate: fromDateStr,
      toDate: toDateStr,
      actualCollectionTotal,
      creditPendingTotal: Number(creditPendingTotal.toFixed(2)),
      creditBillsCount,
      byMode,
      breakdown: {
        opd: rOpd,
        advance: rAdv,
        lab: rLab
      }
    });
  } catch (error) {
    console.error('Daily Cash Closing Error:', error);
    res.status(500).json({ message: error.message || 'Server error calculating daily cash closing' });
  }
};

module.exports = {
  createPatient,
  getPatients,
  getPatientById,
  getPatientByAadhaar,
  lookupPatient,
  getPatientVisits,
  getRegistrations,
  getVisitHistory,
  getBookedSlots,
  deletePatient,
  getPatientWithPrescription,
  updatePatientDiscount,
  updatePatient,
  updateFollowUpDate,
  getFollowUpPatients,
  getPatientAbdmCareContexts,
  triggerPatientAbdmLink,
  refundPatientRegistration,
  getDailyCashClosing,
  resolveHospitalId
};


