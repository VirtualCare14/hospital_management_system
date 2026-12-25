const Visit = require('../models/Visit');
const Consultation = require('../models/Consultation');
const IpdReferral = require('../models/IpdReferral');
const IpdAdmission = require('../models/IpdAdmission');
const VisitingDoctorSchedule = require('../models/VisitingDoctorSchedule');

const escapeRegex = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getDoctorVisitFilter = async req => {
  if (req.user?.role !== 'doctor') return {};
  const hospital = req.user.hospitalId ? { hospitalId: req.user.hospitalId } : {};
  const names = [...new Set([req.user.doctorName, req.user.username].map(name => String(name || '').trim()).filter(Boolean))];
  let visitingScheduleIds = [];
  if (names.length) {
    visitingScheduleIds = await VisitingDoctorSchedule.find({
      ...hospital,
      doctorName: { $in: names.map(name => new RegExp(`^${escapeRegex(name)}$`, 'i')) }
    }).distinct('_id');
  }
  return {
    $or: [
      { doctorId: req.user._id, isVisitingDoctor: { $ne: true } },
      { isVisitingDoctor: true, visitingScheduleId: { $in: visitingScheduleIds } }
    ]
  };
};

const getDoctorConsultationFilter = async req => {
  if (req.user?.role !== 'doctor') return {};
  const visitFilter = await getDoctorVisitFilter(req);
  return { $or: [
    { doctorId: req.user._id },
    { conductedBy: req.user._id },
    ...visitFilter.$or.filter(filter => filter.isVisitingDoctor)
  ] };
};

const doctorOwnsPatient = async (req, patientId) => {
  if (req.user?.role !== 'doctor') return true;
  const hospitalId = req.user.hospitalId;
  const tenant = hospitalId ? { hospitalId } : {};
  const [visitFilter, consultationFilter] = await Promise.all([getDoctorVisitFilter(req), getDoctorConsultationFilter(req)]);
  const [visit, consultation, referral, admission] = await Promise.all([
    Visit.exists({ ...tenant, patientId, ...visitFilter }),
    Consultation.exists({ ...tenant, patientId, ...consultationFilter }),
    IpdReferral.exists({ ...tenant, patientId, referredByDoctor: req.user._id }),
    IpdAdmission.exists({ ...tenant, patientId, $or: [{ doctorInCharge: req.user._id }, { referredDoctor: req.user._id }] })
  ]);
  return Boolean(visit || consultation || referral || admission);
};

const doctorOwnsAdmission = async (req, admissionId) => {
  if (req.user?.role !== 'doctor') return true;
  const tenant = req.user.hospitalId ? { hospitalId: req.user.hospitalId } : {};
  const doctorId = req.user._id;
  const admission = await IpdAdmission.findOne({ ...tenant, _id: admissionId }).select('patientId doctorInCharge referredDoctor');
  if (!admission) return false;
  if ([admission.doctorInCharge, admission.referredDoctor].some(id => id && String(id) === String(doctorId))) return true;
  const consultationFilter = await getDoctorConsultationFilter(req);
  const [referral, consultation] = await Promise.all([
    IpdReferral.exists({ ...tenant, admissionId, referredByDoctor: doctorId }),
    Consultation.exists({ ...tenant, patientId: admission.patientId, ...consultationFilter })
  ]);
  return Boolean(referral || consultation);
};

module.exports = { doctorOwnsPatient, doctorOwnsAdmission, getDoctorVisitFilter, getDoctorConsultationFilter };
