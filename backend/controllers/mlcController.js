const crypto = require('crypto');
const mongoose = require('mongoose');
const cloudinary = require('cloudinary').v2;

cloudinary.config({
  cloudinary_url: process.env.CLOUDINARY_URL,
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});
const MlcCase = require('../models/MlcCase');
const {
  INCIDENT_TYPES,
  MLC_STATUSES,
  PROVISIONAL_OPINIONS,
  INJURY_TYPES,
  INJURY_NATURES,
  INTIMATION_MODES,
  CLOSURE_REASONS
} = require('../models/MlcCase');
const MlcCounter = require('../models/MlcCounter');
const MlcAuditLog = require('../models/MlcAuditLog');
const MlcDocument = require('../models/MlcDocument');
const {
  DOCUMENT_CATEGORIES,
  CUSTODY_EVENTS,
  ALLOWED_EVIDENCE_MIMES
} = require('../models/MlcDocument');
const Patient = require('../models/Patient');
const Visit = require('../models/Visit');
const IpdAdmission = require('../models/IpdAdmission');
const User = require('../models/User');

const DEFAULT_MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;
const TRANSFER_EVENTS = new Set(['TRANSFERRED_TO_IO', 'LAB_SUBMITTED']);

const EDITABLE_STATUSES = ['Draft', 'Registered', 'Under Examination'];
const INITIAL_ALLOWED_STATUSES = ['Draft', 'Registered'];
const IMMUTABLE_FIELDS = [
  'mlcNumber',
  'hospitalId',
  'patientId',
  'createdBy',
  'isSigned',
  'signedBy',
  'signedAt',
  'signedSnapshot',
  'amendments',
  'examination',
  'injuries',
  'noInjuryIdentified',
  'clinicalVersion',
  'policeIntimation',
  'closedBy',
  'closedAt',
  'closureReason',
  'closureRemarks',
  'noAckJustification'
];

const AMENDABLE_FIELDS = Object.freeze({
  briefHistory: { type: 'string' },
  identificationMarks: { type: 'stringArray' },
  incidentPlace: { type: 'string' },
  incidentDateTime: { type: 'date' },
  'examination.clinicalNotes': { type: 'string' },
  'examination.provisionalOpinion': { type: 'enum', values: PROVISIONAL_OPINIONS },
  'examination.consciousnessLevel': { type: 'string' },
  'examination.gcsScore': { type: 'number', min: 3, max: 15 },
  'examination.pupils': { type: 'string' },
  'examination.intoxicationSigns': { type: 'boolean' },
  'examination.smellOfAlcohol': { type: 'boolean' },
  'examination.clothingCondition': { type: 'string' }
});

const buildClinicalVersionFilter = (mlcCase) => (
  mlcCase.clinicalVersion !== undefined && mlcCase.clinicalVersion !== null
    ? { clinicalVersion: mlcCase.clinicalVersion }
    : { $or: [{ clinicalVersion: 1 }, { clinicalVersion: { $exists: false } }] }
);

const INTAKE_FIELDS = [
  'visitId',
  'admissionId',
  'mlcDateTime',
  'incidentType',
  'incidentDateTime',
  'incidentPlace',
  'isUnknownPatient',
  'isBroughtDead',
  'broughtByName',
  'broughtByRelation',
  'broughtByMobile',
  'broughtByAddress',
  'examiningDoctorId',
  'status'
];

const CLINICAL_FIELDS = [
  'briefHistory',
  'identificationMarks',
  'status'
];

const escapeRegex = (str = '') => String(str).replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');

const getActorName = (user) => user?.doctorName || user?.username || 'Unknown User';

const getClientMeta = (req) => ({
  ipAddress: req.ip || req.headers['x-forwarded-for'] || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || ''
});

const parseOptionalDate = (val, fieldName) => {
  if (val === undefined || val === null || val === '') return { valid: true, date: null };
  const parsed = new Date(val);
  if (isNaN(parsed.getTime())) {
    return { valid: false, error: `Invalid date format for ${fieldName}.` };
  }
  return { valid: true, date: parsed };
};

const isDoctorAssignedToCase = (mlcCase, userId) => {
  if (!mlcCase || !userId) return false;
  const uid = userId.toString();
  const examDocId = mlcCase.examiningDoctorId?._id
    ? mlcCase.examiningDoctorId._id.toString()
    : mlcCase.examiningDoctorId?.toString();
  const createdById = mlcCase.createdBy?._id
    ? mlcCase.createdBy._id.toString()
    : mlcCase.createdBy?.toString();
  return examDocId === uid || createdById === uid;
};

const isAssignedExaminingDoctor = (mlcCase, userId) => {
  if (!mlcCase || !userId || !mlcCase.examiningDoctorId) return false;
  const uid = userId.toString();
  const examDocId = mlcCase.examiningDoctorId?._id
    ? mlcCase.examiningDoctorId._id.toString()
    : mlcCase.examiningDoctorId.toString();
  return examDocId === uid;
};

const sanitizePatientForNursing = (patient) => {
  if (!patient || typeof patient !== 'object') return patient;
  return {
    _id: patient._id,
    uhid: patient.uhid,
    patientName: patient.patientName,
    gender: patient.gender,
    dob: patient.dob
  };
};

const projectCaseForRole = (mlcDoc, role) => {
  const obj = typeof mlcDoc.toObject === 'function' ? mlcDoc.toObject() : { ...mlcDoc };

  if (role === 'reception') {
    return {
      _id: obj._id,
      hospitalId: obj.hospitalId,
      mlcNumber: obj.mlcNumber,
      mlcDateTime: obj.mlcDateTime,
      incidentType: obj.incidentType,
      incidentDateTime: obj.incidentDateTime,
      incidentPlace: obj.incidentPlace,
      isUnknownPatient: obj.isUnknownPatient,
      isBroughtDead: obj.isBroughtDead,
      broughtByName: obj.broughtByName,
      broughtByRelation: obj.broughtByRelation,
      broughtByMobile: obj.broughtByMobile,
      status: obj.status,
      patientId: obj.patientId,
      visitId: obj.visitId,
      admissionId: obj.admissionId,
      examiningDoctorId: obj.examiningDoctorId,
      createdAt: obj.createdAt,
      updatedAt: obj.updatedAt
    };
  }

  if (role === 'ipd') {
    return {
      _id: obj._id,
      hospitalId: obj.hospitalId,
      mlcNumber: obj.mlcNumber,
      mlcDateTime: obj.mlcDateTime,
      incidentType: obj.incidentType,
      incidentDateTime: obj.incidentDateTime,
      incidentPlace: obj.incidentPlace,
      isUnknownPatient: obj.isUnknownPatient,
      isBroughtDead: obj.isBroughtDead,
      identificationMarks: obj.identificationMarks,
      broughtByName: obj.broughtByName,
      broughtByRelation: obj.broughtByRelation,
      broughtByMobile: obj.broughtByMobile,
      broughtByAddress: obj.broughtByAddress,
      status: obj.status,
      policeIntimation: obj.policeIntimation,
      closedBy: obj.closedBy,
      closedAt: obj.closedAt,
      closureReason: obj.closureReason,
      closureRemarks: obj.closureRemarks,
      noAckJustification: obj.noAckJustification,
      patientId: obj.patientId,
      visitId: obj.visitId,
      admissionId: obj.admissionId,
      examiningDoctorId: obj.examiningDoctorId,
      createdBy: obj.createdBy,
      updatedBy: obj.updatedBy,
      createdAt: obj.createdAt,
      updatedAt: obj.updatedAt
    };
  }

  if (role === 'nursing') {
    return {
      _id: obj._id,
      hospitalId: obj.hospitalId,
      mlcNumber: obj.mlcNumber,
      mlcDateTime: obj.mlcDateTime,
      incidentType: obj.incidentType,
      isUnknownPatient: obj.isUnknownPatient,
      isBroughtDead: obj.isBroughtDead,
      identificationMarks: obj.identificationMarks,
      status: obj.status,
      patientId: sanitizePatientForNursing(obj.patientId),
      admissionId: obj.admissionId,
      examiningDoctorId: obj.examiningDoctorId,
      createdAt: obj.createdAt
    };
  }

  return obj;
};

const createAuditEntry = async ({ hospitalId, mlcCaseId, action, user, summary, diff = null, req }) => {
  const { ipAddress, userAgent } = getClientMeta(req);
  await MlcAuditLog.create({
    hospitalId,
    mlcCaseId,
    action,
    actorId: user._id,
    actorName: getActorName(user),
    actorRole: user.role,
    summary,
    diff,
    ipAddress,
    userAgent
  });
};

const populateMlcCaseQuery = (queryObj) => queryObj
  .populate('patientId', 'uhid patientName mobile gender dob address')
  .populate('visitId', 'registrationNumber visitType department appointmentDate')
  .populate('admissionId', 'ipdNumber pidNumber status admissionDate')
  .populate('examiningDoctorId', 'doctorName username department specialization')
  .populate('signedBy', 'doctorName username department specialization')
  .populate('closedBy', 'username doctorName role')
  .populate('createdBy', 'username doctorName role')
  .populate('updatedBy', 'username doctorName role');

// @desc    Register a new Medico-Legal Case (MLC)
// @route   POST /api/mlc/cases
// @access  Private (admin, ipd, reception, doctor)
const createMlcCase = async (req, res) => {
  const hospitalId = req.user?.hospitalId;
  const rawKey = req.body?.idempotencyKey ?? req.headers?.['x-idempotency-key'] ?? req.headers?.['idempotency-key'];
  const normalizedIdempotencyKey = (typeof rawKey === 'string' && rawKey.trim()) ? rawKey.trim() : undefined;

  try {
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }

    const {
      patientId,
      visitId,
      admissionId,
      mlcDateTime,
      incidentType,
      incidentDateTime,
      incidentPlace,
      briefHistory,
      isUnknownPatient,
      isBroughtDead,
      identificationMarks,
      broughtByName,
      broughtByRelation,
      broughtByMobile,
      broughtByAddress,
      examiningDoctorId,
      status
    } = req.body || {};

    // 1. Validate required fields & formats BEFORE touching atomic counter
    if (!patientId) {
      return res.status(400).json({ message: 'patientId is required.' });
    }
    if (!mongoose.Types.ObjectId.isValid(patientId)) {
      return res.status(400).json({ message: 'Invalid patientId format.' });
    }

    if (!incidentType || !INCIDENT_TYPES.includes(incidentType)) {
      return res.status(400).json({
        message: `Valid incidentType is required. Allowed values: ${INCIDENT_TYPES.join(', ')}`
      });
    }

    const requestedStatus = status || 'Registered';
    if (!INITIAL_ALLOWED_STATUSES.includes(requestedStatus)) {
      return res.status(400).json({
        message: `Initial MLC status must be one of: ${INITIAL_ALLOWED_STATUSES.join(', ')}`
      });
    }

    const mlcDateParsed = parseOptionalDate(mlcDateTime, 'mlcDateTime');
    if (!mlcDateParsed.valid) {
      return res.status(400).json({ message: mlcDateParsed.error });
    }
    const effectiveMlcDate = mlcDateParsed.date || new Date();

    const incidentDateParsed = parseOptionalDate(incidentDateTime, 'incidentDateTime');
    if (!incidentDateParsed.valid) {
      return res.status(400).json({ message: incidentDateParsed.error });
    }

    // 1b. Idempotency check BEFORE incrementing counter
    if (normalizedIdempotencyKey) {
      const existingByKey = await populateMlcCaseQuery(
        MlcCase.findOne({ hospitalId, idempotencyKey: normalizedIdempotencyKey })
      );
      if (existingByKey) {
        return res.status(200).json({
          message: `MLC case ${existingByKey.mlcNumber} already registered.`,
          mlcCase: projectCaseForRole(existingByKey, req.user.role),
          idempotentReplay: true
        });
      }
    }

    // 2. Verify Patient belongs to authenticated hospital
    const patient = await Patient.findOne({ _id: patientId, hospitalId });
    if (!patient) {
      const existsInOtherHospital = await Patient.exists({ _id: patientId });
      if (existsInOtherHospital) {
        return res.status(403).json({ message: 'Access denied: Patient belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'Patient not found in hospital records.' });
    }

    // 3. Verify optional Visit belongs to hospital and same patient
    let verifiedVisitId = null;
    if (visitId) {
      if (!mongoose.Types.ObjectId.isValid(visitId)) {
        return res.status(400).json({ message: 'Invalid visitId format.' });
      }
      const visit = await Visit.findOne({ _id: visitId, hospitalId });
      if (!visit) {
        const existsElsewhere = await Visit.exists({ _id: visitId });
        if (existsElsewhere) {
          return res.status(403).json({ message: 'Access denied: Visit belongs to another hospital.' });
        }
        return res.status(404).json({ message: 'Visit not found in hospital records.' });
      }
      if (visit.patientId.toString() !== patient._id.toString()) {
        return res.status(400).json({ message: 'Visit does not belong to the specified patient.' });
      }
      verifiedVisitId = visit._id;
    }

    // 4. Verify optional IPD Admission belongs to hospital and same patient
    let verifiedAdmissionId = null;
    if (admissionId) {
      if (!mongoose.Types.ObjectId.isValid(admissionId)) {
        return res.status(400).json({ message: 'Invalid admissionId format.' });
      }
      const admission = await IpdAdmission.findOne({ _id: admissionId, hospitalId });
      if (!admission) {
        const existsElsewhere = await IpdAdmission.exists({ _id: admissionId });
        if (existsElsewhere) {
          return res.status(403).json({ message: 'Access denied: Admission belongs to another hospital.' });
        }
        return res.status(404).json({ message: 'IPD Admission not found in hospital records.' });
      }
      if (admission.patientId.toString() !== patient._id.toString()) {
        return res.status(400).json({ message: 'IPD Admission does not belong to the specified patient.' });
      }
      verifiedAdmissionId = admission._id;
    }

    // 5. Verify optional examiningDoctorId
    let verifiedDoctorId = null;
    if (examiningDoctorId) {
      if (!mongoose.Types.ObjectId.isValid(examiningDoctorId)) {
        return res.status(400).json({ message: 'Invalid examiningDoctorId format.' });
      }
      const doctor = await User.findOne({
        _id: examiningDoctorId,
        hospitalId,
        role: 'doctor',
        isActive: { $ne: false }
      }).select('_id');
      if (!doctor) {
        return res.status(400).json({ message: 'Selected examining doctor is invalid or inactive in this hospital.' });
      }
      verifiedDoctorId = doctor._id;
    } else if (req.user.role === 'doctor') {
      verifiedDoctorId = req.user._id;
    }

    // 6. Atomically generate hospital-specific MLC number ONLY after all validations succeed
    const { mlcNumber } = await MlcCounter.getNextMlcNumber(hospitalId, effectiveMlcDate);

    const normalizedMarks = Array.isArray(identificationMarks)
      ? identificationMarks.map(m => String(m).trim()).filter(Boolean)
      : (typeof identificationMarks === 'string' && identificationMarks.trim()
        ? identificationMarks.split(',').map(m => m.trim()).filter(Boolean)
        : []);

    const newMlcCase = new MlcCase({
      hospitalId,
      patientId: patient._id,
      visitId: verifiedVisitId,
      admissionId: verifiedAdmissionId,
      mlcNumber,
      mlcDateTime: effectiveMlcDate,
      incidentType,
      incidentDateTime: incidentDateParsed.date,
      incidentPlace: incidentPlace?.trim() || '',
      briefHistory: briefHistory?.trim() || '',
      isUnknownPatient: Boolean(isUnknownPatient),
      isBroughtDead: Boolean(isBroughtDead),
      identificationMarks: normalizedMarks,
      broughtByName: broughtByName?.trim() || '',
      broughtByRelation: broughtByRelation?.trim() || '',
      broughtByMobile: broughtByMobile?.trim() || '',
      broughtByAddress: broughtByAddress?.trim() || '',
      examiningDoctorId: verifiedDoctorId,
      status: requestedStatus,
      createdBy: req.user._id,
      updatedBy: req.user._id,
      ...(normalizedIdempotencyKey ? { idempotencyKey: normalizedIdempotencyKey } : {})
    });

    await newMlcCase.save();

    await createAuditEntry({
      hospitalId,
      mlcCaseId: newMlcCase._id,
      action: 'CREATE',
      user: req.user,
      summary: `MLC case ${mlcNumber} registered (${incidentType})`,
      diff: {
        after: {
          mlcNumber,
          patientId: patient._id,
          visitId: verifiedVisitId,
          admissionId: verifiedAdmissionId,
          incidentType,
          status: requestedStatus
        }
      },
      req
    });

    const populated = await populateMlcCaseQuery(
      MlcCase.findOne({ _id: newMlcCase._id, hospitalId })
    );

    return res.status(201).json({
      message: `MLC case ${mlcNumber} registered successfully.`,
      mlcCase: projectCaseForRole(populated, req.user.role)
    });
  } catch (error) {
    if (error.code === 11000) {
      if (normalizedIdempotencyKey && hospitalId) {
        try {
          const existingByKey = await populateMlcCaseQuery(
            MlcCase.findOne({ hospitalId, idempotencyKey: normalizedIdempotencyKey })
          );
          if (existingByKey) {
            return res.status(200).json({
              message: `MLC case ${existingByKey.mlcNumber} already registered.`,
              mlcCase: projectCaseForRole(existingByKey, req.user.role),
              idempotentReplay: true
            });
          }
        } catch (lookupErr) {
          console.error('Idempotency Replay Lookup Error:', lookupErr);
        }
      }
      return res.status(409).json({ message: 'Duplicate MLC number collision occurred. Please retry.' });
    }
    console.error('Create MLC Case Error:', error);
    return res.status(500).json({ message: 'Server error creating MLC case.' });
  }
};

// @desc    List MLC cases with pagination, search, and filters
// @route   GET /api/mlc/cases
// @access  Private (admin, doctor, ipd, reception, nursing)
const getMlcCases = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }

    const {
      page = 1,
      limit = 20,
      search = '',
      status = '',
      incidentType = '',
      fromDate = '',
      toDate = ''
    } = req.query;

    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (currentPage - 1) * pageSize;

    const query = { hospitalId };

    // Role-based record scoping
    if (req.user.role === 'doctor') {
      query.$or = [
        { examiningDoctorId: req.user._id },
        { createdBy: req.user._id }
      ];
    } else if (req.user.role === 'nursing') {
      // Nursing access is strictly limited to active (non-discharged) IPD/Emergency admissions in this hospital
      const activeAdmissions = await IpdAdmission.find({
        hospitalId,
        status: { $ne: 'Discharged' }
      }).select('_id').lean();
      const activeAdmissionIds = activeAdmissions.map(a => a._id);
      if (activeAdmissionIds.length === 0) {
        return res.status(200).json({
          cases: [],
          page: currentPage,
          pageSize,
          totalRecords: 0,
          totalPages: 1
        });
      }
      query.admissionId = { $in: activeAdmissionIds };
    }

    if (status) {
      if (!MLC_STATUSES.includes(status)) {
        return res.status(400).json({ message: `Invalid status filter. Allowed: ${MLC_STATUSES.join(', ')}` });
      }
      query.status = status;
    }

    if (incidentType) {
      if (!INCIDENT_TYPES.includes(incidentType)) {
        return res.status(400).json({ message: `Invalid incidentType filter. Allowed: ${INCIDENT_TYPES.join(', ')}` });
      }
      query.incidentType = incidentType;
    }

    if (fromDate || toDate) {
      const dateQuery = {};
      if (fromDate) {
        const parsedFrom = parseOptionalDate(fromDate, 'fromDate');
        if (!parsedFrom.valid) return res.status(400).json({ message: parsedFrom.error });
        dateQuery.$gte = parsedFrom.date;
      }
      if (toDate) {
        const parsedTo = parseOptionalDate(toDate, 'toDate');
        if (!parsedTo.valid) return res.status(400).json({ message: parsedTo.error });
        const end = new Date(parsedTo.date);
        if (String(toDate).length <= 10) {
          end.setHours(23, 59, 59, 999);
        }
        dateQuery.$lte = end;
      }
      query.mlcDateTime = dateQuery;
    }

    if (search && search.trim()) {
      const escaped = escapeRegex(search.trim());
      const matchingPatients = await Patient.find({
        hospitalId,
        $or: [
          { uhid: { $regex: escaped, $options: 'i' } },
          { patientName: { $regex: escaped, $options: 'i' } }
        ]
      }).select('_id').lean();
      const patientIds = matchingPatients.map(p => p._id);

      const searchCond = [
        { mlcNumber: { $regex: escaped, $options: 'i' } },
        ...(patientIds.length > 0 ? [{ patientId: { $in: patientIds } }] : [])
      ];

      if (query.$or) {
        query.$and = [{ $or: query.$or }, { $or: searchCond }];
        delete query.$or;
      } else {
        query.$or = searchCond;
      }
    }

    const [totalRecords, cases] = await Promise.all([
      MlcCase.countDocuments(query),
      MlcCase.find(query)
        .populate('patientId', 'uhid patientName mobile gender dob')
        .populate('visitId', 'registrationNumber visitType department appointmentDate')
        .populate('admissionId', 'ipdNumber pidNumber status admissionDate')
        .populate('examiningDoctorId', 'doctorName username department')
        .populate('createdBy', 'username doctorName role')
        .sort({ mlcDateTime: -1, createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean()
    ]);

    const totalPages = Math.ceil(totalRecords / pageSize) || 1;

    return res.status(200).json({
      cases: cases.map(c => projectCaseForRole(c, req.user.role)),
      page: currentPage,
      pageSize,
      totalRecords,
      totalPages
    });
  } catch (error) {
    console.error('Get MLC Cases Error:', error);
    return res.status(500).json({ message: 'Server error loading MLC cases.' });
  }
};

// @desc    Get single MLC case by ID (with VIEW audit log)
// @route   GET /api/mlc/cases/:id
// @access  Private (admin, doctor, ipd, reception, nursing)
const getMlcCaseById = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid MLC case ID format.' });
    }

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId })
      .populate('patientId', 'uhid patientName mobile gender dob address')
      .populate('visitId', 'registrationNumber visitType department appointmentDate')
      .populate('admissionId', 'ipdNumber pidNumber status admissionDate')
      .populate('examiningDoctorId', 'doctorName username department specialization')
      .populate('createdBy', 'username doctorName role')
      .populate('updatedBy', 'username doctorName role');

    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (req.user.role === 'doctor' && !isDoctorAssignedToCase(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: You are not assigned to this MLC case.' });
    }

    if (req.user.role === 'nursing') {
      if (!mlcCase.admissionId || mlcCase.admissionId.status === 'Discharged') {
        return res.status(403).json({ message: 'Access denied: Nursing access requires an active (non-discharged) IPD/Emergency admission.' });
      }
    }

    await createAuditEntry({
      hospitalId,
      mlcCaseId: mlcCase._id,
      action: 'VIEW',
      user: req.user,
      summary: `Viewed MLC case ${mlcCase.mlcNumber}`,
      req
    });

    return res.status(200).json({
      mlcCase: projectCaseForRole(mlcCase, req.user.role)
    });
  } catch (error) {
    console.error('Get MLC Case By ID Error:', error);
    return res.status(500).json({ message: 'Server error loading MLC case.' });
  }
};

// @desc    Update an editable/unsigned MLC case
// @route   PUT /api/mlc/cases/:id
// @access  Private (admin, ipd, doctor)
const updateMlcCase = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid MLC case ID format.' });
    }

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId });
    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (req.user.role === 'doctor' && !isDoctorAssignedToCase(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: You are not assigned to this MLC case.' });
    }

    // Protect signed and closed records from direct edits
    if (mlcCase.isSigned || !EDITABLE_STATUSES.includes(mlcCase.status)) {
      return res.status(400).json({
        message: `MLC case in "${mlcCase.status}" status cannot be modified directly.`
      });
    }

    const body = req.body || {};

    // Explicitly block immutable field tampering
    for (const field of IMMUTABLE_FIELDS) {
      if (body[field] !== undefined) {
        return res.status(400).json({
          message: `Field "${field}" is immutable and cannot be modified.`
        });
      }
    }

    // Separate intake vs clinical permissions
    const allowedFields = req.user.role === 'admin'
      ? [...new Set([...INTAKE_FIELDS, ...CLINICAL_FIELDS])]
      : (req.user.role === 'doctor' ? CLINICAL_FIELDS : INTAKE_FIELDS);

    const beforeDiff = {};
    const afterDiff = {};

    // Validate & apply allowed updates
    for (const key of Object.keys(body)) {
      if (!allowedFields.includes(key)) {
        return res.status(403).json({
          message: `Role "${req.user.role}" is not permitted to modify field "${key}".`
        });
      }

      const incoming = body[key];

      if (key === 'incidentType') {
        if (!INCIDENT_TYPES.includes(incoming)) {
          return res.status(400).json({ message: `Invalid incidentType. Allowed: ${INCIDENT_TYPES.join(', ')}` });
        }
      }

      if (key === 'status') {
        if (!EDITABLE_STATUSES.includes(incoming)) {
          return res.status(400).json({
            message: `Cannot transition directly to "${incoming}" via update. Editable statuses: ${EDITABLE_STATUSES.join(', ')}`
          });
        }
        if (req.user.role === 'ipd' && incoming === 'Under Examination') {
          return res.status(403).json({
            message: 'Only an examining doctor or admin can transition status to Under Examination.'
          });
        }
      }

      if (key === 'mlcDateTime' || key === 'incidentDateTime') {
        const parsed = parseOptionalDate(incoming, key);
        if (!parsed.valid) return res.status(400).json({ message: parsed.error });
        beforeDiff[key] = mlcCase[key];
        mlcCase[key] = parsed.date;
        afterDiff[key] = parsed.date;
        continue;
      }

      if (key === 'visitId') {
        if (incoming === null || incoming === '') {
          beforeDiff.visitId = mlcCase.visitId;
          mlcCase.visitId = null;
          afterDiff.visitId = null;
          continue;
        }
        if (!mongoose.Types.ObjectId.isValid(incoming)) {
          return res.status(400).json({ message: 'Invalid visitId format.' });
        }
        const visit = await Visit.findOne({ _id: incoming, hospitalId });
        if (!visit || visit.patientId.toString() !== mlcCase.patientId.toString()) {
          return res.status(400).json({ message: 'Visit not found in hospital or does not match patient.' });
        }
        beforeDiff.visitId = mlcCase.visitId;
        mlcCase.visitId = visit._id;
        afterDiff.visitId = visit._id;
        continue;
      }

      if (key === 'admissionId') {
        if (incoming === null || incoming === '') {
          beforeDiff.admissionId = mlcCase.admissionId;
          mlcCase.admissionId = null;
          afterDiff.admissionId = null;
          continue;
        }
        if (!mongoose.Types.ObjectId.isValid(incoming)) {
          return res.status(400).json({ message: 'Invalid admissionId format.' });
        }
        const admission = await IpdAdmission.findOne({ _id: incoming, hospitalId });
        if (!admission || admission.patientId.toString() !== mlcCase.patientId.toString()) {
          return res.status(400).json({ message: 'IPD Admission not found in hospital or does not match patient.' });
        }
        beforeDiff.admissionId = mlcCase.admissionId;
        mlcCase.admissionId = admission._id;
        afterDiff.admissionId = admission._id;
        continue;
      }

      if (key === 'examiningDoctorId') {
        if (incoming === null || incoming === '') {
          beforeDiff.examiningDoctorId = mlcCase.examiningDoctorId;
          mlcCase.examiningDoctorId = null;
          afterDiff.examiningDoctorId = null;
          continue;
        }
        if (!mongoose.Types.ObjectId.isValid(incoming)) {
          return res.status(400).json({ message: 'Invalid examiningDoctorId format.' });
        }
        const doc = await User.findOne({ _id: incoming, hospitalId, role: 'doctor', isActive: { $ne: false } }).select('_id');
        if (!doc) {
          return res.status(400).json({ message: 'Selected examining doctor is invalid or inactive in this hospital.' });
        }
        beforeDiff.examiningDoctorId = mlcCase.examiningDoctorId;
        mlcCase.examiningDoctorId = doc._id;
        afterDiff.examiningDoctorId = doc._id;
        continue;
      }

      if (key === 'identificationMarks') {
        const marks = Array.isArray(incoming)
          ? incoming.map(m => String(m).trim()).filter(Boolean)
          : (typeof incoming === 'string' && incoming.trim()
            ? incoming.split(',').map(m => m.trim()).filter(Boolean)
            : []);
        beforeDiff.identificationMarks = mlcCase.identificationMarks;
        mlcCase.identificationMarks = marks;
        afterDiff.identificationMarks = marks;
        continue;
      }

      beforeDiff[key] = mlcCase[key];
      mlcCase[key] = typeof incoming === 'string' ? incoming.trim() : incoming;
      afterDiff[key] = mlcCase[key];
    }

    if (Object.keys(afterDiff).length === 0) {
      return res.status(400).json({ message: 'No valid editable fields provided for update.' });
    }

    mlcCase.updatedBy = req.user._id;
    await mlcCase.save();

    await createAuditEntry({
      hospitalId,
      mlcCaseId: mlcCase._id,
      action: 'UPDATE',
      user: req.user,
      summary: `Updated MLC case ${mlcCase.mlcNumber} fields: ${Object.keys(afterDiff).join(', ')}`,
      diff: { before: beforeDiff, after: afterDiff },
      req
    });

    const populated = await MlcCase.findById(mlcCase._id)
      .populate('patientId', 'uhid patientName mobile gender dob address')
      .populate('visitId', 'registrationNumber visitType department appointmentDate')
      .populate('admissionId', 'ipdNumber pidNumber status admissionDate')
      .populate('examiningDoctorId', 'doctorName username department specialization')
      .populate('createdBy', 'username doctorName role')
      .populate('updatedBy', 'username doctorName role');

    return res.status(200).json({
      message: `MLC case ${mlcCase.mlcNumber} updated successfully.`,
      mlcCase: projectCaseForRole(populated, req.user.role)
    });
  } catch (error) {
    console.error('Update MLC Case Error:', error);
    return res.status(500).json({ message: 'Server error updating MLC case.' });
  }
};

// @desc    Update Doctor's MLC Examination
// @route   PUT /api/mlc/cases/:id/examination
// @access  Private (assigned examining doctor only)
const updateMlcExamination = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }
    if (req.user.role !== 'doctor') {
      return res.status(403).json({ message: 'Access denied: Only the assigned examining doctor can update MLC examination.' });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid MLC case ID format.' });
    }

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId });
    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (!isAssignedExaminingDoctor(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: Only the assigned examining doctor can update this examination.' });
    }

    if (mlcCase.isSigned || ['MLR Signed', 'Closed'].includes(mlcCase.status)) {
      return res.status(400).json({ message: `Examination cannot be modified once MLC case is "${mlcCase.status}".` });
    }

    const body = req.body || {};
    const {
      examinedAt,
      vitalsAtArrival,
      consciousnessLevel,
      gcsScore,
      pupils,
      intoxicationSigns,
      smellOfAlcohol,
      clothingCondition,
      provisionalOpinion,
      clinicalNotes,
      samplesPreserved
    } = body;

    const examinedAtParsed = parseOptionalDate(examinedAt, 'examinedAt');
    if (!examinedAtParsed.valid) {
      return res.status(400).json({ message: examinedAtParsed.error });
    }

    if (gcsScore !== undefined && gcsScore !== null && gcsScore !== '') {
      const numGcs = Number(gcsScore);
      if (!Number.isFinite(numGcs) || numGcs < 3 || numGcs > 15) {
        return res.status(400).json({ message: 'gcsScore must be a number between 3 and 15.' });
      }
    }

    if (provisionalOpinion !== undefined && provisionalOpinion !== null && provisionalOpinion !== '') {
      if (!PROVISIONAL_OPINIONS.includes(provisionalOpinion)) {
        return res.status(400).json({
          message: `Invalid provisionalOpinion. Allowed: ${PROVISIONAL_OPINIONS.join(', ')}`
        });
      }
    }

    if (samplesPreserved !== undefined) {
      if (!Array.isArray(samplesPreserved)) {
        return res.status(400).json({ message: 'samplesPreserved must be an array.' });
      }
      for (const s of samplesPreserved) {
        if (!s || !s.sampleType || !String(s.sampleType).trim()) {
          return res.status(400).json({ message: 'Each preserved sample must include a valid sampleType.' });
        }
      }
    }

    const existingExam = mlcCase.examination ? (typeof mlcCase.examination.toObject === 'function' ? mlcCase.examination.toObject() : { ...mlcCase.examination }) : {};
    const resolvedNotes = clinicalNotes !== undefined ? String(clinicalNotes).trim() : (existingExam.clinicalNotes || '');
    const resolvedOpinion = provisionalOpinion !== undefined ? (provisionalOpinion || undefined) : existingExam.provisionalOpinion;
    const resolvedConsciousness = consciousnessLevel !== undefined ? String(consciousnessLevel).trim() : (existingExam.consciousnessLevel || '');

    if (!resolvedNotes && !resolvedConsciousness) {
      return res.status(400).json({ message: 'Meaningful clinical findings (clinicalNotes or consciousnessLevel) are required.' });
    }

    const nextExam = {
      examinedAt: examinedAt !== undefined ? (examinedAtParsed.date || new Date()) : (existingExam.examinedAt || new Date()),
      vitalsAtArrival: vitalsAtArrival !== undefined && typeof vitalsAtArrival === 'object' && vitalsAtArrival !== null
        ? {
            pulseRate: vitalsAtArrival.pulseRate !== undefined && vitalsAtArrival.pulseRate !== '' ? Number(vitalsAtArrival.pulseRate) : null,
            bloodPressure: vitalsAtArrival.bloodPressure ? String(vitalsAtArrival.bloodPressure).trim() : '',
            temperature: vitalsAtArrival.temperature !== undefined && vitalsAtArrival.temperature !== '' ? Number(vitalsAtArrival.temperature) : null,
            respiratoryRate: vitalsAtArrival.respiratoryRate !== undefined && vitalsAtArrival.respiratoryRate !== '' ? Number(vitalsAtArrival.respiratoryRate) : null,
            spo2: vitalsAtArrival.spo2 !== undefined && vitalsAtArrival.spo2 !== '' ? Number(vitalsAtArrival.spo2) : null
          }
        : (existingExam.vitalsAtArrival || {}),
      consciousnessLevel: resolvedConsciousness,
      gcsScore: gcsScore !== undefined ? (gcsScore === null || gcsScore === '' ? null : Number(gcsScore)) : (existingExam.gcsScore ?? null),
      pupils: pupils !== undefined ? String(pupils).trim() : (existingExam.pupils || ''),
      intoxicationSigns: intoxicationSigns !== undefined ? Boolean(intoxicationSigns) : Boolean(existingExam.intoxicationSigns),
      smellOfAlcohol: smellOfAlcohol !== undefined ? Boolean(smellOfAlcohol) : Boolean(existingExam.smellOfAlcohol),
      clothingCondition: clothingCondition !== undefined ? String(clothingCondition).trim() : (existingExam.clothingCondition || ''),
      provisionalOpinion: resolvedOpinion,
      clinicalNotes: resolvedNotes,
      samplesPreserved: samplesPreserved !== undefined
        ? samplesPreserved.map(s => ({
            sampleType: String(s.sampleType).trim(),
            sealed: s.sealed !== undefined ? Boolean(s.sealed) : true,
            handedOverTo: s.handedOverTo ? String(s.handedOverTo).trim() : '',
            dateTime: s.dateTime ? new Date(s.dateTime) : new Date()
          }))
        : (existingExam.samplesPreserved || [])
    };

    const previousStatus = mlcCase.status;
    const nextStatus = ['Draft', 'Registered'].includes(mlcCase.status) ? 'Under Examination' : mlcCase.status;

    const updatedCase = await MlcCase.findOneAndUpdate(
      {
        _id: id,
        hospitalId,
        examiningDoctorId: req.user._id,
        isSigned: { $ne: true },
        status: { $nin: ['MLR Signed', 'Closed'] },
        ...buildClinicalVersionFilter(mlcCase)
      },
      {
        $set: {
          examination: nextExam,
          status: nextStatus,
          updatedBy: req.user._id
        },
        $inc: { clinicalVersion: 1 }
      },
      { returnDocument: 'after' }
    );

    if (!updatedCase) {
      return res.status(409).json({
        message: 'Conflict: MLC case was modified or signed concurrently. Please reload and try again.'
      });
    }

    await createAuditEntry({
      hospitalId,
      mlcCaseId: updatedCase._id,
      action: 'EXAMINATION_UPDATE',
      user: req.user,
      summary: `Updated MLC examination for ${updatedCase.mlcNumber}`,
      diff: {
        before: { examination: existingExam, status: previousStatus },
        after: { examination: nextExam, status: updatedCase.status }
      },
      req
    });

    const populated = await populateMlcCaseQuery(
      MlcCase.findOne({ _id: updatedCase._id, hospitalId })
    );

    return res.status(200).json({
      message: `MLC examination updated for ${updatedCase.mlcNumber}.`,
      mlcCase: projectCaseForRole(populated, req.user.role)
    });
  } catch (error) {
    console.error('Update MLC Examination Error:', error);
    return res.status(500).json({ message: 'Server error updating MLC examination.' });
  }
};

// @desc    Document or update structured injuries for an MLC case
// @route   PUT /api/mlc/cases/:id/injuries
// @access  Private (assigned examining doctor only)
const updateMlcInjuries = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }
    if (req.user.role !== 'doctor') {
      return res.status(403).json({ message: 'Access denied: Only the assigned examining doctor can document injuries.' });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid MLC case ID format.' });
    }

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId });
    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (!isAssignedExaminingDoctor(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: Only the assigned examining doctor can document injuries.' });
    }

    if (mlcCase.isSigned || ['MLR Signed', 'Closed'].includes(mlcCase.status)) {
      return res.status(400).json({ message: `Injuries cannot be modified once MLC case is "${mlcCase.status}".` });
    }

    const { injuries, noInjuryIdentified } = req.body || {};
    if (!Array.isArray(injuries)) {
      return res.status(400).json({ message: 'injuries must be an array.' });
    }
    if (noInjuryIdentified !== undefined && typeof noInjuryIdentified !== 'boolean') {
      return res.status(400).json({ message: 'noInjuryIdentified must be a boolean.' });
    }
    if (injuries.length > 0 && noInjuryIdentified === true) {
      return res.status(400).json({ message: 'noInjuryIdentified cannot be true when injuries are recorded.' });
    }
    if (injuries.length === 0 && noInjuryIdentified === true) {
      const hasClinicalNotes = Boolean(mlcCase.examination?.clinicalNotes && String(mlcCase.examination.clinicalNotes).trim());
      if (!hasClinicalNotes) {
        return res.status(400).json({
          message: 'Meaningful examination clinicalNotes are required before confirming no injury identified.'
        });
      }
    }

    const seenIds = new Set();
    const seenClientSrNo = new Set();
    const normalizedInjuries = [];

    for (let i = 0; i < injuries.length; i++) {
      const item = injuries[i];
      if (!item || typeof item !== 'object') {
        return res.status(400).json({ message: `Injury item at index ${i} is invalid.` });
      }

      if (item._id !== undefined && item._id !== null && item._id !== '') {
        if (!mongoose.Types.ObjectId.isValid(item._id)) {
          return res.status(400).json({ message: `Invalid injury _id at index ${i}.` });
        }
        const idStr = String(item._id);
        if (seenIds.has(idStr)) {
          return res.status(400).json({ message: 'Duplicate injury identifier detected.' });
        }
        seenIds.add(idStr);
      }

      if (item.srNo !== undefined && item.srNo !== null && item.srNo !== '') {
        const srStr = String(item.srNo);
        if (seenClientSrNo.has(srStr)) {
          return res.status(400).json({ message: 'Duplicate injury srNo detected.' });
        }
        seenClientSrNo.add(srStr);
      }

      if (!item.injuryType || !INJURY_TYPES.includes(item.injuryType)) {
        return res.status(400).json({
          message: `Invalid injuryType at index ${i}. Allowed: ${INJURY_TYPES.join(', ')}`
        });
      }
      if (!item.anatomicalSite || !String(item.anatomicalSite).trim()) {
        return res.status(400).json({ message: `anatomicalSite is required at index ${i}.` });
      }
      if (!item.nature || !INJURY_NATURES.includes(item.nature)) {
        return res.status(400).json({
          message: `Invalid nature at index ${i}. Allowed: ${INJURY_NATURES.join(', ')}`
        });
      }

      normalizedInjuries.push({
        ...(item._id ? { _id: item._id } : {}),
        srNo: i + 1, // Server-generated sequential srNo
        injuryType: item.injuryType,
        anatomicalSite: String(item.anatomicalSite).trim(),
        dimensions: item.dimensions ? String(item.dimensions).trim() : '',
        weaponOrObject: item.weaponOrObject ? String(item.weaponOrObject).trim() : '',
        ageOfInjury: item.ageOfInjury ? String(item.ageOfInjury).trim() : '',
        nature: item.nature,
        remarks: item.remarks ? String(item.remarks).trim() : ''
      });
    }

    const previousInjuries = (mlcCase.injuries || []).map(x => (typeof x.toObject === 'function' ? x.toObject() : { ...x }));
    const prevById = new Map(previousInjuries.filter(x => x._id).map(x => [String(x._id), x]));
    const nextById = new Map(normalizedInjuries.filter(x => x._id).map(x => [String(x._id), x]));

    const addedItems = normalizedInjuries.filter(x => !x._id || !prevById.has(String(x._id)));
    const removedItems = previousInjuries.filter(x => x._id && !nextById.has(String(x._id)));
    const updatedItems = normalizedInjuries.filter(x => {
      if (!x._id || !prevById.has(String(x._id))) return false;
      const prev = prevById.get(String(x._id));
      return (
        prev.injuryType !== x.injuryType ||
        prev.anatomicalSite !== x.anatomicalSite ||
        (prev.dimensions || '') !== x.dimensions ||
        (prev.weaponOrObject || '') !== x.weaponOrObject ||
        (prev.ageOfInjury || '') !== x.ageOfInjury ||
        prev.nature !== x.nature ||
        (prev.remarks || '') !== x.remarks
      );
    });

    const nextNoInjuryFlag = normalizedInjuries.length > 0
      ? false
      : (noInjuryIdentified !== undefined ? noInjuryIdentified : Boolean(mlcCase.noInjuryIdentified));
    const nextStatus = ['Draft', 'Registered'].includes(mlcCase.status) ? 'Under Examination' : mlcCase.status;

    const updatedCase = await MlcCase.findOneAndUpdate(
      {
        _id: id,
        hospitalId,
        examiningDoctorId: req.user._id,
        isSigned: { $ne: true },
        status: { $nin: ['MLR Signed', 'Closed'] },
        ...buildClinicalVersionFilter(mlcCase)
      },
      {
        $set: {
          injuries: normalizedInjuries,
          noInjuryIdentified: nextNoInjuryFlag,
          status: nextStatus,
          updatedBy: req.user._id
        },
        $inc: { clinicalVersion: 1 }
      },
      { returnDocument: 'after' }
    );

    if (!updatedCase) {
      return res.status(409).json({
        message: 'Conflict: MLC case was modified or signed concurrently. Please reload and try again.'
      });
    }

    const persistedInjuries = (updatedCase.injuries || []).map(x => (typeof x.toObject === 'function' ? x.toObject() : { ...x }));

    if (addedItems.length > 0) {
      await createAuditEntry({
        hospitalId,
        mlcCaseId: updatedCase._id,
        action: 'INJURY_ADDED',
        user: req.user,
        summary: `Added ${addedItems.length} injury record(s) to ${updatedCase.mlcNumber}`,
        diff: { after: addedItems },
        req
      });
    }
    if (updatedItems.length > 0) {
      await createAuditEntry({
        hospitalId,
        mlcCaseId: updatedCase._id,
        action: 'INJURY_UPDATED',
        user: req.user,
        summary: `Updated ${updatedItems.length} injury record(s) on ${updatedCase.mlcNumber}`,
        diff: { before: updatedItems.map(u => prevById.get(String(u._id))), after: updatedItems },
        req
      });
    }
    if (removedItems.length > 0) {
      await createAuditEntry({
        hospitalId,
        mlcCaseId: updatedCase._id,
        action: 'INJURY_REMOVED',
        user: req.user,
        summary: `Removed ${removedItems.length} injury record(s) from ${updatedCase.mlcNumber}`,
        diff: { before: removedItems },
        req
      });
    }
    if (addedItems.length === 0 && updatedItems.length === 0 && removedItems.length === 0 && nextNoInjuryFlag !== Boolean(mlcCase.noInjuryIdentified)) {
      await createAuditEntry({
        hospitalId,
        mlcCaseId: updatedCase._id,
        action: 'INJURY_UPDATED',
        user: req.user,
        summary: `Updated noInjuryIdentified=${nextNoInjuryFlag} on ${updatedCase.mlcNumber}`,
        diff: {
          before: { noInjuryIdentified: Boolean(mlcCase.noInjuryIdentified), injuries: previousInjuries },
          after: { noInjuryIdentified: nextNoInjuryFlag, injuries: persistedInjuries }
        },
        req
      });
    }

    const populated = await populateMlcCaseQuery(
      MlcCase.findOne({ _id: updatedCase._id, hospitalId })
    );

    return res.status(200).json({
      message: `Injuries updated for ${updatedCase.mlcNumber}.`,
      mlcCase: projectCaseForRole(populated, req.user.role)
    });
  } catch (error) {
    console.error('Update MLC Injuries Error:', error);
    return res.status(500).json({ message: 'Server error updating MLC injuries.' });
  }
};

// @desc    Sign off MLR and lock immutable signedSnapshot
// @route   POST /api/mlc/cases/:id/sign
// @access  Private (assigned examining doctor only)
const signMlcCase = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }
    if (req.user.role !== 'doctor') {
      return res.status(403).json({ message: 'Access denied: Only the assigned examining doctor can sign the MLR.' });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid MLC case ID format.' });
    }

    const { confirmSign, confirmed } = req.body || {};
    if (confirmSign !== true && confirmed !== true) {
      return res.status(400).json({ message: 'Explicit confirmation (confirmSign: true) is required to sign and lock the MLR.' });
    }

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId });
    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (!isAssignedExaminingDoctor(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: Only the assigned examining doctor can sign this MLR.' });
    }

    if (mlcCase.isSigned || mlcCase.status === 'MLR Signed') {
      return res.status(409).json({ message: 'MLR has already been signed and locked.' });
    }
    if (mlcCase.status === 'Closed') {
      return res.status(400).json({ message: 'Closed MLC case cannot be signed.' });
    }

    const exam = mlcCase.examination || {};
    if (!exam.clinicalNotes || !String(exam.clinicalNotes).trim() || !exam.provisionalOpinion) {
      return res.status(400).json({
        message: 'Completed examination (clinicalNotes and provisionalOpinion) is required before signing the MLR.'
      });
    }

    const hasInjuries = Array.isArray(mlcCase.injuries) && mlcCase.injuries.length > 0;
    const hasExplicitNoInjury = mlcCase.noInjuryIdentified === true;
    if (!hasInjuries && !hasExplicitNoInjury) {
      return res.status(400).json({
        message: 'Injury documentation or explicit no-injury confirmation (noInjuryIdentified: true) is required before signing the MLR.'
      });
    }

    const signedAt = new Date();
    const signedByName = getActorName(req.user);

    const signedSnapshot = {
      mlcNumber: mlcCase.mlcNumber,
      mlcDateTime: mlcCase.mlcDateTime,
      patientId: mlcCase.patientId,
      visitId: mlcCase.visitId,
      admissionId: mlcCase.admissionId,
      incidentType: mlcCase.incidentType,
      incidentDateTime: mlcCase.incidentDateTime,
      incidentPlace: mlcCase.incidentPlace,
      briefHistory: mlcCase.briefHistory,
      isUnknownPatient: mlcCase.isUnknownPatient,
      isBroughtDead: mlcCase.isBroughtDead,
      identificationMarks: [...(mlcCase.identificationMarks || [])],
      broughtByName: mlcCase.broughtByName,
      broughtByRelation: mlcCase.broughtByRelation,
      broughtByMobile: mlcCase.broughtByMobile,
      broughtByAddress: mlcCase.broughtByAddress,
      examination: typeof exam.toObject === 'function' ? exam.toObject() : { ...exam },
      injuries: (mlcCase.injuries || []).map(inj => (typeof inj.toObject === 'function' ? inj.toObject() : { ...inj })),
      noInjuryIdentified: Boolean(mlcCase.noInjuryIdentified),
      clinicalVersion: mlcCase.clinicalVersion ?? 1,
      signedBy: req.user._id,
      signedByName,
      signedAt
    };

    const lockedCase = await MlcCase.findOneAndUpdate(
      {
        _id: id,
        hospitalId,
        examiningDoctorId: req.user._id,
        isSigned: { $ne: true },
        status: { $nin: ['MLR Signed', 'Closed'] },
        ...buildClinicalVersionFilter(mlcCase)
      },
      {
        $set: {
          isSigned: true,
          signedBy: req.user._id,
          signedAt,
          status: 'MLR Signed',
          signedSnapshot,
          updatedBy: req.user._id
        },
        $inc: { clinicalVersion: 1 }
      },
      { returnDocument: 'after' }
    );

    if (!lockedCase) {
      return res.status(409).json({
        message: 'Conflict: MLR was modified concurrently or has already been signed. Please reload and review.'
      });
    }

    await createAuditEntry({
      hospitalId,
      mlcCaseId: lockedCase._id,
      action: 'MLR_SIGNED',
      user: req.user,
      summary: `MLR signed and locked for ${lockedCase.mlcNumber} by ${signedByName}`,
      diff: {
        after: {
          status: 'MLR Signed',
          isSigned: true,
          signedAt,
          injuryCount: signedSnapshot.injuries.length,
          noInjuryIdentified: signedSnapshot.noInjuryIdentified,
          provisionalOpinion: signedSnapshot.examination.provisionalOpinion
        }
      },
      req
    });

    const populated = await populateMlcCaseQuery(
      MlcCase.findOne({ _id: lockedCase._id, hospitalId })
    );

    return res.status(200).json({
      message: `MLR signed and locked for ${lockedCase.mlcNumber}.`,
      mlcCase: projectCaseForRole(populated, req.user.role)
    });
  } catch (error) {
    console.error('Sign MLC Case Error:', error);
    return res.status(500).json({ message: 'Server error signing MLC case.' });
  }
};

// @desc    Add post-signature addendum to a signed MLR
// @route   POST /api/mlc/cases/:id/amend
// @access  Private (assigned examining doctor only)
const amendMlcCase = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }
    if (req.user.role !== 'doctor') {
      return res.status(403).json({ message: 'Access denied: Only the assigned examining doctor can add an addendum.' });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid MLC case ID format.' });
    }

    const { fieldChanged, newValue, reason } = req.body || {};
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ message: 'A mandatory reason is required for any post-signature addendum.' });
    }
    if (!fieldChanged || !String(fieldChanged).trim()) {
      return res.status(400).json({ message: 'fieldChanged is required for an addendum.' });
    }
    if (newValue === undefined || newValue === null) {
      return res.status(400).json({ message: 'newValue is required for an addendum.' });
    }

    const cleanField = String(fieldChanged).trim();

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId });
    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (!isAssignedExaminingDoctor(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: Only the assigned examining doctor can add an addendum.' });
    }

    if (!Object.prototype.hasOwnProperty.call(AMENDABLE_FIELDS, cleanField)) {
      return res.status(400).json({ message: `Field "${cleanField}" is not in the approved amendable fields allowlist.` });
    }

    const fieldSpec = AMENDABLE_FIELDS[cleanField];
    let validatedNewValue;
    if (fieldSpec.type === 'string') {
      if (typeof newValue !== 'string' || !newValue.trim()) {
        return res.status(400).json({ message: `newValue for "${cleanField}" must be a non-empty string.` });
      }
      validatedNewValue = newValue.trim();
    } else if (fieldSpec.type === 'stringArray') {
      const arr = Array.isArray(newValue)
        ? newValue.map(v => String(v).trim()).filter(Boolean)
        : (typeof newValue === 'string' ? newValue.split(',').map(v => v.trim()).filter(Boolean) : []);
      if (arr.length === 0) {
        return res.status(400).json({ message: `newValue for "${cleanField}" must be a non-empty list of strings.` });
      }
      validatedNewValue = arr;
    } else if (fieldSpec.type === 'date') {
      const parsed = parseOptionalDate(newValue, cleanField);
      if (!parsed.valid || !parsed.date) {
        return res.status(400).json({ message: `newValue for "${cleanField}" must be a valid date.` });
      }
      validatedNewValue = parsed.date;
    } else if (fieldSpec.type === 'enum') {
      if (!fieldSpec.values.includes(newValue)) {
        return res.status(400).json({ message: `newValue for "${cleanField}" must be one of: ${fieldSpec.values.join(', ')}` });
      }
      validatedNewValue = newValue;
    } else if (fieldSpec.type === 'number') {
      const num = Number(newValue);
      if (typeof newValue === 'boolean' || newValue === '' || !Number.isFinite(num) || num < fieldSpec.min || num > fieldSpec.max) {
        return res.status(400).json({ message: `newValue for "${cleanField}" must be a number between ${fieldSpec.min} and ${fieldSpec.max}.` });
      }
      validatedNewValue = num;
    } else if (fieldSpec.type === 'boolean') {
      if (typeof newValue !== 'boolean') {
        return res.status(400).json({ message: `newValue for "${cleanField}" must be a boolean.` });
      }
      validatedNewValue = newValue;
    }

    if (!mlcCase.isSigned && mlcCase.status !== 'MLR Signed') {
      return res.status(400).json({ message: 'Addendum can only be added after the MLR has been signed.' });
    }
    if (mlcCase.status === 'Closed') {
      return res.status(400).json({ message: 'Closed MLC case cannot be amended.' });
    }

    const existingAmendments = mlcCase.amendments || [];
    const expectedCount = existingAmendments.length;
    const lastForField = [...existingAmendments].reverse().find(a => a.fieldChanged === cleanField);
    let previousValue = null;
    if (lastForField) {
      previousValue = lastForField.newValue;
    } else if (mlcCase.signedSnapshot && typeof mlcCase.signedSnapshot === 'object') {
      if (cleanField.startsWith('examination.')) {
        const subKey = cleanField.split('.')[1];
        const examSnap = mlcCase.signedSnapshot.examination;
        previousValue = (examSnap && Object.prototype.hasOwnProperty.call(examSnap, subKey)) ? examSnap[subKey] : null;
      } else if (Object.prototype.hasOwnProperty.call(mlcCase.signedSnapshot, cleanField)) {
        previousValue = mlcCase.signedSnapshot[cleanField];
      }
    }

    const nextVersion = expectedCount + 1;
    const amendedAt = new Date();
    const amendedByName = getActorName(req.user);

    const amendmentEntry = {
      version: nextVersion,
      fieldChanged: cleanField,
      previousValue,
      newValue: validatedNewValue,
      reason: String(reason).trim(),
      amendedBy: req.user._id,
      amendedByName,
      amendedAt
    };

    const updatedCase = await MlcCase.findOneAndUpdate(
      {
        _id: id,
        hospitalId,
        examiningDoctorId: req.user._id,
        isSigned: true,
        status: { $ne: 'Closed' },
        amendments: { $size: expectedCount }
      },
      {
        $push: { amendments: amendmentEntry },
        $set: { updatedBy: req.user._id }
      },
      { returnDocument: 'after' }
    );

    if (!updatedCase) {
      return res.status(409).json({
        message: 'Conflict: Another addendum was added concurrently or case is closed. Please reload and retry.'
      });
    }

    await createAuditEntry({
      hospitalId,
      mlcCaseId: updatedCase._id,
      action: 'MLR_AMENDED',
      user: req.user,
      summary: `Addendum v${nextVersion} appended on ${cleanField} for ${updatedCase.mlcNumber}`,
      diff: {
        before: { fieldChanged: cleanField, value: previousValue },
        after: { fieldChanged: cleanField, value: amendmentEntry.newValue, version: nextVersion, reason: amendmentEntry.reason }
      },
      req
    });

    const populated = await populateMlcCaseQuery(
      MlcCase.findOne({ _id: updatedCase._id, hospitalId })
    );

    return res.status(200).json({
      message: `Addendum v${nextVersion} added to ${updatedCase.mlcNumber}.`,
      amendment: amendmentEntry,
      mlcCase: projectCaseForRole(populated, req.user.role)
    });
  } catch (error) {
    console.error('Amend MLC Case Error:', error);
    return res.status(500).json({ message: 'Server error adding MLC addendum.' });
  }
};

// @desc    Record or update police intimation / acknowledgement for an MLC case
// @route   PATCH /api/mlc/cases/:id/police-intimation
// @access  Private (admin, assigned doctor, ipd)
const recordPoliceIntimation = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid MLC case ID format.' });
    }

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId });
    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (req.user.role === 'doctor' && !isDoctorAssignedToCase(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: You are not assigned to this MLC case.' });
    }

    const body = req.body || {};
    const now = new Date();
    const hasExistingIntimation = Boolean(mlcCase.policeIntimation && mlcCase.policeIntimation.recordedAt);

    if (!hasExistingIntimation) {
      const policeStation = typeof body.policeStation === 'string' ? body.policeStation.trim() : '';
      if (!policeStation) {
        return res.status(400).json({ message: 'policeStation is required.' });
      }

      const intimationDateResult = parseOptionalDate(body.intimationDateTime, 'intimationDateTime');
      if (intimationDateResult.error || !intimationDateResult.date) {
        return res.status(400).json({ message: intimationDateResult.error || 'intimationDateTime is required.' });
      }
      if (intimationDateResult.date > now) {
        return res.status(400).json({ message: 'intimationDateTime cannot be in the future.' });
      }

      if (!INTIMATION_MODES.includes(body.intimationMode)) {
        return res.status(400).json({ message: 'Invalid intimationMode.' });
      }

      let ackDate = undefined;
      if (body.acknowledgmentReceivedAt !== undefined && body.acknowledgmentReceivedAt !== null && body.acknowledgmentReceivedAt !== '') {
        const ackDateResult = parseOptionalDate(body.acknowledgmentReceivedAt, 'acknowledgmentReceivedAt');
        if (ackDateResult.error) {
          return res.status(400).json({ message: ackDateResult.error });
        }
        if (ackDateResult.date < intimationDateResult.date) {
          return res.status(400).json({ message: 'acknowledgmentReceivedAt cannot precede intimationDateTime.' });
        }
        if (ackDateResult.date > now) {
          return res.status(400).json({ message: 'acknowledgmentReceivedAt cannot be in the future.' });
        }
        ackDate = ackDateResult.date;
      }

      const intimationStatus = (ackDate || (typeof body.acknowledgmentNumber === 'string' && body.acknowledgmentNumber.trim()))
        ? 'Acknowledged'
        : 'Intimated';

      const policeIntimationData = {
        intimationStatus,
        policeStation,
        intimationDateTime: intimationDateResult.date,
        intimationMode: body.intimationMode,
        ioName: typeof body.ioName === 'string' ? body.ioName.trim() : undefined,
        ioBadgeNumber: typeof body.ioBadgeNumber === 'string' ? body.ioBadgeNumber.trim() : undefined,
        gdOrFirNumber: typeof body.gdOrFirNumber === 'string' ? body.gdOrFirNumber.trim() : undefined,
        acknowledgmentNumber: typeof body.acknowledgmentNumber === 'string' ? body.acknowledgmentNumber.trim() : undefined,
        acknowledgmentReceivedAt: ackDate,
        intimatedBy: req.user._id,
        recordedAt: now
      };

      const updateFields = {
        policeIntimation: policeIntimationData,
        updatedBy: req.user._id
      };

      const updated = await MlcCase.findOneAndUpdate(
        {
          _id: id,
          hospitalId,
          $or: [
            { 'policeIntimation.recordedAt': { $exists: false } },
            { 'policeIntimation.recordedAt': null }
          ]
        },
        { $set: updateFields },
        { new: true, runValidators: true }
      );

      if (!updated) {
        return res.status(409).json({ message: 'Police intimation was already recorded concurrently. Please reload and retry.' });
      }

      await createAuditEntry({
        hospitalId,
        mlcCaseId: id,
        action: 'POLICE_INTIMATION_RECORDED',
        user: req.user,
        summary: `Police intimation recorded to ${policeStation} via ${body.intimationMode}`,
        diff: { before: null, after: policeIntimationData },
        req
      });

      const populated = await populateMlcCaseQuery(MlcCase.findOne({ _id: id, hospitalId }));
      return res.status(200).json({
        message: 'Police intimation recorded successfully.',
        mlcCase: projectCaseForRole(populated, req.user.role)
      });
    }

    // Subsequent update: preserve original intimation fields, allow updating acknowledgement details only
    const ackUpdates = {};
    let hasAckChange = false;
    if (typeof body.acknowledgmentNumber === 'string' && body.acknowledgmentNumber.trim()) {
      ackUpdates['policeIntimation.acknowledgmentNumber'] = body.acknowledgmentNumber.trim();
      hasAckChange = true;
    }
    if (body.acknowledgmentReceivedAt !== undefined && body.acknowledgmentReceivedAt !== null && body.acknowledgmentReceivedAt !== '') {
      const ackDateResult = parseOptionalDate(body.acknowledgmentReceivedAt, 'acknowledgmentReceivedAt');
      if (ackDateResult.error) {
        return res.status(400).json({ message: ackDateResult.error });
      }
      if (mlcCase.policeIntimation.intimationDateTime && ackDateResult.date < new Date(mlcCase.policeIntimation.intimationDateTime)) {
        return res.status(400).json({ message: 'acknowledgmentReceivedAt cannot precede intimationDateTime.' });
      }
      if (ackDateResult.date > now) {
        return res.status(400).json({ message: 'acknowledgmentReceivedAt cannot be in the future.' });
      }
      ackUpdates['policeIntimation.acknowledgmentReceivedAt'] = ackDateResult.date;
      hasAckChange = true;
    }
    if (hasAckChange) {
      ackUpdates['policeIntimation.intimationStatus'] = 'Acknowledged';
    }
    if (typeof body.gdOrFirNumber === 'string' && body.gdOrFirNumber.trim()) {
      ackUpdates['policeIntimation.gdOrFirNumber'] = body.gdOrFirNumber.trim();
    }
    if (typeof body.ioName === 'string' && body.ioName.trim()) {
      ackUpdates['policeIntimation.ioName'] = body.ioName.trim();
    }
    if (typeof body.ioBadgeNumber === 'string' && body.ioBadgeNumber.trim()) {
      ackUpdates['policeIntimation.ioBadgeNumber'] = body.ioBadgeNumber.trim();
    }

    if (Object.keys(ackUpdates).length === 0) {
      return res.status(400).json({ message: 'Provide acknowledgement details to update (acknowledgmentNumber, acknowledgmentReceivedAt, or gdOrFirNumber).' });
    }

    const beforeAck = {
      acknowledgmentNumber: mlcCase.policeIntimation.acknowledgmentNumber || null,
      acknowledgmentReceivedAt: mlcCase.policeIntimation.acknowledgmentReceivedAt || null,
      gdOrFirNumber: mlcCase.policeIntimation.gdOrFirNumber || null,
      ioName: mlcCase.policeIntimation.ioName || null,
      ioBadgeNumber: mlcCase.policeIntimation.ioBadgeNumber || null
    };

    ackUpdates.updatedBy = req.user._id;
    const updated = await MlcCase.findOneAndUpdate(
      { _id: id, hospitalId },
      { $set: ackUpdates },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(409).json({ message: 'Unable to update police acknowledgement.' });
    }

    const afterAck = {
      acknowledgmentNumber: updated.policeIntimation?.acknowledgmentNumber || null,
      acknowledgmentReceivedAt: updated.policeIntimation?.acknowledgmentReceivedAt || null,
      gdOrFirNumber: updated.policeIntimation?.gdOrFirNumber || null,
      ioName: updated.policeIntimation?.ioName || null,
      ioBadgeNumber: updated.policeIntimation?.ioBadgeNumber || null
    };

    await createAuditEntry({
      hospitalId,
      mlcCaseId: id,
      action: 'POLICE_ACK_UPDATED',
      user: req.user,
      summary: 'Police intimation acknowledgement details updated',
      diff: { before: beforeAck, after: afterAck },
      req
    });

    const populated = await populateMlcCaseQuery(MlcCase.findOne({ _id: id, hospitalId }));
    return res.status(200).json({
      message: 'Police acknowledgement updated successfully.',
      mlcCase: projectCaseForRole(populated, req.user.role)
    });
  } catch (error) {
    console.error('Record Police Intimation Error:', error);
    return res.status(500).json({ message: 'Server error recording police intimation.' });
  }
};

// @desc    Upload evidence document for an MLC case
// @route   POST /api/mlc/cases/:id/documents
// @access  Private (admin, assigned doctor, ipd)
const uploadMlcDocument = async (req, res) => {
  let uploadedPublicId = null;
  let uploadedResourceType = 'auto';
  let docPersisted = false;

  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid MLC case ID format.' });
    }

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId }).select('mlcNumber examiningDoctorId createdBy isSigned status');
    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (req.user.role === 'doctor' && !isDoctorAssignedToCase(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: You are not assigned to this MLC case.' });
    }

    const body = req.body || {};
    const category = body.category;
    if (!DOCUMENT_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Invalid document category.' });
    }

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      return res.status(400).json({ message: 'Document title is required.' });
    }

    const originalFileName = typeof body.originalFileName === 'string' && body.originalFileName.trim()
      ? body.originalFileName.trim()
      : `${title.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

    const rawFileData = typeof body.fileData === 'string' ? body.fileData.trim() : '';
    if (!rawFileData) {
      return res.status(400).json({ message: 'fileData (Base64 or Data URI) is required.' });
    }

    let mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    let base64Payload = rawFileData;
    const dataUriMatch = /^data:([^;]+);base64,(.+)$/i.exec(rawFileData);
    if (dataUriMatch) {
      mimeType = mimeType || dataUriMatch[1].trim().toLowerCase();
      base64Payload = dataUriMatch[2];
    }

    if (!ALLOWED_EVIDENCE_MIMES.includes(mimeType)) {
      return res.status(400).json({ message: 'Unsupported MIME type. Allowed types: image/jpeg, image/png, application/pdf.' });
    }

    const fileBuffer = Buffer.from(base64Payload, 'base64');
    if (!fileBuffer || fileBuffer.length === 0) {
      return res.status(400).json({ message: 'Uploaded file is empty or invalid base64.' });
    }

    const maxBytes = Number(process.env.MLC_MAX_EVIDENCE_BYTES) > 0
      ? Number(process.env.MLC_MAX_EVIDENCE_BYTES)
      : DEFAULT_MAX_EVIDENCE_BYTES;

    if (fileBuffer.length > maxBytes) {
      return res.status(400).json({ message: `File size exceeds the maximum allowed limit of ${maxBytes} bytes.` });
    }

    // Server-side SHA-256 checksum (never trust client-provided checksum)
    const sha256Checksum = crypto.createHash('sha256').update(fileBuffer).digest('hex');
    const uploadUri = dataUriMatch ? rawFileData : `data:${mimeType};base64,${base64Payload}`;
    const isPdf = mimeType === 'application/pdf';
    uploadedResourceType = isPdf ? 'raw' : 'image';

    const uploadResult = await cloudinary.uploader.upload(uploadUri, {
      folder: `medora360/mlc/${hospitalId}/${id}`,
      resource_type: uploadedResourceType,
      ...(isPdf ? { public_id: `mlc_doc_${Date.now()}.pdf` } : {})
    });

    if (!uploadResult || !uploadResult.public_id || !uploadResult.secure_url) {
      return res.status(502).json({ message: 'Evidence upload failed at storage provider.' });
    }

    uploadedPublicId = uploadResult.public_id;
    const now = new Date();
    const remarks = typeof body.remarks === 'string' && body.remarks.trim()
      ? body.remarks.trim()
      : 'Initial evidence document uploaded and collected';

    const createdDoc = await MlcDocument.create({
      hospitalId,
      mlcCaseId: id,
      category,
      title,
      originalFileName,
      mimeType,
      fileSize: fileBuffer.length,
      cloudinaryPublicId: uploadResult.public_id,
      secureUrl: uploadResult.secure_url,
      sha256Checksum,
      uploadedBy: req.user._id,
      uploadedAt: now,
      custodyLog: [
        {
          event: 'COLLECTED',
          actorId: req.user._id,
          actorName: getActorName(req.user),
          actorRole: req.user.role,
          hospitalId,
          timestamp: now,
          remarks
        }
      ]
    });
    docPersisted = true;

    await createAuditEntry({
      hospitalId,
      mlcCaseId: id,
      action: 'DOCUMENT_UPLOADED',
      user: req.user,
      summary: `Evidence document uploaded (${category}): ${title}`,
      diff: {
        documentId: createdDoc._id,
        category,
        mimeType,
        fileSize: fileBuffer.length,
        sha256Checksum
      },
      req
    });

    return res.status(201).json({
      message: 'Evidence document uploaded successfully.',
      document: createdDoc
    });
  } catch (error) {
    // Only destroy the newly uploaded Cloudinary asset if MlcDocument was NOT persisted.
    // Never destroy an asset that a persisted MlcDocument still references.
    if (uploadedPublicId && !docPersisted) {
      try {
        await cloudinary.uploader.destroy(uploadedPublicId, { resource_type: uploadedResourceType });
      } catch (cleanupErr) {
        console.error('Cloudinary orphan cleanup failed:', cleanupErr);
      }
    }
    console.error('Upload MLC Document Error:', error);
    return res.status(500).json({
      message: docPersisted
        ? 'Evidence document was persisted, but required audit logging failed. Please contact administrator.'
        : 'Server error uploading MLC evidence document.'
    });
  }
};

// @desc    List evidence documents for an MLC case
// @route   GET /api/mlc/cases/:id/documents
// @access  Private (admin, assigned doctor, ipd)
const getMlcDocuments = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid MLC case ID format.' });
    }

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId }).select('mlcNumber examiningDoctorId createdBy');
    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (req.user.role === 'doctor' && !isDoctorAssignedToCase(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: You are not assigned to this MLC case.' });
    }

    const documents = await MlcDocument.find({ hospitalId, mlcCaseId: id })
      .sort({ uploadedAt: 1, createdAt: 1 })
      .lean();

    await createAuditEntry({
      hospitalId,
      mlcCaseId: id,
      action: 'DOCUMENT_VIEWED',
      user: req.user,
      summary: `Viewed ${documents.length} evidence document(s) for ${mlcCase.mlcNumber}`,
      diff: { count: documents.length },
      req
    });

    return res.status(200).json({
      mlcNumber: mlcCase.mlcNumber,
      documents
    });
  } catch (error) {
    console.error('Get MLC Documents Error:', error);
    return res.status(500).json({ message: 'Server error loading MLC evidence documents.' });
  }
};

// @desc    Stream/preview an MLC evidence document securely
// @route   GET /api/mlc/cases/:id/documents/:docId/preview
// @access  Private (admin, assigned doctor, ipd)
const previewMlcDocument = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }

    const { id, docId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(docId)) {
      return res.status(400).json({ message: 'Invalid MLC case or document ID format.' });
    }

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId }).select('examiningDoctorId createdBy');
    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (req.user.role === 'doctor' && !isDoctorAssignedToCase(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: You are not assigned to this MLC case.' });
    }

    const doc = await MlcDocument.findOne({ _id: docId, mlcCaseId: id, hospitalId }).lean();
    if (!doc || !doc.secureUrl) {
      return res.status(404).json({ message: 'Evidence document not found.' });
    }

    const resType = doc.secureUrl.includes('/raw/upload/') ? 'raw' : 'image';
    const fmt = doc.mimeType === 'application/pdf' ? 'pdf' : (doc.mimeType === 'image/png' ? 'png' : 'jpg');

    const candidateUrls = [doc.secureUrl];
    if (doc.cloudinaryPublicId) {
      candidateUrls.push(
        cloudinary.url(doc.cloudinaryPublicId, {
          resource_type: resType,
          type: 'upload',
          sign_url: true,
          secure: true,
          ...(resType === 'image' ? { format: fmt } : {})
        })
      );
      candidateUrls.push(
        cloudinary.utils.private_download_url(doc.cloudinaryPublicId, fmt, {
          resource_type: resType,
          type: 'upload',
          expires_at: Math.floor(Date.now() / 1000) + 300
        })
      );
      if (resType === 'image' && doc.mimeType === 'application/pdf') {
        candidateUrls.push(
          cloudinary.utils.private_download_url(doc.cloudinaryPublicId, '', {
            resource_type: 'image',
            type: 'upload',
            expires_at: Math.floor(Date.now() / 1000) + 300
          })
        );
      }
    }

    let upstreamRes = null;
    let lastStatus = null;
    for (const candidateUrl of candidateUrls) {
      if (!candidateUrl) continue;
      const attempt = await fetch(candidateUrl);
      if (attempt.ok) {
        upstreamRes = attempt;
        break;
      }
      lastStatus = attempt.status;
    }

    if (!upstreamRes) {
      console.error('MLC Preview upstream fetch failed:', { docId, resType, lastStatus });
      return res.status(502).json({
        message: `Unable to retrieve evidence file from storage provider (upstream ${lastStatus || 'error'}).`
      });
    }

    const arrayBuffer = await upstreamRes.arrayBuffer();
    const safeName = String(doc.originalFileName || 'evidence').replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    return res.status(200).send(Buffer.from(arrayBuffer));
  } catch (error) {
    console.error('Preview MLC Document Error:', error);
    return res.status(500).json({ message: 'Server error retrieving MLC evidence document.' });
  }
};

// @desc    Append a chain-of-custody event to an MLC evidence document
// @route   POST /api/mlc/cases/:id/documents/:docId/custody
// @access  Private (admin, assigned doctor, ipd; ARCHIVED requires admin pre-signoff)
const addMlcCustodyEvent = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }

    const { id, docId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(docId)) {
      return res.status(400).json({ message: 'Invalid MLC case or document ID format.' });
    }

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId }).select('mlcNumber examiningDoctorId createdBy isSigned status');
    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (req.user.role === 'doctor' && !isDoctorAssignedToCase(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: You are not assigned to this MLC case.' });
    }

    const doc = await MlcDocument.findOne({ _id: docId, mlcCaseId: id, hospitalId });
    if (!doc) {
      return res.status(404).json({ message: 'Evidence document not found for this MLC case.' });
    }

    const body = req.body || {};
    const eventType = body.eventType;
    if (!CUSTODY_EVENTS.includes(eventType)) {
      return res.status(400).json({ message: 'Invalid custody eventType.' });
    }

    const recipient = typeof body.recipient === 'string' ? body.recipient.trim() : '';
    const remarks = typeof body.remarks === 'string' ? body.remarks.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim() : remarks;

    if (TRANSFER_EVENTS.has(eventType) && !recipient) {
      return res.status(400).json({ message: `recipient is required for ${eventType} custody events.` });
    }

    if (eventType === 'ARCHIVED') {
      if (req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Only admin can archive MLC evidence documents.' });
      }
      if (mlcCase.isSigned || mlcCase.status === 'Closed') {
        return res.status(409).json({ message: 'Cannot archive evidence after MLR signing or case closure.' });
      }
      if (!reason) {
        return res.status(400).json({ message: 'Mandatory reason is required to archive an evidence document.' });
      }
    }

    const now = new Date();
    const custodyEntry = {
      event: eventType,
      actorId: req.user._id,
      actorName: getActorName(req.user),
      actorRole: req.user.role,
      hospitalId,
      timestamp: now,
      recipient: recipient || undefined,
      remarks: remarks || (eventType === 'ARCHIVED' ? reason : undefined)
    };

    const currentLogLength = Array.isArray(doc.custodyLog) ? doc.custodyLog.length : 0;
    const updateOps = {
      $push: { custodyLog: custodyEntry }
    };
    if (eventType === 'ARCHIVED') {
      updateOps.$set = {
        isArchived: true,
        archivedAt: now,
        archivedBy: req.user._id,
        archiveReason: reason
      };
    }

    const updatedDoc = await MlcDocument.findOneAndUpdate(
      {
        _id: docId,
        mlcCaseId: id,
        hospitalId,
        custodyLog: { $size: currentLogLength }
      },
      updateOps,
      { new: true, runValidators: true }
    );

    if (!updatedDoc) {
      return res.status(409).json({ message: 'Custody log was modified concurrently. Please reload and retry.' });
    }

    try {
      await createAuditEntry({
        hospitalId,
        mlcCaseId: id,
        action: eventType === 'ARCHIVED' ? 'DOCUMENT_ARCHIVED' : 'CUSTODY_UPDATED',
        user: req.user,
        summary: eventType === 'ARCHIVED'
          ? `Evidence document archived: ${doc.title}`
          : `Custody event ${eventType} recorded for ${doc.title}`,
        diff: {
          documentId: docId,
          eventType,
          recipient: recipient || null,
          remarks: custodyEntry.remarks || null
        },
        req
      });
    } catch (auditErr) {
      console.error('MLC Custody/Archive Audit Failure (custody persisted):', auditErr);
      return res.status(500).json({
        message: eventType === 'ARCHIVED'
          ? 'Evidence archive was recorded, but required DOCUMENT_ARCHIVED audit logging failed.'
          : 'Custody event was appended, but required CUSTODY_UPDATED audit logging failed.'
      });
    }

    return res.status(200).json({
      message: `Custody event ${eventType} recorded successfully.`,
      document: updatedDoc
    });
  } catch (error) {
    console.error('Add MLC Custody Event Error:', error);
    return res.status(500).json({ message: 'Server error recording MLC custody event.' });
  }
};

// @desc    Close an MLC case
// @route   PATCH /api/mlc/cases/:id/close
// @access  Private (admin, assigned doctor)
const closeMlcCase = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid MLC case ID format.' });
    }

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId });
    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (req.user.role === 'doctor' && !isDoctorAssignedToCase(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: You are not assigned to this MLC case.' });
    }

    if (mlcCase.status === 'Closed') {
      return res.status(409).json({ message: 'MLC case is already closed.' });
    }

    const body = req.body || {};
    const closureReason = body.closureReason;
    if (!CLOSURE_REASONS.includes(closureReason)) {
      return res.status(400).json({ message: 'Invalid closureReason.' });
    }

    const closureRemarks = typeof body.closureRemarks === 'string' ? body.closureRemarks.trim() : '';
    if (closureRemarks.length < 5) {
      return res.status(400).json({ message: 'Meaningful closureRemarks (at least 5 characters) are required.' });
    }

    const hasPoliceAck = Boolean(
      mlcCase.policeIntimation?.acknowledgmentNumber ||
      mlcCase.policeIntimation?.acknowledgmentReceivedAt
    );
    const noAckJustification = typeof body.noAckJustification === 'string' ? body.noAckJustification.trim() : '';
    if (!hasPoliceAck && noAckJustification.length < 5) {
      return res.status(400).json({
        message: 'Police acknowledgment is missing. Provide noAckJustification (at least 5 characters) to close without acknowledgment.'
      });
    }

    const persistedNoAckJustification = !hasPoliceAck ? noAckJustification : '';

    const now = new Date();
    const updated = await MlcCase.findOneAndUpdate(
      { _id: id, hospitalId, status: { $ne: 'Closed' } },
      {
        $set: {
          status: 'Closed',
          closedBy: req.user._id,
          closedAt: now,
          closureReason,
          closureRemarks,
          noAckJustification: persistedNoAckJustification,
          updatedBy: req.user._id
        }
      },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(409).json({ message: 'MLC case was closed concurrently. Please reload.' });
    }

    await createAuditEntry({
      hospitalId,
      mlcCaseId: id,
      action: 'CASE_CLOSED',
      user: req.user,
      summary: `MLC case closed (${closureReason})`,
      diff: {
        before: { status: mlcCase.status },
        after: {
          status: 'Closed',
          closureReason,
          closureRemarks,
          noAckJustification: persistedNoAckJustification || null,
          closedAt: now
        }
      },
      req
    });

    const populated = await populateMlcCaseQuery(MlcCase.findOne({ _id: id, hospitalId }));
    return res.status(200).json({
      message: 'MLC case closed successfully.',
      mlcCase: projectCaseForRole(populated, req.user.role)
    });
  } catch (error) {
    console.error('Close MLC Case Error:', error);
    return res.status(500).json({ message: 'Server error closing MLC case.' });
  }
};

// @desc    Get chronological audit history for an MLC case
// @route   GET /api/mlc/cases/:id/audit
// @access  Private (admin, doctor, ipd)
const getMlcCaseAudit = async (req, res) => {
  try {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(403).json({ message: 'Hospital tenant context is required.' });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid MLC case ID format.' });
    }

    const mlcCase = await MlcCase.findOne({ _id: id, hospitalId }).select('examiningDoctorId createdBy mlcNumber');
    if (!mlcCase) {
      const existsElsewhere = await MlcCase.exists({ _id: id });
      if (existsElsewhere) {
        return res.status(403).json({ message: 'Access denied: MLC case belongs to another hospital.' });
      }
      return res.status(404).json({ message: 'MLC case not found.' });
    }

    if (req.user.role === 'doctor' && !isDoctorAssignedToCase(mlcCase, req.user._id)) {
      return res.status(403).json({ message: 'Access denied: You are not assigned to this MLC case.' });
    }

    const auditLogs = await MlcAuditLog.find({ hospitalId, mlcCaseId: id })
      .sort({ createdAt: 1 })
      .lean();

    return res.status(200).json({
      mlcNumber: mlcCase.mlcNumber,
      auditLogs
    });
  } catch (error) {
    console.error('Get MLC Audit Error:', error);
    return res.status(500).json({ message: 'Server error loading MLC audit trail.' });
  }
};

module.exports = {
  createMlcCase,
  getMlcCases,
  getMlcCaseById,
  updateMlcCase,
  updateMlcExamination,
  updateMlcInjuries,
  signMlcCase,
  amendMlcCase,
  recordPoliceIntimation,
  uploadMlcDocument,
  getMlcDocuments,
  previewMlcDocument,
  addMlcCustodyEvent,
  closeMlcCase,
  getMlcCaseAudit
};
