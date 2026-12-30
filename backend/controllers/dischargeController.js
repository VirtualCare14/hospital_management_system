const IpdDischarge = require('../models/IpdDischarge');
const IpdAdmission = require('../models/IpdAdmission');
const Bed = require('../models/Bed');
const Patient = require('../models/Patient');
const HospitalSettings = require('../models/HospitalSettings');

// Helper to filter queries by hospitalId for multi-tenant isolation
const tenantFilter = (req, query = {}) => (
  req.user?.hospitalId ? { ...query, hospitalId: req.user.hospitalId } : query
);

const addTimeline = async (req, admissionId, patientId, activity, description, metadata = {}) => {
  try {
    const IpdActivityTimeline = require('../models/IpdActivityTimeline');
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const hospitalId = req.user?.hospitalId || metadata?.hospitalId;

    if (!hospitalId || !admissionId || !patientId) {
      return;
    }

    await IpdActivityTimeline.create({
      hospitalId,
      admissionId,
      patientId,
      activity,
      description: description || '',
      date: dateStr,
      time: timeStr,
      performedBy: req.user?._id,
      performedByName: req.user?.doctorName || req.user?.username || 'System',
      metadata
    });
  } catch (err) {
    console.error('Error logging timeline activity:', err);
  }
};

// @desc    Create a new Discharge record (Save Draft)
// @route   POST /api/ipd/discharge
// @access  Private
const createDischarge = async (req, res) => {
  try {
    const {
      admissionId, patientId, uhid, pidNumber, ipdNumber,
      patientName, patientAge, patientCategory, admissionDate, reason,
      diagnosisAtInternment, chiefComplaint, examinationOnAdmission,
      pastHistory, investigation, treatmentGiving, courseInHospital,
      treatmentInHospital, dischargeMedicine, followUp, treatmentSummary,
      preparedByName,
      dischargeDate, dischargeTime,
      physicianApproval, dischargeReason, otherDischargeReason,
      futureTreatmentRequired, medicationPrescribed,
      dischargingPhysicianTitle, dischargingPhysicianFirstName,
      dischargingPhysicianMiddleName, dischargingPhysicianLastName,
      dischargingPhysicianInitials,
      status
    } = req.body;

    if (!admissionId || !patientId) {
      return res.status(400).json({ message: 'Admission ID and Patient ID are required' });
    }

    // Verify admission exists
    const admission = await IpdAdmission.findOne(tenantFilter(req, { _id: admissionId }));
    if (!admission) {
      return res.status(404).json({ message: 'Admission record not found' });
    }

    if (admission.status === 'Discharged') {
      return res.status(400).json({ message: 'Patient has already been discharged' });
    }

    const hospitalId = req.user?.hospitalId || admission.hospitalId;
    const recordStatus = status === 'Completed' ? 'Completed' : (status || 'Draft');

    // Check if an existing draft already exists for this admission
    let discharge = await IpdDischarge.findOne(tenantFilter(req, { admissionId, status: { $ne: 'Completed' } }));

    if (discharge) {
      discharge.patientName = patientName || discharge.patientName;
      discharge.patientAge = patientAge !== undefined ? patientAge : discharge.patientAge;
      discharge.patientCategory = patientCategory !== undefined ? patientCategory : discharge.patientCategory;
      discharge.uhid = uhid || discharge.uhid;
      discharge.pidNumber = pidNumber || discharge.pidNumber;
      discharge.ipdNumber = ipdNumber || discharge.ipdNumber;
      discharge.admissionDate = admissionDate || discharge.admissionDate;
      discharge.reason = reason !== undefined ? reason : discharge.reason;
      discharge.diagnosisAtInternment = diagnosisAtInternment !== undefined ? diagnosisAtInternment : discharge.diagnosisAtInternment;
      discharge.chiefComplaint = chiefComplaint !== undefined ? chiefComplaint : discharge.chiefComplaint;
      discharge.examinationOnAdmission = examinationOnAdmission !== undefined ? examinationOnAdmission : discharge.examinationOnAdmission;
      discharge.pastHistory = pastHistory !== undefined ? pastHistory : discharge.pastHistory;
      discharge.investigation = investigation !== undefined ? investigation : discharge.investigation;
      discharge.treatmentGiving = treatmentGiving !== undefined ? treatmentGiving : discharge.treatmentGiving;
      discharge.courseInHospital = courseInHospital !== undefined ? courseInHospital : discharge.courseInHospital;
      discharge.treatmentInHospital = treatmentInHospital !== undefined ? treatmentInHospital : discharge.treatmentInHospital;
      discharge.dischargeMedicine = dischargeMedicine !== undefined ? dischargeMedicine : discharge.dischargeMedicine;
      discharge.followUp = followUp !== undefined ? followUp : discharge.followUp;
      discharge.treatmentSummary = treatmentSummary !== undefined ? treatmentSummary : discharge.treatmentSummary;
      discharge.preparedByName = preparedByName !== undefined ? preparedByName : discharge.preparedByName;
      discharge.dischargeDate = dischargeDate || discharge.dischargeDate;
      discharge.dischargeTime = dischargeTime || discharge.dischargeTime;
      discharge.physicianApproval = physicianApproval || '';
      discharge.dischargeReason = dischargeReason || '';
      discharge.otherDischargeReason = otherDischargeReason || '';
      discharge.futureTreatmentRequired = futureTreatmentRequired || '';
      discharge.medicationPrescribed = medicationPrescribed || '';
      discharge.dischargingPhysicianTitle = dischargingPhysicianTitle || discharge.dischargingPhysicianTitle;
      discharge.dischargingPhysicianFirstName = dischargingPhysicianFirstName || discharge.dischargingPhysicianFirstName;
      discharge.dischargingPhysicianMiddleName = dischargingPhysicianMiddleName || discharge.dischargingPhysicianMiddleName;
      discharge.dischargingPhysicianLastName = dischargingPhysicianLastName || discharge.dischargingPhysicianLastName;
      discharge.dischargingPhysicianInitials = dischargingPhysicianInitials || discharge.dischargingPhysicianInitials;
      discharge.status = recordStatus;
      discharge.updatedBy = req.user?._id;
    } else {
      discharge = new IpdDischarge({
        hospitalId,
        admissionId,
        patientId,
        uhid: uhid || '',
        pidNumber: pidNumber || '',
        ipdNumber: ipdNumber || '',
        patientName: patientName || '',
        patientAge: patientAge || '',
        patientCategory: patientCategory || '',
        admissionDate: admissionDate || null,
        reason: reason || '',
        diagnosisAtInternment: diagnosisAtInternment || '',
        chiefComplaint: chiefComplaint || '',
        examinationOnAdmission: examinationOnAdmission || '',
        pastHistory: pastHistory || '',
        investigation: investigation || '',
        treatmentGiving: treatmentGiving || '',
        courseInHospital: courseInHospital || '',
        treatmentInHospital: treatmentInHospital || '',
        dischargeMedicine: dischargeMedicine || '',
        followUp: followUp || '',
        treatmentSummary: treatmentSummary || '',
        preparedByName: preparedByName || '',
        dischargeDate: dischargeDate || new Date(),
        dischargeTime: dischargeTime || '',
        physicianApproval: physicianApproval || '',
        dischargeReason: dischargeReason || '',
        otherDischargeReason: otherDischargeReason || '',
        futureTreatmentRequired: futureTreatmentRequired || '',
        medicationPrescribed: medicationPrescribed || '',
        dischargingPhysicianTitle: dischargingPhysicianTitle || '',
        dischargingPhysicianFirstName: dischargingPhysicianFirstName || '',
        dischargingPhysicianMiddleName: dischargingPhysicianMiddleName || '',
        dischargingPhysicianLastName: dischargingPhysicianLastName || '',
        dischargingPhysicianInitials: dischargingPhysicianInitials || '',
        status: recordStatus,
        createdBy: req.user?._id,
        updatedBy: req.user?._id
      });
    }

    const saved = await discharge.save();
    res.status(201).json({ message: 'Discharge record saved successfully', record: saved });
  } catch (error) {
    console.error('Create Discharge Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Complete Discharge - saves record, updates admission status, frees bed
// @route   POST /api/ipd/discharge/complete
// @access  Private
const completeDischarge = async (req, res) => {
  try {
    const {
      admissionId, patientId, uhid, pidNumber, ipdNumber,
      patientName, patientAge, patientCategory, admissionDate, reason,
      diagnosisAtInternment, chiefComplaint, examinationOnAdmission,
      pastHistory, investigation, treatmentGiving, courseInHospital,
      treatmentInHospital, dischargeMedicine, followUp, treatmentSummary,
      preparedByName,
      dischargeDate, dischargeTime,
      physicianApproval, dischargeReason, otherDischargeReason,
      futureTreatmentRequired, medicationPrescribed,
      dischargingPhysicianTitle, dischargingPhysicianFirstName,
      dischargingPhysicianMiddleName, dischargingPhysicianLastName,
      dischargingPhysicianInitials,
      dischargeId
    } = req.body;

    if (!admissionId || !patientId) {
      return res.status(400).json({ message: 'Admission ID and Patient ID are required' });
    }

    if (!physicianApproval || physicianApproval !== 'Yes') {
      return res.status(400).json({ message: 'Physician approval is required to complete discharge' });
    }

    if (!dischargeReason) {
      return res.status(400).json({ message: 'Discharge reason is required' });
    }

    // Verify admission exists
    const admission = await IpdAdmission.findOne(tenantFilter(req, { _id: admissionId }));
    if (!admission) {
      return res.status(404).json({ message: 'Admission record not found' });
    }

    if (admission.status === 'Discharged') {
      return res.status(400).json({ message: 'Patient has already been discharged' });
    }

    const now = new Date();
    const dischargeDateTime = dischargeDate ? new Date(dischargeDate) : now;
    const dischargeTimeStr = dischargeTime || now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const hospitalId = req.user?.hospitalId || admission.hospitalId;

    // 1. Create or update the discharge record
    let discharge;
    if (dischargeId) {
      discharge = await IpdDischarge.findOne(tenantFilter(req, { _id: dischargeId }));
    }
    
    if (!discharge) {
      discharge = await IpdDischarge.findOne(tenantFilter(req, { admissionId, status: { $ne: 'Completed' } }));
    }

    if (discharge) {
      Object.assign(discharge, {
        patientName: patientName || discharge.patientName,
        patientAge: patientAge !== undefined ? patientAge : discharge.patientAge,
        patientCategory: patientCategory !== undefined ? patientCategory : discharge.patientCategory,
        admissionDate: admissionDate || discharge.admissionDate,
        reason: reason || discharge.reason,
        diagnosisAtInternment: diagnosisAtInternment || discharge.diagnosisAtInternment,
        chiefComplaint: chiefComplaint !== undefined ? chiefComplaint : discharge.chiefComplaint,
        examinationOnAdmission: examinationOnAdmission !== undefined ? examinationOnAdmission : discharge.examinationOnAdmission,
        pastHistory: pastHistory !== undefined ? pastHistory : discharge.pastHistory,
        investigation: investigation !== undefined ? investigation : discharge.investigation,
        treatmentGiving: treatmentGiving !== undefined ? treatmentGiving : discharge.treatmentGiving,
        courseInHospital: courseInHospital !== undefined ? courseInHospital : discharge.courseInHospital,
        treatmentInHospital: treatmentInHospital !== undefined ? treatmentInHospital : discharge.treatmentInHospital,
        dischargeMedicine: dischargeMedicine !== undefined ? dischargeMedicine : discharge.dischargeMedicine,
        followUp: followUp !== undefined ? followUp : discharge.followUp,
        treatmentSummary: treatmentSummary || discharge.treatmentSummary,
        dischargeDate: dischargeDateTime,
        dischargeTime: dischargeTimeStr,
        physicianApproval: physicianApproval || discharge.physicianApproval,
        dischargeReason: dischargeReason || discharge.dischargeReason,
        otherDischargeReason: otherDischargeReason || discharge.otherDischargeReason,
        futureTreatmentRequired: futureTreatmentRequired || discharge.futureTreatmentRequired,
        medicationPrescribed: medicationPrescribed || discharge.medicationPrescribed,
        dischargingPhysicianTitle: dischargingPhysicianTitle || discharge.dischargingPhysicianTitle,
        dischargingPhysicianFirstName: dischargingPhysicianFirstName || discharge.dischargingPhysicianFirstName,
        dischargingPhysicianMiddleName: dischargingPhysicianMiddleName || discharge.dischargingPhysicianMiddleName,
        dischargingPhysicianLastName: dischargingPhysicianLastName || discharge.dischargingPhysicianLastName,
        dischargingPhysicianInitials: dischargingPhysicianInitials || discharge.dischargingPhysicianInitials,
        status: 'Completed',
        updatedBy: req.user?._id
      });
    } else {
      discharge = new IpdDischarge({
        hospitalId,
        admissionId,
        patientId,
        uhid: uhid || '',
        pidNumber: pidNumber || '',
        ipdNumber: ipdNumber || '',
        patientName: patientName || '',
        patientAge: patientAge || '',
        patientCategory: patientCategory || '',
        admissionDate: admissionDate || null,
        reason: reason || '',
        diagnosisAtInternment: diagnosisAtInternment || '',
        chiefComplaint: chiefComplaint || '',
        examinationOnAdmission: examinationOnAdmission || '',
        pastHistory: pastHistory || '',
        investigation: investigation || '',
        treatmentGiving: treatmentGiving || '',
        courseInHospital: courseInHospital || '',
        treatmentInHospital: treatmentInHospital || '',
        dischargeMedicine: dischargeMedicine || '',
        followUp: followUp || '',
        treatmentSummary: treatmentSummary || '',
        dischargeDate: dischargeDateTime,
        dischargeTime: dischargeTimeStr,
        physicianApproval: physicianApproval || '',
        dischargeReason: dischargeReason || '',
        otherDischargeReason: otherDischargeReason || '',
        futureTreatmentRequired: futureTreatmentRequired || '',
        medicationPrescribed: medicationPrescribed || '',
        dischargingPhysicianTitle: dischargingPhysicianTitle || '',
        dischargingPhysicianFirstName: dischargingPhysicianFirstName || '',
        dischargingPhysicianMiddleName: dischargingPhysicianMiddleName || '',
        dischargingPhysicianLastName: dischargingPhysicianLastName || '',
        dischargingPhysicianInitials: dischargingPhysicianInitials || '',
        status: 'Completed',
        createdBy: req.user?._id,
        updatedBy: req.user?._id
      });
    }

    const savedDischarge = await discharge.save();

    // 2. Update admission status to Discharged
    admission.status = 'Discharged';
    admission.dischargeDate = dischargeDateTime;
    await admission.save();

    // 3. Find and free the bed
    if (admission.bedId) {
      const bed = await Bed.findById(admission.bedId);
      if (bed) {
        bed.status = 'Available';
        bed.patientId = null;
        bed.admissionId = null;
        bed.reservedAt = null;
        bed.reservedFor = null;
        await bed.save();
      }
    }

    await addTimeline(
      req,
      admission._id,
      patientId,
      'Patient Discharged',
      `Patient discharged. Reason: ${dischargeReason}. Bed released.`,
      { hospitalId }
    );

    res.json({
      message: 'Patient discharged successfully',
      record: savedDischarge,
      admission: {
        status: admission.status,
        dischargeDate: admission.dischargeDate
      }
    });
  } catch (error) {
    console.error('Complete Discharge Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Update a discharge record (draft)
// @route   PUT /api/ipd/discharge/:id
// @access  Private
const updateDischarge = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    const record = await IpdDischarge.findOne(tenantFilter(req, { _id: id }));
    if (!record) {
      return res.status(404).json({ message: 'Discharge record not found' });
    }

    const wasCompleted = record.status === 'Completed';

    // Reset status to Draft if it was Rejected
    if (record.status === 'Rejected') {
      record.status = 'Draft';
      record.rejectionRemarks = '';
    }

    const updatableFields = [
      'patientName', 'patientAge', 'patientCategory', 'admissionDate', 'reason',
      'diagnosisAtInternment', 'chiefComplaint', 'examinationOnAdmission',
      'pastHistory', 'investigation', 'treatmentGiving', 'courseInHospital',
      'treatmentInHospital', 'dischargeMedicine', 'followUp', 'treatmentSummary',
      'preparedByName',
      'dischargeDate', 'dischargeTime',
      'physicianApproval', 'dischargeReason', 'otherDischargeReason',
      'futureTreatmentRequired', 'medicationPrescribed',
      'dischargingPhysicianTitle', 'dischargingPhysicianFirstName',
      'dischargingPhysicianMiddleName', 'dischargingPhysicianLastName',
      'dischargingPhysicianInitials', 'status', 'uhid', 'pidNumber', 'ipdNumber'
    ];

    updatableFields.forEach(field => {
      if (updateData[field] !== undefined) {
        if (field === 'status' && wasCompleted) {
          return;
        }
        record[field] = updateData[field];
      }
    });

    if (wasCompleted) {
      record.status = 'Completed';
      if (updateData.dischargeDate && record.admissionId) {
        await IpdAdmission.updateOne(
          { _id: record.admissionId, status: 'Discharged' },
          { $set: { dischargeDate: new Date(updateData.dischargeDate) } }
        ).catch(() => {});
      }
    }
    record.updatedBy = req.user?._id || record.updatedBy;

    record.updatedBy = req.user?._id;
    const updated = await record.save();

    res.json({ message: 'Discharge record updated successfully', record: updated });
  } catch (error) {
    console.error('Update Discharge Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Get all discharge records for an admission
// @route   GET /api/ipd/discharge/admission/:admissionId
// @access  Private
const getDischargesByAdmission = async (req, res) => {
  try {
    const { admissionId } = req.params;
    const records = await IpdDischarge.find(
      tenantFilter(req, { admissionId })
    )
      .populate('createdBy', 'username doctorName')
      .populate('updatedBy', 'username doctorName')
      .sort({ createdAt: -1 });

    res.json(records);
  } catch (error) {
    console.error('Get Discharges Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Get all discharge records for a patient
// @route   GET /api/ipd/discharge/patient/:patientId
// @access  Private
const getDischargesByPatient = async (req, res) => {
  try {
    const { patientId } = req.params;
    const records = await IpdDischarge.find(
      tenantFilter(req, { patientId })
    )
      .populate('createdBy', 'username doctorName')
      .populate('updatedBy', 'username doctorName')
      .sort({ createdAt: -1 });

    res.json(records);
  } catch (error) {
    console.error('Get Patient Discharges Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Get single discharge record by ID
// @route   GET /api/ipd/discharge/:id
// @access  Private
const getDischargeById = async (req, res) => {
  try {
    const { id } = req.params;
    const record = await IpdDischarge.findOne(tenantFilter(req, { _id: id }))
      .populate('createdBy', 'username doctorName')
      .populate('updatedBy', 'username doctorName')
      .populate('assignedDoctorId', 'username doctorName');

    if (!record) {
      return res.status(404).json({ message: 'Discharge record not found' });
    }

    res.json(record);
  } catch (error) {
    console.error('Get Discharge Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Check if patient is discharged (for frontend validation)
// @route   GET /api/ipd/discharge/check/:admissionId
// @access  Private
const checkDischargeStatus = async (req, res) => {
  try {
    const { admissionId } = req.params;
    const admission = await IpdAdmission.findOne(tenantFilter(req, { _id: admissionId }));
    if (!admission) {
      return res.status(404).json({ message: 'Admission not found' });
    }
    res.json({
      isDischarged: admission.status === 'Discharged',
      status: admission.status,
      dischargeDate: admission.dischargeDate || null
    });
  } catch (error) {
    console.error('Check Discharge Status Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    List potential discharge reviewers (doctors and admins) in the hospital
// @route   GET /api/ipd/discharge/reviewers
// @access  Private
const listDischargeReviewers = async (req, res) => {
  try {
    const User = require('../models/User');
    const reviewers = await User.find(tenantFilter(req, {
      role: { $in: ['doctor', 'admin', 'nursing'] },
      isActive: true
    })).select('doctorName username role department');
    
    const formatted = reviewers.map(u => ({
      _id: u._id,
      name: u.doctorName || u.username,
      role: u.role,
      department: u.department || ''
    }));

    res.json(formatted);
  } catch (error) {
    console.error('List Discharge Reviewers Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Submit a discharge summary for doctor review
// @route   POST /api/ipd/discharge/submit-review
// @access  Private
const submitForReview = async (req, res) => {
  try {
    const { dischargeId, reviewerId } = req.body;
    if (!dischargeId || !reviewerId) {
      return res.status(400).json({ message: 'Discharge ID and Reviewer ID are required' });
    }

    const record = await IpdDischarge.findOne(tenantFilter(req, { _id: dischargeId }));
    if (!record) {
      return res.status(404).json({ message: 'Discharge record not found' });
    }

    if (record.status === 'Completed') {
      return res.status(400).json({ message: 'Cannot submit a completed discharge record' });
    }

    record.status = 'Pending Review';
    record.assignedDoctorId = reviewerId;
    record.rejectionRemarks = '';
    record.updatedBy = req.user?._id;

    const saved = await record.save();

    // Log timeline event safely
    await addTimeline(
      req,
      record.admissionId,
      record.patientId,
      'Discharge Review Requested',
      'Discharge summary submitted for doctor review.',
      { hospitalId: record.hospitalId }
    );

    res.json({ message: 'Discharge summary submitted for review', record: saved });
  } catch (error) {
    console.error('Submit For Review Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Get pending reviews for the logged-in doctor/reviewer (or all for admin)
// @route   GET /api/ipd/discharge/pending-reviews
// @access  Private
const getPendingReviews = async (req, res) => {
  try {
    const query = { status: 'Pending Review' };
    if (req.user?.role !== 'admin' && req.user?.role !== 'superadmin') {
      query.assignedDoctorId = req.user?._id;
    }

    const records = await IpdDischarge.find(tenantFilter(req, query))
      .populate('patientId', 'patientName uhid mobile gender dob age')
      .populate('admissionId', 'ipdNumber pidNumber admissionDate bedId roomId')
      .populate('assignedDoctorId', 'doctorName username')
      .populate('createdBy', 'doctorName username')
      .sort({ createdAt: -1 });

    res.json(records);
  } catch (error) {
    console.error('Get Pending Reviews Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Approve or reject a discharge summary review
// @route   POST /api/ipd/discharge/review
// @access  Private
const reviewDischarge = async (req, res) => {
  try {
    const { dischargeId, decision, remarks, prescription, updates } = req.body;
    if (!dischargeId || !decision) {
      return res.status(400).json({ message: 'Discharge ID and decision are required' });
    }

    const record = await IpdDischarge.findOne(tenantFilter(req, { _id: dischargeId }));
    if (!record) {
      return res.status(404).json({ message: 'Discharge record not found' });
    }

    if (req.user?.role === 'doctor' && String(record.assignedDoctorId || '') !== String(req.user._id)) {
      return res.status(403).json({ message: 'You are not authorized to review this discharge' });
    }

    if (record.status !== 'Pending Review') {
      return res.status(400).json({ message: 'This record is not pending review' });
    }

    if (decision === 'Reject') {
      if (!remarks) {
        return res.status(400).json({ message: 'Remarks are required when sending back' });
      }
      record.status = 'Rejected';
      record.rejectionRemarks = remarks;
      record.updatedBy = req.user?._id;

      const saved = await record.save();

      // Log timeline event safely
      await addTimeline(
        req,
        record.admissionId,
        record.patientId,
        'Discharge Summary Sent Back',
        `Discharge summary sent back to IPD with remarks: "${remarks}".`,
        { hospitalId: record.hospitalId }
      );

      return res.json({ message: 'Discharge summary sent back to IPD', record: saved });
    }

    if (decision === 'Approve') {
      // 1. Apply any doctor edits made during review
      if (updates && typeof updates === 'object') {
        const editableFields = [
          'patientCategory', 'reason', 'diagnosisAtInternment',
          'chiefComplaint', 'examinationOnAdmission', 'pastHistory',
          'investigation', 'treatmentGiving', 'courseInHospital',
          'treatmentInHospital', 'dischargeMedicine', 'followUp',
          'treatmentSummary', 'dischargeDate', 'dischargeTime',
          'dischargeReason', 'otherDischargeReason',
          'futureTreatmentRequired', 'medicationPrescribed'
        ];
        for (const field of editableFields) {
          if (updates[field] !== undefined) {
            record[field] = field === 'dischargeDate' && updates[field]
              ? new Date(updates[field])
              : updates[field];
          }
        }
      }

      // 2. Update discharge summary status & approval details
      record.status = 'Completed';
      record.physicianApproval = 'Yes';
      if (!record.dischargeReason) {
        record.dischargeReason = 'Patient Treated';
      }
      record.dischargePrescription = prescription || [];
      record.updatedBy = req.user?._id;

      // Extract details for physician initials/name if current reviewer is a doctor
      if (req.user?.doctorName) {
        const nameParts = req.user.doctorName.split(' ');
        record.dischargingPhysicianTitle = 'Dr.';
        record.dischargingPhysicianFirstName = nameParts[0] || '';
        record.dischargingPhysicianLastName = nameParts.slice(1).join(' ') || '';
        record.dischargingPhysicianInitials = nameParts.map(n => n.charAt(0).toUpperCase()).join('').slice(0, 3);
      }

      const saved = await record.save();

      // 2. Discharge the patient in admission
      const admission = await IpdAdmission.findById(record.admissionId);
      if (admission) {
        admission.status = 'Discharged';
        admission.dischargeDate = record.dischargeDate || new Date();
        await admission.save();

        // 3. Free the bed assignment
        if (admission.bedId) {
          const bed = await Bed.findById(admission.bedId);
          if (bed) {
            bed.status = 'Available';
            bed.patientId = null;
            bed.admissionId = null;
            bed.reservedAt = null;
            bed.reservedFor = null;
            await bed.save();
          }
        }
      }

      // Log timeline event safely
      await addTimeline(
        req,
        record.admissionId,
        record.patientId,
        'Discharge Summary Approved',
        `Discharge approved by Dr. ${req.user?.doctorName || req.user?.username || 'Doctor'}. Patient Discharged and Bed released.`,
        { hospitalId: record.hospitalId }
      );

      return res.json({ message: 'Discharge approved and completed successfully', record: saved });
    }

    res.status(400).json({ message: 'Invalid decision' });
  } catch (error) {
    console.error('Review Discharge Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

module.exports = {
  createDischarge,
  completeDischarge,
  updateDischarge,
  getDischargesByAdmission,
  getDischargesByPatient,
  getDischargeById,
  checkDischargeStatus,
  listDischargeReviewers,
  submitForReview,
  getPendingReviews,
  reviewDischarge
};
