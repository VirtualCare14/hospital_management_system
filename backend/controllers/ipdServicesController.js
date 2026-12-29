const IpdAdmission = require('../models/IpdAdmission');
const IpdAdminSettings = require('../models/IpdAdminSettings');
const IpdConsumable = require('../models/IpdConsumable');
const IpdMedicine = require('../models/IpdMedicine');
const IpdLabTest = require('../models/IpdLabTest');
const IpdActivityTimeline = require('../models/IpdActivityTimeline');
const PharmacyRequest = require('../models/PharmacyRequest');
const Patient = require('../models/Patient');
const Bed = require('../models/Bed');
const User = require('../models/User');
const LabRequest = require('../models/LabRequest');
const LabTest = require('../models/LabTest');
const IpdOtRecord = require('../models/IpdOtRecord');
const OtBooking = require('../models/OtBooking');
const OperationTheatre = require('../models/OperationTheatre');
const Consultation = require('../models/Consultation');
const { doctorOwnsAdmission, getDoctorConsultationFilter } = require('../utils/doctorAccess');

const tenantFilter = (req, query = {}) => (
  req.user.hospitalId ? { ...query, hospitalId: req.user.hospitalId } : query
);

// Helper to check and auto-complete OT if past scheduledEnd, and return the status
const checkAndAutoCompleteIpdOt = async (admissionId) => {
  try {
    const otRecord = await IpdOtRecord.findOne({ admissionId }).sort({ createdAt: -1 });
    if (otRecord && (otRecord.status === 'In Progress' || otRecord.status === 'Scheduled') && otRecord.otScheduling?.scheduledEnd) {
      if (new Date() > new Date(otRecord.otScheduling.scheduledEnd)) {
        otRecord.status = 'Completed';
        otRecord.schedulingStatus = 'Completed';
        await otRecord.save();
        
        if (otRecord.otScheduling.otBookingId) {
          await OtBooking.findByIdAndUpdate(otRecord.otScheduling.otBookingId, { status: 'Completed' });
        }
        if (otRecord.otScheduling.otId) {
          const activeBookings = await OtBooking.countDocuments({
            otId: otRecord.otScheduling.otId,
            status: { $in: ['Scheduled', 'In Progress'] }
          });
          if (activeBookings === 0) {
            await OperationTheatre.findByIdAndUpdate(otRecord.otScheduling.otId, { availabilityStatus: 'Available' });
          }
        }
        return 'Completed';
      }
    }
    return otRecord ? otRecord.status : null;
  } catch (err) {
    console.error('checkAndAutoCompleteIpdOt error:', err);
    return null;
  }
};

// Helper to add timeline entry
const addTimeline = async (req, admissionId, patientId, activity, description, metadata = {}) => {
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

  return IpdActivityTimeline.create({
    hospitalId: req.user.hospitalId,
    admissionId,
    patientId,
    activity,
    description,
    date: dateStr,
    time: timeStr,
    performedBy: req.user._id,
    performedByName: req.user.doctorName || req.user.username || 'System',
    metadata
  });
};

// @desc    Get all IPD admissions with full patient details (for Patient List)
const getDoctorAdmissionFilter = async (hospitalId, targetDoctorId) => {
  const IpdReferral = require('../models/IpdReferral');
  const Consultation = require('../models/Consultation');

  const hospitalQuery = hospitalId ? { hospitalId } : {};

  const referrals = await IpdReferral.find({
    ...hospitalQuery,
    referredByDoctor: targetDoctorId
  }).select('admissionId patientId');

  const referredAdmissionIds = referrals.map(r => r.admissionId).filter(Boolean);
  const referredPatientIdsFromReferral = referrals.map(r => r.patientId).filter(Boolean);

  const consultations = await Consultation.find({
    ...hospitalQuery,
    doctorId: targetDoctorId
  }).select('patientId');

  const referredPatientIdsFromConsultation = consultations.map(c => c.patientId).filter(Boolean);

  const allReferredPatientIds = [
    ...new Set([
      ...referredPatientIdsFromReferral.map(id => id.toString()),
      ...referredPatientIdsFromConsultation.map(id => id.toString())
    ])
  ];

  return {
    $or: [
      { doctorInCharge: targetDoctorId },
      { referredDoctor: targetDoctorId },
      { _id: { $in: referredAdmissionIds } },
      { patientId: { $in: allReferredPatientIds } }
    ]
  };
};

// @route   GET /api/ipd/patients
// @access  Private
const getIpdPatientList = async (req, res) => {
  try {
    const { search, roomType, bedType, status, fromDate, toDate, doctorId, page = 1, limit = 20 } = req.query;

    let query = tenantFilter(req);

    // Apply doctor filtering if requested by doctor role or doctorId query param
    const targetDoctorId = req.user?.role === 'doctor' ? req.user._id : doctorId;
    if (targetDoctorId) {
      const doctorFilter = await getDoctorAdmissionFilter(req.user.hospitalId, targetDoctorId);
      query = {
        $and: [
          query,
          doctorFilter
        ]
      };
    }

    if (search) {
      const searchRegex = new RegExp(search, 'i');
      const matchingPatients = await Patient.find({
        hospitalId: req.user.hospitalId,
        $or: [
          { patientName: searchRegex },
          { uhid: searchRegex },
          { mobile: searchRegex }
        ]
      }).select('_id');
      const patientIds = matchingPatients.map(p => p._id);

      const searchCondition = {
        $or: [
          { patientId: { $in: patientIds } },
          { ipdNumber: searchRegex },
          { pidNumber: searchRegex }
        ]
      };

      if (query.$and) {
        query.$and.push(searchCondition);
      } else {
        query = {
          $and: [
            query,
            searchCondition
          ]
        };
      }
    }

    if (status) query.status = status;

    if (fromDate || toDate) {
      query.admissionDate = {};
      if (fromDate) query.admissionDate.$gte = new Date(fromDate);
      if (toDate) {
        const endDate = new Date(toDate);
        endDate.setHours(23, 59, 59, 999);
        query.admissionDate.$lte = endDate;
      }
    }

    const admissions = await IpdAdmission.find(query)
      .populate('patientId', 'patientName uhid mobile dob gender address isMlc')
      .populate('roomId', 'roomType')
      .populate('bedId', 'bedNumber bedType pricePerDay')
      .populate('doctorInCharge', 'doctorName username specialization')
      .populate({ path: 'referredDoctor', select: 'doctorName username' })
      .sort({ createdAt: -1 });

    let filteredAdmissions = admissions;
    if (roomType) {
      filteredAdmissions = filteredAdmissions.filter(
        a => a.roomId?.roomType?.toLowerCase() === roomType.toLowerCase()
      );
    }
    if (bedType) {
      filteredAdmissions = filteredAdmissions.filter(
        a => a.bedId?.bedType?.toLowerCase() === bedType.toLowerCase()
      );
    }

    const MlcCase = require('../models/MlcCase');
    const admissionIds = filteredAdmissions.map(a => a._id);
    const patientIdsForMlc = filteredAdmissions.map(a => a.patientId?._id || a.patientId).filter(Boolean);
    const mlcCases = (admissionIds.length > 0 || patientIdsForMlc.length > 0)
      ? await MlcCase.find({
          hospitalId: req.user.hospitalId,
          $or: [
            { admissionId: { $in: admissionIds } },
            { patientId: { $in: patientIdsForMlc } }
          ]
        }).select('_id mlcNumber status isSigned admissionId patientId').lean()
      : [];

    const mlcByAdmission = new Map();
    const mlcByPatient = new Map();
    for (const mc of mlcCases) {
      if (mc.admissionId) mlcByAdmission.set(String(mc.admissionId), mc);
      if (mc.patientId && !mlcByPatient.has(String(mc.patientId))) mlcByPatient.set(String(mc.patientId), mc);
    }

    const userRole = req.user?.role?.toLowerCase?.().trim?.() || '';
    const canSeeMlcRef = ['admin', 'doctor', 'ipd'].includes(userRole);

    const admissionsWithOt = await Promise.all(
      filteredAdmissions.map(async (adm) => {
        const otStatus = await checkAndAutoCompleteIpdOt(adm._id);
        const linkedMlc = mlcByAdmission.get(String(adm._id)) || mlcByPatient.get(String(adm.patientId?._id || adm.patientId)) || null;
        const isMlcFlagged = Boolean(adm.isMlc || adm.patientId?.isMlc || linkedMlc);
        let mlcDocStatus = null;
        if (linkedMlc) {
          mlcDocStatus = (linkedMlc.isSigned || linkedMlc.status === 'Closed') ? 'Completed' : 'In Progress';
        } else if (isMlcFlagged) {
          mlcDocStatus = 'Documentation Pending';
        }
        return {
          ...adm.toObject(),
          otStatus,
          isMlc: isMlcFlagged,
          mlcDocStatus,
          ...(canSeeMlcRef && linkedMlc ? { mlcCaseId: linkedMlc._id, mlcNumber: linkedMlc.mlcNumber } : {})
        };
      })
    );

    if (req.query.page || req.query.limit) {
      const currentPage = Math.max(1, parseInt(page) || 1);
      const limitVal = Math.max(1, parseInt(limit) || 20);
      const totalRecords = admissionsWithOt.length;
      const totalPages = Math.ceil(totalRecords / limitVal) || 1;
      const paginated = admissionsWithOt.slice((currentPage - 1) * limitVal, currentPage * limitVal);

      return res.status(200).json({
        admissions: paginated,
        page: currentPage,
        pageSize: limitVal,
        totalRecords,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1
      });
    }

    res.status(200).json(admissionsWithOt);
  } catch (error) {
    console.error('Get IPD Patient List Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get single admission details with full patient info
// @route   GET /api/ipd/patients/:id
// @access  Private
const getIpdPatientDetails = async (req, res) => {
  try {
    if (!await doctorOwnsAdmission(req, req.params.id)) {
      return res.status(403).json({ message: 'You are not authorized to access this admission' });
    }
    let admissionQuery = tenantFilter(req, { _id: req.params.id });
    const admission = await IpdAdmission.findOne(admissionQuery)
      .populate('patientId', 'patientName uhid mobile dob gender address aadhaar isMlc')
      .populate('roomId', 'roomType description')
      .populate('bedId', 'bedNumber bedType pricePerDay')
      .populate('doctorInCharge', 'doctorName username specialization')
      .populate({ path: 'referredDoctor', select: 'doctorName username' });

    if (!admission) {
      return res.status(404).json({ message: 'Admission record not found' });
    }

    const otStatus = await checkAndAutoCompleteIpdOt(admission._id);
    
    // Fetch allergy details from latest completed consultation
    const latestConsultationQuery = {
      patientId: admission.patientId?._id || admission.patientId,
      consultationStatus: 'completed',
      ...(req.user?.role === 'doctor' ? await getDoctorConsultationFilter(req) : {})
    };
    const latestConsultation = await Consultation.findOne(tenantFilter(req, latestConsultationQuery))
      .sort({ createdAt: -1 });

    const MlcCase = require('../models/MlcCase');
    const linkedMlc = await MlcCase.findOne({
      hospitalId: req.user.hospitalId,
      $or: [
        { admissionId: admission._id },
        { patientId: admission.patientId?._id || admission.patientId }
      ]
    }).select('_id mlcNumber status isSigned mlcDateTime').lean();

    const isMlcFlagged = Boolean(admission.isMlc || admission.patientId?.isMlc || linkedMlc);
    let mlcDocStatus = null;
    if (linkedMlc) {
      mlcDocStatus = (linkedMlc.isSigned || linkedMlc.status === 'Closed') ? 'Completed' : 'In Progress';
    } else if (isMlcFlagged) {
      mlcDocStatus = 'Documentation Pending';
    }

    const userRole = req.user?.role?.toLowerCase?.().trim?.() || '';
    const canSeeMlcRef = ['admin', 'doctor', 'ipd'].includes(userRole);

    const admissionObj = {
      ...admission.toObject(),
      otStatus,
      allergyDetails: latestConsultation?.vitals?.drugAllergy || 'No known allergies',
      isMlc: isMlcFlagged,
      mlcDocStatus,
      ...(canSeeMlcRef && linkedMlc ? {
        mlcSummary: {
          _id: linkedMlc._id,
          mlcNumber: linkedMlc.mlcNumber,
          status: linkedMlc.status,
          isSigned: Boolean(linkedMlc.isSigned),
          mlcDateTime: linkedMlc.mlcDateTime
        }
      } : {})
    };

    res.status(200).json(admissionObj);
  } catch (error) {
    console.error('Get IPD Patient Details Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Add consumable service to IPD patient
// @route   POST /api/ipd/services/consumables
// @access  Private
const addConsumable = async (req, res) => {
  try {
    const { admissionId, serviceName, price, gst, quantity, date, time, remarks } = req.body;

    if (!admissionId || !serviceName || price === undefined || price === null || price === '' || !quantity) {
      return res.status(400).json({ message: 'Admission ID, service name, price, and quantity are required' });
    }

    const admission = await IpdAdmission.findOne(tenantFilter(req, { _id: admissionId }));
    if (!admission) return res.status(404).json({ message: 'Admission record not found' });

    const gstAmount = gst || 0;
    const subtotal = price * quantity;
    const totalAmount = subtotal + (subtotal * gstAmount / 100);

    const now = new Date();
    let dateStr = date;
    if (!dateStr) {
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      dateStr = `${day}/${month}/${year}`;
    }
    const timeStr = time || now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

    const consumable = await IpdConsumable.create({
      hospitalId: req.user.hospitalId,
      admissionId,
      patientId: admission.patientId,
      serviceName: String(serviceName).trim(),
      price: Number(price),
      gst: gstAmount,
      quantity,
      totalAmount: Math.round(totalAmount * 100) / 100,
      remarks: remarks ? String(remarks).trim() : '',
      date: dateStr,
      time: timeStr,
      addedBy: req.user._id
    });

    // Save custom consumable service to IPD settings catalog for future use if not already present
    try {
      const trimmedName = String(serviceName).trim();
      const normalizedName = trimmedName.toLowerCase();
      if (trimmedName) {
        const settingsFilter = req.user?.hospitalId ? { hospitalId: req.user.hospitalId } : {};
        let settings = await IpdAdminSettings.findOne(settingsFilter);
        if (!settings) {
          settings = new IpdAdminSettings({
            ...(req.user?.hospitalId ? { hospitalId: req.user.hospitalId } : {}),
            consumableServices: [{
              name: trimmedName,
              price: Number(price),
              gst: Number(gstAmount) || 0,
              isActive: true
            }]
          });
          await settings.save();
        } else {
          const exists = (settings.consumableServices || []).some(
            (s) => String(s.name || '').trim().toLowerCase() === normalizedName
          );
          if (!exists) {
            settings.consumableServices.push({
              name: trimmedName,
              price: Number(price),
              gst: Number(gstAmount) || 0,
              isActive: true
            });
            await settings.save();
          }
        }
      }
    } catch (catalogErr) {
      console.warn('Could not save custom consumable service to catalog:', catalogErr.message);
    }

    // Add timeline entry
    await addTimeline(req, admissionId, admission.patientId, 'Service Added',
      `Consumable: ${serviceName} x ${quantity} = ₹${Math.round(totalAmount * 100) / 100}`);

    const populated = await IpdConsumable.findById(consumable._id)
      .populate('addedBy', 'username doctorName');

    res.status(201).json({ message: 'Consumable service added', consumable: populated });
  } catch (error) {
    console.error('Add Consumable Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get consumables for an admission
// @route   GET /api/ipd/services/consumables/:admissionId
// @access  Private
const getConsumables = async (req, res) => {
  try {
    const consumables = await IpdConsumable.find(
      tenantFilter(req, { admissionId: req.params.admissionId })
    )
      .populate('addedBy', 'username doctorName')
      .sort({ createdAt: -1 });

    res.status(200).json(consumables);
  } catch (error) {
    console.error('Get Consumables Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Delete a consumable record
// @route   DELETE /api/ipd/services/consumables/:id
// @access  Private
const deleteConsumable = async (req, res) => {
  try {
    const consumable = await IpdConsumable.findOneAndDelete(
      tenantFilter(req, { _id: req.params.id })
    );
    if (!consumable) return res.status(404).json({ message: 'Consumable record not found' });
    res.status(200).json({ message: 'Consumable record deleted' });
  } catch (error) {
    console.error('Delete Consumable Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Add medicine to IPD patient
// @route   POST /api/ipd/services/medicines
// @access  Private
const addMedicine = async (req, res) => {
  try {
    const { admissionId, medicineName, quantity, unitPrice, gst, baseUnitPrice } = req.body;

    if (!admissionId || !medicineName || !quantity || unitPrice === undefined || unitPrice === null || unitPrice === '') {
      return res.status(400).json({ message: 'Admission ID, medicine name, quantity, and unit price are required' });
    }

    const admission = await IpdAdmission.findOne(tenantFilter(req, { _id: admissionId }));
    if (!admission) return res.status(404).json({ message: 'Admission record not found' });

    const numQty = parseInt(quantity, 10);
    if (isNaN(numQty) || numQty <= 0) {
      return res.status(400).json({ message: 'Valid quantity is required' });
    }

    const numUnitPrice = parseFloat(unitPrice);
    if (isNaN(numUnitPrice) || numUnitPrice < 0) {
      return res.status(400).json({ message: 'Unit price must be 0 or greater' });
    }

    const numGst = parseFloat(gst) || 0;
    const numBasePrice = (baseUnitPrice !== undefined && baseUnitPrice !== null && baseUnitPrice !== '' && !isNaN(parseFloat(baseUnitPrice)))
      ? parseFloat(baseUnitPrice)
      : numUnitPrice;

    // Stock Check: Ensure medicine was received from pharmacy and we have available quantity
    const pharmacyRequests = await PharmacyRequest.find(tenantFilter(req, {
      admissionId,
      status: { $in: ['Received', 'Return Sent', 'Return Received'] }
    }));

    let totalReceived = 0;
    pharmacyRequests.forEach(request => {
      const item = request.items.find(i => i.itemName.toLowerCase() === medicineName.toLowerCase().trim());
      if (item) {
        totalReceived += (item.receivedQty || 0) - (item.returnedQty || 0) - (item.damagedQty || 0);
      }
    });

    const administered = await IpdMedicine.find(tenantFilter(req, { admissionId, medicineName: { $regex: new RegExp('^' + medicineName.trim().replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&') + '$', 'i') } }));
    const totalAdministered = administered.reduce((sum, item) => sum + item.quantity, 0);

    const availableQty = totalReceived - totalAdministered;
    if (numQty > availableQty) {
      return res.status(400).json({
        message: `Only medicines received from the Pharmacy can be administered. Available received stock: ${availableQty}, requested: ${numQty}`
      });
    }

    // totalAmount is quantity * unitPrice (unitPrice expected to be GST-inclusive when gst provided)
    const totalAmount = Math.round(numQty * numUnitPrice * 100) / 100;

    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

    const medicine = await IpdMedicine.create({
      hospitalId: req.user.hospitalId || admission.hospitalId,
      admissionId,
      patientId: admission.patientId,
      medicineName,
      quantity: numQty,
      unitPrice: numUnitPrice,
      gst: numGst,
      baseUnitPrice: numBasePrice,
      totalAmount,
      date: dateStr,
      time: timeStr,
      addedBy: req.user._id
    });

    // Add timeline entry
    await addTimeline(req, admissionId, admission.patientId, 'Medicine Added',
      `Medicine: ${medicineName} x ${numQty} = ₹${totalAmount}`,
      { hospitalId: req.user.hospitalId || admission.hospitalId });

    const populated = await IpdMedicine.findById(medicine._id)
      .populate('addedBy', 'username doctorName');

    res.status(201).json({ message: 'Medicine administered successfully', medicine: populated });
  } catch (error) {
    console.error('Add Medicine Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Get medicines for an admission
// @route   GET /api/ipd/services/medicines/:admissionId
// @access  Private
const getMedicines = async (req, res) => {
  try {
    const medicines = await IpdMedicine.find(
      tenantFilter(req, { admissionId: req.params.admissionId })
    )
      .populate('addedBy', 'username doctorName')
      .sort({ createdAt: -1 });

    res.status(200).json(medicines);
  } catch (error) {
    console.error('Get Medicines Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Delete a medicine record
// @route   DELETE /api/ipd/services/medicines/:id
// @access  Private
const deleteMedicine = async (req, res) => {
  try {
    const medicine = await IpdMedicine.findOneAndDelete(
      tenantFilter(req, { _id: req.params.id })
    );
    if (!medicine) return res.status(404).json({ message: 'Medicine record not found' });
    res.status(200).json({ message: 'Medicine record deleted' });
  } catch (error) {
    console.error('Delete Medicine Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Add lab test to IPD patient + Auto-create Lab Request
// @route   POST /api/ipd/services/lab-tests
// @access  Private
const addLabTest = async (req, res) => {
  try {
    const { admissionId, testName, testCategory, testPrice, testId } = req.body;

    if (!admissionId || !testName) {
      return res.status(400).json({ message: 'Admission ID and test name are required' });
    }

    const admission = await IpdAdmission.findOne(tenantFilter(req, { _id: admissionId }))
      .populate('patientId', 'patientName uhid');
    if (!admission) return res.status(404).json({ message: 'Admission record not found' });

    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

    const targetHospitalId = admission.hospitalId || req.user.hospitalId;

    // Find doctor in charge for lab request
    const doctorInCharge = admission.doctorInCharge || req.user._id;

    // Auto-create Lab Request
    const labRequest = await LabRequest.create({
      hospitalId: targetHospitalId,
      patientId: admission.patientId._id,
      doctorId: doctorInCharge,
      tests: [testName],
      bookingDate: now,
      collectionType: 'Lab Visit',
      reportStatus: 'Pending',
      status: 'pending',
      remarks: `IPD Admission: ${admission.ipdNumber}`,
      statusHistory: [{
        status: 'pending',
        updatedAt: now,
        assistantName: req.user.doctorName || req.user.username,
        notes: 'Lab test requested from IPD'
      }]
    });

    // Find lab test for price info (strictly scoped to admission's hospital first, then global)
    let finalPrice = parseFloat(testPrice) || 0;
    let finalCategory = testCategory || '';
    if (!finalPrice || !finalCategory) {
      const safeNameRegex = `^${String(testName).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;
      const nameMatch = {
        $or: [
          { title: { $regex: safeNameRegex, $options: 'i' } },
          { test: { $regex: safeNameRegex, $options: 'i' } },
          { testKey: String(testName).trim().toLowerCase() }
        ]
      };
      const hospitalScope = targetHospitalId
        ? { $or: [{ hospitalId: targetHospitalId }, { hospitalId: null }, { hospitalId: { $exists: false } }] }
        : { $or: [{ hospitalId: null }, { hospitalId: { $exists: false } }] };

      let labTestMaster = null;
      if (testId) {
        labTestMaster = await LabTest.findOne({ _id: testId, ...hospitalScope });
      }
      if (!labTestMaster && targetHospitalId) {
        labTestMaster = await LabTest.findOne({
          hospitalId: targetHospitalId,
          ...(finalCategory ? { category: { $regex: `^${String(finalCategory).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } } : {}),
          ...nameMatch
        });
      }
      if (!labTestMaster) {
        labTestMaster = await LabTest.findOne({
          $or: [{ hospitalId: null }, { hospitalId: { $exists: false } }],
          ...(finalCategory ? { category: { $regex: `^${String(finalCategory).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } } : {}),
          ...nameMatch
        });
      }
      if (labTestMaster) {
        finalPrice = finalPrice || labTestMaster.totalAmount || labTestMaster.basePrice || 0;
        finalCategory = finalCategory || labTestMaster.category || '';
      }
    }

    // Create IPD lab test record
    const ipdLabTest = await IpdLabTest.create({
      hospitalId: targetHospitalId,
      admissionId,
      patientId: admission.patientId._id,
      labRequestId: labRequest._id,
      testName,
      testCategory: finalCategory,
      testPrice: finalPrice,
      date: dateStr,
      time: timeStr,
      addedBy: req.user._id,
      reportStatus: 'Pending'
    });

    // Add timeline entry
    await addTimeline(req, admissionId, admission.patientId._id, 'Lab Test Ordered',
      `Test: ${testName} (₹${finalPrice}) - Lab Request #${labRequest.labId}`,
      { labRequestId: labRequest._id, labId: labRequest.labId });

    const populated = await IpdLabTest.findById(ipdLabTest._id)
      .populate('addedBy', 'username doctorName');

    res.status(201).json({
      message: 'Lab test added and request created automatically',
      labTest: populated,
      labRequest: { _id: labRequest._id, labId: labRequest.labId }
    });
  } catch (error) {
    console.error('Add Lab Test Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get lab tests for an admission
// @route   GET /api/ipd/services/lab-tests/:admissionId
// @access  Private
const getLabTests = async (req, res) => {
  try {
    const labTests = await IpdLabTest.find(
      tenantFilter(req, { admissionId: req.params.admissionId })
    )
      .populate('addedBy', 'username doctorName')
      .populate({
        path: 'labRequestId',
        select: 'labId reportStatus status sampleStatus report collectionType tests doctorId createdAt updatedAt',
        populate: [
          { path: 'doctorId', select: 'doctorName username' },
          { path: 'report.signatoryId', select: 'name designation' }
        ]
      })
      .sort({ createdAt: -1 });

    // Sync report status from lab request
    const updatedTests = await Promise.all(labTests.map(async (test) => {
      let request = test.labRequestId;
      if (!request && test.patientId && test.testName) {
        request = await LabRequest.findOne(
          tenantFilter(req, { patientId: test.patientId, tests: test.testName })
        )
          .select('labId reportStatus status sampleStatus report collectionType tests doctorId createdAt updatedAt')
          .populate('doctorId', 'doctorName username')
          .populate('report.signatoryId', 'name designation')
          .sort({ createdAt: -1 });
        if (request) {
          test.labRequestId = request;
        }
      }

      if (request) {
        const isGenerated =
          ['Ready', 'Completed', 'Signed off', 'Delivered', 'Approved'].includes(request.reportStatus) ||
          request.status === 'completed' ||
          Boolean(request.report?.generatedAt) ||
          (Array.isArray(request.report?.parameters) && request.report.parameters.length > 0);

        if (isGenerated) {
          const nextReportDate = request.report?.completionDate ||
            (request.report?.generatedAt ? new Date(request.report.generatedAt).toLocaleDateString('en-IN') : test.date);
          if (test.reportStatus !== 'Completed' || test.reportDate !== nextReportDate) {
            test.reportStatus = 'Completed';
            test.reportDate = nextReportDate;
            await test.save();
          }
        }
      }
      return test;
    }));

    res.status(200).json(updatedTests);
  } catch (error) {
    console.error('Get Lab Tests Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update an IPD lab test record (price / name / category)
// @route   PUT /api/ipd/services/lab-tests/:id
// @access  Private
const updateLabTest = async (req, res) => {
  try {
    const { testPrice, testName, testCategory } = req.body;
    const labTest = await IpdLabTest.findOne(tenantFilter(req, { _id: req.params.id }));
    if (!labTest) return res.status(404).json({ message: 'Lab test record not found' });

    if (testPrice !== undefined && testPrice !== '' && !isNaN(Number(testPrice))) {
      labTest.testPrice = Math.max(0, Number(testPrice));
    }
    if (testName !== undefined && String(testName).trim()) {
      labTest.testName = String(testName).trim();
    }
    if (testCategory !== undefined) {
      labTest.testCategory = String(testCategory).trim();
    }
    await labTest.save();

    const populated = await IpdLabTest.findById(labTest._id)
      .populate('addedBy', 'username doctorName');
    res.status(200).json({ message: 'Lab test updated', labTest: populated });
  } catch (error) {
    console.error('Update Lab Test Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Delete an IPD lab test record
// @route   DELETE /api/ipd/services/lab-tests/:id
// @access  Private
const deleteLabTest = async (req, res) => {
  try {
    const labTest = await IpdLabTest.findOneAndDelete(
      tenantFilter(req, { _id: req.params.id })
    );
    if (!labTest) return res.status(404).json({ message: 'Lab test record not found' });
    res.status(200).json({ message: 'Lab test record deleted' });
  } catch (error) {
    console.error('Delete Lab Test Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get activity timeline for an admission
// @route   GET /api/ipd/services/timeline/:admissionId
// @access  Private
const getTimeline = async (req, res) => {
  try {
    const timeline = await IpdActivityTimeline.find(
      tenantFilter(req, { admissionId: req.params.admissionId })
    )
      .sort({ createdAt: -1 });

    res.status(200).json(timeline);
  } catch (error) {
    console.error('Get Timeline Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get patient dashboard stats for an admission
// @route   GET /api/ipd/services/dashboard/:admissionId
// @access  Private
const getPatientDashboard = async (req, res) => {
  try {
    const admission = await IpdAdmission.findOne(tenantFilter(req, { _id: req.params.admissionId }))
      .populate('patientId', 'patientName uhid dob gender mobile address')
      .populate('roomId', 'roomType')
      .populate('bedId', 'bedNumber bedType pricePerDay')
      .populate('bedHistory.roomId', 'roomType')
      .populate('bedHistory.bedId', 'bedNumber bedType pricePerDay')
      .populate('doctorInCharge', 'doctorName username');

    if (!admission) return res.status(404).json({ message: 'Admission record not found' });

    const [consumables, medicines, labTests, timeline] = await Promise.all([
      IpdConsumable.countDocuments(tenantFilter(req, { admissionId: req.params.admissionId })),
      IpdMedicine.countDocuments(tenantFilter(req, { admissionId: req.params.admissionId })),
      IpdLabTest.find(tenantFilter(req, { admissionId: req.params.admissionId })),
      IpdActivityTimeline.countDocuments(tenantFilter(req, { admissionId: req.params.admissionId }))
    ]);

    const pendingReports = labTests.filter(t => t.reportStatus === 'Pending' || t.reportStatus === 'In Progress').length;
    const completedReports = labTests.filter(t => t.reportStatus === 'Completed' || t.reportStatus === 'Approved').length;

    // Calculate billing
    let roomCharges = 0;
    let daysAdmitted = 0;
    const bedPricePerDay = admission.bedId?.pricePerDay || 0;

    if (admission.bedHistory && admission.bedHistory.length > 0) {
      admission.bedHistory.forEach(hist => {
        const startDate = new Date(hist.startDate);
        const endDate = hist.endDate ? new Date(hist.endDate) : new Date();
        const days = Math.max(1, Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24)));
        daysAdmitted += days;
        roomCharges += (hist.pricePerDay || 0) * days;
      });
    } else {
      const admissionDate = new Date(admission.admissionDate);
      const currentDate = admission.status === 'Discharged' && admission.dischargeDate
        ? new Date(admission.dischargeDate) : new Date();
      daysAdmitted = Math.max(1, Math.ceil((currentDate - admissionDate) / (1000 * 60 * 60 * 24)));
      roomCharges = bedPricePerDay * daysAdmitted;
    }

    const consumableCharges = (await IpdConsumable.find(
      tenantFilter(req, { admissionId: req.params.admissionId })
    )).reduce((sum, c) => sum + c.totalAmount, 0);

    const medicineCharges = (await IpdMedicine.find(
      tenantFilter(req, { admissionId: req.params.admissionId })
    )).reduce((sum, m) => sum + m.totalAmount, 0);

    const labCharges = labTests.reduce((sum, t) => sum + (t.testPrice || 0), 0);
    const currentTotal = roomCharges + consumableCharges + medicineCharges + labCharges;

    res.status(200).json({
      admission: {
        ipdNumber: admission.ipdNumber,
        pidNumber: admission.pidNumber,
        status: admission.status,
        admissionDate: admission.admissionDate,
        daysAdmitted
      },
      patient: admission.patientId,
      bed: {
        roomType: admission.roomId?.roomType,
        bedType: admission.bedId?.bedType,
        bedNumber: admission.bedId?.bedNumber,
        pricePerDay: bedPricePerDay
      },
      doctor: admission.doctorInCharge,
      billing: {
        roomCharges: Math.round(roomCharges * 100) / 100,
        consumableCharges: Math.round(consumableCharges * 100) / 100,
        medicineCharges: Math.round(medicineCharges * 100) / 100,
        labCharges: Math.round(labCharges * 100) / 100,
        currentTotal: Math.round(currentTotal * 100) / 100
      },
      counts: {
        consumables,
        medicines,
        labTests: labTests.length,
        pendingReports,
        completedReports,
        timelineEntries: timeline
      }
    });
  } catch (error) {
    console.error('Get Patient Dashboard Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get billing summary for an admission (with lab charges)
// @route   GET /api/ipd/services/billing/:admissionId
// @access  Private
const getBillingSummary = async (req, res) => {
  try {
    const admission = await IpdAdmission.findOne(tenantFilter(req, { _id: req.params.admissionId }))
      .populate('bedId', 'pricePerDay')
      .populate('bedHistory.bedId', 'pricePerDay');

    if (!admission) return res.status(404).json({ message: 'Admission record not found' });

    let roomCharges = 0;
    let daysAdmitted = 0;
    const bedPricePerDay = admission.bedId?.pricePerDay || 0;
    if (admission.bedHistory && admission.bedHistory.length > 0) {
      admission.bedHistory.forEach(hist => {
        const startDate = new Date(hist.startDate);
        const endDate = hist.endDate ? new Date(hist.endDate) : new Date();
        const days = Math.max(1, Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24)));
        daysAdmitted += days;
        roomCharges += (hist.pricePerDay || 0) * days;
      });
    } else {
      const admissionDate = new Date(admission.admissionDate);
      const currentDate = admission.status === 'Discharged' && admission.dischargeDate
        ? new Date(admission.dischargeDate) : new Date();
      daysAdmitted = Math.max(1, Math.ceil((currentDate - admissionDate) / (1000 * 60 * 60 * 24)));
      roomCharges = bedPricePerDay * daysAdmitted;
    }

    const bedCharges = 0; // Included in room charges

    const consumables = await IpdConsumable.find(
      tenantFilter(req, { admissionId: req.params.admissionId })
    );
    const consumableCharges = consumables.reduce((sum, c) => sum + c.totalAmount, 0);
    const consumableGST = consumables.reduce((sum, c) => {
      const baseAmount = c.price * c.quantity;
      return sum + (baseAmount * c.gst / 100);
    }, 0);
    const consumableSubtotal = consumableCharges - consumableGST;

    const medicines = await IpdMedicine.find(
      tenantFilter(req, { admissionId: req.params.admissionId })
    );
    const medicineCharges = medicines.reduce((sum, m) => sum + m.totalAmount, 0);

    const labTests = await IpdLabTest.find(
      tenantFilter(req, { admissionId: req.params.admissionId })
    );
    const labCharges = labTests.reduce((sum, t) => sum + (t.testPrice || 0), 0);

    const otRecords = await IpdOtRecord.find(
      tenantFilter(req, { admissionId: req.params.admissionId })
    );
    let otCharges = 0;
    const otChargeDetails = [];
    otRecords.forEach(rec => {
      if (rec.otCharges && rec.otCharges.length > 0) {
        rec.otCharges.forEach(charge => {
          if (!charge.isActive) return;
          const amt = charge.chargeAmount || 0;
          otCharges += amt;
          otChargeDetails.push({
            chargeName: charge.chargeName,
            chargeAmount: amt,
            proceduresPerformed: rec.proceduresPerformed || 'OT Surgery',
            date: charge.addedAt || rec.dateOfSurgery || rec.createdAt
          });
        });
      }
    });

    const subTotal = roomCharges + consumableSubtotal + medicineCharges + labCharges + otCharges;
    const grandTotal = roomCharges + consumableCharges + medicineCharges + labCharges + otCharges;

    res.status(200).json({
      roomCharges: Math.round(roomCharges * 100) / 100,
      bedCharges: Math.round(bedCharges * 100) / 100,
      consumableCharges: Math.round(consumableCharges * 100) / 100,
      consumableSubtotal: Math.round(consumableSubtotal * 100) / 100,
      consumableGST: Math.round(consumableGST * 100) / 100,
      medicineCharges: Math.round(medicineCharges * 100) / 100,
      labCharges: Math.round(labCharges * 100) / 100,
      otCharges: Math.round(otCharges * 100) / 100,
      subTotal: Math.round(subTotal * 100) / 100,
      grandTotal: Math.round(grandTotal * 100) / 100,
      daysAdmitted,
      bedPricePerDay,
      consumableCount: consumables.length,
      medicineCount: medicines.length,
      labTestCount: labTests.length,
      otRecordCount: otChargeDetails.length,
      // Details for display
      consumableDetails: consumables.map(c => ({
        serviceName: c.serviceName,
        quantity: c.quantity,
        price: c.price,
        gst: c.gst,
        totalAmount: c.totalAmount,
        date: c.date
      })),
      medicineDetails: medicines.map(m => ({
        medicineName: m.medicineName,
        quantity: m.quantity,
        unitPrice: m.unitPrice,
        totalAmount: m.totalAmount,
        date: m.date
      })),
      labTestDetails: labTests.map(t => ({
        testName: t.testName,
        testCategory: t.testCategory,
        testPrice: t.testPrice,
        reportStatus: t.reportStatus,
        date: t.date
      })),
      otChargeDetails
    });
  } catch (error) {
    console.error('Get Billing Summary Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get received medicines available to administer
// @route   GET /api/ipd/services/received-medicines/:admissionId
// @access  Private
const getReceivedMedicines = async (req, res) => {
  try {
    const { admissionId } = req.params;
    
    // Find all Received (or Return Sent/Return Received) requests for this admission
    const pharmacyRequests = await PharmacyRequest.find(tenantFilter(req, {
      admissionId,
      status: { $in: ['Received', 'Return Sent', 'Return Received'] }
    }));

    // Accumulate total received/returned quantities
    const receivedMap = {};
    pharmacyRequests.forEach(request => {
      request.items.forEach(item => {
        const nameKey = item.itemName.toLowerCase().trim();
        if (item.receivedQty > 0) {
          if (!receivedMap[nameKey]) {
            receivedMap[nameKey] = {
              itemName: item.itemName,
              totalReceived: 0,
              totalReturned: 0,
              totalDamaged: 0,
              unitPrice: item.unitPrice || 0,
              gst: item.gst || 0,
              baseUnitPrice: item.baseUnitPrice || item.unitPrice || 0,
              isCustom: item.isCustom || false
            };
          }
          receivedMap[nameKey].totalReceived += item.receivedQty || 0;
          receivedMap[nameKey].totalReturned += item.returnedQty || 0;
          receivedMap[nameKey].totalDamaged += item.damagedQty || 0;
        }
      });
    });

    // Find all already administered medicines
    const administered = await IpdMedicine.find(tenantFilter(req, { admissionId }));
    const administeredMap = {};
    administered.forEach(item => {
      const nameKey = item.medicineName.toLowerCase().trim();
      administeredMap[nameKey] = (administeredMap[nameKey] || 0) + item.quantity;
    });

    // Format list of available medicines
    const availableMedicines = Object.values(receivedMap).map(med => {
      const nameKey = med.itemName.toLowerCase().trim();
      const administeredQty = administeredMap[nameKey] || 0;
      const netReceived = med.totalReceived - med.totalReturned - med.totalDamaged;
      const availableQty = Math.max(0, netReceived - administeredQty);
      
      return {
        ...med,
        administeredQty,
        availableQty
      };
    });

    res.status(200).json(availableMedicines);
  } catch (error) {
    console.error('Get Received Medicines Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
  getIpdPatientList,
  getIpdPatientDetails,
  addConsumable,
  getConsumables,
  deleteConsumable,
  addMedicine,
  getMedicines,
  deleteMedicine,
  addLabTest,
  getLabTests,
  updateLabTest,
  deleteLabTest,
  getTimeline,
  getPatientDashboard,
  getBillingSummary,
  getReceivedMedicines
};
