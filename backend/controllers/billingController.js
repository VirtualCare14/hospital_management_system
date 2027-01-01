const mongoose = require('mongoose');
const Billing = require('../models/Billing');
const Patient = require('../models/Patient');
const Consultation = require('../models/Consultation');
const IpdConsumable = require('../models/IpdConsumable');
const IpdMedicine = require('../models/IpdMedicine');
const IpdLabTest = require('../models/IpdLabTest');
const IpdAdmission = require('../models/IpdAdmission');
const SameDayTreatment = require('../models/SameDayTreatment');
const SdtItem = require('../models/SdtItem');
const PharmacyDispense = require('../models/PharmacyDispense');
const LabBill = require('../models/LabBill');
const LabRequest = require('../models/LabRequest');
const Bed = require('../models/Bed');
const HospitalSettings = require('../models/HospitalSettings');
const IpdOtRecord = require('../models/IpdOtRecord');
const PharmacyBill = require('../models/PharmacyBill');
const AdvancePayment = require('../models/AdvancePayment');
const Visit = require('../models/Visit');
const PharmacyInventory = require('../models/PharmacyInventory');
const IpdAdminSettings = require('../models/IpdAdminSettings');
const Prescription = require('../models/Prescription');
const PreAuthorization = require('../models/PreAuthorization');
const TpaClaim = require('../models/TpaClaim');



const tenantFilter = (req, query = {}) => {
  let filter = req.user.hospitalId ? { ...query, hospitalId: req.user.hospitalId } : { ...query };
  if (req.user.role === 'clinic') {
    // If query does not already specify user-scoped fields, do not restrict blindly if patientId or _id is present
    if (!filter.createdBy && !filter.doctorId && !filter.patientId && !filter._id) {
      filter.createdBy = req.user._id;
    }
  }
  return filter;
};

// Helper to get patient IDs strictly belonging to this clinic
const getClinicPatientIdsForBilling = async (req) => {
  if (!req?.user || req.user.role !== 'clinic') return null;
  const hFilter = req.user.hospitalId ? { hospitalId: req.user.hospitalId } : {};
  const [visitPatientIds, directPatientIds, consultPatientIds, rxPatientIds] = await Promise.all([
    Visit.find({
      ...hFilter,
      $or: [{ createdBy: req.user._id }, { doctorId: req.user._id }]
    }).distinct('patientId'),
    Patient.find({
      ...hFilter,
      createdBy: req.user._id
    }).distinct('_id'),
    Consultation.find({
      ...hFilter,
      doctorId: req.user._id
    }).distinct('patientId'),
    Prescription.find({
      ...hFilter,
      doctorId: req.user._id
    }).distinct('patientId')
  ]);
  return [...new Set([
    ...visitPatientIds.map(id => id?.toString()),
    ...directPatientIds.map(id => id?.toString()),
    ...consultPatientIds.map(id => id?.toString()),
    ...rxPatientIds.map(id => id?.toString())
  ].filter(Boolean))];
};

// Helper to get patient by UHID
const getPatientByUhid = async (req, uhid) => {
  let query = req.user?.hospitalId ? { uhid, hospitalId: req.user.hospitalId } : { uhid };
  if (req.user?.role === 'clinic') {
    const clinicPatientIds = await getClinicPatientIdsForBilling(req);
    if (!clinicPatientIds || clinicPatientIds.length === 0) return null;
    query._id = { $in: clinicPatientIds };
  }
  const patient = await Patient.findOne(query);
  if (!patient) return null;
  const age = patient.dob ? Math.floor((new Date() - new Date(patient.dob)) / (365.25 * 24 * 60 * 60 * 1000)) : null;
  return { ...patient.toObject(), patientAge: age };
};

// Helper to check if patient is currently in IPD or Same Day Care and not discharged yet
const checkPatientDischargeStatus = async (req, patientId, billType = '') => {
  if (!patientId) return { allowed: true };

  // 1. Check IPD Active Admission (status != Discharged)
  const activeIpd = await IpdAdmission.findOne(tenantFilter(req, {
    patientId,
    status: { $ne: 'Discharged' }
  })).sort({ createdAt: -1 });

  if (activeIpd) {
    return {
      allowed: false,
      reason: `Cannot finalize bill: Patient is currently admitted in IPD (Status: ${activeIpd.status}, IPD No: ${activeIpd.ipdNumber}) and has not been discharged yet. Please complete patient discharge before finalizing the bill.`
    };
  }

  // 2. Check Active Same Day Care / Same Day Treatment (status != Completed)
  const latestSdt = await SameDayTreatment.findOne(tenantFilter(req, { patientId })).sort({ createdAt: -1 });
  if (latestSdt && latestSdt.status !== 'Completed' && latestSdt.treatmentType && latestSdt.treatmentType.trim() !== '') {
    return {
      allowed: false,
      reason: `Cannot finalize bill: Patient is currently undergoing Same Day Care (${latestSdt.treatmentType || 'Care'}) and has not been marked completed/discharged yet.`
    };
  }

  // 3. Verify specific IPD billType
  if (billType === 'IPD' || billType === 'BedCharge') {
    const latestIpd = await IpdAdmission.findOne(tenantFilter(req, { patientId })).sort({ createdAt: -1 });
    if (latestIpd && latestIpd.status !== 'Discharged') {
      return {
        allowed: false,
        reason: `Cannot finalize IPD bill: Patient IPD admission (IPD No: ${latestIpd.ipdNumber}) status is "${latestIpd.status}". Discharge must be completed first.`
      };
    }
  }

  // 4. Verify specific Same Day Care billType
  if (billType === 'SameDayTreatment' || billType === 'Same Day Care') {
    const latestSdt = await SameDayTreatment.findOne(tenantFilter(req, { patientId })).sort({ createdAt: -1 });
    if (latestSdt && latestSdt.status !== 'Completed') {
      return {
        allowed: false,
        reason: `Cannot finalize Same Day Care bill: Care record status is "${latestSdt.status}". Discharge / completion must be saved first.`
      };
    }
  }

  return { allowed: true };
};

// Helper to format date
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

// Helper to calculate quantity for medicine if qty is missing or 0
const calculateMedicineQty = (med) => {
  if (med.qty && Number(med.qty) > 0) {
    return Number(med.qty);
  }
  let dailyDoses = 0;
  if (med.morning) dailyDoses += 1;
  if (med.afternoon) dailyDoses += 1;
  if (med.night) dailyDoses += 1;

  if (dailyDoses === 0 && med.frequency) {
    const parts = String(med.frequency).split('-').map(p => Number(p.trim())).filter(n => !isNaN(n));
    if (parts.length > 0) {
      dailyDoses = parts.reduce((sum, n) => sum + n, 0);
    }
  }

  let days = 1;
  if (med.duration) {
    const match = String(med.duration).match(/\d+/);
    if (match) days = Number(match[0]);
  }

  const calculated = dailyDoses * days;
  return calculated > 0 ? calculated : 1;
};

// @desc    Get patients eligible for billing (patients with billable services)
// @route   GET /api/billing/eligible-patients
// @access  Private
// @desc    Get patients eligible for billing (patients with billable services) - Ultra Fast
// @route   GET /api/billing/eligible-patients
// @access  Private
const getEligiblePatients = async (req, res) => {
  try {
    const { search, module, fromDate, toDate, page = 1, limit = 20 } = req.query;
    const currentPage = Math.max(1, parseInt(page) || 1);
    const limitVal = Math.max(1, parseInt(limit) || 20);

    const startDateObj = fromDate ? new Date(`${fromDate}T00:00:00.000+05:30`) : null;
    const endDateObj = toDate ? new Date(`${toDate}T23:59:59.999+05:30`) : null;

    const tf = tenantFilter(req);

    // Build patient search filter
    let patientFilter = { ...tf };
    if (search && search.trim()) {
      const regex = { $regex: search.trim(), $options: 'i' };
      patientFilter.$or = [
        { uhid: regex },
        { patientName: regex },
        { mobile: regex }
      ];
    }

    let candidatePatientIds = [];
    const clinicPatientIds = await getClinicPatientIdsForBilling(req);

    if (module === 'SameDayCare') {
      const sdtRecords = await SameDayTreatment.find(tenantFilter(req, { status: 'Completed' }), 'patientId').lean();
      candidatePatientIds = [...new Set(sdtRecords.map(r => r.patientId?.toString()).filter(Boolean))];
    } else if (module === 'OPD') {
      const consultQuery = req.user.role === 'clinic'
        ? { $or: [{ doctorId: req.user._id }, ...(clinicPatientIds?.length ? [{ patientId: { $in: clinicPatientIds } }] : [])], isBilled: false }
        : tenantFilter(req, { isBilled: false });

      const [consultations, opdVisits, patients] = await Promise.all([
        Consultation.find(consultQuery, 'patientId').lean(),
        Visit.find(tenantFilter(req, { visitType: 'OPD' }), 'patientId').sort({ createdAt: -1 }).limit(300).lean(),
        Patient.find(patientFilter, '_id').sort({ createdAt: -1 }).limit(100).lean()
      ]);
      const set = new Set([
        ...consultations.map(c => c.patientId?.toString()),
        ...opdVisits.map(v => v.patientId?.toString()),
        ...patients.map(p => p._id.toString())
      ].filter(Boolean));
      candidatePatientIds = Array.from(set);
    } else if (module === 'IPD') {
      const admissions = await IpdAdmission.find(tenantFilter(req, { status: { $in: ['Admitted', 'Shifted'] } }), 'patientId').lean();
      candidatePatientIds = [...new Set(admissions.map(a => a.patientId?.toString()).filter(Boolean))];
    } else if (module === 'Lab') {
      const [labs, labBills] = await Promise.all([
        IpdLabTest.find(tenantFilter(req, { billed: false }), 'patientId').lean(),
        LabBill.find(tenantFilter(req, { status: { $ne: 'Cancelled' } }), 'patientId').sort({ createdAt: -1 }).limit(300).lean()
      ]);
      candidatePatientIds = [...new Set([
        ...labs.map(l => l.patientId?.toString()),
        ...labBills.map(lb => lb.patientId?.toString())
      ].filter(Boolean))];
    } else if (module === 'Pharmacy') {
      const meds = await IpdMedicine.find(tenantFilter(req, { billed: false }), 'patientId').lean();
      candidatePatientIds = [...new Set(meds.map(m => m.patientId?.toString()).filter(Boolean))];
    } else if (module === 'OT') {
      const ots = await IpdOtRecord.find(tenantFilter(req, { isBilled: false }), 'patientId').lean();
      candidatePatientIds = [...new Set(ots.map(o => o.patientId?.toString()).filter(Boolean))];
    } else {
      // All Connected Modules (Default)
      const consultQuery = req.user.role === 'clinic'
        ? { $or: [{ doctorId: req.user._id }, ...(clinicPatientIds?.length ? [{ patientId: { $in: clinicPatientIds } }] : [])], isBilled: false }
        : tenantFilter(req, { isBilled: false });

      const [
        consultations,
        opdVisits,
        consumables,
        medicines,
        labs,
        labBills,
        ots,
        sdts,
        admissions,
        recentPatients
      ] = await Promise.all([
        Consultation.find(consultQuery, 'patientId').lean(),
        Visit.find(tenantFilter(req, { visitType: 'OPD' }), 'patientId').sort({ createdAt: -1 }).limit(300).lean(),
        IpdConsumable.find(tenantFilter(req, { billed: false }), 'patientId').lean(),
        IpdMedicine.find(tenantFilter(req, { billed: false }), 'patientId').lean(),
        IpdLabTest.find(tenantFilter(req, { billed: false }), 'patientId').lean(),
        LabBill.find(tenantFilter(req, { status: { $ne: 'Cancelled' } }), 'patientId').sort({ createdAt: -1 }).limit(300).lean(),
        IpdOtRecord.find(tenantFilter(req, { isBilled: false }), 'patientId').lean(),
        SameDayTreatment.find(tenantFilter(req, { isBilled: false }), 'patientId').lean(),
        IpdAdmission.find(tenantFilter(req, { status: { $in: ['Admitted', 'Shifted'] } }), 'patientId').lean(),
        Patient.find(patientFilter, '_id').sort({ createdAt: -1 }).limit(100).lean()
      ]);

      const set = new Set([
        ...consultations.map(c => c.patientId?.toString()),
        ...opdVisits.map(v => v.patientId?.toString()),
        ...consumables.map(c => c.patientId?.toString()),
        ...medicines.map(m => m.patientId?.toString()),
        ...labs.map(l => l.patientId?.toString()),
        ...labBills.map(lb => lb.patientId?.toString()),
        ...ots.map(o => o.patientId?.toString()),
        ...sdts.map(s => s.patientId?.toString()),
        ...admissions.map(a => a.patientId?.toString()),
        ...recentPatients.map(p => p._id?.toString())
      ].filter(Boolean));
      candidatePatientIds = Array.from(set);
    }

    if (!(search && search.trim())) {
      if (module && candidatePatientIds.length === 0) {
        return req.query.page || req.query.limit
          ? res.json({ patients: [], page: currentPage, limit: limitVal, totalRecords: 0, totalPages: 1 })
          : res.json([]);
      }
      if (candidatePatientIds.length > 0) {
        patientFilter._id = { $in: candidatePatientIds };
      }
    }

    // Fetch matching patients (sorted newest first) and deduplicate by UHID
    const matchingPatients = await Patient.find(patientFilter)
      .sort({ createdAt: -1 })
      .lean();

    const seenUhids = new Set();
    const uniquePatients = [];
    for (const p of matchingPatients) {
      const uhidKey = p.uhid ? String(p.uhid).trim().toUpperCase() : String(p._id);
      if (seenUhids.has(uhidKey)) continue;
      seenUhids.add(uhidKey);
      uniquePatients.push(p);
    }

    // Check billable items and exclude patients who already have a Final invoice with no remaining unbilled services
    const evaluated = await Promise.all(
      uniquePatients.map(async (patient) => {
        const [hasBillableItems, advances, ipdAdmission, otRecord, visit, latestLabBill] = await Promise.all([
          checkBillableItems(patient._id, patient.uhid, patient.hospitalId),
          AdvancePayment.find({ patientId: patient._id, isAdjusted: false }).lean(),
          IpdAdmission.findOne({ patientId: patient._id }).sort({ createdAt: -1 }).lean(),
          IpdOtRecord.findOne({ patientId: patient._id }).sort({ createdAt: -1 }).lean(),
          Visit.findOne({ patientId: patient._id }).sort({ createdAt: -1 }).lean(),
          LabBill.findOne({ patientId: patient._id, status: { $ne: 'Cancelled' } }).sort({ createdAt: -1 }).lean()
        ]);

        if (hasBillableItems.hasFinalBill && hasBillableItems.categories.length === 0) {
          return null;
        }

        if (startDateObj || endDateObj) {
          const isActiveIpdInRange = Boolean(
            ipdAdmission &&
            ['Admitted', 'Shifted'].includes(ipdAdmission.status) &&
            (!endDateObj || new Date(ipdAdmission.admissionDate || ipdAdmission.createdAt) <= endDateObj)
          );
          const candidateDates = [
            visit?.registrationDate,
            visit?.createdAt,
            latestLabBill?.createdAt,
            ipdAdmission?.admissionDate,
            otRecord?.createdAt,
            patient.createdAt
          ].filter(Boolean).map(d => new Date(d));
          const hasActivityInRange = isActiveIpdInRange || candidateDates.some(d => {
            if (Number.isNaN(d.getTime())) return false;
            if (startDateObj && d < startDateObj) return false;
            if (endDateObj && d > endDateObj) return false;
            return true;
          });
          if (!hasActivityInRange) return null;
        }

        const totalAdvance = advances.reduce((sum, a) => sum + a.amount, 0);
        const adjustedPendingAmount = Math.max(0, hasBillableItems.totalPendingAmount - totalAdvance);

        const age = patient.dob ? Math.floor((new Date() - new Date(patient.dob)) / (365.25 * 24 * 60 * 60 * 1000)) : null;
        return {
          _id: patient._id,
          patientName: patient.patientName,
          uhid: patient.uhid,
          pidNumber: visit?.registrationNumber || patient.registrationNumber || null,
          ipdNumber: ipdAdmission?.ipdNumber || patient.ipdNumber || null,
          otNumber: otRecord?.otId || (otRecord?._id ? `OT-${otRecord._id.toString().substring(18).toUpperCase()}` : null),
          mobile: patient.mobile,
          gender: patient.gender,
          patientAge: age,
          dob: patient.dob,
          address: patient.address,
          categories: hasBillableItems.categories.length > 0 ? hasBillableItems.categories : ['General Billing'],
          totalPendingAmount: adjustedPendingAmount,
          totalHospitalBill: hasBillableItems.totalHospitalBill || 0
        };
      })
    );

    const eligibleList = evaluated.filter(Boolean);
    const totalRecords = eligibleList.length;
    const totalPages = Math.ceil(totalRecords / limitVal) || 1;
    const results = eligibleList.slice((currentPage - 1) * limitVal, currentPage * limitVal);

    if (req.query.page || req.query.limit) {
      return res.json({
        patients: results,
        page: currentPage,
        pageSize: limitVal,
        totalRecords,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1
      });
    }

    res.json(results);
  } catch (error) {
    console.error('Get Eligible Patients Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Helper: Check if a patient has any billable items
const checkBillableItems = async (patientId, uhid = null, hospitalId = null) => {
  const categories = [];
  let totalPendingAmount = 0;
  let paidServicesTotal = 0;

  let patientIds = [patientId];
  if (uhid) {
    const pQuery = { uhid };
    if (hospitalId) pQuery.hospitalId = hospitalId;
    const sameUhidIds = await Patient.find(pQuery).distinct('_id');
    if (sameUhidIds.length > 0) patientIds = sameUhidIds;
  }

  // Find all finalized items to avoid duplicate billing
  const finalizedBills = await Billing.find({ patientId: { $in: patientIds }, status: 'Final' });
  const billedSourceIds = new Set();
  const nonLabBilledSourceIds = new Set();
  const directLabBilledSourceIds = new Set();
  finalizedBills.forEach(b => {
    if (b.items) {
      b.items.forEach(item => {
        if (item.sourceId) {
          const sid = item.sourceId.toString();
          billedSourceIds.add(sid);
          if (b.billType === 'Lab') {
            directLabBilledSourceIds.add(sid);
          } else {
            nonLabBilledSourceIds.add(sid);
          }
        }
      });
    }
  });

  // Check if patient already has a Final bill
  const hasExistingBills = finalizedBills.length > 0;

  // Fetch all pharmacy bills for the patient
  const pharmacyBills = await PharmacyBill.find({ patientId });

  // Build a map of paid medicine quantities
  const paidMedicinesQty = {}; // medicineName.toLowerCase() -> quantity
  pharmacyBills.forEach(pBill => {
    if (pBill.paymentStatus === 'Paid' && pBill.status !== 'Cancelled') {
      pBill.items.forEach(pItem => {
        const nameKey = pItem.itemName.toLowerCase().trim();
        const qty = pItem.quantity - pItem.returnedQty;
        if (qty > 0) {
          paidMedicinesQty[nameKey] = (paidMedicinesQty[nameKey] || 0) + qty;
        }
      });
    }
  });

  // Check OPD Visits (Registrations)
  const visits = await Visit.find({ patientId: { $in: patientIds }, visitType: 'OPD' }).populate('doctorId', 'opdFees');
  const pendingVisits = visits.filter(v => !billedSourceIds.has(v._id.toString()));
  if (pendingVisits.length > 0) {
    if (!categories.includes('OPD')) categories.push('OPD');
    pendingVisits.forEach(v => {
      const grossFee = v.opdFee !== undefined && v.opdFee !== null ? v.opdFee : (v.doctorId?.opdFees || 0);
      const discountAmt = v.discountAmount || 0;
      const fee = v.netOpdFee !== undefined && v.netOpdFee !== null ? v.netOpdFee : Math.max(0, grossFee - discountAmt);
      if ((v.paymentStatus || 'Paid') !== 'Paid') {
        totalPendingAmount += fee;
      } else {
        paidServicesTotal += fee;
      }
    });
  }

  // Check Consultations (completed / unbilled)
  const consultations = await Consultation.find({ patientId, isBilled: false }).populate('doctorId', 'opdFees');
  const pendingConsultations = consultations.filter(c => !billedSourceIds.has(c._id.toString()));
  if (pendingConsultations.length > 0) {
    if (!categories.includes('OPD')) categories.push('OPD');
    if (!categories.includes('Consultation Completed')) categories.push('Consultation Completed');
    const unlinkedConsultations = pendingConsultations.filter(
      c => !c.visitId || !visits.some(v => v._id.toString() === c.visitId.toString())
    );
    if (pendingVisits.length === 0 && unlinkedConsultations.length > 0) {
      totalPendingAmount += unlinkedConsultations.reduce((sum, c) => sum + (c.doctorId?.opdFees || 500), 0);
    }
  }

  // Check Same Day Treatments (Completed)
  const treatments = await SameDayTreatment.find({ patientId, status: 'Completed' });
  const pendingTreatments = treatments.filter(t => !billedSourceIds.has(t._id.toString()));
  if (pendingTreatments.length > 0) {
    categories.push('SameDayTreatment');
    totalPendingAmount += pendingTreatments.reduce((sum, t) => sum + (t.price || 0), 0);
  }

  // Register categories for medicines & consumables in completed Same Day Treatments
  treatments.forEach(t => {
    if (t.prescriptionMedicines && t.prescriptionMedicines.length > 0) {
      t.prescriptionMedicines.forEach(m => {
        const cat = m.itemType === 'Consumable' ? 'Consumable' : 'Medicine';
        if (!categories.includes(cat)) categories.push(cat);
      });
    }
  });

  // Check SDT Items
  const sdtItems = await SdtItem.find({ patientId }).populate('treatmentId', 'status');
  const completedSdtItems = sdtItems.filter(item => item.treatmentId?.status === 'Completed' && !billedSourceIds.has(item._id.toString()));
  if (completedSdtItems.length > 0) {
    if (!categories.includes('SameDayTreatment')) categories.push('SameDayTreatment');
    completedSdtItems.forEach(item => {
      if (item.itemType === 'Medicine' && !categories.includes('Medicine')) {
        categories.push('Medicine');
      }
      if (item.itemType === 'Consumable' && !categories.includes('Consumable')) {
        categories.push('Consumable');
      }
    });
    totalPendingAmount += completedSdtItems.reduce((sum, item) => sum + (item.totalAmount || (item.price * item.quantity) || 0), 0);
  }

  // Check Lab Tests (IPD)
  const ipdLabTests = await IpdLabTest.find({ patientId });
  const pendingIpdLabTests = ipdLabTests.filter(t => !billedSourceIds.has(t._id.toString()));
  if (pendingIpdLabTests.length > 0) {
    categories.push('Lab');
    totalPendingAmount += pendingIpdLabTests.reduce((sum, t) => sum + (t.testPrice || 0), 0);
  }

  // Check Lab Bills
  const labBills = await LabBill.find({ patientId: { $in: patientIds }, status: { $ne: 'Cancelled' } });
  const pendingLabBills = labBills.filter(lb => !nonLabBilledSourceIds.has(lb._id.toString()));
  if (pendingLabBills.length > 0) {
    if (!categories.includes('Lab')) categories.push('Lab');
    pendingLabBills.forEach(lb => {
      const totalAmt = Number(lb.totalAmount || 0);
      const paidAmt = Number(lb.paidAmount || 0);
      const isPaid = lb.paymentStatus === 'Paid' || (totalAmt > 0 && paidAmt >= totalAmt);
      const alreadyInFinalizedBills = directLabBilledSourceIds.has(lb._id.toString());
      if (isPaid) {
        if (!alreadyInFinalizedBills) paidServicesTotal += totalAmt;
      } else {
        if (!alreadyInFinalizedBills) {
          totalPendingAmount += Math.max(0, totalAmt - paidAmt);
          paidServicesTotal += paidAmt;
        }
      }
    });
  }

  // Check IPD Admissions (Bed Charges, Consumables, Medicines)
  const admissions = await IpdAdmission.find({ patientId });
  const activeAdmissions = admissions.filter(admission => !billedSourceIds.has(admission._id.toString()));
  if (activeAdmissions.length > 0) {
    if (!categories.includes('IPD')) categories.push('IPD');
    for (const admission of activeAdmissions) {
      // Bed charges
      if (admission.bedHistory && admission.bedHistory.length > 0) {
        admission.bedHistory.forEach(hist => {
          const startDate = new Date(hist.startDate);
          const endDate = hist.endDate ? new Date(hist.endDate) : new Date();
          const days = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24)) || 1;
          const price = hist.pricePerDay || 0;
          const baseCharge = price * days;
          const gstPct = price > 4999 ? 5 : 0;
          const charge = Number((baseCharge + (baseCharge * gstPct / 100)).toFixed(2));
          if (!categories.includes('BedCharge')) categories.push('BedCharge');
          totalPendingAmount += charge;
        });
      } else {
        const bed = await Bed.findById(admission.bedId);
        if (bed?.pricePerDay) {
          const daysAdmitted = Math.ceil((new Date(admission.dischargeDate || new Date()) - new Date(admission.admissionDate)) / (1000 * 60 * 60 * 24)) || 1;
          const price = bed.pricePerDay || 0;
          const baseCharge = price * daysAdmitted;
          const gstPct = price > 4999 ? 5 : 0;
          const roomCharge = Number((baseCharge + (baseCharge * gstPct / 100)).toFixed(2));
          if (!categories.includes('BedCharge')) categories.push('BedCharge');
          totalPendingAmount += roomCharge;
        }
      }

      // Consumables
      const consumables = await IpdConsumable.find({ admissionId: admission._id });
      const pendingConsumables = consumables.filter(c => !billedSourceIds.has(c._id.toString()));
      if (pendingConsumables.length > 0) {
        if (!categories.includes('Consumable')) categories.push('Consumable');
        totalPendingAmount += pendingConsumables.reduce((sum, c) => sum + (c.totalAmount || 0), 0);
      }

      // Medicines
      const medicines = await IpdMedicine.find({ admissionId: admission._id });
      const pendingMedicines = medicines.filter(m => !billedSourceIds.has(m._id.toString()));
      if (pendingMedicines.length > 0) {
        let hasUnpaidMeds = false;
        pendingMedicines.forEach(m => {
          const nameKey = m.medicineName.toLowerCase().trim();
          let unpaidQty = m.quantity;
          if (paidMedicinesQty[nameKey] && paidMedicinesQty[nameKey] > 0) {
            if (paidMedicinesQty[nameKey] >= m.quantity) {
              paidMedicinesQty[nameKey] -= m.quantity;
              unpaidQty = 0;
            } else {
              unpaidQty = m.quantity - paidMedicinesQty[nameKey];
              paidMedicinesQty[nameKey] = 0;
            }
          }
          if (unpaidQty > 0) {
            hasUnpaidMeds = true;
            totalPendingAmount += (m.unitPrice || 0) * unpaidQty;
          }
        });
        if (hasUnpaidMeds && !categories.includes('Medicine')) {
          categories.push('Medicine');
        }
      }
    }
  }

  // Check Pharmacy Bills (consistently with generateBillItems)
  const pendingPharmacyBills = pharmacyBills.filter(pb => pb.paymentStatus !== 'Paid' && pb.status !== 'Cancelled' && !billedSourceIds.has(pb._id.toString()));
  const billedPharmacyMedNames = new Set(); // track medicine names already in a pharmacy bill
  if (pendingPharmacyBills.length > 0) {
    if (!categories.includes('Medicine')) categories.push('Medicine');
    pendingPharmacyBills.forEach(pBill => {
      pBill.items.forEach(pItem => {
        const remainingQty = pItem.quantity - (pItem.returnedQty || 0);
        if (remainingQty > 0) {
          billedPharmacyMedNames.add(pItem.itemName.trim().toLowerCase());
          totalPendingAmount += pItem.amount || (pItem.unitPrice * remainingQty) || 0;
        }
      });
    });
  }

  // Check Prescriptions (medicines prescribed but no invoice or pharmacy bill created yet)
  const billedRxInvoices = await Billing.find({
    patientId,
    status: { $ne: 'Cancelled' },
    'items.sourceModel': 'Prescription'
  });
  const billedRxIds = new Set();
  billedRxInvoices.forEach(b => {
    b.items.forEach(i => {
      if (i.sourceModel === 'Prescription' && i.sourceId) {
        billedRxIds.add(i.sourceId.toString());
      }
    });
  });
  const pharmacyBillsWithRx = await PharmacyBill.find({
    patientId,
    status: { $ne: 'Cancelled' },
    prescriptionId: { $ne: null }
  });
  pharmacyBillsWithRx.forEach(pb => {
    if (pb.prescriptionId) billedRxIds.add(pb.prescriptionId.toString());
  });

  const prescriptions = await Prescription.find({ patientId });
  prescriptions.forEach(rx => {
    if (!rx.medicines || rx.medicines.length === 0) return;
    if (billedSourceIds.has(rx._id.toString()) || billedRxIds.has(rx._id.toString())) return;
    const hasUnbilledMeds = rx.medicines.some(med => {
      const medName = (med.medicine || '').trim().toLowerCase();
      return medName && !billedPharmacyMedNames.has(medName);
    });
    if (hasUnbilledMeds) {
      if (!categories.includes('Medicine')) categories.push('Medicine');
    }
  });

  // Check OT charges
  const otRecords = await IpdOtRecord.find({ patientId });
  let pendingOtCharges = 0;
  otRecords.forEach(rec => {
    if (rec.otCharges && rec.otCharges.length > 0) {
      rec.otCharges.forEach(charge => {
        if (!charge.isActive) return;
        if (billedSourceIds.has(charge._id.toString())) return;
        pendingOtCharges += charge.chargeAmount;
      });
    }
  });
  if (pendingOtCharges > 0) {
    categories.push('OT');
    totalPendingAmount += pendingOtCharges;
  }

  // Include custom / extra / consumable items saved in any active Draft bill for this patient
  const latestDraftBill = await Billing.findOne({ patientId, status: 'Draft' }).sort({ updatedAt: -1 });
  if (latestDraftBill && Array.isArray(latestDraftBill.items)) {
    latestDraftBill.items.forEach(dItem => {
      if (!dItem.isRemoved && !dItem.sourceId) {
        const itemCat = dItem.category || 'Other';
        if (!categories.includes(itemCat)) categories.push(itemCat);
        totalPendingAmount += Number(dItem.total || 0);
      }
    });
  }

  totalPendingAmount = Number(totalPendingAmount.toFixed(2));
  const finalizedBillsTotal = finalizedBills.reduce((sum, b) => sum + (b.grandTotal || 0), 0);
  const totalHospitalBill = Number((finalizedBillsTotal + totalPendingAmount + paidServicesTotal).toFixed(2));

  return {
    hasItems: categories.length > 0,
    categories: [...new Set(categories)],
    totalPendingAmount,
    totalHospitalBill,
    hasFinalBill: finalizedBills.length > 0,
    existingBillCount: finalizedBills.length
  };
};

// @desc    Search patients by name/UHID for billing
// @route   GET /api/billing/search/:query
// @access  Private
const searchPatient = async (req, res) => {
  try {
    const { query } = req.params;
    let pQuery = req.user.hospitalId ? {
      hospitalId: req.user.hospitalId,
      $or: [
        { uhid: { $regex: query, $options: 'i' } },
        { patientName: { $regex: query, $options: 'i' } },
        { mobile: { $regex: query, $options: 'i' } }
      ]
    } : {
      $or: [
        { uhid: { $regex: query, $options: 'i' } },
        { patientName: { $regex: query, $options: 'i' } },
        { mobile: { $regex: query, $options: 'i' } }
      ]
    };

    if (req.user.role === 'clinic') {
      const clinicPatientIds = await getClinicPatientIdsForBilling(req);
      if (!clinicPatientIds || clinicPatientIds.length === 0) {
        return res.json([]);
      }
      pQuery._id = { $in: clinicPatientIds };
    }

    const patients = await Patient.find(pQuery).limit(20);
    res.json(patients);
  } catch (error) {
    console.error('Search Patient Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Generate bill items for a patient by UHID
// @route   GET /api/billing/generate/:uhid
// @access  Private
const getItemPharmacyDetails = async (hospitalId, itemName, category, fallbackPrice, adminSettings) => {
  try {
    const cleanName = itemName.trim().toLowerCase();

    // 1. Check Pharmacy Inventory first
    const pharmacyItem = await PharmacyInventory.findOne({
      hospitalId,
      itemName: { $regex: new RegExp('^' + cleanName.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&') + '$', 'i') }
    }).select('mrp mrpExGst rateExGst cgst sgst unitsPerPack').sort({ createdAt: -1 }).lean();

    if (pharmacyItem) {
      const cgst = pharmacyItem.cgst || 0;
      const sgst = pharmacyItem.sgst || 0;
      const totalGstPercent = cgst + sgst;
      const mrpIncGst = pharmacyItem.mrp || 0;
      let mrpExGst = pharmacyItem.mrpExGst || pharmacyItem.rateExGst || 0;
      if (!mrpExGst && mrpIncGst > 0) {
        mrpExGst = totalGstPercent > 0 ? Number((mrpIncGst / (1 + totalGstPercent / 100)).toFixed(2)) : mrpIncGst;
      }
      return {
        price: mrpIncGst,
        mrpIncGst,
        mrpExGst: mrpExGst || mrpIncGst,
        cgst,
        sgst,
        totalGstPercent,
        unitsPerPack: pharmacyItem.unitsPerPack > 0 ? pharmacyItem.unitsPerPack : 1
      };
    }

    // 2. Check Admin Settings (IpdAdminSettings)
    if (adminSettings) {
      if (category === 'Consumable' && adminSettings.consumableServices) {
        const consumable = adminSettings.consumableServices.find(
          c => c.name.trim().toLowerCase() === cleanName
        );
        if (consumable) return { price: consumable.price || 0, mrpIncGst: consumable.price || 0, mrpExGst: consumable.price || 0, cgst: 0, sgst: 0, totalGstPercent: 0, unitsPerPack: 1 };
      }
      if (category === 'Medicine' && adminSettings.medicines) {
        const medicine = adminSettings.medicines.find(
          m => m.name.trim().toLowerCase() === cleanName
        );
        if (medicine) return { price: medicine.price || 0, mrpIncGst: medicine.price || 0, mrpExGst: medicine.price || 0, cgst: 0, sgst: 0, totalGstPercent: 0, unitsPerPack: 1 };
      }
    }

    return { price: fallbackPrice || 0, mrpIncGst: fallbackPrice || 0, mrpExGst: fallbackPrice || 0, cgst: 0, sgst: 0, totalGstPercent: 0, unitsPerPack: 1 };
  } catch (error) {
    console.error('Error fetching pharmacy details for item:', itemName, error);
    return { price: fallbackPrice || 0, mrpIncGst: fallbackPrice || 0, mrpExGst: fallbackPrice || 0, cgst: 0, sgst: 0, totalGstPercent: 0, unitsPerPack: 1 };
  }
};

const getItemLatestPrice = async (hospitalId, itemName, category, fallbackPrice, adminSettings) => {
  const details = await getItemPharmacyDetails(hospitalId, itemName, category, fallbackPrice, adminSettings);
  return details.price;
};

const generateBillItems = async (req, res) => {
  try {
    const { uhid } = req.params;
    const { billType } = req.query; // OPD, SameDayTreatment, Lab, IPD, All

    const patient = await getPatientByUhid(req, uhid);
    if (!patient) return res.status(404).json({ message: 'Patient not found' });

    const patientIds = patient.uhid
      ? await Patient.find(tenantFilter(req, { uhid: patient.uhid })).distinct('_id')
      : [patient._id];
    if (patientIds.length === 0) patientIds.push(patient._id);

    // Fetch hospital configurations
    const settings = await HospitalSettings.findOne({ hospitalId: req.user.hospitalId });
    const adminSettings = await IpdAdminSettings.findOne({ hospitalId: req.user.hospitalId });
    const gstEnabled = settings ? settings.gstEnabled : true;
    const gstPercentage = settings ? settings.gstPercentage : 18;
    const discountEnabled = settings ? settings.discountEnabled : true;
    const discountReasons = settings ? settings.discountReasons : [];

    // Find all finalized items to avoid duplicate billing (Final bills only for OPD/IPD/Lab)
    const finalizedBills = await Billing.find(tenantFilter(req, { patientId: { $in: patientIds }, status: 'Final' }));
    const billedSourceIds = new Set();
    const nonLabBilledSourceIds = new Set();
    const directLabFinalBills = [];
    finalizedBills.forEach(b => {
      if (b.billType === 'Lab') directLabFinalBills.push(b);
      if (b.items) {
        b.items.forEach(item => {
          if (item.sourceId) {
            const sid = item.sourceId.toString();
            billedSourceIds.add(sid);
            if (b.billType !== 'Lab') {
              nonLabBilledSourceIds.add(sid);
            }
          }
        });
      }
    });

    // For prescriptions specifically: exclude from any non-cancelled bill (Draft or Final)
    // This ensures once a prescription's medicines are invoiced they don't appear again
    const prescriptionBills = await Billing.find(tenantFilter(req, {
      patientId: patient._id,
      status: { $ne: 'Cancelled' },
      'items.sourceModel': 'Prescription'
    }));
    const billedPrescriptionIds = new Set(); // prescription _id already in any active bill
    const billedPrescriptionMedKeys = new Set(); // "prescriptionId_medicineName" keys already billed
    prescriptionBills.forEach(b => {
      if (b.items) {
        b.items.forEach(item => {
          if (item.sourceModel === 'Prescription' && item.sourceId) {
            billedPrescriptionIds.add(item.sourceId.toString());
            // Also track per medicine name from description
            const medName = (item.description || '').split(' \u2014')[0].split(' —')[0].trim().toLowerCase();
            if (medName) {
              billedPrescriptionMedKeys.add(`${item.sourceId}_${medName}`);
            }
          }
        });
      }
    });

    const pharmacyBillsForRx = await PharmacyBill.find(tenantFilter(req, {
      patientId: patient._id,
      status: { $ne: 'Cancelled' },
      prescriptionId: { $ne: null }
    }));
    pharmacyBillsForRx.forEach(pb => {
      if (pb.prescriptionId) {
        billedPrescriptionIds.add(pb.prescriptionId.toString());
      }
    });

    // Check if this is the patient's first bill ever in the system
    const hasExistingBills = await Billing.exists(tenantFilter(req, { patientId: patient._id }));

    // Fetch details for doctor name, registration, and admission
    const latestVisit = await Visit.findOne(tenantFilter(req, { patientId: patient._id })).populate('doctorId', 'doctorName').sort({ createdAt: -1 });
    const latestConsultation = await Consultation.findOne(tenantFilter(req, { patientId: patient._id })).populate('doctorId', 'doctorName').sort({ createdAt: -1 });
    const latestAdmission = await IpdAdmission.findOne(tenantFilter(req, { patientId: patient._id }))
      .populate('roomId', 'roomType')
      .populate('bedId', 'bedNumber pricePerDay')
      .populate('doctorInCharge', 'doctorName')
      .sort({ createdAt: -1 });

    const doctorName = latestAdmission?.doctorInCharge?.doctorName || (latestConsultation?.isVisitingDoctor ? (latestConsultation.visitingDoctorName || 'Visiting Specialist') : latestConsultation?.doctorId?.doctorName) || (latestVisit?.isVisitingDoctor ? (latestVisit.visitingDoctorName || latestVisit.doctorName || 'Visiting Specialist') : latestVisit?.doctorId?.doctorName) || 'Not Assigned';
    const registrationDate = patient.createdAt;
    const admissionDetails = latestAdmission ? {
      _id: latestAdmission._id,
      admissionDate: latestAdmission.admissionDate,
      dischargeDate: latestAdmission.dischargeDate,
      status: latestAdmission.status,
      roomType: latestAdmission.roomId?.roomType || 'N/A',
      bedNumber: latestAdmission.bedId?.bedNumber || 'N/A',
      ipdNumber: latestAdmission.ipdNumber,
      pidNumber: latestAdmission.pidNumber,
      doctorInCharge: latestAdmission.doctorInCharge?.doctorName || 'N/A'
    } : null;

    let items = [];

    // Pre-fetch non-cancelled LabBills so ConsultationTest rows don't duplicate tests already billed in LabBill
    const allPatientLabBills = await LabBill.find(tenantFilter(req, { patientId: { $in: patientIds }, status: { $ne: 'Cancelled' } })).sort({ createdAt: -1 });
    const labBillTestNames = new Set();
    allPatientLabBills.forEach(lb => {
      (lb.testDetails || []).forEach(td => {
        const n = String(td?.name || '').trim().toLowerCase();
        if (n) labBillTestNames.add(n);
      });
    });

    // 1. OPD Charges
    if (!billType || billType === 'All' || billType === 'OPD' || billType === 'IPD' || billType === 'SameDayTreatment') {
      const visits = await Visit.find(tenantFilter(req, { patientId: { $in: patientIds }, visitType: 'OPD' }))
        .populate('doctorId', 'doctorName opdFees')
        .sort({ createdAt: -1 });

      visits.forEach(v => {
        if (billedSourceIds.has(v._id.toString())) return;

        const grossFee = v.opdFee !== undefined && v.opdFee !== null ? v.opdFee : (v.doctorId?.opdFees || 0);
        const discountAmt = v.discountAmount || 0;
        const netFee = v.netOpdFee !== undefined && v.netOpdFee !== null ? v.netOpdFee : Math.max(0, grossFee - discountAmt);
        const isPaidAtReception = (v.paymentStatus || 'Paid') === 'Paid';

        items.push({
          category: 'OPD',
          date: fmtDate(v.createdAt),
          description: (() => {
            const rawDoc = v.isVisitingDoctor ? (v.visitingDoctorName || v.doctorName || 'Visiting Specialist') : (v.doctorId?.doctorName || v.doctorName || 'Doctor');
            const cleanDoc = /^dr\.?/i.test(rawDoc.trim()) ? rawDoc.trim() : `Dr. ${rawDoc.trim()}`;
            const specBadge = v.isVisitingDoctor ? ' (Visiting Specialist)' : '';
            return `OPD Consultation - ${cleanDoc}${specBadge} (${v.registrationNumber})`;
          })(),
          price: grossFee,
          discount: discountAmt,
          discountType: v.discountType || 'none',
          discountValue: v.discountValue || 0,
          netFee: netFee,
          quantity: 1,
          total: isPaidAtReception ? 0 : netFee,
          originalTotal: netFee,
          paymentStatus: v.paymentStatus || 'Paid',
          paymentMode: v.paymentMode || 'Cash',
          paidAtReception: isPaidAtReception,
          billNumber: v.billNumber || null,
          sourceId: v._id,
          sourceModel: 'Visit'
        });
      });

      // Consultations (completed / unbilled)
      const consultations = await Consultation.find(tenantFilter(req, { patientId: patient._id, isBilled: false }))
        .populate('doctorId', 'doctorName opdFees')
        .sort({ createdAt: -1 });

      consultations.forEach(c => {
        if (billedSourceIds.has(c._id.toString())) return;
        const visitAlreadyHandled = (c.visitId && visits.some(v => v._id.toString() === c.visitId.toString()))
          || items.some(it => it.sourceModel === 'Visit' && it.category === 'OPD');
        if (!visitAlreadyHandled) {
          const docFee = c.doctorId?.opdFees || 500;
          items.push({
            category: 'OPD',
            date: fmtDate(c.consultationDateTime || c.createdAt),
            description: (() => {
              const rawDoc = c.isVisitingDoctor ? (c.visitingDoctorName || 'Visiting Specialist') : (c.doctorId?.doctorName || 'Doctor');
              const cleanDoc = /^dr\.?/i.test(rawDoc.trim()) ? rawDoc.trim() : `Dr. ${rawDoc.trim()}`;
              const specBadge = c.isVisitingDoctor ? ' (Visiting Specialist)' : '';
              return `Doctor Consultation - ${cleanDoc}${specBadge}`;
            })(),
            price: docFee,
            discount: 0,
            quantity: 1,
            total: docFee,
            originalTotal: docFee,
            sourceId: c._id,
            sourceModel: 'Consultation'
          });
        }
        if (c.tests && Array.isArray(c.tests) && c.tests.length > 0) {
          c.tests.forEach((tName, tIdx) => {
            const normTest = String(tName || '').trim().toLowerCase();
            if (normTest && labBillTestNames.has(normTest)) return;
            const testSourceId = `${c._id}_test_${tIdx}`;
            if (!billedSourceIds.has(testSourceId)) {
              items.push({
                category: 'Lab',
                date: fmtDate(c.consultationDateTime || c.createdAt),
                description: `Lab Test: ${tName}`,
                price: 300,
                quantity: 1,
                total: 300,
                originalTotal: 300,
                sourceId: testSourceId,
                sourceModel: 'ConsultationTest'
              });
            }
          });
        }
      });
    }

    // 2. Same Day Treatment (SDT)
    const includeSdtItems = !billType || billType === 'All' || billType === 'SameDayTreatment' || billType === 'Lab' || billType === 'Pharmacy';
    if (includeSdtItems) {
      const sdtTreatments = await SameDayTreatment.find(tenantFilter(req, { patientId: patient._id, status: 'Completed' })).sort({ createdAt: -1 });
      const pushedSdtMedKeys = new Set();

      for (const t of sdtTreatments) {
        // Base treatment charge (if billType is All or SameDayTreatment)
        if (!billType || billType === 'All' || billType === 'SameDayTreatment') {
          if (!billedSourceIds.has(t._id.toString())) {
            let price = t.price || 0;
            if (!price && t.treatmentType) {
              if (adminSettings?.sameDayCareCategories) {
                for (const cat of adminSettings.sameDayCareCategories) {
                  const sub = cat.subServices?.find(s => s.name.toLowerCase() === t.treatmentType.toLowerCase());
                  if (sub && sub.price) {
                    price = sub.price;
                    break;
                  }
                }
              }
              if (!price && adminSettings?.sameDayTreatmentPrices) {
                const service = adminSettings.sameDayTreatmentPrices.find(s => s.name.toLowerCase() === t.treatmentType.toLowerCase());
                if (service && service.price) price = service.price;
              }
              if (!price) {
                const defaultPrices = {
                  'Fracture': 500, 'Minor Injury': 300, 'Minor Stitches': 400,
                  'Small Burns': 350, 'Mild Allergic Reactions': 250, 'Dialysis': 2000
                };
                price = defaultPrices[t.treatmentType] || 0;
              }
            }

            items.push({
              category: 'SameDayTreatment',
              date: fmtDate(t.treatmentDate || t.createdAt),
              description: `${t.treatmentType || 'Same Day Care'} Procedure Fee`,
              price: price,
              mrpIncGst: price,
              mrpExGst: price,
              quantity: 1,
              total: price,
              sourceId: t._id,
              sourceModel: 'SameDayTreatment'
            });
          }
        }

        // Prescription medicines / consumables from SameDayTreatment prescriptionMedicines array
        if (t.prescriptionMedicines && t.prescriptionMedicines.length > 0) {
          for (let idx = 0; idx < t.prescriptionMedicines.length; idx++) {
            const med = t.prescriptionMedicines[idx];
            const medName = (med.medicineName || '').trim();
            if (!medName) continue;

            const itemCategory = med.itemType === 'Consumable' ? 'Consumable' : 'Medicine';

            if (billType === 'Pharmacy' && itemCategory !== 'Medicine') continue;
            if (billType === 'Lab') continue;

            const dedupKey = `sdt_${t._id}_${medName.toLowerCase()}`;
            if (pushedSdtMedKeys.has(dedupKey)) continue;
            pushedSdtMedKeys.add(dedupKey);

            const itemSourceId = med._id ? med._id.toString() : `${t._id}_med_${idx}`;
            if (billedSourceIds.has(itemSourceId)) continue;

            const unitQty = calculateMedicineQty(med);
            const { price, mrpIncGst, mrpExGst, cgst, sgst, totalGstPercent, unitsPerPack } = await getItemPharmacyDetails(req.user.hospitalId, medName, itemCategory, 0, adminSettings);
            const packQty = (unitsPerPack > 1 && itemCategory === 'Medicine') ? Number((unitQty / unitsPerPack).toFixed(3)) : unitQty;
            const lineTotal = Number((price * packQty).toFixed(2));

            items.push({
              category: itemCategory,
              date: fmtDate(t.treatmentDate || t.createdAt),
              description: `${medName}${med.dosageForm ? ` (${med.dosageForm})` : ''}${med.duration ? ` - ${med.duration}` : ''}`,
              price,
              mrpIncGst: mrpIncGst || price,
              mrpExGst: mrpExGst || price,
              cgst: cgst || 0,
              sgst: sgst || 0,
              gstPercentage: totalGstPercent || 0,
              quantity: packQty,
              total: lineTotal,
              sourceId: itemSourceId,
              sourceModel: 'SameDayTreatmentMedicine'
            });
          }
        }
      }

      // Also check standalone SdtItem documents if any
      const treatmentItems = await SdtItem.find({ patientId: patient._id }).populate('treatmentId', 'status').sort({ createdAt: -1 });
      for (const item of treatmentItems) {
        if (billedSourceIds.has(item._id.toString())) continue;
        const itemStatus = item.treatmentId?.status;
        if (itemStatus && itemStatus !== 'Completed') continue;
        if (billType === 'Lab' && item.itemType !== 'Lab Test') continue;
        if (billType === 'Pharmacy' && item.itemType !== 'Medicine') continue;

        const category = item.itemType === 'Lab Test' ? 'Lab' : item.itemType;
        const dedupKey = `sdt_${item.treatmentId?._id || item.treatmentId}_${(item.name || '').toLowerCase()}`;
        if (pushedSdtMedKeys.has(dedupKey)) continue;
        pushedSdtMedKeys.add(dedupKey);

        const { price, mrpIncGst, mrpExGst, cgst, sgst, totalGstPercent, unitsPerPack } = await getItemPharmacyDetails(req.user.hospitalId, item.name, category, item.price || 0, adminSettings);
        const unitQty = item.quantity || 1;
        const packQty = (unitsPerPack > 1 && category === 'Medicine') ? Number((unitQty / unitsPerPack).toFixed(3)) : unitQty;
        const lineTotal = Number((mrpIncGst * packQty).toFixed(2));

        items.push({
          category,
          date: item.date || fmtDate(item.createdAt),
          description: `${item.name} (${item.itemType})`,
          price: mrpIncGst,
          mrpIncGst: mrpIncGst || price,
          mrpExGst: mrpExGst || price,
          cgst: cgst || 0,
          sgst: sgst || 0,
          gstPercentage: totalGstPercent || 0,
          quantity: packQty,
          total: lineTotal,
          sourceId: item._id,
          sourceModel: 'SdtItem'
        });
      }
    }

    // 3. Laboratory Charges
    if (!billType || billType === 'All' || billType === 'Lab' || billType === 'IPD') {
      // Lab tests from IPD
      const ipdLabTests = await IpdLabTest.find(tenantFilter(req, { patientId: patient._id })).populate('admissionId', 'ipdNumber').sort({ createdAt: -1 });
      ipdLabTests.forEach(t => {
        if (billedSourceIds.has(t._id.toString())) return;
        items.push({
          category: 'Lab',
          date: t.date || fmtDate(t.createdAt),
          description: `Lab Test: ${t.testName}${t.admissionId?.ipdNumber ? ` (IPD: ${t.admissionId.ipdNumber})` : ''}`,
          price: t.testPrice || 0,
          quantity: 1,
          total: t.testPrice || 0,
          sourceId: t._id,
          sourceModel: 'IpdLabTest'
        });
      });

      // Lab bills from lab / reception module (both Paid at Reception and Pending/Partial)
      allPatientLabBills.forEach(lb => {
        if (nonLabBilledSourceIds.has(lb._id.toString())) return;
        const matchedDirectBill = directLabFinalBills.find(b =>
          b.invoiceNo === lb.billNo ||
          (Array.isArray(b.items) && b.items.some(i => i.sourceId && i.sourceId.toString() === lb._id.toString()))
        );
        const totalAmt = Number(lb.totalAmount || matchedDirectBill?.grandTotal || 0);
        const paidAmt = Number(lb.paidAmount || matchedDirectBill?.amountPaid || 0);
        const isPaidAtReception = lb.paymentStatus === 'Paid' || matchedDirectBill?.paymentStatus === 'Paid' || (totalAmt > 0 && paidAmt >= totalAmt);
        const testsList = Array.isArray(lb.testDetails) && lb.testDetails.length > 0
          ? lb.testDetails
          : (Array.isArray(matchedDirectBill?.items) && matchedDirectBill.items.length > 0
              ? matchedDirectBill.items.map(bi => ({
                  name: (bi.description || 'Laboratory Test').replace(/^Lab Test:\s*/i, ''),
                  basePrice: bi.price,
                  totalAmount: bi.total
                }))
              : [{ name: 'Laboratory Tests', basePrice: totalAmt, totalAmount: totalAmt }]);

        // Track remaining unpaid balance so partially-paid or discounted LabBills never double-charge
        let remainingDuePool = isPaidAtReception ? 0 : Math.max(0, Number((totalAmt - paidAmt).toFixed(2)));
        testsList.forEach((test, idx) => {
          const testGross = Number(test.basePrice ?? test.totalAmount ?? totalAmt ?? 0);
          const testNet = testsList.length === 1 && totalAmt > 0
            ? totalAmt
            : Number(test.totalAmount ?? test.basePrice ?? totalAmt ?? 0);
          let lineDue = 0;
          if (!isPaidAtReception) {
            if (idx === testsList.length - 1) {
              lineDue = remainingDuePool;
            } else {
              lineDue = Math.min(testNet, remainingDuePool);
              remainingDuePool = Math.max(0, Number((remainingDuePool - lineDue).toFixed(2)));
            }
          }
          items.push({
            category: 'Lab',
            date: fmtDate(lb.createdAt),
            description: `Lab Bill ${lb.billNo || lb.labId || ''}: ${test.name}`.trim(),
            price: testGross,
            netFee: testNet,
            quantity: 1,
            total: lineDue,
            originalTotal: testNet,
            paymentStatus: lb.paymentStatus || (isPaidAtReception ? 'Paid' : 'Pending'),
            paymentMode: lb.payments?.[0]?.paymentMethod || matchedDirectBill?.paymentMode || 'Cash',
            paidAtReception: isPaidAtReception,
            billNumber: lb.billNo || lb.labId || null,
            sourceId: lb._id,
            sourceModel: 'LabBill'
          });
        });
      });
    }

    // 4. IPD Charges
    if (!billType || billType === 'All' || billType === 'IPD') {
      const admissions = await IpdAdmission.find(tenantFilter(req, { patientId: patient._id }))
        .populate('roomId', 'roomType')
        .populate('bedId', 'bedNumber pricePerDay bedType')
        .populate('bedHistory.roomId', 'roomType')
        .populate('bedHistory.bedId', 'bedNumber pricePerDay bedType')
        .sort({ createdAt: -1 });

      const pharmacyBillsAll = await PharmacyBill.find(tenantFilter(req, { patientId: patient._id }));
      const paidMedicinesQty = {}; // medicineName.toLowerCase() -> { quantity: number, paymentTimes: Date[] }
      pharmacyBillsAll.forEach(pBill => {
        if (pBill.paymentStatus === 'Paid' && pBill.status !== 'Cancelled') {
          pBill.items.forEach(pItem => {
            const nameKey = pItem.itemName.toLowerCase().trim();
            const qty = pItem.quantity - pItem.returnedQty;
            if (qty > 0) {
              if (!paidMedicinesQty[nameKey]) {
                paidMedicinesQty[nameKey] = {
                  quantity: 0,
                  paymentTimes: []
                };
              }
              paidMedicinesQty[nameKey].quantity += qty;
              paidMedicinesQty[nameKey].paymentTimes.push(pBill.updatedAt || pBill.createdAt);
            }
          });
        }
      });

      for (const admission of admissions) {
        // 4a. Bed charges (checked individually by admission._id)
        if (!billedSourceIds.has(admission._id.toString())) {
          if (admission.bedHistory && admission.bedHistory.length > 0) {
            admission.bedHistory.forEach((hist) => {
              if (!hist.bedId) return;
              const startDate = new Date(hist.startDate);
              const endDate = hist.endDate ? new Date(hist.endDate) : new Date();
              const days = Math.max(1, Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24)));
              const price = hist.pricePerDay || 0;
              const baseCharge = price * days;
              const gstPct = price > 4999 ? 5 : 0;
              const gstAmt = Number((baseCharge * gstPct / 100).toFixed(2));
              const charge = Number((baseCharge + gstAmt).toFixed(2));
              items.push({
                category: 'BedCharge',
                date: fmtDate(startDate),
                description: `Bed Assignment: ${hist.roomId?.roomType || 'Room'} (Bed: ${hist.bedId?.bedNumber || 'N/A'}) - ${days} day(s) @ ₹${price}/day`,
                price: price,
                quantity: days,
                gstPercentage: gstPct,
                gstAmount: gstAmt,
                total: charge,
                sourceId: admission._id,
                sourceModel: 'IpdAdmission'
              });
            });
          } else if (admission.bedId?.pricePerDay) {
            const daysAdmitted = Math.max(1, Math.ceil((new Date(admission.dischargeDate || new Date()) - new Date(admission.admissionDate)) / (1000 * 60 * 60 * 24)));
            const price = admission.bedId.pricePerDay || 0;
            const baseCharge = price * daysAdmitted;
            const gstPct = price > 4999 ? 5 : 0;
            const gstAmt = Number((baseCharge * gstPct / 100).toFixed(2));
            const roomCharge = Number((baseCharge + gstAmt).toFixed(2));
            items.push({
              category: 'BedCharge',
              date: fmtDate(admission.admissionDate),
              description: `Bed Assignment: ${admission.roomId?.roomType || 'Room'} (Bed: ${admission.bedId?.bedNumber || 'N/A'}) - ${daysAdmitted} day(s) @ ₹${price}/day`,
              price: price,
              quantity: daysAdmitted,
              gstPercentage: gstPct,
              gstAmount: gstAmt,
              total: roomCharge,
              sourceId: admission._id,
              sourceModel: 'IpdAdmission'
            });
          }
        }

        // 4b. IPD Consumables (each item individually checked against billedSourceIds)
        const consumables = await IpdConsumable.find(tenantFilter(req, { admissionId: admission._id })).sort({ createdAt: -1 });
        for (const c of consumables) {
          if (billedSourceIds.has(c._id.toString())) continue;
          const itemPrice = c.price !== undefined && c.price !== null ? Number(c.price) : 0;
          const itemQty = c.quantity || 1;
          const itemGst = c.gst || 0;
          const baseTotal = itemPrice * itemQty;
          const lineTotal = c.totalAmount !== undefined && c.totalAmount !== null ? Number(c.totalAmount) : Number((baseTotal + (baseTotal * itemGst / 100)).toFixed(2));
          items.push({
            category: 'Consumable',
            date: c.date || fmtDate(c.createdAt),
            description: `${c.serviceName}${itemGst ? ` (GST: ${itemGst}%)` : ''}`,
            price: itemPrice,
            quantity: itemQty,
            gstPercentage: itemGst,
            total: lineTotal,
            sourceId: c._id,
            sourceModel: 'IpdConsumable'
          });
        }

        // 4c. IPD Medicines (each item individually checked against billedSourceIds)
        const medicines = await IpdMedicine.find(tenantFilter(req, { admissionId: admission._id })).sort({ createdAt: -1 });
        for (const m of medicines) {
          if (billedSourceIds.has(m._id.toString())) continue;
          const nameKey = (m.medicineName || '').toLowerCase().trim();
          const itemUnitPrice = m.unitPrice !== undefined && m.unitPrice !== null ? Number(m.unitPrice) : (m.baseUnitPrice || 0);
          const itemQty = m.quantity || 1;
          const itemGst = m.gst || 0;
          const lineTotal = m.totalAmount !== undefined && m.totalAmount !== null ? Number(m.totalAmount) : Number((itemUnitPrice * itemQty).toFixed(2));

          let isPaid = false;
          let paidTimeStr = '';

          if (paidMedicinesQty[nameKey] && paidMedicinesQty[nameKey].quantity > 0) {
            const mQty = itemQty;
            const paidQty = paidMedicinesQty[nameKey].quantity;

            if (paidQty >= mQty) {
              isPaid = true;
              paidMedicinesQty[nameKey].quantity -= mQty;
            } else {
              isPaid = true;
              paidMedicinesQty[nameKey].quantity = 0;
            }

            const pTime = paidMedicinesQty[nameKey].paymentTimes[0] || new Date();
            paidTimeStr = new Date(pTime).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
          }

          if (isPaid) {
            items.push({
              category: 'Medicine',
              date: m.date || fmtDate(m.createdAt),
              description: `${m.medicineName} (Paid at Pharmacy on ${paidTimeStr})`,
              price: 0,
              quantity: itemQty,
              gstPercentage: itemGst,
              total: 0,
              sourceId: m._id,
              sourceModel: 'IpdMedicine'
            });
          } else {
            items.push({
              category: 'Medicine',
              date: m.date || fmtDate(m.createdAt),
              description: `${m.medicineName}${itemGst ? ` (GST: ${itemGst}%)` : ''}`,
              price: itemUnitPrice,
              quantity: itemQty,
              gstPercentage: itemGst,
              total: lineTotal,
              sourceId: m._id,
              sourceModel: 'IpdMedicine'
            });
          }
        }
      }
    }

    // 5. OT Charges
    if (!billType || billType === 'All' || billType === 'OT' || billType === 'IPD') {
      const otRecords = await IpdOtRecord.find(tenantFilter(req, { patientId: patient._id }));
      otRecords.forEach(rec => {
        if (rec.otCharges && rec.otCharges.length > 0) {
          rec.otCharges.forEach(charge => {
            if (!charge.isActive) return;
            if (billedSourceIds.has(charge._id.toString())) return;

            items.push({
              category: 'OT',
              date: fmtDate(charge.addedAt || rec.dateOfSurgery || rec.createdAt),
              description: `${charge.chargeName} (Procedure: ${rec.proceduresPerformed || 'OT Surgery'})`,
              price: charge.chargeAmount,
              quantity: 1,
              total: charge.chargeAmount,
              sourceId: charge._id,
              sourceModel: 'IpdOtRecordCharge'
            });
          });
        }
      });
    }

    // 6. Pharmacy Charges
    // Shows: (a) prescription medicines with live pharmacy inventory price (mirrors pharmacy module logic)
    //        (b) any existing unpaid pharmacy bills for medicines not yet dispensed
    // Deduplication: tracks medicine names already covered by a pharmacy bill to avoid double billing
    if (!billType || billType === 'All' || billType === 'Pharmacy' || billType === 'IPD') {

      // ---- 6a. Unpaid / Partially-paid Pharmacy Bills ----
      // Track medicine names that already have a pharmacy bill so we don't double-bill from prescriptions
      const billedMedicineNames = new Set(); // lowercase medicine names already covered by a pharmacy bill

      const pharmacyBills = await PharmacyBill.find(tenantFilter(req, {
        patientId: patient._id,
        paymentStatus: { $ne: 'Paid' },
        status: { $ne: 'Cancelled' }
      })).sort({ createdAt: -1 });

      for (const pBill of pharmacyBills) {
        if (billedSourceIds.has(pBill._id.toString())) continue;

        for (const pItem of pBill.items) {
          const remainingQty = (pItem.quantity || 0) - (pItem.returnedQty || 0);
          if (remainingQty <= 0) continue;

          billedMedicineNames.add(pItem.itemName.trim().toLowerCase());

          let itemCategory = 'Medicine';
          if (adminSettings?.consumableServices) {
            const isConsumable = adminSettings.consumableServices.some(
              c => c.name.trim().toLowerCase() === pItem.itemName.trim().toLowerCase()
            );
            if (isConsumable) itemCategory = 'Consumable';
          }

          const unitPrice = pItem.unitPrice || 0;
          const itemDiscount = pItem.discount || 0;
          const effectivePrice = unitPrice * (1 - itemDiscount / 100);
          const lineTotal = parseFloat((effectivePrice * remainingQty).toFixed(2));

          items.push({
            category: itemCategory,
            date: fmtDate(pBill.billDate || pBill.createdAt),
            description: pBill.paymentStatus === 'Partially Paid'
              ? `Pharmacy Bill ${pBill.billNumber}: ${pItem.itemName} (Partially Paid)`
              : `Pharmacy Bill ${pBill.billNumber}: ${pItem.itemName}`,
            price: effectivePrice,
            quantity: remainingQty,
            total: lineTotal,
            sourceId: pBill._id,
            sourceModel: 'PharmacyBill'
          });
        }
      }

      // ---- 6b. Prescription Medicines (not yet invoiced) ----
      const prescriptions = await Prescription.find(tenantFilter(req, { patientId: patient._id }))
        .populate('doctorId', 'doctorName')
        .sort({ createdAt: -1 });

      // Dedup: track (prescriptionId_medicineName) pairs already pushed in this response
      const pushedPrescriptionMeds = new Set();

      for (const prescription of prescriptions) {
        if (!prescription.medicines || prescription.medicines.length === 0) continue;

        const prescIdStr = prescription._id.toString();

        for (const med of prescription.medicines) {
          const medName = (med.medicine || med.name || med.medicineName || '').trim();
          if (!medName) continue;

          const dedupKey = `${prescIdStr}_${medName.toLowerCase()}`;

          // Skip if already pushed in this request (prevents duplicates across multiple prescriptions)
          if (pushedPrescriptionMeds.has(dedupKey)) continue;
          pushedPrescriptionMeds.add(dedupKey);

          // Skip if this specific medicine is already in any active (non-cancelled) bill
          if (billedPrescriptionMedKeys.has(dedupKey)) continue;

          // Skip if a pharmacy bill already covers this medicine
          if (billedMedicineNames.has(medName.toLowerCase())) continue;

          const unitQty = calculateMedicineQty(med);
          let { price, mrpIncGst, mrpExGst, cgst, sgst, totalGstPercent, unitsPerPack } = await getItemPharmacyDetails(req.user.hospitalId, medName, 'Medicine', med.price || med.rate || 0, adminSettings);

          if (!price || price === 0) {
            price = med.price || med.rate || 50;
            mrpIncGst = price;
            mrpExGst = price;
          }

          const packQty = unitsPerPack > 1 ? Number((unitQty / unitsPerPack).toFixed(3)) : unitQty;
          const lineTotal = Number((price * packQty).toFixed(2));

          const dateLabel = fmtDate(prescription.prescriptionDateTime || prescription.createdAt);

          items.push({
            category: 'Medicine',
            date: dateLabel,
            description: `${medName}${med.dosageForm ? ` (${med.dosageForm})` : ''}${med.duration ? ` - ${med.duration}` : ''}`,
            price,
            mrpIncGst: mrpIncGst || price,
            mrpExGst: mrpExGst || price,
            cgst: cgst || 0,
            sgst: sgst || 0,
            gstPercentage: totalGstPercent || 0,
            quantity: packQty,
            total: lineTotal,
            sourceId: prescription._id,
            sourceModel: 'Prescription'
          });
        }
      }
    }

    // Include custom / extra / consumable items saved in any active Draft bill for this patient
    const latestDraftBill = await Billing.findOne(tenantFilter(req, { patientId: patient._id, status: 'Draft' })).sort({ updatedAt: -1 });
    if (latestDraftBill && Array.isArray(latestDraftBill.items)) {
      latestDraftBill.items.forEach(dItem => {
        if (!dItem.isRemoved && !dItem.sourceId) {
          items.push({
            category: dItem.category || 'Other',
            date: dItem.date || fmtDate(latestDraftBill.updatedAt || latestDraftBill.createdAt),
            time: dItem.time || '',
            description: dItem.description || 'Medical Charge',
            price: Number(dItem.price || 0),
            quantity: Number(dItem.quantity || 1),
            discountAmount: Number(dItem.discountAmount || 0),
            gstPercentage: Number(dItem.gstPercentage || 0),
            gstAmount: Number(dItem.gstAmount || 0),
            total: Number(dItem.total || 0),
            isCustom: true
          });
        }
      });
    }
    // Filter items based on whether their source IDs have already been finalized
    const activeItems = items.filter(i => !billedSourceIds.has(i.sourceId?.toString() || ''));
    const subtotal = activeItems.reduce((sum, i) => sum + i.total, 0);

    // Fetch active unadjusted advance payments
    const activeAdvances = await AdvancePayment.find(tenantFilter(req, { patientId: patient._id, isAdjusted: false }));
    const totalAdvance = activeAdvances.reduce((sum, adv) => sum + adv.amount, 0);

    // Check if patient is currently in IPD or Same Day Care and not discharged
    const activeIpdAdmission = await IpdAdmission.findOne(tenantFilter(req, { patientId: patient._id, status: { $ne: 'Discharged' } })).sort({ createdAt: -1 });
    const latestSdtRecord = await SameDayTreatment.findOne(tenantFilter(req, { patientId: patient._id })).sort({ createdAt: -1 });
    const activeSdtRecord = (latestSdtRecord && latestSdtRecord.status !== 'Completed' && latestSdtRecord.treatmentType && latestSdtRecord.treatmentType.trim() !== '') ? latestSdtRecord : null;

    const dischargeBlocked = !!(activeIpdAdmission || activeSdtRecord);
    let dischargeBlockReason = null;
    if (activeIpdAdmission) {
      dischargeBlockReason = `Cannot finalize bill: Patient is currently admitted in IPD (${activeIpdAdmission.ipdNumber || 'IPD'}, Status: ${activeIpdAdmission.status}) and has not been discharged yet. Please complete patient discharge before finalizing the bill.`;
    } else if (activeSdtRecord) {
      dischargeBlockReason = `Cannot finalize bill: Patient is currently undergoing Same Day Care (${activeSdtRecord.treatmentType || 'Care'}) and treatment has not been marked completed/discharged yet.`;
    }

    res.json({
      patient: {
        _id: patient._id,
        patientName: patient.patientName,
        uhid: patient.uhid,
        mobile: patient.mobile,
        gender: patient.gender,
        patientAge: patient.patientAge,
        address: patient.address,
        doctorName,
        registrationDate: fmtDate(registrationDate),
        admissionDetails,
        category: patient.category || 'General',
        dischargeBlocked,
        dischargeBlockReason
      },
      items: activeItems,
      subtotal,
      totalAdvance,
      activeAdvances,
      settings: {
        gstEnabled,
        gstPercentage,
        discountEnabled,
        discountPercentage: settings ? settings.discountPercentage : 0,
        discountFixedAmount: settings ? settings.discountFixedAmount : 0,
        patientSpecificDiscounts: settings ? settings.patientSpecificDiscounts : '',
        discountReasons,
        sdtPricingInBilling: settings ? settings.sdtPricingInBilling : true,
        accessDiscount: settings ? settings.accessDiscount : false
      }
    });
  } catch (error) {
    console.error('Generate Bill Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Create / Save Bill
// @route   POST /api/billing
const generateUniqueInvoiceNo = async (hospitalId) => {
  let invoiceNo = null;
  let isUnique = false;
  let attempts = 0;

  while (!isUnique && attempts < 200) {
    attempts++;
    const settings = await HospitalSettings.findOneAndUpdate(
      { hospitalId },
      {
        $inc: { invoiceCounter: 1 },
        $setOnInsert: {
          hospitalName: 'Hospital',
          mobileNumbers: ['0000000000'],
          address: 'Hospital Address'
        }
      },
      { returnDocument: 'after', upsert: true, runValidators: false }
    );

    const prefix = settings?.invoicePrefix || 'HOSP-INV-2026-';
    const counter = settings?.invoiceCounter || 1;
    const paddedCounter = String(counter).padStart(4, '0');
    const candidateNo = `${prefix}${paddedCounter}`;

    const exists = await Billing.exists({ hospitalId, invoiceNo: candidateNo });
    if (!exists) {
      invoiceNo = candidateNo;
      isUnique = true;
    }
  }

  if (!invoiceNo) {
    invoiceNo = `INV-${Date.now()}`;
  }

  return invoiceNo;
};

// @desc    Create / Save Bill
// @route   POST /api/billing
// @access  Private
const createBill = async (req, res) => {
  try {
    let {
      patientId, uhid, patientName, patientMobile, patientGender, patientAge, doctorName,
      billType, items = [], gstPercentage, discountPercentage, status,
      paymentMode, transactionRef, mixedPayments, remarks, advanceAdjusted, amountPaid, dueAmount, paymentStatus,
      discountRequestStatus,
      // clinic aliases
      totalAmount, netAmount, paidAmount, notes
    } = req.body;

    if (!billType) billType = 'OPD';
    if (!status) status = 'Final';
    if (amountPaid === undefined && paidAmount !== undefined) amountPaid = paidAmount;
    if (!remarks && notes) remarks = notes;
    if (!paymentMode) paymentMode = 'Cash';
    if (paymentMode === 'NetBanking') paymentMode = 'Net Banking';

    // Auto-resolve patientId if missing or invalid ObjectId, using UHID
    let resolvedPatient = null;
    const hasValidPatientId = patientId && mongoose.Types.ObjectId.isValid(patientId);
    if ((!hasValidPatientId || !patientName) && uhid) {
      resolvedPatient = await Patient.findOne(req.user?.hospitalId ? { uhid, hospitalId: req.user.hospitalId } : { uhid });
      if (resolvedPatient) {
        if (!hasValidPatientId) patientId = resolvedPatient._id;
        if (!patientName) patientName = resolvedPatient.patientName;
        if (!patientMobile) patientMobile = resolvedPatient.mobile;
        if (!patientGender) patientGender = resolvedPatient.gender;
        if (!patientAge && resolvedPatient.dob) {
          patientAge = Math.floor((new Date() - new Date(resolvedPatient.dob)) / (365.25 * 24 * 60 * 60 * 1000));
        }
      }
    }

    const parsedAge = Number(patientAge);
    const safePatientAge = Number.isFinite(parsedAge) && parsedAge >= 0 ? parsedAge : undefined;

    if (!uhid) {
      return res.status(400).json({ message: 'UHID is required' });
    }
    if (!patientId || !mongoose.Types.ObjectId.isValid(patientId)) {
      return res.status(400).json({ message: 'Valid patient record not found for this UHID' });
    }

    if (status === 'Final') {
      if (!paymentMode) {
        paymentMode = 'Cash';
      }
      if (patientId) {
        const checkDischarge = await checkPatientDischargeStatus(req, patientId, billType);
        if (!checkDischarge.allowed) {
          return res.status(400).json({ message: checkDischarge.reason });
        }
      }
    }

    const VALID_CATEGORIES = ['OPD', 'IPD', 'Lab', 'Medicine', 'Consumable', 'SameDayTreatment', 'BedCharge', 'OT', 'Other'];
    const defaultCategory = VALID_CATEGORIES.includes(billType) ? billType : (billType === 'Pharmacy' ? 'Medicine' : 'Other');

    const toSafeNum = (val, fallback = 0) => {
      const n = parseFloat(val);
      return Number.isFinite(n) ? n : fallback;
    };

    const sanitizeItem = (i) => ({
      category: (i.category && String(i.category).trim()) ? String(i.category).trim() : defaultCategory,
      date: i.date || '',
      time: i.time || '',
      description: String(i.description || i.name || 'Medical Charge'),
      price: Math.max(0, toSafeNum(i.price, 0)),
      quantity: Math.max(1, parseInt(i.quantity || 1, 10) || 1),
      discountAmount: Math.max(0, toSafeNum(i.discountAmount, 0)),
      gstPercentage: Math.max(0, toSafeNum(i.gstPercentage, 0)),
      gstAmount: 0,
      total: 0,
      sourceId: (i.sourceId && mongoose.Types.ObjectId.isValid(i.sourceId)) ? i.sourceId : undefined,
      sourceModel: i.sourceModel || undefined,
      isRemoved: !!i.isRemoved
    });

    const activeItems = (items || []).filter(i => i && !i.isRemoved).map(sanitizeItem);
    const removedItems = (items || []).filter(i => i && i.isRemoved).map(sanitizeItem);

    let computedSubtotal = 0;
    let computedGstAmount = 0;

    activeItems.forEach(i => {
      const lineGross = parseFloat(i.price) * parseInt(i.quantity || 1);
      const lineDiscount = Math.min(lineGross, parseFloat(i.discountAmount || 0));
      const baseAmount = Math.max(0, lineGross - lineDiscount);
      const gstAmt = baseAmount * (parseFloat(i.gstPercentage || 0) / 100);
      i.gstAmount = Number(gstAmt.toFixed(2));
      i.total = Number((baseAmount + gstAmt).toFixed(2));

      computedSubtotal += baseAmount;
      computedGstAmount += gstAmt;
    });

    const finalGstPercentage = parseFloat(gstPercentage || 0);
    const percentDiscountAmt = computedSubtotal * (parseFloat(discountPercentage || 0) / 100);
    const discountedSubtotal = Math.max(0, computedSubtotal - percentDiscountAmt);
    const invoiceGstAmt = discountedSubtotal * (finalGstPercentage / 100);

    const gstAmt = computedGstAmount + invoiceGstAmt;
    const grandTotal = discountedSubtotal + gstAmt;
    const itemDiscountTotal = activeItems.reduce((sum, i) => sum + Math.min((parseFloat(i.price) * parseInt(i.quantity || 1)), (parseFloat(i.discountAmount || 0))), 0);
    const discountAmt = itemDiscountTotal + percentDiscountAmt;

    const subtotal = computedSubtotal;

    const existingFinalBill = status === 'Final'
      ? await Billing.findOne(tenantFilter(req, { patientId, status: 'Final' })).sort({ createdAt: -1 })
      : null;

    let invoiceNo = undefined;
    if (status === 'Final') {
      invoiceNo = existingFinalBill?.invoiceNo || await generateUniqueInvoiceNo(req.user.hospitalId);
    }

    const finalAmountPaid = status === 'Final' ? parseFloat(amountPaid || 0) : 0;
    const finalAdvanceAdjusted = parseFloat(advanceAdjusted || 0);
    const rawInsuranceAllocation = req.body.insuranceAllocation !== undefined
      ? parseFloat(req.body.insuranceAllocation)
      : (req.body.tpaReceivable !== undefined ? parseFloat(req.body.tpaReceivable) : 0);
    const rawClaimAmount = parseFloat(req.body.insuranceClaimAmount || 0);
    const rawApprovedAmount = parseFloat(req.body.insuranceApprovedAmount || 0);
    const rawNonPayable = Math.max(0, parseFloat(req.body.tpaNonPayable || 0));
    const rawCopay = Math.max(0, parseFloat(req.body.tpaCopay || 0));
    const rawDeductible = Math.max(0, parseFloat(req.body.tpaDeductible || 0));

    // Rule 7: Prevent negative balances in financial inputs
    if (finalAmountPaid < 0 || finalAdvanceAdjusted < 0 || rawInsuranceAllocation < 0) {
      return res.status(400).json({ message: 'Negative financial amounts are strictly prohibited.' });
    }

    const netPayableCalculated = Math.max(0, grandTotal - finalAdvanceAdjusted);

    // Verify advanceAdjusted against active ledger records
    if (finalAdvanceAdjusted > 0) {
      const AdvancePayment = require('../models/AdvancePayment');
      const activeAdvances = await AdvancePayment.find({
        hospitalId: req.user.hospitalId,
        patientId,
        isAdjusted: false
      });
      const totalAvail = activeAdvances.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
      if (finalAdvanceAdjusted > totalAvail + 0.05) {
        return res.status(400).json({
          message: `Advance applied (₹${finalAdvanceAdjusted}) exceeds available unadjusted advance payments in ledger (₹${totalAvail}).`
        });
      }
      if (finalAdvanceAdjusted > grandTotal + 0.05) {
        return res.status(400).json({
          message: `Advance applied (₹${finalAdvanceAdjusted}) cannot exceed Total Hospital Bill (₹${grandTotal}).`
        });
      }
    }

    let finalInsuranceAllocation = 0;
    let finalTpaReceivable = 0;
    let effectiveAuthCap = 0;

    // Server-side validation for Insurance / Cashless payment mode or insurance allocation
    if (status === 'Final' && (paymentMode === 'Insurance' || rawInsuranceAllocation > 0)) {
      if (!transactionRef || !transactionRef.trim()) {
        return res.status(400).json({ message: 'Claim / Pre-Authorization reference (transactionRef) is required for Insurance payment mode.' });
      }

      const trimmedRef = transactionRef.trim();
      const preauth = await PreAuthorization.findOne({
        hospitalId: req.user.hospitalId,
        $or: [
          { claimNumber: trimmedRef },
          ...(mongoose.Types.ObjectId.isValid(trimmedRef) ? [{ _id: trimmedRef }] : [])
        ]
      });

      if (preauth) {
        let effectivePreauth = preauth;
        if (preauth.preauthStatus === 'Settled') {
          const TpaClaim = require('../models/TpaClaim');
          const separateClaim = await TpaClaim.findOne({
            hospitalId: req.user.hospitalId,
            patientId,
            status: { $in: ['Approved', 'Final Authorized'] },
            finalAuthorizedAmount: { $gt: 0 }
          });
          const separatePreAuth = await PreAuthorization.findOne({
            hospitalId: req.user.hospitalId,
            patientId,
            _id: { $ne: preauth._id },
            preauthStatus: { $in: ['Approved', 'Final Authorized'] }
          });

          if (!separateClaim && !separatePreAuth) {
            return res.status(400).json({
              message: `Cannot finalize invoice under claim "${preauth.claimNumber}": Claim status is Settled. Closed or settled claims cannot allocate coverage to new invoices.`
            });
          }

          if (separateClaim) {
            effectivePreauth = separateClaim;
          } else if (separatePreAuth) {
            effectivePreauth = separatePreAuth;
          }
        }

        const effectiveStatus = effectivePreauth.preauthStatus || effectivePreauth.status;
        if (!['Approved', 'Final Authorized'].includes(effectiveStatus)) {
          return res.status(400).json({
            message: `Cannot finalize invoice under claim "${preauth.claimNumber}": Claim status is "${effectiveStatus}". Cashless settlement requires "Approved" or "Final Authorized" status.`
          });
        }

        effectiveAuthCap = Number(effectivePreauth.finalAuthorizedAmount) > 0
          ? Number(effectivePreauth.finalAuthorizedAmount)
          : (Number(effectivePreauth.totalApprovedAmount) > 0
            ? Number(effectivePreauth.totalApprovedAmount)
            : Number(effectivePreauth.initialApprovedAmount) || 0);

        // Deductions reduce maximum TPA coverage
        const basePatientDeductions = rawNonPayable + rawCopay + rawDeductible;
        const maxTpaCoverable = Math.max(0, Number((netPayableCalculated - basePatientDeductions).toFixed(2)));

        const targetAllocation = rawInsuranceAllocation > 0
          ? rawInsuranceAllocation
          : Math.min(effectiveAuthCap, maxTpaCoverable, netPayableCalculated);

        if (effectiveAuthCap > 0 && targetAllocation > effectiveAuthCap + 0.05) {
          return res.status(400).json({
            message: `TPA Allocation (₹${targetAllocation}) exceeds the authorized claim limit (₹${effectiveAuthCap}).`
          });
        }

        if (targetAllocation > netPayableCalculated + 0.05) {
          return res.status(400).json({
            message: `TPA Allocation (₹${targetAllocation}) cannot exceed the eligible hospital bill after advance adjustment (₹${netPayableCalculated}).`
          });
        }

        if (targetAllocation > maxTpaCoverable + 0.05) {
          return res.status(400).json({
            message: `TPA Allocation (₹${targetAllocation}) exceeds the maximum eligible coverage limit after mandatory patient deductions (₹${maxTpaCoverable}).`
          });
        }

        const existingPaidBill = await Billing.findOne({
          hospitalId: req.user.hospitalId,
          patientId,
          status: 'Final',
          paymentMode: 'Insurance',
          transactionRef: effectivePreauth.claimNumber,
          dueAmount: 0,
          paymentStatus: 'Paid'
        });
        if (existingPaidBill) {
          return res.status(400).json({
            message: `An invoice (${existingPaidBill.invoiceNo || existingPaidBill.billNo}) has already been settled and paid under claim "${effectivePreauth.claimNumber}". Duplicate cashless settlement prevented.`
          });
        }

        finalInsuranceAllocation = targetAllocation;
        finalTpaReceivable = targetAllocation;
      }
    }

    // Rule 6: Financial overrun prevention
    if (status === 'Final' && (finalAdvanceAdjusted + finalAmountPaid + finalInsuranceAllocation) > grandTotal + 0.05) {
      return res.status(400).json({
        message: `Financial overrun: Advance Applied (₹${finalAdvanceAdjusted}) + Patient Amount Paid (₹${finalAmountPaid}) + TPA Allocation (₹${finalInsuranceAllocation}) exceeds Total Hospital Bill (₹${grandTotal.toFixed(2)}).`
      });
    }

    // Calculate Remaining Patient Due
    // Formula: Remaining Patient Due = Net Bill - Advance Applied - Eligible TPA Allocation - Patient Payments Applied
    const finalPatientDue = status === 'Final'
      ? Number(Math.max(0, grandTotal - finalAdvanceAdjusted - finalInsuranceAllocation - finalAmountPaid).toFixed(2))
      : grandTotal;
    const finalDueAmount = finalPatientDue;

    // Reconciliation check before finalization: Advance Applied + Patient Paid + TPA Allocation + Patient Due === Net Bill
    if (status === 'Final') {
      const totalReconciled = Number((finalAdvanceAdjusted + finalAmountPaid + finalInsuranceAllocation + finalPatientDue).toFixed(2));
      if (Math.abs(totalReconciled - Number(grandTotal.toFixed(2))) > 0.05) {
        return res.status(400).json({
          message: `Financial balance mismatch: Advance Applied (₹${finalAdvanceAdjusted}) + Patient Paid (₹${finalAmountPaid}) + TPA Allocation (₹${finalInsuranceAllocation}) + Remaining Patient Due (₹${finalPatientDue}) does not equal Net Hospital Bill (₹${grandTotal.toFixed(2)}).`
        });
      }
    }

    let finalPaymentStatus = 'Unpaid';
    if (status === 'Final') {
      if (finalPatientDue <= 0) {
        finalPaymentStatus = 'Paid';
      } else if (finalAmountPaid > 0) {
        finalPaymentStatus = 'Partially Paid';
      } else {
        finalPaymentStatus = 'Unpaid';
      }
    }

    const initialPayments = (status === 'Final' && finalAmountPaid > 0) ? [{
      paymentNo: 'PMT-1',
      amount: finalAmountPaid,
      paymentMode: paymentMode === 'Insurance' ? 'Cash' : (paymentMode || 'Cash'),
      transactionRef: transactionRef || '',
      paidAt: new Date(),
      receivedBy: req.user._id,
      receivedByName: req.user.username || 'Billing Staff',
      dueBeforePayment: Number((grandTotal - finalAdvanceAdjusted - finalInsuranceAllocation).toFixed(2)),
      dueAfterPayment: finalPatientDue,
      remarks: remarks || 'Initial patient payment received during invoice generation'
    }] : [];

    // Set up audit trail
    const auditTrail = [{
      action: status === 'Final' ? 'Finalized' : 'Draft Created',
      performedBy: req.user._id,
      performedByName: req.user.username || 'Staff',
      timestamp: new Date(),
      remarks: status === 'Final'
        ? `Invoice finalized (${finalPaymentStatus}). Invoice No: ${invoiceNo}. Paid: ₹${finalAmountPaid}, Due: ₹${finalDueAmount}, TPA: ₹${finalInsuranceAllocation}, Adv: ₹${finalAdvanceAdjusted}`
        : 'Draft invoice saved'
    }];

    let bill;
    if (status === 'Final' && existingFinalBill) {
      existingFinalBill.items = [...(existingFinalBill.items || []), ...activeItems];
      existingFinalBill.removedItems = [...(existingFinalBill.removedItems || []), ...removedItems];

      let mergedSubtotal = 0;
      let mergedRowGst = 0;
      let mergedItemDiscounts = 0;
      existingFinalBill.items.forEach(i => {
        const lineGross = parseFloat(i.price || 0) * parseInt(i.quantity || 1, 10);
        const lineDisc = Math.min(lineGross, parseFloat(i.discountAmount || 0));
        const baseAmt = Math.max(0, lineGross - lineDisc);
        const rowGst = baseAmt * (parseFloat(i.gstPercentage || 0) / 100);
        i.gstAmount = Number(rowGst.toFixed(2));
        i.total = Number((baseAmt + rowGst).toFixed(2));
        mergedSubtotal += baseAmt;
        mergedRowGst += rowGst;
        mergedItemDiscounts += lineDisc;
      });

      const pctDiscRate = parseFloat(discountPercentage || existingFinalBill.discountPercentage || 0);
      const invGstRate = parseFloat(gstPercentage || existingFinalBill.gstPercentage || 0);
      const mergedPctDiscAmt = mergedSubtotal * (pctDiscRate / 100);
      const mergedDiscountedSub = Math.max(0, mergedSubtotal - mergedPctDiscAmt);
      const mergedInvGstAmt = mergedDiscountedSub * (invGstRate / 100);

      existingFinalBill.subtotal = Number(mergedSubtotal.toFixed(2));
      existingFinalBill.discountPercentage = pctDiscRate;
      existingFinalBill.discountAmount = Number((mergedItemDiscounts + mergedPctDiscAmt).toFixed(2));
      existingFinalBill.gstPercentage = invGstRate;
      existingFinalBill.gstAmount = Number((mergedRowGst + mergedInvGstAmt).toFixed(2));
      existingFinalBill.grandTotal = Number((mergedDiscountedSub + existingFinalBill.gstAmount).toFixed(2));

      existingFinalBill.advanceAdjusted = Number(((existingFinalBill.advanceAdjusted || 0) + finalAdvanceAdjusted).toFixed(2));
      existingFinalBill.amountPaid = Number(((existingFinalBill.amountPaid || 0) + finalAmountPaid).toFixed(2));
      existingFinalBill.dueAmount = Math.max(0, Number((existingFinalBill.grandTotal - existingFinalBill.advanceAdjusted - (existingFinalBill.insuranceAllocation || 0) - existingFinalBill.amountPaid).toFixed(2)));
      existingFinalBill.patientDue = existingFinalBill.dueAmount;
      existingFinalBill.paymentStatus = existingFinalBill.dueAmount <= 0 ? 'Paid' : (existingFinalBill.amountPaid > 0 ? 'Partially Paid' : 'Unpaid');
      if (paymentMode) existingFinalBill.paymentMode = paymentMode;
      if (remarks) existingFinalBill.remarks = existingFinalBill.remarks ? `${existingFinalBill.remarks} | ${remarks}` : remarks;
      if (initialPayments.length > 0) {
        existingFinalBill.payments = [...(existingFinalBill.payments || []), ...initialPayments.map((p, idx) => ({
          ...p,
          paymentNo: `PMT-${(existingFinalBill.payments?.length || 0) + idx + 1}`
        }))];
      }
      existingFinalBill.updatedBy = req.user._id;
      existingFinalBill.auditTrail.push({
        action: 'Updated',
        performedBy: req.user._id,
        performedByName: req.user.username || req.user.name || 'Staff',
        timestamp: new Date(),
        remarks: `Additional charges merged into existing invoice ${existingFinalBill.invoiceNo}`
      });
      await existingFinalBill.save();
      bill = existingFinalBill;
    }

    if (!bill && status === 'Draft') {
      const existingDraft = await Billing.findOne(tenantFilter(req, { patientId, status: 'Draft' })).sort({ updatedAt: -1 });
      if (existingDraft) {
        existingDraft.billType = billType;
        existingDraft.items = activeItems;
        existingDraft.removedItems = removedItems;
        existingDraft.subtotal = subtotal;
        existingDraft.gstPercentage = finalGstPercentage;
        existingDraft.gstAmount = gstAmt;
        existingDraft.discountPercentage = toSafeNum(discountPercentage, 0);
        existingDraft.discountAmount = discountAmt;
        existingDraft.grandTotal = grandTotal;
        existingDraft.remarks = remarks || '';
        existingDraft.doctorName = doctorName || existingDraft.doctorName || '';
        existingDraft.dueAmount = finalDueAmount;
        existingDraft.patientDue = finalPatientDue;
        existingDraft.updatedBy = req.user._id;
        existingDraft.auditTrail.push({
          action: 'Draft Updated',
          performedBy: req.user._id,
          performedByName: req.user.username || req.user.name || 'Staff',
          timestamp: new Date(),
          remarks: 'Draft charges updated'
        });
        await existingDraft.save();
        bill = existingDraft;
      }
    }

    if (!bill) {
      bill = new Billing({
        hospitalId: req.user.hospitalId,
        patientId, uhid, patientName, patientMobile, patientGender, patientAge: safePatientAge, doctorName: doctorName || '',
        billType,
        items: activeItems,
        subtotal,
        gstPercentage: finalGstPercentage,
        gstAmount: gstAmt,
        discountPercentage: toSafeNum(discountPercentage, 0),
        discountAmount: discountAmt,
        grandTotal,
        removedItems,
        status: status === 'Final' ? 'Final' : 'Draft',
        discountRequestStatus: discountRequestStatus || 'None',

        // Payment Info
        paymentMode: paymentMode || '',
        transactionRef: transactionRef || '',
        mixedPayments: mixedPayments || [],
        remarks: remarks || '',
        advanceAdjusted: finalAdvanceAdjusted,
        insuranceAllocation: finalInsuranceAllocation,
        tpaReceivable: finalTpaReceivable,
        insuranceClaimAmount: rawClaimAmount,
        insuranceApprovedAmount: rawApprovedAmount > 0 ? rawApprovedAmount : (effectiveAuthCap || 0),
        tpaNonPayable: rawNonPayable,
        tpaCopay: rawCopay,
        tpaDeductible: rawDeductible,
        patientDue: finalPatientDue,
        amountPaid: finalAmountPaid,
        dueAmount: finalDueAmount,
        paymentStatus: finalPaymentStatus,
        payments: initialPayments,
        invoiceNo,
        auditTrail,

        createdBy: req.user._id,
        updatedBy: req.user._id
      });

      await bill.save();
    }

    // Remove any leftover Draft bills for this patient once a Final invoice is saved
    if (status === 'Final') {
      await Billing.deleteMany(tenantFilter(req, { patientId, status: 'Draft' }));
    }

    // Sync SameDayTreatment price, LabBill, Consultation, Visit, Prescription payment status on finalization
    if (status === 'Final') {
      const SameDayTreatment = require('../models/SameDayTreatment');
      const Consultation = require('../models/Consultation');
      const Visit = require('../models/Visit');
      const Prescription = require('../models/Prescription');

      for (const item of activeItems) {
        if (item.sourceModel === 'SameDayTreatment' && item.sourceId) {
          try {
            await SameDayTreatment.findByIdAndUpdate(item.sourceId, { price: item.price });
          } catch (err) {
            console.error('Failed to sync SameDayTreatment price:', err);
          }
        } else if (item.sourceModel === 'LabBill' && item.sourceId) {
          try {
            await LabBill.findByIdAndUpdate(item.sourceId, {
              paymentStatus: finalPaymentStatus === 'Paid' ? 'Paid' : 'Partial',
              dueAmount: finalDueAmount,
              paidAmount: finalAmountPaid
            });
          } catch (err) {
            console.error('Failed to sync LabBill payment status:', err);
          }
        } else if (item.sourceModel === 'Consultation' && item.sourceId) {
          try {
            await Consultation.findByIdAndUpdate(item.sourceId, { isBilled: true });
          } catch (err) {
            console.error('Failed to sync Consultation isBilled:', err);
          }
        } else if (item.sourceModel === 'Visit' && item.sourceId) {
          try {
            await Visit.findByIdAndUpdate(item.sourceId, { isBilled: true, paymentStatus: finalPaymentStatus === 'Paid' ? 'Paid' : 'Partially Paid' });
          } catch (err) {
            console.error('Failed to sync Visit isBilled:', err);
          }
        } else if (item.sourceModel === 'Prescription' && item.sourceId) {
          try {
            await Prescription.findByIdAndUpdate(item.sourceId, { isBilled: true });
          } catch (err) {
            console.error('Failed to sync Prescription isBilled:', err);
          }
        }
      }
    }

    // Mark adjusted advance payments
    if (status === 'Final' && advanceAdjusted > 0) {
      let remainingToAdjust = parseFloat(advanceAdjusted);
      const advances = await AdvancePayment.find({
        ...(req.user?.hospitalId ? { hospitalId: req.user.hospitalId } : {}),
        patientId,
        isAdjusted: false
      }).sort({ createdAt: 1 });
      for (const adv of advances) {
        if (remainingToAdjust <= 0) break;
        if (adv.amount <= remainingToAdjust) {
          remainingToAdjust -= adv.amount;
          adv.isAdjusted = true;
          adv.adjustedInInvoice = bill._id;
          await adv.save();
        } else {
          // Split the advance payment
          const splitAmount = adv.amount - remainingToAdjust;
          adv.amount = remainingToAdjust;
          adv.isAdjusted = true;
          adv.adjustedInInvoice = bill._id;
          await adv.save();

          const remainingAdv = new AdvancePayment({
            hospitalId: req.user.hospitalId,
            patientId: adv.patientId,
            uhid: adv.uhid,
            amount: splitAmount,
            date: adv.date,
            time: adv.time,
            paymentMode: adv.paymentMode,
            remarks: 'Remaining advance balance from invoice adjustments',
            collectedBy: adv.collectedBy,
            collectedByName: adv.collectedByName,
            isAdjusted: false
          });
          await remainingAdv.save();
          remainingToAdjust = 0;
        }
      }
    }

    res.status(201).json({ message: 'Bill created successfully', bill });
  } catch (error) {
    console.error('Create Bill Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

const updateBill = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      gstPercentage, discountPercentage, items, status,
      paymentMode, transactionRef, mixedPayments, remarks, advanceAdjusted, amountPaid, dueAmount, paymentStatus,
      doctorName, discountRequestStatus
    } = req.body;

    const bill = await Billing.findOne(tenantFilter(req, { _id: id }));
    if (!bill) return res.status(404).json({ message: 'Bill not found' });

    if (bill.status === 'Final') {
      const HospitalSettings = require('../models/HospitalSettings');
      const settings = await HospitalSettings.findOne({ hospitalId: req.user.hospitalId });
      if (!settings?.allowInvoiceEdit) {
        return res.status(403).json({ message: 'Editing finalized invoices is disabled in Hospital Settings.' });
      }
    }

    const transitionToFinal = bill.status !== 'Final' && status === 'Final';

    if (transitionToFinal) {
      if (!paymentMode && !bill.paymentMode) {
        return res.status(400).json({ message: 'Payment mode is required to finalize the bill' });
      }
      const checkDischarge = await checkPatientDischargeStatus(req, bill.patientId, bill.billType);
      if (!checkDischarge.allowed) {
        return res.status(400).json({ message: checkDischarge.reason });
      }
    }

    const logs = [];
    if (gstPercentage !== undefined && bill.gstPercentage !== parseFloat(gstPercentage)) {
      logs.push(`GST rate updated from ${bill.gstPercentage}% to ${gstPercentage}%`);
    }
    if (discountPercentage !== undefined && bill.discountPercentage !== parseFloat(discountPercentage)) {
      logs.push(`Discount rate updated from ${bill.discountPercentage}% to ${discountPercentage}%`);
    }
    if (paymentMode !== undefined && bill.paymentMode !== paymentMode) {
      logs.push(`Payment mode updated from "${bill.paymentMode || 'None'}" to "${paymentMode}"`);
    }
    if (paymentStatus !== undefined && bill.paymentStatus !== paymentStatus) {
      logs.push(`Payment status updated from "${bill.paymentStatus}" to "${paymentStatus}"`);
    }
    if (status !== undefined && bill.status !== status) {
      logs.push(`Invoice status updated from "${bill.status}" to "${status}"`);
    }

    if (gstPercentage !== undefined) bill.gstPercentage = parseFloat(gstPercentage);
    if (discountPercentage !== undefined) bill.discountPercentage = parseFloat(discountPercentage);
    if (items) {
      const activeItems = items.filter(i => !i.isRemoved);
      const removedItems = items.filter(i => i.isRemoved);
      bill.items = activeItems;
      bill.removedItems = removedItems;
    }

    if (paymentMode !== undefined) bill.paymentMode = paymentMode;
    if (transactionRef !== undefined) bill.transactionRef = transactionRef;
    if (mixedPayments !== undefined) bill.mixedPayments = mixedPayments;
    if (remarks !== undefined) bill.remarks = remarks;
    if (advanceAdjusted !== undefined) bill.advanceAdjusted = parseFloat(advanceAdjusted);
    if (amountPaid !== undefined) bill.amountPaid = parseFloat(amountPaid);
    if (dueAmount !== undefined) bill.dueAmount = parseFloat(dueAmount);
    if (req.body.patientDue !== undefined) bill.patientDue = parseFloat(req.body.patientDue);
    if (req.body.insuranceAllocation !== undefined) bill.insuranceAllocation = parseFloat(req.body.insuranceAllocation);
    if (req.body.tpaReceivable !== undefined) bill.tpaReceivable = parseFloat(req.body.tpaReceivable);
    if (req.body.insuranceClaimAmount !== undefined) bill.insuranceClaimAmount = parseFloat(req.body.insuranceClaimAmount);
    if (req.body.insuranceApprovedAmount !== undefined) bill.insuranceApprovedAmount = parseFloat(req.body.insuranceApprovedAmount);
    if (req.body.tpaNonPayable !== undefined) bill.tpaNonPayable = parseFloat(req.body.tpaNonPayable);
    if (req.body.tpaCopay !== undefined) bill.tpaCopay = parseFloat(req.body.tpaCopay);
    if (req.body.tpaDeductible !== undefined) bill.tpaDeductible = parseFloat(req.body.tpaDeductible);
    if (paymentStatus !== undefined) bill.paymentStatus = paymentStatus;
    if (doctorName !== undefined) bill.doctorName = doctorName;

    if (discountRequestStatus !== undefined) bill.discountRequestStatus = discountRequestStatus;
    if (status) bill.status = status;

    let computedSubtotal = 0;
    let computedGstAmount = 0;

    bill.items.forEach(i => {
      const lineGross = parseFloat(i.price) * parseInt(i.quantity || 1);
      const lineDiscount = Math.min(lineGross, parseFloat(i.discountAmount || 0));
      const baseAmount = Math.max(0, lineGross - lineDiscount);
      const gstAmt = baseAmount * (parseFloat(i.gstPercentage || 0) / 100);
      i.gstAmount = Number(gstAmt.toFixed(2));
      i.total = Number((baseAmount + gstAmt).toFixed(2));

      computedSubtotal += baseAmount;
      computedGstAmount += gstAmt;
    });

    bill.subtotal = computedSubtotal;
    let finalGstPercentage = parseFloat(bill.gstPercentage || 0);
    bill.gstPercentage = finalGstPercentage;

    const itemDiscountTotal = bill.items.reduce((sum, i) => sum + Math.min((parseFloat(i.price) * parseInt(i.quantity || 1)), (parseFloat(i.discountAmount || 0))), 0);
    const percentDiscountAmt = computedSubtotal * (bill.discountPercentage / 100);
    bill.discountAmount = itemDiscountTotal + percentDiscountAmt;
    const discountedSubtotal = Math.max(0, computedSubtotal - percentDiscountAmt);
    const invoiceGstAmt = discountedSubtotal * (finalGstPercentage / 100);

    bill.gstAmount = computedGstAmount + invoiceGstAmt;
    bill.grandTotal = discountedSubtotal + bill.gstAmount;
    bill.updatedBy = req.user._id;

    let invoiceNo = bill.invoiceNo;
    if (transitionToFinal && !invoiceNo) {
      invoiceNo = await generateUniqueInvoiceNo(req.user.hospitalId);
      bill.invoiceNo = invoiceNo;
    }

    // Add audit log
    const auditAction = transitionToFinal ? 'Finalized' : 'Updated';
    let auditRemarks = transitionToFinal
      ? `Invoice finalized. Invoice No: ${invoiceNo}. Payment Mode: ${paymentMode}`
      : (bill.status === 'Final' ? `Finalized invoice edited (${bill.invoiceNo || bill._id})` : 'Draft invoice updated');
    if (logs.length > 0) {
      auditRemarks += ` | Changes: ${logs.join(', ')}`;
    }
    bill.auditTrail.push({
      action: auditAction,
      performedBy: req.user._id,
      performedByName: req.user.username || 'Staff',
      timestamp: new Date(),
      remarks: auditRemarks
    });

    await bill.save();

    // Sync SameDayTreatment price on finalization
    if (status === 'Final') {
      const SameDayTreatment = require('../models/SameDayTreatment');
      for (const item of bill.items) {
        if (item.sourceModel === 'SameDayTreatment' && item.sourceId) {
          try {
            await SameDayTreatment.findByIdAndUpdate(item.sourceId, { price: item.price });
          } catch (err) {
            console.error('Failed to sync SameDayTreatment price:', err);
          }
        }
      }
    }

    // Mark adjusted advance payments
    if (transitionToFinal && advanceAdjusted > 0) {
      let remainingToAdjust = parseFloat(advanceAdjusted);
      const advances = await AdvancePayment.find({ patientId: bill.patientId, isAdjusted: false }).sort({ createdAt: 1 });
      for (const adv of advances) {
        if (remainingToAdjust <= 0) break;
        if (adv.amount <= remainingToAdjust) {
          remainingToAdjust -= adv.amount;
          adv.isAdjusted = true;
          adv.adjustedInInvoice = bill._id;
          await adv.save();
        } else {
          // Split the advance payment
          const splitAmount = adv.amount - remainingToAdjust;
          adv.amount = remainingToAdjust;
          adv.isAdjusted = true;
          adv.adjustedInInvoice = bill._id;
          await adv.save();

          const remainingAdv = new AdvancePayment({
            hospitalId: req.user.hospitalId,
            patientId: adv.patientId,
            uhid: adv.uhid,
            amount: splitAmount,
            date: adv.date,
            time: adv.time,
            paymentMode: adv.paymentMode,
            remarks: 'Remaining advance balance from invoice adjustments',
            collectedBy: adv.collectedBy,
            collectedByName: adv.collectedByName,
            isAdjusted: false
          });
          await remainingAdv.save();
          remainingToAdjust = 0;
        }
      }
    }

    res.json({ message: 'Bill updated', bill });
  } catch (error) {
    console.error('Update Bill Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getPatientBills = async (req, res) => {
  try {
    const { uhid } = req.params;
    const bills = await Billing.find(tenantFilter(req, { uhid }))
      .populate('createdBy', 'username doctorName')
      .sort({ createdAt: -1 });
    res.json(bills);
  } catch (error) {
    console.error('Get Patient Bills Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getBillById = async (req, res) => {
  try {
    const { id } = req.params;
    const bill = await Billing.findOne(tenantFilter(req, { _id: id }))
      .populate('createdBy', 'username doctorName')
      .populate('updatedBy', 'username doctorName');
    if (!bill) return res.status(404).json({ message: 'Bill not found' });
    res.json(bill);
  } catch (error) {
    console.error('Get Bill Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getAllBills = async (req, res) => {
  try {
    const { billType, status, fromDate, toDate, searchQuery, search, invoiceNo, paymentMode, page = 1, limit = 20 } = req.query;

    let query = {};
    if (req.user.hospitalId) {
      query.hospitalId = req.user.hospitalId;
    }

    if (req.user.role === 'clinic') {
      const clinicPatientIds = await getClinicPatientIdsForBilling(req);
      query.$or = [
        { createdBy: req.user._id },
        ...(clinicPatientIds?.length ? [{ patientId: { $in: clinicPatientIds } }] : [])
      ];
    }

    if (billType) query.billType = billType;
    if (status) {
      if (status === 'Pending' || status === 'Unpaid') {
        query.paymentStatus = { $in: ['Pending', 'Unpaid'] };
      } else if (status === 'Partial' || status === 'Partially Paid') {
        query.paymentStatus = { $in: ['Partial', 'Partially Paid'] };
      } else if (status === 'Draft' || status === 'Final') {
        query.status = status;
      } else {
        query.paymentStatus = status;
      }
    }
    if (invoiceNo) query.invoiceNo = { $regex: invoiceNo, $options: 'i' };
    if (paymentMode) query.paymentMode = paymentMode;

    const searchTerm = searchQuery || search;
    if (searchTerm && searchTerm.trim()) {
      const searchOr = [
        { uhid: { $regex: searchTerm.trim(), $options: 'i' } },
        { patientName: { $regex: searchTerm.trim(), $options: 'i' } },
        { patientMobile: { $regex: searchTerm.trim(), $options: 'i' } },
        { invoiceNo: { $regex: searchTerm.trim(), $options: 'i' } },
        { billNo: { $regex: searchTerm.trim(), $options: 'i' } }
      ];
      if (query.$or) {
        query.$and = [{ $or: query.$or }, { $or: searchOr }];
        delete query.$or;
      } else {
        query.$or = searchOr;
      }
    }

    if (fromDate || toDate) {
      query.createdAt = {};
      if (fromDate) query.createdAt.$gte = new Date(fromDate);
      if (toDate) query.createdAt.$lte = new Date(toDate + 'T23:59:59.999Z');
    }
    const bills = await Billing.find(query)
      .populate('createdBy', 'username doctorName')
      .sort({ createdAt: -1 });

    if (req.query.page || req.query.limit) {
      const currentPage = Math.max(1, parseInt(page) || 1);
      const limitVal = Math.max(1, parseInt(limit) || 20);
      const totalRecords = bills.length;
      const totalPages = Math.ceil(totalRecords / limitVal) || 1;
      const paginated = bills.slice((currentPage - 1) * limitVal, currentPage * limitVal);

      return res.json({
        bills: paginated,
        page: currentPage,
        pageSize: limitVal,
        totalRecords,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1
      });
    }

    res.json(bills);
  } catch (error) {
    console.error('Get All Bills Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Record patient advance payment
// @route   POST /api/billing/advance
// @access  Private
const createAdvance = async (req, res) => {
  try {
    const { patientId, uhid, admissionId, ipdNumber, amount, paymentMode, remarks, date, time, paymentType } = req.body;
    const resolvedPaymentType = paymentType === 'Final' ? 'Final' : 'Advance';
    const numericAmount = Number(amount);
    if (!patientId || !uhid || !numericAmount || numericAmount <= 0 || !paymentMode) {
      return res.status(400).json({ message: 'Patient ID, UHID, valid positive amount, and payment mode are required' });
    }

    const patient = await Patient.findOne(tenantFilter(req, { _id: patientId }));
    if (!patient) return res.status(404).json({ message: 'Patient not found' });

    let resolvedAdmissionId = admissionId || null;
    let resolvedIpdNumber = ipdNumber ? String(ipdNumber).trim() : '';
    if (!resolvedAdmissionId) {
      const activeAdm = await IpdAdmission.findOne(tenantFilter(req, { patientId: patient._id, status: 'Admitted' }))
        .sort({ createdAt: -1 })
        .select('_id ipdNumber')
        .lean();
      if (activeAdm) {
        resolvedAdmissionId = activeAdm._id;
        resolvedIpdNumber = resolvedIpdNumber || activeAdm.ipdNumber || '';
      }
    }

    const now = new Date();
    // Auto-detect from system (prefer client-passed value, fall back to backend local date/time)
    const localDate = date || now.toLocaleDateString('sv-SE');
    const localTime = time || now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

    // Generate unique sequential Advance Receipt Number
    const todayDigits = localDate.replace(/-/g, '');
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const countToday = await AdvancePayment.countDocuments({
      hospitalId: req.user.hospitalId,
      createdAt: { $gte: startOfToday }
    });
    const prefix = resolvedPaymentType === 'Final' ? 'FIN' : 'ADV';
    const receiptNo = `${prefix}-${todayDigits}-${String(countToday + 1).padStart(4, '0')}`;

    const advance = new AdvancePayment({
      hospitalId: req.user.hospitalId,
      patientId,
      uhid,
      admissionId: resolvedAdmissionId,
      ipdNumber: resolvedIpdNumber,
      receiptNo,
      paymentType: resolvedPaymentType,
      amount: numericAmount,
      date: localDate,
      time: localTime,
      paymentMode,
      remarks: remarks || '',
      collectedBy: req.user._id,
      collectedByName: req.user.doctorName || req.user.username || 'Staff'
    });

    await advance.save();

    // Attach patient summary to returned advance object for receipt rendering
    const advanceObj = advance.toObject();
    advanceObj.patient = {
      _id: patient._id,
      patientName: patient.patientName,
      uhid: patient.uhid,
      mobile: patient.mobile,
      gender: patient.gender,
      ipdNumber: resolvedIpdNumber,
      patientAge: patient.patientAge || (patient.dob ? Math.floor((new Date() - new Date(patient.dob)) / (365.25 * 24 * 60 * 60 * 1000)) : ''),
      doctorName: patient.doctorName || ''
    };

    res.status(201).json({ message: 'Advance payment recorded successfully', advance: advanceObj });
  } catch (error) {
    console.error('Create Advance Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get patient active advances
// @route   GET /api/billing/advance/:uhid
// @access  Private
const getPatientAdvances = async (req, res) => {
  try {
    const { uhid } = req.params;
    const advances = await AdvancePayment.find(tenantFilter(req, { uhid }))
      .populate('collectedBy', 'username doctorName')
      .sort({ createdAt: -1 });
    res.json(advances);
  } catch (error) {
    console.error('Get Patient Advances Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Cancel Bill
// @route   PUT /api/billing/cancel/:id
// @access  Private/Admin
const cancelBill = async (req, res) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    const bill = await Billing.findOne(tenantFilter(req, { _id: id }));
    if (!bill) return res.status(404).json({ message: 'Bill not found' });

    if (bill.status === 'Cancelled') {
      return res.status(400).json({ message: 'Bill is already cancelled' });
    }

    bill.status = 'Cancelled';
    bill.paymentStatus = 'Cancelled';
    bill.dueAmount = 0;
    bill.amountPaid = 0;
    bill.advanceAdjusted = 0;

    // Add audit log
    bill.auditTrail.push({
      action: 'Cancelled',
      performedBy: req.user._id,
      performedByName: req.user.username || 'Staff',
      timestamp: new Date(),
      remarks: remarks || 'Invoice cancelled by authority'
    });

    // Revert/unadjust any advances associated with this bill
    await AdvancePayment.updateMany(
      { adjustedInInvoice: bill._id },
      { $set: { isAdjusted: false, adjustedInInvoice: null } }
    );

    await bill.save();
    res.json({ message: 'Invoice cancelled successfully', bill });
  } catch (error) {
    console.error('Cancel Bill Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get Billing Dashboard Stats
// @route   GET /api/billing/dashboard-stats
// @access  Private
const getDashboardStats = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    let startOfDate = new Date();
    startOfDate.setHours(0, 0, 0, 0);
    let endOfDate = new Date();
    endOfDate.setHours(23, 59, 59, 999);

    if (startDate) {
      startOfDate = new Date(startDate);
      startOfDate.setHours(0, 0, 0, 0);
    }
    if (endDate) {
      endOfDate = new Date(endDate);
      endOfDate.setHours(23, 59, 59, 999);
    } else if (startDate) {
      endOfDate = new Date(startDate);
      endOfDate.setHours(23, 59, 59, 999);
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const tf = tenantFilter(req);

    // Parallel DB queries for maximum performance
    const [
      totalIpd,
      activeIpd,
      totalOpd,
      rangeOpdVisits,
      rangeOpdPatients,
      totalDischarges,
      rangeDischarges,
      allBills,
      todayAdvances,
      monthAdvances,
      rangeAdvances,
      unbilledConsultations,
      unbilledConsumables,
      unbilledMedicines,
      unbilledLabs,
      unbilledOts,
      unbilledSdts
    ] = await Promise.all([
      IpdAdmission.countDocuments(tf),
      IpdAdmission.countDocuments({ ...tf, status: 'Admitted' }),
      Patient.countDocuments(tf),
      Visit.countDocuments({ ...tf, visitType: 'OPD', createdAt: { $gte: startOfDate, $lte: endOfDate } }),
      Patient.countDocuments({ ...tf, createdAt: { $gte: startOfDate, $lte: endOfDate } }),
      IpdAdmission.countDocuments(tf),
      IpdAdmission.countDocuments({ ...tf, status: 'Discharged', dischargeDate: { $gte: startOfDate, $lte: endOfDate } }),
      Billing.find({ ...tf, status: { $ne: 'Draft' } }).lean(),
      AdvancePayment.find({ ...tf, createdAt: { $gte: startOfToday, $lte: endOfToday } }).lean(),
      AdvancePayment.find({ ...tf, createdAt: { $gte: startOfMonth } }).lean(),
      AdvancePayment.find({ ...tf, createdAt: { $gte: startOfDate, $lte: endOfDate } }).lean(),
      Consultation.find({ ...tf, isBilled: false }, 'patientId').lean(),
      IpdConsumable.find({ ...tf, billed: false }, 'patientId').lean(),
      IpdMedicine.find({ ...tf, billed: false }, 'patientId').lean(),
      IpdLabTest.find({ ...tf, billed: false }, 'patientId').lean(),
      IpdOtRecord.find({ ...tf, isBilled: false }, 'patientId').lean(),
      SameDayTreatment.find({ ...tf, isBilled: false }, 'patientId').lean()
    ]);

    const todayOpd = Math.max(rangeOpdVisits, rangeOpdPatients);

    // Unique pending billing patient count
    const pendingPatientSet = new Set();
    [
      ...unbilledConsultations,
      ...unbilledConsumables,
      ...unbilledMedicines,
      ...unbilledLabs,
      ...unbilledOts,
      ...unbilledSdts
    ].forEach(item => {
      if (item.patientId) pendingPatientSet.add(item.patientId.toString());
    });
    const billingPendingCount = pendingPatientSet.size;

    let billsCompletedToday = 0;
    let paymentReceivedToday = 0;
    let outstandingToday = 0;

    let paymentReceivedMonth = 0;
    let paymentPendingMonth = 0;

    let selectedRangeCollection = 0;
    let selectedRangeOutstanding = 0;
    let selectedRangeBillsCompleted = 0;

    let overallOutstanding = 0;
    let discountToday = 0;

    let paidCount = 0;
    let unpaidCount = 0;
    let partialCount = 0;
    let cancelledCount = 0;

    allBills.forEach(bill => {
      const createdAt = new Date(bill.createdAt);
      const isToday = createdAt >= startOfToday && createdAt <= endOfToday;
      const isMonth = createdAt >= startOfMonth;
      const isSelectedRange = createdAt >= startOfDate && createdAt <= endOfDate;

      if (bill.status === 'Cancelled') {
        cancelledCount++;
      } else {
        if (bill.paymentStatus === 'Paid') paidCount++;
        else if (bill.paymentStatus === 'Partially Paid') partialCount++;
        else unpaidCount++;

        overallOutstanding += bill.dueAmount || 0;

        if (isToday) {
          if (bill.status === 'Final') billsCompletedToday++;
          paymentReceivedToday += bill.amountPaid || 0;
          outstandingToday += bill.dueAmount || 0;
          discountToday += bill.discountAmount || 0;
        }

        if (isMonth) {
          paymentReceivedMonth += bill.amountPaid || 0;
          paymentPendingMonth += bill.dueAmount || 0;
        }

        if (isSelectedRange) {
          if (bill.status === 'Final') selectedRangeBillsCompleted++;
          selectedRangeCollection += bill.amountPaid || 0;
          selectedRangeOutstanding += bill.dueAmount || 0;
        }
      }
    });

    const todayAdvanceTotal = todayAdvances.reduce((sum, a) => sum + (a.amount || 0), 0);
    const monthAdvanceTotal = monthAdvances.reduce((sum, a) => sum + (a.amount || 0), 0);
    const rangeAdvanceTotal = rangeAdvances.reduce((sum, a) => sum + (a.amount || 0), 0);

    paymentReceivedToday += todayAdvanceTotal;
    paymentReceivedMonth += monthAdvanceTotal;
    selectedRangeCollection += rangeAdvanceTotal;

    // Deduct reception OPD refunds so hospital billing revenue matches actual net revenue
    const [todayRefundVisits, monthRefundVisits, rangeRefundVisits] = await Promise.all([
      Visit.find({ ...tf, $or: [{ paymentStatus: 'Refunded' }, { isRefunded: true }], refundDate: { $gte: startOfToday, $lte: endOfToday } }),
      Visit.find({ ...tf, $or: [{ paymentStatus: 'Refunded' }, { isRefunded: true }], refundDate: { $gte: startOfMonth } }),
      Visit.find({ ...tf, $or: [{ paymentStatus: 'Refunded' }, { isRefunded: true }], refundDate: { $gte: startOfDate, $lte: endOfDate } })
    ]);

    const todayRefundTotal = todayRefundVisits.reduce((sum, v) => sum + (v.refundAmount || v.netOpdFee || 0), 0);
    const monthRefundTotal = monthRefundVisits.reduce((sum, v) => sum + (v.refundAmount || v.netOpdFee || 0), 0);
    const rangeRefundTotal = rangeRefundVisits.reduce((sum, v) => sum + (v.refundAmount || v.netOpdFee || 0), 0);

    paymentReceivedToday = Math.max(0, paymentReceivedToday - todayRefundTotal);
    paymentReceivedMonth = Math.max(0, paymentReceivedMonth - monthRefundTotal);
    selectedRangeCollection = Math.max(0, selectedRangeCollection - rangeRefundTotal);

    res.json({
      // 9 Core Requested Metrics
      totalIpd,
      activeIpd,
      totalOpd,
      todayOpd,
      totalDischarges: totalDischarges || rangeDischarges,
      rangeDischarges,
      billingPendingCount,
      billsCompletedToday: selectedRangeBillsCompleted || billsCompletedToday,
      paymentReceivedToday: selectedRangeCollection || paymentReceivedToday,
      outstandingToday: selectedRangeOutstanding || outstandingToday,
      paymentReceivedMonth,
      paymentPendingMonth,

      // Filter Date Range info
      startDate: startOfDate.toISOString().split('T')[0],
      endDate: endOfDate.toISOString().split('T')[0],

      todayCollection: paymentReceivedToday,
      monthlyCollection: paymentReceivedMonth,
      outstandingPayments: overallOutstanding,
      discountSummary: discountToday,
      billCounts: {
        paid: paidCount,
        unpaid: unpaidCount,
        partiallyPaid: partialCount,
        cancelled: cancelledCount
      }
    });
  } catch (error) {
    console.error('Get Dashboard Stats Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get pending discount requests for admin
const getDiscountRequests = async (req, res) => {
  try {
    const requests = await Billing.find(tenantFilter(req, {
      status: 'Draft',
      discountRequestStatus: 'Pending'
    })).sort({ createdAt: -1 });
    res.json(requests);
  } catch (error) {
    console.error('Get Discount Requests Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Approve discount request and finalize invoice
const approveDiscountRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { discountPercentage } = req.body;

    const pct = parseFloat(discountPercentage);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      return res.status(400).json({ message: 'Valid discount percentage between 0 and 100 is required' });
    }

    const bill = await Billing.findOne(tenantFilter(req, { _id: id }));
    if (!bill) return res.status(404).json({ message: 'Bill request not found' });

    const checkDischarge = await checkPatientDischargeStatus(req, bill.patientId, bill.billType);
    if (!checkDischarge.allowed) {
      return res.status(400).json({ message: checkDischarge.reason });
    }

    bill.discountPercentage = pct;
    bill.discountAmount = bill.subtotal * (pct / 100);
    const discountedSubtotal = Math.max(0, bill.subtotal - bill.discountAmount);
    bill.gstAmount = discountedSubtotal * (bill.gstPercentage / 100);
    bill.grandTotal = discountedSubtotal + bill.gstAmount;

    // Apply any advance adjustment
    const advanceAdjusted = bill.advanceAdjusted || 0;
    bill.amountPaid = Math.max(0, bill.grandTotal - advanceAdjusted);
    bill.dueAmount = 0;
    bill.paymentStatus = 'Paid';

    if (!bill.invoiceNo) {
      bill.invoiceNo = await generateUniqueInvoiceNo(req.user.hospitalId);
    }
    const invoiceNo = bill.invoiceNo;
    bill.status = 'Final';
    bill.discountRequestStatus = 'Approved';
    bill.updatedBy = req.user._id;

    // Log in audit trail
    bill.auditTrail.push({
      action: 'Finalized',
      performedBy: req.user._id,
      performedByName: req.user.username || 'Admin',
      timestamp: new Date(),
      remarks: `Discount approved at ${pct}%. Invoice finalized. Invoice No: ${invoiceNo}.`
    });

    let savedBill = null;
    let saveAttempt = 0;
    const maxSaveAttempts = 3;

    while (saveAttempt < maxSaveAttempts) {
      try {
        savedBill = await bill.save();
        break;
      } catch (saveError) {
        if (saveError.code === 11000 && saveError.keyPattern?.invoiceNo) {
          saveAttempt += 1;
          bill.invoiceNo = `INV${Date.now()}${Math.floor(100 + Math.random() * 900)}`;
          continue;
        }
        throw saveError;
      }
    }

    if (!savedBill) {
      throw new Error('Unable to save approved bill after retrying invoice number generation');
    }

    // Mark adjusted advances in database
    if (advanceAdjusted > 0) {
      let remainingToAdjust = advanceAdjusted;
      const advances = await AdvancePayment.find({ patientId: bill.patientId, isAdjusted: false }).sort({ createdAt: 1 });
      for (const adv of advances) {
        if (remainingToAdjust <= 0) break;
        if (adv.amount <= remainingToAdjust) {
          remainingToAdjust -= adv.amount;
          adv.isAdjusted = true;
          adv.adjustedInInvoice = bill._id;
          await adv.save();
        } else {
          const splitAmount = adv.amount - remainingToAdjust;
          adv.amount = remainingToAdjust;
          adv.isAdjusted = true;
          adv.adjustedInInvoice = bill._id;
          await adv.save();

          const remainingAdv = new AdvancePayment({
            hospitalId: req.user.hospitalId,
            patientId: adv.patientId,
            uhid: adv.uhid,
            amount: splitAmount,
            date: adv.date,
            time: adv.time,
            paymentMode: adv.paymentMode,
            remarks: 'Remaining advance balance from invoice adjustments',
            collectedBy: adv.collectedBy,
            collectedByName: adv.collectedByName,
            isAdjusted: false
          });
          await remainingAdv.save();
          remainingToAdjust = 0;
        }
      }
    }

    res.json({ message: 'Discount approved and invoice finalized', bill: savedBill });
  } catch (error) {
    console.error('Approve Discount Request Error:', error.message || error, error.stack || '');
    if (error.code === 11000 && error.keyPattern?.invoiceNo) {
      return res.status(500).json({ message: 'Invoice number conflict occurred while approving the discount. Please retry.' });
    }
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Reject discount request
const rejectDiscountRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const bill = await Billing.findOne(tenantFilter(req, { _id: id }));
    if (!bill) return res.status(404).json({ message: 'Bill request not found' });

    bill.discountRequestStatus = 'Rejected';
    bill.discountPercentage = 0;
    bill.discountAmount = 0;
    bill.gstAmount = bill.subtotal * (bill.gstPercentage / 100);
    bill.grandTotal = bill.subtotal + bill.gstAmount;
    bill.updatedBy = req.user._id;

    bill.auditTrail.push({
      action: 'Discount Rejected',
      performedBy: req.user._id,
      performedByName: req.user.username || 'Admin',
      timestamp: new Date(),
      remarks: 'Discount request rejected by administrator.'
    });

    await bill.save();
    res.json({ message: 'Discount request rejected', bill });
  } catch (error) {
    console.error('Reject Discount Request Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get patient due balance summary & detailed bill payment history
// @route   GET /api/billing/patient-dues/:uhid
// @access  Private
const getPatientDues = async (req, res) => {
  try {
    const { uhid } = req.params;
    let patientQuery = req.user?.hospitalId ? { uhid, hospitalId: req.user.hospitalId } : { uhid };
    if (req.user?.role === 'clinic') {
      const clinicPatientIds = await getClinicPatientIdsForBilling(req);
      if (!clinicPatientIds || clinicPatientIds.length === 0) {
        return res.status(200).json({
          patient: null,
          totalDueAmount: 0,
          dueBillCount: 0,
          bills: [],
          message: 'No patient or dues found in clinic records'
        });
      }
      patientQuery._id = { $in: clinicPatientIds };
    }

    const patient = await Patient.findOne(patientQuery);
    if (!patient) {
      return res.status(200).json({
        patient: null,
        totalDueAmount: 0,
        dueBillCount: 0,
        bills: [],
        message: 'No patient found in clinic records'
      });
    }

    const bills = await Billing.find(tenantFilter(req, {
      patientId: patient._id,
      status: 'Final',
      dueAmount: { $gt: 0 }
    })).sort({ createdAt: -1 });

    const totalDueAmount = bills.reduce((sum, b) => sum + (b.dueAmount || 0), 0);

    res.json({
      patient: {
        _id: patient._id,
        uhid: patient.uhid,
        patientName: patient.patientName,
        mobile: patient.mobile,
        gender: patient.gender,
        age: patient.age
      },
      totalDueAmount,
      dueBillCount: bills.length,
      bills: bills.map(b => ({
        _id: b._id,
        billNo: b.billNo,
        invoiceNo: b.invoiceNo,
        billType: b.billType,
        createdAt: b.createdAt,
        grandTotal: b.grandTotal,
        amountPaid: b.amountPaid,
        dueAmount: b.dueAmount,
        paymentStatus: b.paymentStatus,
        paymentMode: b.paymentMode,
        payments: b.payments || []
      }))
    });
  } catch (error) {
    console.error('Get Patient Dues Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get all patients / bills with pending due amounts
// @route   GET /api/billing/dues
// @access  Private
const getDuesList = async (req, res) => {
  try {
    const { search, status } = req.query;
    let query = {
      status: 'Final',
      dueAmount: { $gt: 0 }
    };

    if (status) {
      query.paymentStatus = status;
    }

    if (search) {
      const term = search.trim();
      query.$or = [
        { patientName: { $regex: term, $options: 'i' } },
        { uhid: { $regex: term, $options: 'i' } },
        { patientMobile: { $regex: term, $options: 'i' } },
        { invoiceNo: { $regex: term, $options: 'i' } },
        { billNo: { $regex: term, $options: 'i' } }
      ];
    }

    const bills = await Billing.find(tenantFilter(req, query))
      .populate('patientId', 'patientName uhid mobile gender age')
      .sort({ updatedAt: -1 });

    const totalOutstanding = bills.reduce((sum, b) => sum + (b.dueAmount || 0), 0);
    const uniquePatientIds = new Set(bills.map(b => b.patientId?._id?.toString()).filter(Boolean));

    res.json({
      bills,
      totalOutstanding,
      patientCount: uniquePatientIds.size,
      totalCount: bills.length
    });
  } catch (error) {
    console.error('Get Dues List Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Record due recovery payment for a bill
// @route   POST /api/billing/dues/pay
// @access  Private
const recordDuePayment = async (req, res) => {
  try {
    const { billId, amountPaid, paymentMode, transactionRef, remarks } = req.body;

    if (!billId || !amountPaid || parseFloat(amountPaid) <= 0) {
      return res.status(400).json({ message: 'Bill ID and valid payment amount are required' });
    }

    const bill = await Billing.findOne(tenantFilter(req, { _id: billId }));
    if (!bill) {
      return res.status(404).json({ message: 'Bill record not found' });
    }

    if (bill.dueAmount <= 0) {
      return res.status(400).json({ message: 'This bill has no pending due amount' });
    }

    const payAmt = parseFloat(amountPaid);
    if (payAmt > bill.dueAmount) {
      return res.status(400).json({ message: `Entered amount (₹${payAmt}) exceeds remaining due amount (₹${bill.dueAmount})` });
    }

    const dueBeforePayment = bill.dueAmount;
    const dueAfterPayment = Number((dueBeforePayment - payAmt).toFixed(2));
    const newAmountPaid = Number(((bill.amountPaid || 0) + payAmt).toFixed(2));
    const newPaymentStatus = dueAfterPayment === 0 ? 'Paid' : 'Partially Paid';

    // Add to payments array
    bill.payments = bill.payments || [];
    bill.payments.push({
      amount: payAmt,
      paymentMode: paymentMode || 'Cash',
      transactionRef: transactionRef || '',
      paidAt: new Date(),
      receivedBy: req.user._id,
      receivedByName: req.user.username || 'Billing Staff',
      dueBeforePayment,
      dueAfterPayment,
      remarks: remarks || ''
    });

    bill.amountPaid = newAmountPaid;
    bill.dueAmount = dueAfterPayment;
    bill.paymentStatus = newPaymentStatus;

    // Add audit entry
    bill.auditTrail = bill.auditTrail || [];
    bill.auditTrail.push({
      action: 'Due Payment Received',
      performedBy: req.user._id,
      performedByName: req.user.username || 'Staff',
      timestamp: new Date(),
      remarks: `Recovered due payment of ₹${payAmt} via ${paymentMode || 'Cash'}. Remaining Due: ₹${dueAfterPayment}`
    });

    await bill.save();

    // Sync corresponding LabBill if this bill originated from Lab
    if (bill.billType === 'Lab' || bill.items?.some(i => i.sourceModel === 'LabBill')) {
      try {
        await LabBill.updateMany(
          { $or: [{ billNo: bill.invoiceNo }, { billNo: bill.billNo }, { _id: { $in: bill.items.filter(i => i.sourceModel === 'LabBill').map(i => i.sourceId) } }] },
          { $set: { dueAmount: dueAfterPayment, paidAmount: newAmountPaid, paymentStatus: newPaymentStatus === 'Paid' ? 'Paid' : 'Partial' } }
        );
      } catch (labSyncErr) {
        console.warn('Failed to sync due payment to LabBill:', labSyncErr.message);
      }
    }

    res.json({
      message: 'Due payment recorded successfully!',
      bill
    });
  } catch (error) {
    console.error('Record Due Payment Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Add a due line item to an existing finalized bill
// @route   POST /api/billing/dues/add-item
// @access  Private
const addDueItem = async (req, res) => {
  try {
    const { billId, category, name, price, discountAmount, gstPercentage, quantity, remarks } = req.body;

    if (!billId) {
      return res.status(400).json({ message: 'Bill ID is required' });
    }

    const bill = await Billing.findOne(tenantFilter(req, { _id: billId }));
    if (!bill) {
      return res.status(404).json({ message: 'Bill record not found' });
    }

    const priceVal = parseFloat(price) || 0;
    const discountVal = parseFloat(discountAmount) || 0;
    const qtyVal = parseInt(quantity) || 1;
    const gstVal = parseFloat(gstPercentage) || 0;

    const basePriceAfterDiscount = Math.max(0, priceVal - discountVal);
    const itemSubtotal = Number((basePriceAfterDiscount * qtyVal).toFixed(2));
    const itemGst = Number((itemSubtotal * (gstVal / 100)).toFixed(2));
    const itemTotal = Number((itemSubtotal + itemGst).toFixed(2));

    const newItem = {
      category: category || 'Other',
      description: name || 'Due Item',
      name: name || 'Due Item',
      price: priceVal,
      quantity: qtyVal,
      discountAmount: discountVal,
      gstPercentage: gstVal,
      gstAmount: itemGst,
      total: itemTotal,
      remarks: remarks || ''
    };

    bill.items = bill.items || [];
    bill.items.push(newItem);

    // Recalculate bill totals
    bill.subtotal = Number(((bill.subtotal || 0) + itemSubtotal).toFixed(2));
    bill.gstAmount = Number(((bill.gstAmount || 0) + itemGst).toFixed(2));
    bill.grandTotal = Number(((bill.grandTotal || 0) + itemTotal).toFixed(2));
    bill.dueAmount = Number(((bill.dueAmount || 0) + itemTotal).toFixed(2));

    if (bill.dueAmount > 0) {
      bill.paymentStatus = (bill.amountPaid || 0) > 0 ? 'Partially Paid' : 'Unpaid';
    }

    bill.auditTrail = bill.auditTrail || [];
    bill.auditTrail.push({
      action: 'Due Line Item Added',
      performedBy: req.user._id,
      performedByName: req.user.username || req.user.doctorName || 'Staff',
      timestamp: new Date(),
      remarks: `Added due item "${name || category}" (₹${itemTotal}). New Net Due: ₹${bill.dueAmount}`
    });

    await bill.save();

    res.json({
      message: 'Due item added to bill successfully',
      bill
    });
  } catch (error) {
    console.error('Add Due Item Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Remove a line item or waive due amount from a bill
// @route   POST /api/billing/dues/remove-item
// @access  Private
const removeDueItem = async (req, res) => {
  try {
    const { billId, itemIndex, removeAmount, remarks } = req.body;

    if (!billId) {
      return res.status(400).json({ message: 'Bill ID is required' });
    }

    const bill = await Billing.findOne(tenantFilter(req, { _id: billId }));
    if (!bill) {
      return res.status(404).json({ message: 'Bill record not found' });
    }

    let removedVal = 0;

    if (itemIndex !== undefined && itemIndex !== null && itemIndex !== '' && parseInt(itemIndex) >= 0 && bill.items && bill.items[parseInt(itemIndex)]) {
      const idx = parseInt(itemIndex);
      const targetItem = bill.items[idx];
      removedVal = targetItem.total || 0;
      const baseSub = Math.max(0, (targetItem.price || 0) - (targetItem.discountAmount || 0)) * (targetItem.quantity || 1);
      const gstVal = baseSub * ((targetItem.gstPercentage || 0) / 100);

      bill.items.splice(idx, 1);
      bill.subtotal = Math.max(0, Number(((bill.subtotal || 0) - baseSub).toFixed(2)));
      bill.gstAmount = Math.max(0, Number(((bill.gstAmount || 0) - gstVal).toFixed(2)));
      bill.grandTotal = Math.max(0, Number(((bill.grandTotal || 0) - removedVal).toFixed(2)));
      bill.dueAmount = Math.max(0, Number(((bill.dueAmount || 0) - removedVal).toFixed(2)));
    } else if (removeAmount && parseFloat(removeAmount) > 0) {
      removedVal = parseFloat(removeAmount);
      bill.grandTotal = Math.max(0, Number(((bill.grandTotal || 0) - removedVal).toFixed(2)));
      bill.dueAmount = Math.max(0, Number(((bill.dueAmount || 0) - removedVal).toFixed(2)));
    } else {
      return res.status(400).json({ message: 'Please specify an item index to remove or valid waiver amount' });
    }

    if (bill.dueAmount <= 0) {
      bill.paymentStatus = 'Paid';
    } else if (bill.amountPaid > 0) {
      bill.paymentStatus = 'Partially Paid';
    } else {
      bill.paymentStatus = 'Unpaid';
    }

    bill.auditTrail = bill.auditTrail || [];
    bill.auditTrail.push({
      action: 'Due Amount Removed / Waived',
      performedBy: req.user._id,
      performedByName: req.user.username || req.user.doctorName || 'Staff',
      timestamp: new Date(),
      remarks: `Removed ₹${removedVal} from due balance (${remarks || 'No remarks'}). Remaining Due: ₹${bill.dueAmount}`
    });

    await bill.save();

    res.json({
      message: 'Due amount updated successfully',
      bill
    });
  } catch (error) {
    console.error('Remove Due Item Error:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Validate TPA Cashless Split before posting to ledger
// @route   POST /api/billing/validate-cashless-split
// @access  Private
const validateCashlessSplit = async (req, res) => {
  try {
    const {
      patientId,
      uhid,
      claimNumber,
      preAuthorizationId,
      netPayable = 0,
      tpaAuthorizedAmount = 0,
      nonPayable = 0,
      copay = 0,
      deductible = 0,
      patientPayable = 0,
      tpaReceivable = 0
    } = req.body;

    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      return res.status(400).json({ valid: false, message: 'Hospital context is required.' });
    }

    if (!patientId && !uhid) {
      return res.status(400).json({ valid: false, message: 'Patient reference is required.' });
    }

    let resolvedPatientId = patientId;
    if (!resolvedPatientId && uhid) {
      const p = await Patient.findOne({ hospitalId, uhid });
      if (p) resolvedPatientId = p._id;
    }

    // Look up PreAuthorization or TpaClaim
    let preauth = null;
    const mongoose = require('mongoose');
    const TpaClaim = require('../models/TpaClaim');

    if (preAuthorizationId && mongoose.Types.ObjectId.isValid(preAuthorizationId)) {
      preauth = await PreAuthorization.findOne({ _id: preAuthorizationId, hospitalId })
        .populate('insuranceCompanyId', 'name code')
        .populate('tpaId', 'name code')
        .populate('patientInsuranceId', 'policyNumber');

      if (!preauth) {
        const claimDoc = await TpaClaim.findOne({ _id: preAuthorizationId, hospitalId })
          .populate('insuranceCompanyId', 'name code')
          .populate('tpaId', 'name code')
          .populate('patientInsuranceId', 'policyNumber');
        if (claimDoc) {
          preauth = {
            _id: claimDoc._id,
            patientId: claimDoc.patientId,
            claimNumber: claimDoc.claimNumber,
            preauthStatus: claimDoc.status,
            finalAuthorizedAmount: claimDoc.finalAuthorizedAmount,
            totalApprovedAmount: claimDoc.claimedAmount || claimDoc.finalAuthorizedAmount || 0,
            initialApprovedAmount: claimDoc.claimedAmount || claimDoc.finalAuthorizedAmount || 0,
            nonPayableAmount: claimDoc.nonPayableAmount,
            copayAmount: claimDoc.copayAmount,
            deductibleAmount: claimDoc.deductibleAmount,
            insuranceCompanyId: claimDoc.insuranceCompanyId,
            tpaId: claimDoc.tpaId,
            patientInsuranceId: claimDoc.patientInsuranceId
          };
        }
      }
    }

    if (!preauth && claimNumber && claimNumber.trim()) {
      preauth = await PreAuthorization.findOne({ hospitalId, claimNumber: claimNumber.trim() })
        .populate('insuranceCompanyId', 'name code')
        .populate('tpaId', 'name code')
        .populate('patientInsuranceId', 'policyNumber');

      if (!preauth) {
        const claimDoc = await TpaClaim.findOne({ hospitalId, claimNumber: claimNumber.trim() })
          .populate('insuranceCompanyId', 'name code')
          .populate('tpaId', 'name code')
          .populate('patientInsuranceId', 'policyNumber');
        if (claimDoc) {
          preauth = {
            _id: claimDoc._id,
            patientId: claimDoc.patientId,
            claimNumber: claimDoc.claimNumber,
            preauthStatus: claimDoc.status,
            finalAuthorizedAmount: claimDoc.finalAuthorizedAmount,
            totalApprovedAmount: claimDoc.claimedAmount || claimDoc.finalAuthorizedAmount || 0,
            initialApprovedAmount: claimDoc.claimedAmount || claimDoc.finalAuthorizedAmount || 0,
            nonPayableAmount: claimDoc.nonPayableAmount,
            copayAmount: claimDoc.copayAmount,
            deductibleAmount: claimDoc.deductibleAmount,
            insuranceCompanyId: claimDoc.insuranceCompanyId,
            tpaId: claimDoc.tpaId,
            patientInsuranceId: claimDoc.patientInsuranceId
          };
        }
      }
    }

    if (!preauth && resolvedPatientId) {
      preauth = await PreAuthorization.findOne({ hospitalId, patientId: resolvedPatientId })
        .sort({ updatedAt: -1 })
        .populate('insuranceCompanyId', 'name code')
        .populate('tpaId', 'name code')
        .populate('patientInsuranceId', 'policyNumber');
    }

    if (!preauth) {
      return res.status(404).json({
        valid: false,
        message: 'No active Cashless Pre-Authorization record found for this patient.'
      });
    }

    // Status gate
    let effectivePreauth = preauth;
    const status = preauth.preauthStatus;
    if (status === 'Settled') {
      // Check if a separate valid final claim record meets existing business rules for this patient
      const separateClaim = await TpaClaim.findOne({
        hospitalId,
        patientId: preauth.patientId,
        status: { $in: ['Approved', 'Final Authorized'] },
        finalAuthorizedAmount: { $gt: 0 }
      })
        .populate('insuranceCompanyId', 'name code')
        .populate('tpaId', 'name code')
        .populate('patientInsuranceId', 'policyNumber');

      const separatePreAuth = await PreAuthorization.findOne({
        hospitalId,
        patientId: preauth.patientId,
        _id: { $ne: preauth._id },
        preauthStatus: { $in: ['Approved', 'Final Authorized'] }
      })
        .populate('insuranceCompanyId', 'name code')
        .populate('tpaId', 'name code')
        .populate('patientInsuranceId', 'policyNumber');

      if (!separateClaim && !separatePreAuth) {
        return res.status(400).json({
          valid: false,
          message: 'Claim status is "Settled". This claim is already closed and settled. Cashless split cannot be applied to new billing.'
        });
      }

      if (separateClaim) {
        effectivePreauth = {
          _id: separateClaim._id,
          patientId: separateClaim.patientId,
          claimNumber: separateClaim.claimNumber,
          preauthStatus: separateClaim.status,
          finalAuthorizedAmount: separateClaim.finalAuthorizedAmount,
          totalApprovedAmount: separateClaim.claimedAmount || separateClaim.finalAuthorizedAmount || 0,
          initialApprovedAmount: separateClaim.claimedAmount || separateClaim.finalAuthorizedAmount || 0,
          nonPayableAmount: separateClaim.nonPayableAmount,
          copayAmount: separateClaim.copayAmount,
          deductibleAmount: separateClaim.deductibleAmount,
          insuranceCompanyId: separateClaim.insuranceCompanyId,
          tpaId: separateClaim.tpaId,
          patientInsuranceId: separateClaim.patientInsuranceId
        };
      } else if (separatePreAuth) {
        effectivePreauth = separatePreAuth;
      }
    }

    const effectiveStatus = effectivePreauth.preauthStatus || effectivePreauth.status;
    if (!['Approved', 'Final Authorized'].includes(effectiveStatus)) {
      return res.status(400).json({
        valid: false,
        message: `Cannot apply cashless split: Claim status is "${effectiveStatus}". Cashless settlement requires an "Approved" or "Final Authorized" claim letter.`
      });
    }

    // Determine authorization ceiling
    const numFinalAuth = Number(effectivePreauth.finalAuthorizedAmount) || 0;
    const numTotalApp = Number(effectivePreauth.totalApprovedAmount) || 0;
    const numInitApp = Number(effectivePreauth.initialApprovedAmount) || 0;
    const authCeiling = numFinalAuth > 0 ? numFinalAuth : (numTotalApp > 0 ? numTotalApp : numInitApp);

    const rawAdvanceApplied = Number(req.body.advanceApplied || req.body.advanceAdjusted || 0);
    const rawPatientPayable = Number(patientPayable || 0);
    const rawTpaReceivable = Number(tpaReceivable || 0);

    // Rule 7: Prevent negative balances
    if (rawPatientPayable < 0 || rawTpaReceivable < 0 || rawAdvanceApplied < 0) {
      return res.status(400).json({
        valid: false,
        message: 'Negative financial balances or allocations are prohibited.'
      });
    }

    const numTotalHospitalBill = Math.max(0, Number(req.body.totalHospitalBill || req.body.grandTotal || netPayable) || 0);
    const numAdvanceApplied = Math.max(0, rawAdvanceApplied);
    const numNetPayable = Math.max(0, Number(netPayable) || 0);
    const numNonPayable = Math.max(0, Number(nonPayable) || 0);
    const numCopay = Math.max(0, Number(copay) || 0);
    const numDeductible = Math.max(0, Number(deductible) || 0);
    const numTpaReceivable = Math.max(0, rawTpaReceivable);
    const numPatientPayable = Math.max(0, rawPatientPayable);

    // Rule 1: Retrieve actual advance payments from existing billing/ledger records
    const AdvancePayment = require('../models/AdvancePayment');
    const activeAdvances = await AdvancePayment.find({
      hospitalId,
      patientId: effectivePreauth.patientId,
      isAdjusted: false
    });
    const totalAdvanceAvailable = activeAdvances.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

    // Advance applied cannot exceed available advance payments in ledger
    if (numAdvanceApplied > totalAdvanceAvailable + 0.05) {
      return res.status(400).json({
        valid: false,
        message: `Advance applied (₹${numAdvanceApplied}) exceeds available unadjusted advance payments in ledger (₹${totalAdvanceAvailable}).`
      });
    }

    // Advance applied cannot exceed total hospital bill
    if (numTotalHospitalBill > 0 && numAdvanceApplied > numTotalHospitalBill + 0.05) {
      return res.status(400).json({
        valid: false,
        message: `Advance applied (₹${numAdvanceApplied}) cannot exceed Total Hospital Bill (₹${numTotalHospitalBill}).`
      });
    }

    // Effective bill after advance
    const effectiveNetBill = numTotalHospitalBill > 0
      ? Math.max(0, Number((numTotalHospitalBill - numAdvanceApplied).toFixed(2)))
      : numNetPayable;

    // TPA receivable cannot exceed net hospital bill after advance
    if (numTpaReceivable > effectiveNetBill + 0.05) {
      return res.status(400).json({
        valid: false,
        message: `TPA Receivable (₹${numTpaReceivable}) cannot exceed the eligible hospital bill after advance adjustment (₹${effectiveNetBill}).`
      });
    }

    // Rule 9: Preserve non-payable, co-pay, and deductible rules - TPA cannot cover patient deductions
    const basePatientPortion = numNonPayable + numCopay + numDeductible;
    const maxTpaCoverable = Math.max(0, Number((effectiveNetBill - basePatientPortion).toFixed(2)));
    if (numTpaReceivable > maxTpaCoverable + 0.05) {
      return res.status(400).json({
        valid: false,
        message: `TPA Receivable (₹${numTpaReceivable}) exceeds the eligible coverage limit after mandatory patient deductions (₹${maxTpaCoverable}).`
      });
    }

    // TPA receivable cannot exceed authorized ceiling
    if (authCeiling > 0 && numTpaReceivable > authCeiling + 0.05) {
      return res.status(400).json({
        valid: false,
        message: `TPA Receivable (₹${numTpaReceivable}) exceeds the TPA authorized ceiling (₹${authCeiling}).`
      });
    }

    // Rule 6: Never let advance applied plus patient payments plus TPA allocation exceed the net/total bill
    if (numTotalHospitalBill > 0 && (numAdvanceApplied + numPatientPayable + numTpaReceivable) > numTotalHospitalBill + 0.05) {
      return res.status(400).json({
        valid: false,
        message: `Financial overrun: Advance Applied (₹${numAdvanceApplied}) + Patient Payable (₹${numPatientPayable}) + TPA Receivable (₹${numTpaReceivable}) exceeds Total Hospital Bill (₹${numTotalHospitalBill}).`
      });
    }

    // Balance consistency check: patientPayable + tpaReceivable must equal effectiveNetBill
    if (Math.abs((numPatientPayable + numTpaReceivable) - effectiveNetBill) > 0.05 &&
      (numTotalHospitalBill > 0 && Math.abs((numAdvanceApplied + numPatientPayable + numTpaReceivable) - numTotalHospitalBill) > 0.05)) {
      return res.status(400).json({
        valid: false,
        message: `Split mismatch: Patient Payable (₹${numPatientPayable}) + TPA Receivable (₹${numTpaReceivable}) must equal Net Bill (₹${effectiveNetBill}).`
      });
    }

    // Duplicate protection
    const existingPaidBill = await Billing.findOne({
      hospitalId,
      patientId: effectivePreauth.patientId,
      status: 'Final',
      paymentMode: 'Insurance',
      transactionRef: effectivePreauth.claimNumber,
      paymentStatus: 'Paid'
    });

    if (existingPaidBill) {
      return res.status(400).json({
        valid: false,
        message: `A finalized and fully paid invoice (${existingPaidBill.invoiceNo || existingPaidBill.billNo}) already exists for claim ${effectivePreauth.claimNumber}. Cannot apply duplicate cashless settlement.`
      });
    }

    return res.status(200).json({
      valid: true,
      message: 'Cashless split validated successfully.',
      data: {
        claimNumber: effectivePreauth.claimNumber,
        preauthStatus: effectivePreauth.preauthStatus,
        insuranceName: effectivePreauth.insuranceCompanyId?.name || '',
        tpaName: effectivePreauth.tpaId?.name || '',
        policyNumber: effectivePreauth.patientInsuranceId?.policyNumber || '',
        totalHospitalBill: numTotalHospitalBill,
        advancePaymentsReceived: totalAdvanceAvailable,
        advanceApplied: numAdvanceApplied,
        claimAmount: Number(effectivePreauth.claimedAmount || effectivePreauth.initialRequestedAmount || authCeiling) || 0,
        authCeiling,
        nonPayable: numNonPayable,
        copay: numCopay,
        deductible: numDeductible,
        netPayable: effectiveNetBill,
        patientPayable: numPatientPayable,
        tpaReceivable: numTpaReceivable
      }
    });
  } catch (error) {
    console.error('Validate Cashless Split Error:', error);
    res.status(500).json({ valid: false, message: error.message || 'Server error validating cashless split.' });
  }
};

module.exports = {
  generateBillItems, createBill, updateBill,
  getPatientBills, getBillById, getAllBills,
  searchPatient, getEligiblePatients,
  createAdvance, getPatientAdvances, cancelBill, getDashboardStats,
  getDiscountRequests, approveDiscountRequest, rejectDiscountRequest,
  getPatientDues, getDuesList, recordDuePayment, addDueItem, removeDueItem,
  validateCashlessSplit
};
