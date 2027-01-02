const User = require('../models/User');
const Hospital = require('../models/Hospital');
const Department = require('../models/Department');
const HospitalSettings = require('../models/HospitalSettings');
const ClinicSetting = require('../models/ClinicSetting');
const Patient = require('../models/Patient');
const Visit = require('../models/Visit');
const Billing = require('../models/Billing');
const IpdAdmission = require('../models/IpdAdmission');
const SameDayTreatment = require('../models/SameDayTreatment');
const Consultation = require('../models/Consultation');
const Prescription = require('../models/Prescription');
const LabRequest = require('../models/LabRequest');
const LabTest = require('../models/LabTest');
const PatientHistory = require('../models/PatientHistory');
const PharmacyBill = require('../models/PharmacyBill');
const IpdMedicine = require('../models/IpdMedicine');
const IpdActivityTimeline = require('../models/IpdActivityTimeline');
const IpdDischarge = require('../models/IpdDischarge');
const PharmacyDispense = require('../models/PharmacyDispense');
const SdtItem = require('../models/SdtItem');
const LabBill = require('../models/LabBill');
const IpdConsumable = require('../models/IpdConsumable');
const IpdLabTest = require('../models/IpdLabTest');
const IpdReferral = require('../models/IpdReferral');
const IpdOtRecord = require('../models/IpdOtRecord');
const OtBooking = require('../models/OtBooking');
const OtDocument = require('../models/OtDocument');
const Bed = require('../models/Bed');
const { v2: cloudinary } = require('cloudinary');

const hospitalFilter = (req, extra = {}) => (
  req.user.hospitalId ? { ...extra, hospitalId: req.user.hospitalId } : extra
);

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'df3dcum5n',
  api_key: process.env.CLOUDINARY_API_KEY || '772968243941522',
  api_secret: process.env.CLOUDINARY_API_SECRET || 'hnOybQ01s3e3AfYAmm3fBjF2TPk'
});

// @desc    Get hospital settings
// @route   GET /api/admin/hospital-settings
// @access  Private/Admin
const getHospitalSettings = async (req, res) => {
  try {
    let settings = null;
    if (req.user && req.user.hospitalId) {
      settings = await HospitalSettings.findOne({ hospitalId: req.user.hospitalId });
    }
    if (!settings) {
      settings = await HospitalSettings.findOne({});
    }
    
    if (!settings) {
      return res.status(200).json({
        exists: false,
        data: null
      });
    }
    
    res.status(200).json({
      exists: true,
      data: settings
    });
  } catch (error) {
    console.error('Get Hospital Settings Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Create or update hospital settings
// @route   POST /api/admin/hospital-settings
// @access  Private/Admin
const createOrUpdateHospitalSettings = async (req, res) => {
  try {
    const { hospitalName, mobileNumbers, address, hospitalHeading, logoUrl, logoPublicId } = req.body;
    
    // Validate required fields
    if (!hospitalName || !mobileNumbers || !Array.isArray(mobileNumbers) || mobileNumbers.length === 0 || !address) {
      return res.status(400).json({ 
        message: 'Hospital name, at least one mobile number, and address are required' 
      });
    }
    
    // Check if settings already exist for this hospital
    let settings = await HospitalSettings.findOne({ hospitalId: req.user.hospitalId });
    
    // Handle logo upload if new logo is provided
    let newLogoData = null;
    if (logoUrl && logoPublicId) {
      newLogoData = { url: logoUrl, publicId: logoPublicId };
    }
    
    if (settings) {
      // Update existing settings
      const updateData = {
        hospitalName,
        mobileNumbers,
        address,
        hospitalHeading: hospitalHeading || '',
        logoUrl: newLogoData ? newLogoData.url : settings.logoUrl,
        logoPublicId: newLogoData ? newLogoData.publicId : settings.logoPublicId
      };
      
      settings = await HospitalSettings.findByIdAndUpdate(
        settings._id,
        updateData,
        { returnDocument: 'after', runValidators: true }
      );
      
      res.status(200).json({
        message: 'Hospital settings updated successfully',
        exists: true,
        data: settings
      });
    } else {
      // Create new settings
      const newSettings = new HospitalSettings({
        hospitalId: req.user.hospitalId,
        hospitalName,
        mobileNumbers,
        address,
        hospitalHeading: hospitalHeading || '',
        logoUrl: newLogoData ? newLogoData.url : '',
        logoPublicId: newLogoData ? newLogoData.publicId : ''
      });
      
      await newSettings.save();
      
      res.status(201).json({
        message: 'Hospital settings created successfully',
        exists: true,
        data: newSettings
      });
    }
  } catch (error) {
    console.error('Create/Update Hospital Settings Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Upload logo to Cloudinary
// @route   POST /api/admin/hospital-settings/upload-logo
// @access  Private/Admin
const uploadLogo = async (req, res) => {
  try {
    const { imageData, folder = 'hms/hospital-settings' } = req.body;
    
    if (!imageData) {
      return res.status(400).json({ message: 'Image data is required' });
    }
    
    // Upload to Cloudinary
    const uploaded = await cloudinary.uploader.upload(imageData, {
      folder,
      resource_type: 'image',
      transformation: {
        width: 200,
        height: 200,
        crop: 'limit'
      }
    });
    
    res.status(200).json({
      url: uploaded.secure_url,
      publicId: uploaded.public_id
    });
  } catch (error) {
    console.error('Logo Upload Error:', error);
    res.status(500).json({ message: error.message || 'Logo upload failed' });
  }
};

// @desc    Delete logo from Cloudinary
// @route   DELETE /api/admin/hospital-settings/delete-logo
// @access  Private/Admin
const deleteLogo = async (req, res) => {
  try {
    const { publicId } = req.body;
    
    if (!publicId) {
      return res.status(400).json({ message: 'Public ID is required' });
    }
    
    // Delete from Cloudinary
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    
    res.status(200).json({ message: 'Logo deleted successfully' });
  } catch (error) {
    console.error('Logo Delete Error:', error);
    res.status(500).json({ message: error.message || 'Logo deletion failed' });
  }
};

// @desc    Create a new user (Receptionist, Doctor, etc.)
// @route   POST /api/admin/create-user
// @access  Private/Admin
const createUser = async (req, res) => {
  try {
    const { username, password, role, moduleAccess, doctorName, department, specialization, mobile, opdFees } = req.body;
    const normalizedRole = role?.toLowerCase?.().trim();

    if (!username || !password || !normalizedRole) {
      return res.status(400).json({ message: 'Username, password, and role are required' });
    }

    // Check if user already exists
    const userExists = await User.findOne(hospitalFilter(req, { username: username.toLowerCase() }));
    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Enforce maxUsers limit
    const hospital = await Hospital.findById(req.user.hospitalId);
    const maxUsers = hospital?.maxUsers || 10;
    const currentUserCount = await User.countDocuments({ hospitalId: req.user.hospitalId });
    if (currentUserCount >= maxUsers) {
      return res.status(400).json({ message: `User creation limit of ${maxUsers} reached. Please contact super admin.` });
    }

    // Set default module access based on role if not provided
    let finalModuleAccess = moduleAccess || [];
    if (finalModuleAccess.length === 0) {
      if (normalizedRole === 'admin') {
        finalModuleAccess = [1, 2, 3, 4, 5, 6, 7, 8];
      } else if (normalizedRole === 'reception') {
        finalModuleAccess = [1];
      } else if (normalizedRole === 'doctor') {
        finalModuleAccess = [2, 3];
      } else if (normalizedRole === 'lab') {
        finalModuleAccess = [4];
      } else if (normalizedRole === 'pharmacy') {
        finalModuleAccess = [7];
      } else if (normalizedRole === 'billing') {
        finalModuleAccess = [8];
      } else {
        finalModuleAccess = []; // other roles
      }
    }

    const newUser = new User({
      username: username.toLowerCase(),
      hospitalId: req.user.hospitalId,
      password, // Will be hashed in User model pre-save hook
      role: normalizedRole,
      moduleAccess: finalModuleAccess,
      doctorName: normalizedRole === 'doctor' ? doctorName : undefined,
      department: department || undefined,
      specialization: normalizedRole === 'doctor' ? (specialization || '') : undefined,
      opdFees: normalizedRole === 'doctor' ? (opdFees || 0) : 0,
      mobile: mobile || undefined,
      isActive: true
    });

    await newUser.save();

    res.status(201).json({
      message: 'User created successfully',
      user: {
        id: newUser._id,
        username: newUser.username,
        role: newUser.role,
        moduleAccess: newUser.moduleAccess,
        doctorName: newUser.doctorName,
        department: newUser.department,
        specialization: newUser.specialization
      }
    });
  } catch (error) {
    console.error('Create User Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get all users
// @route   GET /api/admin/users
// @access  Private/Admin
const getUsers = async (req, res) => {
  try {
    const users = await User.find(hospitalFilter(req)).select('-password');
    res.status(200).json(users);
  } catch (error) {
    console.error('Get Users Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update user details (Reset password, disable/enable, modules, department)
// @route   PUT /api/admin/users/:id
// @access  Private/Admin
const updateUser = async (req, res) => {
  try {
    const { password, moduleAccess, department, specialization, doctorName, mobile, isActive, role, opdFees } = req.body;
    const user = await User.findOne(hospitalFilter(req, { _id: req.params.id }));

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Do not allow self-disabling
    if (user._id.toString() === req.user._id.toString() && isActive === false) {
      return res.status(400).json({ message: 'You cannot disable your own admin account' });
    }

    // Update fields if provided
    if (password !== undefined && password !== '') {
      user.password = password; // Will trigger pre-save hashing
    }
    if (moduleAccess !== undefined) {
      user.moduleAccess = moduleAccess;
    }
    if (role !== undefined) {
      user.role = role.toLowerCase?.().trim();
    }
    if (department !== undefined) {
      user.department = department;
    }
    if (specialization !== undefined) {
      user.specialization = specialization;
    }
    if (opdFees !== undefined) {
      user.opdFees = opdFees;
    }
    if (doctorName !== undefined) {
      user.doctorName = doctorName;
    }
    if (mobile !== undefined) {
      user.mobile = mobile;
    }
    if (isActive !== undefined) {
      user.isActive = isActive;
      // If user is disabled, invalidate their active session
      if (!isActive) {
        user.currentSessionId = null;
      }
    }

    await user.save();
    res.status(200).json({ message: 'User updated successfully' });
  } catch (error) {
    console.error('Update User Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Delete user
// @route   DELETE /api/admin/users/:id
// @access  Private/Admin
const deleteUser = async (req, res) => {
  try {
    const user = await User.findOne(hospitalFilter(req, { _id: req.params.id }));
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot delete your own admin account' });
    }
    await user.deleteOne();
    res.status(200).json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Delete User Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Add a clinical department
// @route   POST /api/admin/departments
// @access  Private/Admin
const createDepartment = async (req, res) => {
  try {
    const { departmentName } = req.body;
    const trimmed = (departmentName || '').trim();
    if (!trimmed) {
      return res.status(400).json({ message: 'Department name is required' });
    }

    const safeRegex = new RegExp('^' + trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
    const deptExists = await Department.findOne(hospitalFilter(req, { departmentName: { $regex: safeRegex } }));
    if (deptExists) {
      return res.status(400).json({ message: 'Department already exists' });
    }

    const newDept = new Department({ hospitalId: req.user.hospitalId, departmentName: trimmed });
    await newDept.save();

    res.status(201).json(newDept);
  } catch (error) {
    console.error('Create Department Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get all clinical departments
// @route   GET /api/admin/departments
// @access  Private
const getDepartments = async (req, res) => {
  try {
    const departments = await Department.find(hospitalFilter(req)).sort({ departmentName: 1 });
    const seen = new Set();
    const unique = [];
    for (const d of departments) {
      const key = String(d.departmentName || '').trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      unique.push(d);
    }
    res.status(200).json(unique);
  } catch (error) {
    console.error('Get Departments Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update a department status
// @route   PUT /api/admin/departments/:id
// @access  Private/Admin
const updateDepartment = async (req, res) => {
  try {
    const { isActive, departmentName } = req.body;
    const dept = await Department.findOne(hospitalFilter(req, { _id: req.params.id }));

    if (!dept) {
      return res.status(404).json({ message: 'Department not found' });
    }

    if (dept.departmentName?.toLowerCase() === 'same day care') {
      if (isActive === false) {
        return res.status(400).json({ message: 'Same Day Care department cannot be disabled' });
      }
      if (departmentName !== undefined && departmentName.toLowerCase() !== 'same day care') {
        return res.status(400).json({ message: 'Same Day Care department cannot be renamed' });
      }
    }

    if (isActive !== undefined) dept.isActive = isActive;
    if (departmentName !== undefined) dept.departmentName = departmentName;

    await dept.save();
    res.status(200).json(dept);
  } catch (error) {
    console.error('Update Department Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Delete a department
// @route   DELETE /api/admin/departments/:id
// @access  Private/Admin
const deleteDepartment = async (req, res) => {
  try {
    const dept = await Department.findOne(hospitalFilter(req, { _id: req.params.id }));
    if (!dept) {
      return res.status(404).json({ message: 'Department not found' });
    }

    if (dept.departmentName?.toLowerCase() === 'same day care') {
      return res.status(400).json({ message: 'Same Day Care department cannot be deleted' });
    }

    await dept.deleteOne();
    res.status(200).json({ message: 'Department deleted successfully' });
  } catch (error) {
    console.error('Delete Department Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get active doctors list (filtered by department optionally)
// @route   GET /api/admin/doctors
// @access  Private
const getDoctors = async (req, res) => {
  try {
    const { department, includeInactive } = req.query;
    const query = hospitalFilter(req, {
      $or: [
        { role: { $in: ['doctor', 'nursing', 'clinic', 'Doctor'] } },
        { doctorName: { $exists: true, $ne: '' } }
      ]
    });
    if (includeInactive !== 'true' || req.user?.role !== 'admin') {
      query.isActive = { $ne: false };
    }
    if (department) {
      const escapedDept = String(department).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.department = { $regex: `^${escapedDept}$`, $options: 'i' };
    }
    const doctors = await User.find(query).select('-password -currentSessionId').sort({ doctorName: 1, username: 1 });
    res.status(200).json(doctors);
  } catch (error) {
    console.error('Get Doctors Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update doctor availability time slots
// @route   PUT /api/admin/doctors/:id/availability
// @access  Private/Admin
const updateDoctorAvailability = async (req, res) => {
  try {
    const { availableSlots, slotGap } = req.body;
    const doctor = await User.findOne(hospitalFilter(req, { _id: req.params.id, role: { $in: ['doctor', 'nursing', 'clinic'] } }));

    if (!doctor) {
      return res.status(404).json({ message: 'Doctor not found' });
    }

    if (!Array.isArray(availableSlots)) {
      return res.status(400).json({ message: 'availableSlots must be an array' });
    }

    doctor.availableSlots = availableSlots;
    if (slotGap !== undefined) {
      doctor.slotGap = Number(slotGap);
    }
    await doctor.save();

    res.status(200).json({ message: 'Doctor availability updated successfully', doctor });
  } catch (error) {
    console.error('Update Doctor Availability Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get doctor availability time slots
// @route   GET /api/admin/doctors/:id/availability
// @access  Private
const getDoctorAvailability = async (req, res) => {
  try {
    const doctor = await User.findOne(hospitalFilter(req, { _id: req.params.id, role: { $in: ['doctor', 'nursing', 'clinic'] } })).select('availableSlots slotGap doctorName username');

    if (!doctor) {
      return res.status(404).json({ message: 'Doctor not found' });
    }

    res.status(200).json(doctor);
  } catch (error) {
    console.error('Get Doctor Availability Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getHospitalTracking = async (req, res) => {
  try {
    const filter = hospitalFilter(req);
    const hospitalScope = req.user?.hospitalId ? { hospitalId: req.user.hospitalId } : {};

    // 1. Billing stats
    const bills = await Billing.find(filter);
    let totalBilled = 0;
    let totalPaid = 0;
    let totalDue = 0;
    bills.forEach(b => {
      if (b.status !== 'Cancelled') {
        totalBilled += b.grandTotal || 0;
        totalPaid += b.amountPaid || 0;
        totalDue += b.dueAmount || 0;
      }
    });

    // Account for reception OPD revenue and deduct any refunds from hospital total revenue
    const allVisits = await Visit.find(filter);
    const billedSourceIds = new Set();
    bills.forEach(b => {
      b.items?.forEach(it => {
        if (it.sourceId) billedSourceIds.add(it.sourceId.toString());
      });
      if (b.billNo) billedSourceIds.add(b.billNo);
      if (b.invoiceNo) billedSourceIds.add(b.invoiceNo);
    });

    let opdReceptionNet = 0;
    let totalOpdRefunded = 0;

    allVisits.forEach(v => {
      const isAlreadyInBill = billedSourceIds.has(v._id.toString()) || (v.billNumber && billedSourceIds.has(v.billNumber));
      if (!isAlreadyInBill) {
        if (v.paymentStatus === 'Paid') {
          opdReceptionNet += (v.netOpdFee || 0);
        } else if (v.paymentStatus === 'Refunded' || v.isRefunded) {
          const paidFee = v.netOpdFee || 0;
          const refAmt = v.refundAmount !== undefined && v.refundAmount !== null ? v.refundAmount : paidFee;
          opdReceptionNet += Math.max(0, paidFee - refAmt);
          totalOpdRefunded += refAmt;
        }
      } else {
        if (v.paymentStatus === 'Refunded' || v.isRefunded) {
          totalOpdRefunded += (v.refundAmount || v.netOpdFee || 0);
        }
      }
    });

    const AdvancePayment = require('../models/AdvancePayment');
    const unadjustedAdvAgg = await AdvancePayment.aggregate([
      { $match: { ...filter, isAdjusted: false } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);
    const unadjustedAdvTotal = unadjustedAdvAgg[0]?.total || 0;

    totalPaid = Math.max(0, totalPaid + opdReceptionNet + unadjustedAdvTotal);

    // 2. Total Patient
    const totalPatients = await Patient.countDocuments(filter);

    // 3. Treatment Going On
    const [activeIpdCount, activeIpd] = await Promise.all([
      IpdAdmission.countDocuments({ ...filter, status: 'Admitted' }),
      IpdAdmission.find({ ...filter, status: 'Admitted' })
        .populate('patientId')
        .populate('doctorInCharge', 'doctorName username')
    ]);

    const [pendingOpdCount, pendingOpd] = await Promise.all([
      Visit.countDocuments({ ...filter, visitType: 'OPD', consultationStatus: 'pending' }),
      Visit.find({ ...filter, visitType: 'OPD', consultationStatus: 'pending' })
        .populate('patientId')
        .populate('doctorId', 'doctorName username')
    ]);

    const [draftSdtCount, draftSdt] = await Promise.all([
      SameDayTreatment.countDocuments({ ...filter, status: 'Draft' }),
      SameDayTreatment.find({ ...filter, status: 'Draft' })
        .populate('patientId')
    ]);

    const treatmentGoingOnCount = activeIpdCount + pendingOpdCount + draftSdtCount;

    // 4. Treatment Done
    const [dischargedIpdCount, dischargedIpd] = await Promise.all([
      IpdAdmission.countDocuments({ ...filter, status: 'Discharged' }),
      IpdAdmission.find({ ...filter, status: 'Discharged' })
        .populate('patientId')
        .populate('doctorInCharge', 'doctorName username')
        .sort({ updatedAt: -1 })
        .limit(10)
    ]);

    const [completedOpdCount, completedOpd] = await Promise.all([
      Visit.countDocuments({ ...filter, visitType: 'OPD', consultationStatus: 'completed' }),
      Visit.find({ ...filter, visitType: 'OPD', consultationStatus: 'completed' })
        .populate('patientId')
        .populate('doctorId', 'doctorName username')
        .sort({ updatedAt: -1 })
        .limit(10)
    ]);

    const [completedSdtCount, completedSdt] = await Promise.all([
      SameDayTreatment.countDocuments({ ...filter, status: 'Completed' }),
      SameDayTreatment.find({ ...filter, status: 'Completed' })
        .populate('patientId')
        .sort({ updatedAt: -1 })
        .limit(10)
    ]);

    const treatmentDoneCount = dischargedIpdCount + completedOpdCount + completedSdtCount;

    // 5. Edited Invoice Dates (Pharmacy + General)
    const [pharmacyEdited, billingEdited] = await Promise.all([
      PharmacyBill.find({ ...hospitalScope, 'auditTrail.action': 'Invoice Date Modified' }).lean(),
      Billing.find({ ...hospitalScope, 'auditTrail.action': 'Invoice Date Modified' }).lean()
    ]);

    const editedLogs = [];

    pharmacyEdited.forEach(bill => {
      const trail = Array.isArray(bill.auditTrail) ? bill.auditTrail : [];
      trail.forEach(log => {
        if (log.action === 'Invoice Date Modified') {
          editedLogs.push({
            billId: bill._id,
            billNumber: bill.billNumber,
            billType: 'Pharmacy',
            patientName: bill.customerDetails?.name || 'Walk-in Customer',
            uhid: bill.uhid || 'N/A',
            remarks: log.remarks,
            performedByName: log.performedByName,
            timestamp: log.timestamp
          });
        }
      });
    });

    billingEdited.forEach(bill => {
      const trail = Array.isArray(bill.auditTrail) ? bill.auditTrail : [];
      trail.forEach(log => {
        if (log.action === 'Invoice Date Modified') {
          editedLogs.push({
            billId: bill._id,
            billNumber: bill.invoiceNo || bill.billNo || 'N/A',
            billType: bill.billType || 'General',
            patientName: bill.patientName || 'N/A',
            uhid: bill.uhid || 'N/A',
            remarks: log.remarks,
            performedByName: log.performedByName,
            timestamp: log.timestamp
          });
        }
      });
    });

    // Sort editedLogs by timestamp descending (newest first)
    editedLogs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    res.status(200).json({
      billing: {
        totalBilled,
        totalPaid,
        totalDue,
        billsCount: bills.length
      },
      totalPatients,
      treatmentGoingOn: {
        total: treatmentGoingOnCount,
        ipdCount: activeIpdCount,
        opdCount: pendingOpdCount,
        sdtCount: draftSdtCount,
        ipdList: activeIpd,
        opdList: pendingOpd,
        sdtList: draftSdt
      },
      treatmentDone: {
        total: treatmentDoneCount,
        ipdCount: dischargedIpdCount,
        opdCount: completedOpdCount,
        sdtCount: completedSdtCount,
        ipdList: dischargedIpd,
        opdList: completedOpd,
        sdtList: completedSdt
      },
      editedInvoices: editedLogs
    });
  } catch (error) {
    console.error('Get Hospital Tracking Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getDeleteDataPermission = async (req, res) => {
  try {
    const hospital = await Hospital.findById(req.user.hospitalId).select('allowDataDeletion');
    res.status(200).json({ enabled: Boolean(hospital?.allowDataDeletion) });
  } catch (error) {
    console.error('Get Delete Data Permission Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const deletePatientData = async (req, res) => {
  try {
    const { patientId } = req.body;
    if (!patientId) {
      return res.status(400).json({ message: 'Patient ID is required' });
    }

    const hospital = await Hospital.findById(req.user.hospitalId).select('allowDataDeletion');
    if (!hospital?.allowDataDeletion) {
      return res.status(403).json({ message: 'Delete data is not enabled for this hospital' });
    }

    const patient = await Patient.findOne(hospitalFilter(req, { _id: patientId }));
    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    const visits = await Visit.find(hospitalFilter(req, { patientId }));
    const visitIds = visits.map((visit) => visit._id);
    const relatedPatientIds = [patientId, ...visitIds.map(String)];
    const deleteQuery = { patientId: { $in: relatedPatientIds } };
    const tenantDeleteQuery = hospitalFilter(req, deleteQuery);

    await Promise.all([
      Consultation.deleteMany(tenantDeleteQuery),
      Prescription.deleteMany(tenantDeleteQuery),
      LabRequest.deleteMany(tenantDeleteQuery),
      LabBill.deleteMany(tenantDeleteQuery),
      Billing.deleteMany(tenantDeleteQuery),
      PharmacyBill.deleteMany(tenantDeleteQuery),
      SameDayTreatment.deleteMany(tenantDeleteQuery),
      SdtItem.deleteMany(tenantDeleteQuery),
      PharmacyDispense.deleteMany(tenantDeleteQuery),
      PatientHistory.deleteMany(tenantDeleteQuery),
      IpdAdmission.deleteMany(tenantDeleteQuery),
      IpdDischarge.deleteMany(tenantDeleteQuery),
      IpdConsumable.deleteMany(tenantDeleteQuery),
      IpdMedicine.deleteMany(tenantDeleteQuery),
      IpdLabTest.deleteMany(tenantDeleteQuery),
      IpdReferral.deleteMany(tenantDeleteQuery),
      IpdActivityTimeline.deleteMany(tenantDeleteQuery),
      IpdOtRecord.deleteMany(tenantDeleteQuery),
      OtBooking.deleteMany(tenantDeleteQuery),
      OtDocument.deleteMany(tenantDeleteQuery)
    ]);

    await Bed.updateMany(hospitalFilter(req, { patientId }), {
      $set: {
        patientId: null,
        admissionId: null,
        status: 'Available',
        reservedAt: null,
        reservedFor: null
      }
    });

    await Promise.all([
      Visit.deleteMany(hospitalFilter(req, { patientId })),
      Patient.deleteOne(hospitalFilter(req, { _id: patientId }))
    ]);

    res.status(200).json({ message: 'Patient and all related data deleted successfully' });
  } catch (error) {
    console.error('Delete Patient Data Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Search items for deletion page based on category
// @route   GET /api/admin/delete-data/search
// @access  Private (Admin only)
const searchDeleteItems = async (req, res) => {
  try {
    const { query, category } = req.query;
    const hospitalId = req.user.hospitalId;

    if (!query || query.trim().length < 2) {
      return res.status(200).json([]);
    }

    const searchQuery = query.trim();
    const results = [];

    if (category === 'patient') {
      const patients = await Patient.find({
        hospitalId,
        $or: [
          { patientName: new RegExp(searchQuery, 'i') },
          { uhid: new RegExp(searchQuery, 'i') },
          { mobile: new RegExp(searchQuery, 'i') }
        ]
      }).limit(10);
      patients.forEach(p => {
        results.push({
          id: p._id,
          title: p.patientName,
          subtitle: `UHID: ${p.uhid} | Mobile: ${p.mobile}`,
          details: p
        });
      });
    } else if (category === 'pharmacy') {
      const bills = await PharmacyBill.find({
        hospitalId,
        billNumber: new RegExp(searchQuery, 'i')
      }).limit(10);
      bills.forEach(b => {
        results.push({
          id: b._id,
          title: `Bill No: ${b.billNumber}`,
          subtitle: `Customer: ${b.customerDetails?.name || 'Walk-in'} | Date: ${new Date(b.billDate || b.createdAt).toLocaleDateString('en-GB')} | Total: ₹${b.totalAmount}`,
          details: b
        });
      });
    } else if (category === 'billing') {
      const bills = await Billing.find({
        hospitalId,
        $or: [
          { invoiceNo: new RegExp(searchQuery, 'i') },
          { billNo: new RegExp(searchQuery, 'i') }
        ]
      }).limit(10);
      bills.forEach(b => {
        results.push({
          id: b._id,
          title: `Invoice No: ${b.invoiceNo || b.billNo}`,
          subtitle: `Patient: ${b.patientName || 'Walk-in'} | Date: ${new Date(b.createdAt).toLocaleDateString('en-GB')} | Total: ₹${b.grandTotal}`,
          details: b
        });
      });
    } else if (category === 'prescription') {
      const prescriptions = await Prescription.find({ hospitalId })
        .populate('patientId', 'patientName uhid')
        .populate('doctorId', 'doctorName username')
        .lean();

      const searchRegex = new RegExp(searchQuery, 'i');
      const filtered = prescriptions.filter(p => {
        return (
          p._id.toString().includes(searchQuery) ||
          (p.patientId && searchRegex.test(p.patientId.patientName)) ||
          (p.patientId && searchRegex.test(p.patientId.uhid)) ||
          (p.medicines && p.medicines.some(m => searchRegex.test(m.medicine)))
        );
      }).slice(0, 10);

      filtered.forEach(p => {
        results.push({
          id: p._id,
          title: `Prescription ID: ${p._id.toString().slice(-6).toUpperCase()}`,
          subtitle: `Patient: ${p.patientId?.patientName || 'N/A'} | Doctor: ${p.doctorId?.doctorName || p.doctorId?.username || 'N/A'} | Meds Count: ${p.medicines?.length || 0}`,
          details: p
        });
      });
    }

    res.status(200).json(results);
  } catch (error) {
    console.error('Search Delete Items Error:', error);
    res.status(500).json({ message: 'Server error searching items for deletion.' });
  }
};

// @desc    Delete a specific pharmacy invoice
// @route   DELETE /api/admin/delete-data/pharmacy-bill/:id
// @access  Private (Admin only)
const deletePharmacyInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const hospitalId = req.user.hospitalId;

    const hospital = await Hospital.findById(hospitalId).select('allowDataDeletion');
    if (!hospital?.allowDataDeletion) {
      return res.status(403).json({ message: 'Delete data is not enabled for this hospital' });
    }

    const bill = await PharmacyBill.findOne({ _id: id, hospitalId });
    if (!bill) {
      return res.status(404).json({ message: 'Pharmacy bill not found' });
    }

    await PharmacyBill.deleteOne({ _id: id, hospitalId });
    res.status(200).json({ message: 'Pharmacy invoice deleted successfully' });
  } catch (error) {
    console.error('Delete Pharmacy Invoice Error:', error);
    res.status(500).json({ message: 'Server error deleting pharmacy invoice' });
  }
};

// @desc    Delete a specific general billing invoice
// @route   DELETE /api/admin/delete-data/billing-invoice/:id
// @access  Private (Admin only)
const deleteGeneralInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const hospitalId = req.user.hospitalId;

    const hospital = await Hospital.findById(hospitalId).select('allowDataDeletion');
    if (!hospital?.allowDataDeletion) {
      return res.status(403).json({ message: 'Delete data is not enabled for this hospital' });
    }

    const bill = await Billing.findOne({ _id: id, hospitalId });
    if (!bill) {
      return res.status(404).json({ message: 'General invoice not found' });
    }

    await Billing.deleteOne({ _id: id, hospitalId });
    res.status(200).json({ message: 'General invoice deleted successfully' });
  } catch (error) {
    console.error('Delete General Invoice Error:', error);
    res.status(500).json({ message: 'Server error deleting general invoice' });
  }
};

// @desc    Delete a specific prescription
// @route   DELETE /api/admin/delete-data/prescription/:id
// @access  Private (Admin only)
const deletePrescription = async (req, res) => {
  try {
    const { id } = req.params;
    const hospitalId = req.user.hospitalId;

    const hospital = await Hospital.findById(hospitalId).select('allowDataDeletion');
    if (!hospital?.allowDataDeletion) {
      return res.status(403).json({ message: 'Delete data is not enabled for this hospital' });
    }

    const prescription = await Prescription.findOne({ _id: id, hospitalId });
    if (!prescription) {
      return res.status(404).json({ message: 'Prescription not found' });
    }

    await Prescription.deleteOne({ _id: id, hospitalId });
    res.status(200).json({ message: 'Prescription deleted successfully' });
  } catch (error) {
    console.error('Delete Prescription Error:', error);
    res.status(500).json({ message: 'Server error deleting prescription' });
  }
};

const getPatientSummary = async (req, res) => {
  try {
    const patientId = req.params.id;
    const filter = hospitalFilter(req, { patientId });

    // 1. Patient info
    const patient = await Patient.findOne(hospitalFilter(req, { _id: patientId }));
    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    // 2. Visits count & details
    const visits = await Visit.find(filter)
      .populate('doctorId', 'doctorName username department')
      .sort({ createdAt: -1 });

    // 3. Treatments
    const ipdAdmissions = await IpdAdmission.find(filter)
      .populate('roomId')
      .populate('bedId')
      .populate('doctorInCharge', 'doctorName username')
      .sort({ createdAt: -1 });
    const sameDayTreatments = await SameDayTreatment.find(filter).sort({ createdAt: -1 });

    // 4. Lab Requests / Lab tests
    const labRequests = await LabRequest.find(filter)
      .populate('doctorId', 'doctorName username')
      .sort({ createdAt: -1 });
    const labReports = await PatientHistory.find(filter).sort({ createdAt: -1 });

    // 5. Prescriptions
    const prescriptions = await Prescription.find(filter)
      .populate('doctorId', 'doctorName username')
      .sort({ createdAt: -1 });

    // 6. Diagnosis (from consultations, ipd, same day treatment)
    const consultations = await Consultation.find(filter)
      .populate('doctorId', 'doctorName username')
      .sort({ createdAt: -1 });

    // Collect all diagnosis information
    const diagnoses = [];
    consultations.forEach(c => {
      if (c.diagnosisRemark) {
        diagnoses.push({
          source: 'Consultation',
          date: c.createdAt,
          remarks: c.diagnosisRemark,
          doctorName: c.doctorId?.doctorName || c.doctorId?.username || 'N/A'
        });
      }
    });
    ipdAdmissions.forEach(ipd => {
      if (ipd.provisionalDiagnosis) {
        diagnoses.push({
          source: `IPD Admission (${ipd.ipdNumber})`,
          date: ipd.admissionDate,
          remarks: ipd.provisionalDiagnosis,
          doctorName: ipd.doctorInCharge?.doctorName || ipd.doctorInCharge?.username || 'N/A'
        });
      }
    });
    sameDayTreatments.forEach(sdt => {
      if (sdt.diagnosis) {
        diagnoses.push({
          source: `Same Day Treatment (${sdt.treatmentType})`,
          date: sdt.treatmentDate,
          remarks: sdt.diagnosis,
          doctorName: 'N/A'
        });
      }
    });

    // 7. Medicine with pricing
    const pharmacyBills = await PharmacyBill.find({ hospitalId: req.user.hospitalId, patientId }).sort({ createdAt: -1 });
    const ipdMedicines = await IpdMedicine.find(filter).sort({ createdAt: -1 });

    // Collect all medicine charges
    const medicinesList = [];
    pharmacyBills.forEach(bill => {
      bill.items.forEach(item => {
        medicinesList.push({
          name: item.itemName,
          source: `Pharmacy Bill (${bill.billNumber})`,
          date: bill.billDate,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.amount,
          status: bill.status
        });
      });
    });

    ipdMedicines.forEach(med => {
      medicinesList.push({
        name: med.medicineName,
        source: 'IPD Medicine',
        date: med.createdAt,
        quantity: med.quantity,
        unitPrice: med.unitPrice,
        totalPrice: med.totalAmount,
        status: 'Billed'
      });
    });

    res.status(200).json({
      patient,
      visitsCount: visits.length,
      visits,
      treatments: {
        ipdAdmissions,
        sameDayTreatments
      },
      tests: {
        labRequests,
        labReports
      },
      prescriptions,
      diagnoses,
      medicines: medicinesList
    });
  } catch (error) {
    console.error('Get Patient Summary Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getUserLimit = async (req, res) => {
  try {
    const hospital = await Hospital.findById(req.user.hospitalId);
    const maxUsers = hospital?.maxUsers || 10;
    const userCount = await User.countDocuments({ hospitalId: req.user.hospitalId });
    res.status(200).json({ maxUsers, userCount });
  } catch (error) {
    console.error('Get User Limit Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getPatientTrackingTimeline = async (req, res) => {
  try {
    const { patientId } = req.params;
    const hospitalId = req.user.hospitalId;
    const filter = { hospitalId, patientId };

    const events = [];

    // 1. OPD Visits
    const visits = await Visit.find(filter)
      .populate('doctorId', 'username doctorName role')
      .lean();
    visits.forEach(visit => {
      // Visit creation
      events.push({
        type: 'OPD Visit',
        activity: 'OPD Visit Registered',
        description: `Registration Number: ${visit.registrationNumber} | Visit #${visit.visitNumber} to Department "${visit.department}"`,
        date: visit.registrationDate ? new Date(visit.registrationDate).toLocaleDateString() : new Date(visit.createdAt).toLocaleDateString(),
        time: visit.registrationDate ? new Date(visit.registrationDate).toLocaleTimeString() : new Date(visit.createdAt).toLocaleTimeString(),
        performedBy: 'Receptionist',
        timestamp: visit.registrationDate || visit.createdAt
      });

      // Consultation completion
      if (visit.consultationStatus === 'completed') {
        events.push({
          type: 'OPD Visit',
          activity: 'OPD Consultation Completed',
          description: `Completed by Dr. ${visit.doctorId?.doctorName || visit.doctorId?.username || 'N/A'}`,
          date: visit.consultationCompletedDate ? new Date(visit.consultationCompletedDate).toLocaleDateString() : new Date(visit.updatedAt).toLocaleDateString(),
          time: visit.consultationCompletedDate ? new Date(visit.consultationCompletedDate).toLocaleTimeString() : new Date(visit.updatedAt).toLocaleTimeString(),
          performedBy: visit.doctorId ? `${visit.doctorId.doctorName || visit.doctorId.username} (${visit.doctorId.role === 'nursing' ? 'same day care' : visit.doctorId.role})` : 'Doctor',
          timestamp: visit.consultationCompletedDate || visit.updatedAt
        });
      }
    });

    // 2. Doctor Consultations
    const consultations = await Consultation.find(filter)
      .populate('doctorId', 'username doctorName role')
      .lean();
    consultations.forEach(consultation => {
      const vitalsText = consultation.vitals 
        ? `BP: ${consultation.vitals.bloodPressure || '-'}, Pulse: ${consultation.vitals.pulse || '-'}, Temp: ${consultation.vitals.temperature ? `${consultation.vitals.temperature} °C` : '-'}`
        : '';
      events.push({
        type: 'Consultation',
        activity: 'Doctor Consultation Details Recorded',
        description: `Diagnosis: ${consultation.diagnosisRemark || 'None'}. Chief Complaint: ${consultation.chiefComplaint || 'None'}. ${vitalsText}`,
        date: new Date(consultation.createdAt).toLocaleDateString(),
        time: new Date(consultation.createdAt).toLocaleTimeString(),
        performedBy: consultation.doctorId ? `${consultation.doctorId.doctorName || consultation.doctorId.username} (${consultation.doctorId.role === 'nursing' ? 'same day care' : consultation.doctorId.role})` : 'Doctor',
        timestamp: consultation.createdAt
      });
    });

    // 3. Prescriptions
    const prescriptions = await Prescription.find(filter)
      .populate('doctorId', 'username doctorName role')
      .lean();
    prescriptions.forEach(prescription => {
      const medsCount = prescription.medicines?.length || 0;
      events.push({
        type: 'Prescription',
        activity: 'Prescription Issued',
        description: `Medicines (${medsCount}): ${prescription.medicines?.map(m => m.medicineName).join(', ') || 'None'}`,
        date: new Date(prescription.createdAt).toLocaleDateString(),
        time: new Date(prescription.createdAt).toLocaleTimeString(),
        performedBy: prescription.doctorId ? `${prescription.doctorId.doctorName || prescription.doctorId.username} (${prescription.doctorId.role === 'nursing' ? 'same day care' : prescription.doctorId.role})` : 'Doctor',
        timestamp: prescription.createdAt
      });
    });

    // 4. IPD Admissions
    const ipdAdmissions = await IpdAdmission.find(filter)
      .populate('doctorInCharge', 'username doctorName role')
      .populate('roomId', 'roomName')
      .populate('bedId', 'bedNumber')
      .lean();
    ipdAdmissions.forEach(ipd => {
      events.push({
        type: 'IPD Admission',
        activity: 'IPD Patient Admitted',
        description: `IPD Number: ${ipd.ipdNumber} | Room: ${ipd.roomId?.roomName || 'N/A'} - Bed: ${ipd.bedId?.bedNumber || 'N/A'} | Diagnosis: ${ipd.provisionalDiagnosis || 'None'}`,
        date: new Date(ipd.admissionDate).toLocaleDateString(),
        time: new Date(ipd.admissionDate).toLocaleTimeString(),
        performedBy: ipd.doctorInCharge ? `${ipd.doctorInCharge.doctorName || ipd.doctorInCharge.username} (Doctor)` : 'Admin',
        timestamp: ipd.admissionDate || ipd.createdAt
      });
    });

    // 5. IPD Activity Timeline
    const ipdTimelines = await IpdActivityTimeline.find(filter)
      .populate('performedBy', 'username doctorName role')
      .lean();
    ipdTimelines.forEach(ipd => {
      events.push({
        type: 'IPD Activity',
        activity: ipd.activity,
        description: ipd.description,
        date: ipd.date || new Date(ipd.createdAt).toLocaleDateString(),
        time: ipd.time || new Date(ipd.createdAt).toLocaleTimeString(),
        performedBy: ipd.performedBy ? `${ipd.performedBy.doctorName || ipd.performedBy.username} (${ipd.performedBy.role === 'nursing' ? 'same day care' : ipd.performedBy.role})` : ipd.performedByName || 'System',
        timestamp: ipd.createdAt
      });
    });

    // 6. IPD Discharges
    const discharges = await IpdDischarge.find(filter).lean();
    discharges.forEach(discharge => {
      events.push({
        type: 'IPD Discharge',
        activity: 'IPD Patient Discharged',
        description: `Reason: ${discharge.dischargeReason || 'Completed'} | Summary: ${discharge.treatmentSummary || 'None'}`,
        date: new Date(discharge.dischargeDate).toLocaleDateString(),
        time: discharge.dischargeTime || new Date(discharge.dischargeDate).toLocaleTimeString(),
        performedBy: discharge.dischargingPhysicianFirstName ? `Dr. ${discharge.dischargingPhysicianFirstName}` : 'Doctor',
        timestamp: discharge.dischargeDate || discharge.createdAt
      });
    });

    // 7. Same Day Care (SDT)
    const sameDayTreatments = await SameDayTreatment.find(filter)
      .populate('createdBy', 'username doctorName role')
      .populate('updatedBy', 'username doctorName role')
      .populate('auditTrail.performedBy', 'username doctorName role')
      .lean();
    sameDayTreatments.forEach(sdt => {
      // Creation event
      events.push({
        type: 'Same Day Care',
        activity: 'Same Day Care Registered',
        description: `Treatment: ${sdt.treatmentType} | Source: ${sdt.source} | Status: ${sdt.status}`,
        date: new Date(sdt.createdAt).toLocaleDateString(),
        time: new Date(sdt.createdAt).toLocaleTimeString(),
        performedBy: sdt.createdBy ? `${sdt.createdBy.doctorName || sdt.createdBy.username} (${sdt.createdBy.role === 'nursing' ? 'same day care' : sdt.createdBy.role})` : 'Staff',
        timestamp: sdt.createdAt
      });

      // Audit Trail
      sdt.auditTrail?.forEach(audit => {
        events.push({
          type: 'Same Day Care Audit',
          activity: audit.action,
          description: audit.remarks || `Status updated for same day care: ${sdt.treatmentType}`,
          date: new Date(audit.timestamp).toLocaleDateString(),
          time: new Date(audit.timestamp).toLocaleTimeString(),
          performedBy: audit.performedBy ? `${audit.performedBy.doctorName || audit.performedBy.username} (${audit.performedBy.role === 'nursing' ? 'same day care' : audit.performedBy.role})` : audit.performedByName || 'Staff',
          timestamp: audit.timestamp
        });
      });

      // Dialysis Sessions
      sdt.dialysisSessions?.forEach(session => {
        events.push({
          type: 'Dialysis Session',
          activity: 'Dialysis Session Logged',
          description: `Fluid removed: ${session.fluidRemoved || 0} L | Starting BP: ${session.startingBP || '-'} | Ending BP: ${session.endingBP || '-'} | Comments: ${session.comments || 'None'}`,
          date: new Date(session.date).toLocaleDateString(),
          time: session.time || 'N/A',
          performedBy: 'Same Day Care Nurse',
          timestamp: session.date
        });
      });
    });

    // 8. Lab Requests
    const labRequests = await LabRequest.find(filter)
      .populate('doctorId', 'username doctorName role')
      .lean();
    labRequests.forEach(req => {
      events.push({
        type: 'Lab Request',
        activity: 'Lab Test Ordered',
        description: `Tests: ${req.tests?.map(t => t.name).join(', ')} | Status: ${req.status}`,
        date: new Date(req.createdAt).toLocaleDateString(),
        time: new Date(req.createdAt).toLocaleTimeString(),
        performedBy: req.doctorId ? `${req.doctorId.doctorName || req.doctorId.username} (${req.doctorId.role === 'nursing' ? 'same day care' : req.doctorId.role})` : 'Doctor',
        timestamp: req.createdAt
      });
    });

    // 9. PatientHistory / Lab Reports
    const labReports = await PatientHistory.find(filter)
      .populate('generatedBy', 'username doctorName role')
      .lean();
    labReports.forEach(report => {
      events.push({
        type: 'Lab Report',
        activity: 'Lab Report Generated',
        description: `Test: ${report.testName} | Status: ${report.reportStatus}`,
        date: report.generatedDate ? new Date(report.generatedDate).toLocaleDateString() : new Date(report.createdAt).toLocaleDateString(),
        time: report.generatedTime || (report.generatedDate ? new Date(report.generatedDate).toLocaleTimeString() : new Date(report.createdAt).toLocaleTimeString()),
        performedBy: report.generatedBy ? `${report.generatedBy.doctorName || report.generatedBy.username} (${report.generatedBy.role === 'nursing' ? 'same day care' : report.generatedBy.role})` : report.generatedByName || 'Lab Staff',
        timestamp: report.generatedDate || report.createdAt
      });
    });

    // 10. Pharmacy Bills
    const pharmacyBills = await PharmacyBill.find({ hospitalId, patientId })
      .populate('createdBy', 'username doctorName role')
      .lean();
    pharmacyBills.forEach(bill => {
      events.push({
        type: 'Pharmacy Bill',
        activity: `Pharmacy Bill ${bill.status}`,
        description: `Invoice: ${bill.billNumber} | Amount: ₹${bill.totalAmount} | Items: ${bill.items?.length || 0}`,
        date: new Date(bill.billDate).toLocaleDateString(),
        time: new Date(bill.createdAt).toLocaleTimeString(),
        performedBy: bill.createdBy ? `${bill.createdBy.doctorName || bill.createdBy.username} (${bill.createdBy.role === 'nursing' ? 'same day care' : bill.createdBy.role})` : 'Pharmacist',
        timestamp: bill.createdAt
      });

      bill.auditTrail?.forEach(log => {
        events.push({
          type: 'Invoice Date Modification Tracking',
          activity: log.action,
          description: log.remarks || `Action: ${log.action}`,
          date: new Date(log.timestamp).toLocaleDateString(),
          time: new Date(log.timestamp).toLocaleTimeString(),
          performedBy: log.performedByName || 'Pharmacist',
          timestamp: log.timestamp
        });
      });
    });

    // 11. General Bills
    const generalBills = await Billing.find({ hospitalId, patientId }).lean();
    generalBills.forEach(b => {
      events.push({
        type: 'General Bill',
        activity: `General Bill ${b.status}`,
        description: `Invoice: ${b.invoiceNo || b.billNo || 'N/A'} | Amount: ₹${b.grandTotal} | Status: ${b.status}`,
        date: new Date(b.createdAt).toLocaleDateString(),
        time: new Date(b.createdAt).toLocaleTimeString(),
        performedBy: 'Billing Staff',
        timestamp: b.createdAt
      });

      b.auditTrail?.forEach(log => {
        events.push({
          type: 'Invoice Date Modification Tracking',
          activity: log.action,
          description: log.remarks || `Action: ${log.action}`,
          date: new Date(log.timestamp).toLocaleDateString(),
          time: new Date(log.timestamp).toLocaleTimeString(),
          performedBy: log.performedByName || 'Admin',
          timestamp: log.timestamp
        });
      });
    });

    // Sort events by timestamp descending (newest first)
    events.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    res.status(200).json(events);
  } catch (error) {
    console.error('Get Patient Tracking Timeline Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get COMBINED bills list (Pharmacy + Billing) for a patient
// @route   GET /api/admin/bills/patient/:patientId
// @access  Private (Admin only)
// @desc    Get COMBINED bills list (Pharmacy + Billing) for a patient
// @route   GET /api/admin/bills/patient/:patientId
// @access  Private (Admin only)
const getPatientBills = async (req, res) => {
  try {
    const { patientId } = req.params;
    const hospitalId = req.user.hospitalId;

    const patientObj = await Patient.findById(patientId);

    // Fetch General Bills for this patient
    const generalBills = await Billing.find({ hospitalId, patientId }).sort({ createdAt: -1 });

    // Fetch Pharmacy Bills for this patient (with fallback to patient name & mobile if patientId is not populated on the bill)
    let pharmacyQuery = { hospitalId };
    if (patientObj) {
      pharmacyQuery.$or = [
        { patientId },
        { 'customerDetails.mobile': patientObj.mobile },
        { 'customerDetails.name': new RegExp('^' + patientObj.patientName.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&') + '$', 'i') }
      ];
    } else {
      pharmacyQuery.patientId = patientId;
    }
    const pharmacyBills = await PharmacyBill.find(pharmacyQuery).sort({ billDate: -1 });

    // Combine them
    const combined = [];

    pharmacyBills.forEach(b => {
      combined.push({
        _id: b._id,
        billNumber: b.billNumber,
        billType: 'Pharmacy',
        date: b.billDate || b.createdAt,
        amount: b.totalAmount || b.grandTotal || 0,
        status: b.status,
        paymentStatus: b.paymentStatus
      });
    });

    generalBills.forEach(b => {
      combined.push({
        _id: b._id,
        billNumber: b.invoiceNo || b.billNo,
        billType: b.billType || 'General',
        date: b.createdAt,
        amount: b.grandTotal || 0,
        status: b.status,
        paymentStatus: b.paymentStatus
      });
    });

    // Sort combined by date descending
    combined.sort((a, b) => new Date(b.date) - new Date(a.date));

    res.status(200).json(combined);
  } catch (error) {
    console.error('Get Patient Bills Error:', error);
    res.status(500).json({ message: 'Server error loading patient bills.' });
  }
};

// @desc    Search patients and invoices/bills by name, mobile, UHID, or invoice number
// @route   GET /api/admin/bills/search
// @access  Private (Admin only)
const searchBills = async (req, res) => {
  try {
    const { query } = req.query;
    const hospitalId = req.user.hospitalId;

    if (!query || query.trim().length < 2) {
      return res.status(200).json([]);
    }

    const searchQuery = query.trim();
    const results = [];

    // 1. Search Patients
    const patients = await Patient.find({
      hospitalId,
      $or: [
        { patientName: new RegExp(searchQuery, 'i') },
        { uhid: new RegExp(searchQuery, 'i') },
        { mobile: new RegExp(searchQuery, 'i') }
      ]
    }).limit(10);

    patients.forEach(p => {
      results.push({
        type: 'patient',
        id: p._id,
        title: p.patientName,
        subtitle: `UHID: ${p.uhid} | Mobile: ${p.mobile}`,
        data: p
      });
    });

    // 2. Search Pharmacy Bills directly by Bill Number
    const pharmacyBills = await PharmacyBill.find({
      hospitalId,
      billNumber: new RegExp(searchQuery, 'i')
    }).limit(10);

    pharmacyBills.forEach(b => {
      results.push({
        type: 'bill',
        id: b._id,
        billType: 'Pharmacy',
        title: `Pharmacy Bill: ${b.billNumber}`,
        subtitle: `Customer: ${b.customerDetails?.name || 'Walk-in'} | Date: ${new Date(b.billDate).toLocaleDateString('en-GB')} | Amt: ₹${b.totalAmount}`,
        data: {
          _id: b._id,
          billNumber: b.billNumber,
          billType: 'Pharmacy',
          date: b.billDate || b.createdAt,
          amount: b.totalAmount || 0,
          status: b.status
        }
      });
    });

    // 3. Search General Bills directly by Invoice/Bill Number
    const generalBills = await Billing.find({
      hospitalId,
      $or: [
        { invoiceNo: new RegExp(searchQuery, 'i') },
        { billNo: new RegExp(searchQuery, 'i') }
      ]
    }).limit(10);

    generalBills.forEach(b => {
      results.push({
        type: 'bill',
        id: b._id,
        billType: b.billType || 'General',
        title: `General Invoice: ${b.invoiceNo || b.billNo}`,
        subtitle: `Patient: ${b.patientName || 'Walk-in'} | Date: ${new Date(b.createdAt).toLocaleDateString('en-GB')} | Amt: ₹${b.grandTotal}`,
        data: {
          _id: b._id,
          billNumber: b.invoiceNo || b.billNo,
          billType: b.billType || 'General',
          date: b.createdAt,
          amount: b.grandTotal || 0,
          status: b.status
        }
      });
    });

    res.status(200).json(results);
  } catch (error) {
    console.error('Search Bills Error:', error);
    res.status(500).json({ message: 'Server error searching bills.' });
  }
};

// @desc    Update bill date of a pharmacy or general billing invoice
// @route   PUT /api/admin/bills/:billType/:billId/date
// @access  Private (Admin only)
const updateBillDate = async (req, res) => {
  try {
    const { billType, billId } = req.params;
    const { newDate } = req.body;
    const hospitalId = req.user.hospitalId;

    if (!newDate) {
      return res.status(400).json({ message: 'New date is required.' });
    }

    const parsedDate = new Date(newDate);
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({ message: 'Invalid date format.' });
    }

    if (billType.toLowerCase() === 'pharmacy') {
      const bill = await PharmacyBill.findOne({ _id: billId, hospitalId });
      if (!bill) {
        return res.status(404).json({ message: 'Pharmacy bill not found.' });
      }

      const oldDateStr = new Date(bill.billDate || bill.createdAt).toLocaleString('en-IN');
      const newDateStr = new Date(parsedDate).toLocaleString('en-IN');
      const logRemarks = `Invoice date changed from ${oldDateStr} to ${newDateStr}`;

      // Update both billDate and createdAt
      await PharmacyBill.updateOne(
        { _id: billId, hospitalId },
        { 
          $set: { 
            billDate: parsedDate,
            createdAt: parsedDate 
          },
          $push: {
            auditTrail: {
              action: 'Invoice Date Modified',
              performedBy: req.user._id,
              performedByName: req.user.doctorName || req.user.username || 'Admin',
              timestamp: new Date(),
              remarks: logRemarks
            }
          }
        },
        { timestamps: false }
      );
      
      return res.status(200).json({ message: 'Pharmacy bill date updated successfully.' });
    } else {
      const bill = await Billing.findOne({ _id: billId, hospitalId });
      if (!bill) {
        return res.status(404).json({ message: 'Billing module invoice not found.' });
      }

      const oldDateStr = new Date(bill.createdAt).toLocaleString('en-IN');
      const newDateStr = new Date(parsedDate).toLocaleString('en-IN');
      const logRemarks = `Invoice date changed from ${oldDateStr} to ${newDateStr}`;

      // Update createdAt
      await Billing.updateOne(
        { _id: billId, hospitalId },
        { 
          $set: { 
            createdAt: parsedDate 
          },
          $push: {
            auditTrail: {
              action: 'Invoice Date Modified',
              performedBy: req.user._id,
              performedByName: req.user.doctorName || req.user.username || 'Admin',
              timestamp: new Date(),
              remarks: logRemarks
            }
          }
        },
        { timestamps: false }
      );

      return res.status(200).json({ message: 'General invoice date updated successfully.' });
    }
  } catch (error) {
    console.error('Update Bill Date Error:', error);
    res.status(500).json({ message: 'Server error updating invoice date.' });
  }
};

// @desc Check if clinic setting is allowed for this hospital
// @route GET /api/admin/clinic-settings/permission
// @access Private (Admin only)
const getClinicSettingPermission = async (req, res) => {
  try {
    const hospital = await Hospital.findById(req.user.hospitalId).select('allowClinicSetting');
    res.status(200).json({ enabled: Boolean(hospital?.allowClinicSetting) });
  } catch (error) {
    console.error('Get Clinic Setting Permission Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc Get clinic settings and portal credentials
// @route GET /api/admin/clinic-settings
// @access Private (Admin only)
const getClinicSettings = async (req, res) => {
  try {
    const hospital = await Hospital.findById(req.user.hospitalId).select('name allowClinicSetting');
    if (!hospital?.allowClinicSetting) {
      return res.status(403).json({
        message: 'Clinic Settings are not enabled for this hospital by Super Admin',
        enabled: false
      });
    }

    let clinicSetting = await ClinicSetting.findOne({ hospitalId: req.user.hospitalId });
    if (!clinicSetting) {
      clinicSetting = {
        hospitalId: req.user.hospitalId,
        clinicLoginId: '',
        clinicPassword: '',
        clinicName: hospital.name ? `${hospital.name} Clinic` : '',
        doctorName: '',
        department: 'Clinic',
        opdFees: 0,
        specialization: '',
        mobile: '',
        portalUrl: '',
        isActive: true
      };
    }

    res.status(200).json({
      enabled: true,
      data: clinicSetting
    });
  } catch (error) {
    console.error('Get Clinic Settings Error:', error);
    res.status(500).json({ message: 'Server error loading clinic settings' });
  }
};

// @desc Save or update clinic settings and portal credentials
// @route POST /api/admin/clinic-settings
// @access Private (Admin only)
const saveClinicSettings = async (req, res) => {
  try {
    const hospital = await Hospital.findById(req.user.hospitalId).select('allowClinicSetting');
    if (!hospital?.allowClinicSetting) {
      return res.status(403).json({ message: 'Clinic Settings are not enabled for this hospital by Super Admin' });
    }

    const {
      clinicLoginId,
      clinicPassword,
      clinicName,
      doctorName,
      department,
      opdFees,
      specialization,
      mobile,
      portalUrl,
      isActive
    } = req.body;
    const normalizedLoginId = (clinicLoginId || '').toLowerCase().trim();
    const finalDepartment = (department || 'Clinic').trim();
    const finalDoctorName = (doctorName || clinicName || 'Clinic Doctor').trim();
    const finalOpdFees = Math.max(0, Number(opdFees) || 0);

    if (!normalizedLoginId) {
      return res.status(400).json({ message: 'Clinic Login ID is required' });
    }

    let setting = await ClinicSetting.findOne({ hospitalId: req.user.hospitalId });
    if (!setting) {
      setting = new ClinicSetting({
        hospitalId: req.user.hospitalId,
        clinicLoginId: normalizedLoginId,
        clinicPassword: clinicPassword || '',
        clinicName: (clinicName || '').trim(),
        doctorName: finalDoctorName,
        department: finalDepartment,
        opdFees: finalOpdFees,
        specialization: (specialization || '').trim(),
        mobile: (mobile || '').trim(),
        portalUrl: (portalUrl || '').trim(),
        isActive: isActive !== undefined ? Boolean(isActive) : true,
        lastUpdatedBy: req.user._id,
        lastUpdatedByName: req.user.doctorName || req.user.username || 'Admin'
      });
    } else {
      setting.clinicLoginId = normalizedLoginId;
      if (clinicPassword !== undefined) setting.clinicPassword = clinicPassword;
      if (clinicName !== undefined) setting.clinicName = (clinicName || '').trim();
      if (doctorName !== undefined) setting.doctorName = finalDoctorName;
      if (department !== undefined) setting.department = finalDepartment;
      if (opdFees !== undefined) setting.opdFees = finalOpdFees;
      if (specialization !== undefined) setting.specialization = (specialization || '').trim();
      if (mobile !== undefined) setting.mobile = (mobile || '').trim();
      if (portalUrl !== undefined) setting.portalUrl = (portalUrl || '').trim();
      if (isActive !== undefined) setting.isActive = Boolean(isActive);
      setting.lastUpdatedBy = req.user._id;
      setting.lastUpdatedByName = req.user.doctorName || req.user.username || 'Admin';
    }

    await setting.save();

    // Ensure the department (e.g. "Clinic") exists in Department collection
    try {
      if (finalDepartment) {
        const existingDept = await Department.findOne(hospitalFilter(req, {
          departmentName: { $regex: new RegExp(`^${finalDepartment}$`, 'i') }
        }));
        if (!existingDept) {
          await Department.create({
            hospitalId: req.user.hospitalId,
            departmentName: finalDepartment,
            isActive: true
          });
        }
      }
    } catch (deptErr) {
      console.warn('Clinic Department sync notice:', deptErr.message);
    }

    // Synchronize or create corresponding User account for clinic portal login
    if (normalizedLoginId && clinicPassword) {
      try {
        let clinicUser = await User.findOne({
          hospitalId: req.user.hospitalId,
          $or: [{ username: normalizedLoginId }, { role: 'clinic' }]
        });

        if (clinicUser) {
          clinicUser.username = normalizedLoginId;
          clinicUser.password = clinicPassword;
          clinicUser.role = 'clinic';
          clinicUser.doctorName = finalDoctorName;
          clinicUser.department = finalDepartment;
          clinicUser.opdFees = finalOpdFees;
          if (specialization !== undefined) clinicUser.specialization = (specialization || '').trim();
          if (mobile !== undefined) clinicUser.mobile = (mobile || '').trim();
          clinicUser.isActive = setting.isActive;
          await clinicUser.save();
        } else {
          await User.create({
            hospitalId: req.user.hospitalId,
            username: normalizedLoginId,
            password: clinicPassword,
            role: 'clinic',
            doctorName: finalDoctorName,
            department: finalDepartment,
            opdFees: finalOpdFees,
            specialization: (specialization || '').trim(),
            mobile: (mobile || '').trim(),
            moduleAccess: [1, 2, 3],
            isActive: setting.isActive
          });
        }
      } catch (userSyncErr) {
        console.warn('Clinic user sync notice:', userSyncErr.message);
      }
    }

    res.status(200).json({
      message: 'Clinic portal credentials and doctor settings saved successfully',
      data: setting
    });
  } catch (error) {
    console.error('Save Clinic Settings Error:', error);
    res.status(500).json({ message: error.message || 'Server error saving clinic settings' });
  }
};

// @desc    Get comprehensive doctor tracking stats for admin dashboard
// @desc    Get live tracking & performance stats for all doctors (supports weekly, monthly, custom date range)
// @route   GET /api/admin/doctor-tracking
// @access  Private/Admin
const getDoctorTracking = async (req, res) => {
  try {
    const filter = hospitalFilter(req);
    const { period = 'all', fromDate, toDate } = req.query;

    const formatYmdIst = (d) => {
      const ist = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
      return ist.toISOString().slice(0, 10);
    };

    let resolvedPeriod = ['all', 'weekly', 'monthly', 'custom'].includes(period) ? period : 'all';
    let resolvedFrom = fromDate ? String(fromDate).trim() : '';
    let resolvedTo = toDate ? String(toDate).trim() : '';

    if (resolvedPeriod === 'weekly' && !resolvedFrom && !resolvedTo) {
      const now = new Date();
      const start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      resolvedFrom = formatYmdIst(start);
      resolvedTo = formatYmdIst(now);
    } else if (resolvedPeriod === 'monthly' && !resolvedFrom && !resolvedTo) {
      const now = new Date();
      const start = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
      resolvedFrom = formatYmdIst(start);
      resolvedTo = formatYmdIst(now);
    }

    const isFiltered = resolvedPeriod !== 'all' || Boolean(resolvedFrom || resolvedTo);
    let rangeFilter = null;
    if (isFiltered) {
      rangeFilter = {};
      if (resolvedFrom) {
        const startDt = new Date(`${resolvedFrom}T00:00:00.000+05:30`);
        if (Number.isNaN(startDt.getTime())) {
          return res.status(400).json({ message: 'Invalid fromDate format. Use YYYY-MM-DD.' });
        }
        rangeFilter.$gte = startDt;
      }
      if (resolvedTo) {
        const endDt = new Date(`${resolvedTo}T23:59:59.999+05:30`);
        if (Number.isNaN(endDt.getTime())) {
          return res.status(400).json({ message: 'Invalid toDate format. Use YYYY-MM-DD.' });
        }
        rangeFilter.$lte = endDt;
      }
      if (rangeFilter.$gte && rangeFilter.$lte && rangeFilter.$gte > rangeFilter.$lte) {
        return res.status(400).json({ message: 'fromDate cannot be after toDate.' });
      }
    }

    const doctors = await User.find(hospitalFilter(req, {
      $or: [
        { role: { $in: ['doctor', 'nursing', 'clinic', 'Doctor'] } },
        { doctorName: { $exists: true, $ne: '' } }
      ]
    })).select('-password -currentSessionId').sort({ doctorName: 1 });

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);

    const doctorIds = doctors.map(d => d._id);

    const periodVisitQuery = { ...filter, doctorId: { $in: doctorIds } };
    const periodIpdQuery = { ...filter, doctorInCharge: { $in: doctorIds } };
    const periodConsultQuery = { ...filter, doctorId: { $in: doctorIds } };
    if (rangeFilter) {
      periodVisitQuery.registrationDate = rangeFilter;
      periodIpdQuery.admissionDate = rangeFilter;
      periodConsultQuery.createdAt = rangeFilter;
    }

    // Fetch visits, IPD admissions, consultations, and hospital letterhead info
    const [allVisits, todayVisits, activeIpds, dischargedIpds, allConsultations, periodVisits, periodIpds, periodConsultations, hospitalSettings, hospitalDoc] = await Promise.all([
      Visit.find({ ...filter, doctorId: { $in: doctorIds } }).select('doctorId consultationStatus registrationDate patientId'),
      Visit.find({ ...filter, doctorId: { $in: doctorIds }, registrationDate: { $gte: todayStart, $lt: todayEnd } }).select('doctorId consultationStatus'),
      IpdAdmission.find({ ...filter, doctorInCharge: { $in: doctorIds }, status: 'Admitted' }).select('doctorInCharge patientId ipdNumber'),
      IpdAdmission.find({ ...filter, doctorInCharge: { $in: doctorIds }, status: 'Discharged' }).select('doctorInCharge'),
      Consultation.find({ ...filter, doctorId: { $in: doctorIds } }).select('doctorId patientId createdAt'),
      rangeFilter ? Visit.find(periodVisitQuery).select('doctorId consultationStatus registrationDate patientId') : Promise.resolve(null),
      rangeFilter ? IpdAdmission.find(periodIpdQuery).select('doctorInCharge patientId status admissionDate') : Promise.resolve(null),
      rangeFilter ? Consultation.find(periodConsultQuery).select('doctorId patientId createdAt') : Promise.resolve(null),
      HospitalSettings.findOne(filter).select('hospitalName hospitalHeading address mobileNumbers'),
      req.user?.hospitalId ? Hospital.findById(req.user.hospitalId).select('name') : Promise.resolve(null)
    ]);

    const trackingList = doctors.map(doc => {
      const docIdStr = doc._id.toString();

      const docVisits = allVisits.filter(v => v.doctorId && v.doctorId.toString() === docIdStr);
      const docTodayVisits = todayVisits.filter(v => v.doctorId && v.doctorId.toString() === docIdStr);
      const docActiveIpd = activeIpds.filter(ipd => ipd.doctorInCharge && ipd.doctorInCharge.toString() === docIdStr);
      const docDischargedIpd = dischargedIpds.filter(ipd => ipd.doctorInCharge && ipd.doctorInCharge.toString() === docIdStr);
      const docConsultations = allConsultations.filter(c => c.doctorId && c.doctorId.toString() === docIdStr);

      const todayPending = docTodayVisits.filter(v => v.consultationStatus !== 'completed').length;
      const todayCompleted = docTodayVisits.filter(v => v.consultationStatus === 'completed').length;
      const totalPending = docVisits.filter(v => v.consultationStatus !== 'completed').length;
      const totalCompleted = docVisits.filter(v => v.consultationStatus === 'completed').length;

      const uniquePatients = new Set([
        ...docVisits.map(v => v.patientId ? v.patientId.toString() : null),
        ...docActiveIpd.map(i => i.patientId ? i.patientId.toString() : null),
        ...docConsultations.map(c => c.patientId ? c.patientId.toString() : null)
      ].filter(Boolean));

      const docPeriodVisits = rangeFilter
        ? periodVisits.filter(v => v.doctorId && v.doctorId.toString() === docIdStr)
        : docVisits;
      const docPeriodIpds = rangeFilter
        ? periodIpds.filter(ipd => ipd.doctorInCharge && ipd.doctorInCharge.toString() === docIdStr)
        : [...docActiveIpd, ...docDischargedIpd];
      const docPeriodConsults = rangeFilter
        ? periodConsultations.filter(c => c.doctorId && c.doctorId.toString() === docIdStr)
        : docConsultations;

      const periodPending = docPeriodVisits.filter(v => v.consultationStatus !== 'completed').length;
      const periodCompleted = docPeriodVisits.filter(v => v.consultationStatus === 'completed').length;
      const periodUniquePatients = new Set([
        ...docPeriodVisits.map(v => v.patientId ? v.patientId.toString() : null),
        ...docPeriodIpds.map(i => i.patientId ? i.patientId.toString() : null),
        ...docPeriodConsults.map(c => c.patientId ? c.patientId.toString() : null)
      ].filter(Boolean));

      return {
        _id: doc._id,
        doctorName: doc.doctorName || doc.username,
        username: doc.username,
        role: doc.role,
        department: doc.department || 'General',
        specialization: doc.specialization || '',
        opdFees: doc.opdFees || 0,
        mobile: doc.mobile || '',
        availableSlots: doc.availableSlots || [],
        slotGap: doc.slotGap || 10,
        isActive: doc.isActive !== false,
        stats: {
          todayTotal: docTodayVisits.length,
          todayPending,
          todayCompleted,
          totalVisits: docVisits.length,
          totalPending,
          totalCompleted,
          activeIpdCount: docActiveIpd.length,
          dischargedIpdCount: docDischargedIpd.length,
          totalPatientsTreated: uniquePatients.size,
          periodVisits: docPeriodVisits.length,
          periodCompleted,
          periodPending,
          periodIpdAdmitted: rangeFilter ? docPeriodIpds.length : docActiveIpd.length,
          periodDischargedIpd: rangeFilter ? docPeriodIpds.filter(i => i.status === 'Discharged').length : docDischargedIpd.length,
          periodPatientsTreated: rangeFilter ? periodUniquePatients.size : uniquePatients.size
        }
      };
    });

    const summaryTotals = {
      totalDoctors: doctors.length,
      activeDoctors: doctors.filter(d => d.isActive !== false).length,
      todayTotalVisits: todayVisits.length,
      todayPendingVisits: todayVisits.filter(v => v.consultationStatus !== 'completed').length,
      todayCompletedVisits: todayVisits.filter(v => v.consultationStatus === 'completed').length,
      totalActiveIpd: activeIpds.length,
      periodTotalVisits: rangeFilter ? periodVisits.length : allVisits.length,
      periodCompletedVisits: rangeFilter
        ? periodVisits.filter(v => v.consultationStatus === 'completed').length
        : allVisits.filter(v => v.consultationStatus === 'completed').length,
      periodPendingVisits: rangeFilter
        ? periodVisits.filter(v => v.consultationStatus !== 'completed').length
        : allVisits.filter(v => v.consultationStatus !== 'completed').length,
      periodTotalIpd: rangeFilter ? periodIpds.length : activeIpds.length
    };

    res.status(200).json({
      doctors: trackingList,
      summary: summaryTotals,
      hospital: {
        name: hospitalSettings?.hospitalName || hospitalDoc?.name || 'Hospital',
        heading: hospitalSettings?.hospitalHeading || '',
        address: hospitalSettings?.address || '',
        phone: Array.isArray(hospitalSettings?.mobileNumbers) ? hospitalSettings.mobileNumbers.filter(Boolean).join(', ') : ''
      },
      reportPeriod: {
        period: resolvedPeriod,
        fromDate: resolvedFrom || null,
        toDate: resolvedTo || null,
        isFiltered: Boolean(rangeFilter)
      }
    });
  } catch (error) {
    console.error('Get Doctor Tracking Error:', error);
    res.status(500).json({ message: 'Server error loading doctor tracking data' });
  }
};

// @desc    Get detailed doctor tracking (medicines given & qty, lab requests daily breakdown) with date filters
// @route   GET /api/admin/doctor-tracking/:doctorId/details
// @access  Private/Admin
const getDoctorDetailedTracking = async (req, res) => {
  try {
    const { doctorId } = req.params;
    const { fromDate, toDate, fromTime, toTime, preset } = req.query;

    const doctor = await User.findOne(hospitalFilter(req, { _id: doctorId })).select('-password -currentSessionId');
    if (!doctor) {
      return res.status(404).json({ message: 'Doctor not found' });
    }

    const parseTimeParts = (tStr, fallbackH, fallbackM, fallbackS, fallbackMs) => {
      if (!tStr || !/^\d{2}:\d{2}$/.test(String(tStr).trim())) return { h: fallbackH, m: fallbackM, s: fallbackS, ms: fallbackMs };
      const [hh, mm] = String(tStr).trim().split(':').map(Number);
      return { h: hh, m: mm, s: fallbackS, ms: fallbackMs };
    };
    const startT = parseTimeParts(fromTime, 0, 0, 0, 0);
    const endT = parseTimeParts(toTime, 23, 59, 59, 999);

    // Build date & time filter
    let dateFilter = {};
    const now = new Date();
    
    if (preset === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), startT.h, startT.m, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endT.h, endT.m, 59, 999);
      dateFilter = { $gte: start, $lte: end };
    } else if (preset === '7days') {
      const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      start.setHours(startT.h, startT.m, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endT.h, endT.m, 59, 999);
      dateFilter = { $gte: start, $lte: end };
    } else if (preset === '1month') {
      const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      start.setHours(startT.h, startT.m, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endT.h, endT.m, 59, 999);
      dateFilter = { $gte: start, $lte: end };
    } else if (fromDate || toDate || fromTime || toTime) {
      dateFilter = {};
      const baseFromDate = fromDate || now.toISOString().split('T')[0];
      const baseToDate = toDate || baseFromDate;
      if (fromDate || fromTime) {
        const hh = String(startT.h).padStart(2, '0');
        const mm = String(startT.m).padStart(2, '0');
        dateFilter.$gte = new Date(`${baseFromDate}T${hh}:${mm}:00.000+05:30`);
      }
      if (toDate || toTime) {
        const hh = String(endT.h).padStart(2, '0');
        const mm = String(endT.m).padStart(2, '0');
        dateFilter.$lte = new Date(`${baseToDate}T${hh}:${mm}:59.999+05:30`);
      }
    }

    const prescriptionQuery = hospitalFilter(req, { doctorId });
    if (Object.keys(dateFilter).length > 0) {
      prescriptionQuery.createdAt = dateFilter;
    }

    const labRequestQuery = hospitalFilter(req, { doctorId });
    if (Object.keys(dateFilter).length > 0) {
      labRequestQuery.bookingDate = dateFilter;
    }

    const visitQuery = hospitalFilter(req, { doctorId });
    if (Object.keys(dateFilter).length > 0) {
      visitQuery.registrationDate = dateFilter;
    }

    // Query Prescriptions, LabRequests, and Visits concurrently
    const [prescriptions, labRequests, visits] = await Promise.all([
      Prescription.find(prescriptionQuery)
        .populate('patientId', 'patientName uhid mobile gender')
        .sort({ createdAt: -1 }),
      LabRequest.find(labRequestQuery)
        .populate('patientId', 'patientName uhid mobile gender')
        .sort({ bookingDate: -1, createdAt: -1 }),
      Visit.find(visitQuery)
        .select('consultationStatus registrationDate createdAt registrationNumber patientId opdFee netOpdFee paidAmount paymentStatus paymentMode splitPayments isRefunded visitType revisitType')
        .populate('patientId', 'patientName uhid mobile gender')
        .sort({ registrationDate: -1 })
    ]);

    // Fetch LabBills for these lab requests and LabTest catalog prices as fallback
    const labRequestIds = labRequests.map((r) => r._id);
    const [labBillsForReqs, catalogTests] = await Promise.all([
      labRequestIds.length > 0
        ? LabBill.find({ labRequestId: { $in: labRequestIds } }).lean()
        : Promise.resolve([]),
      LabTest.find({
        $or: [
          ...(req.user?.hospitalId ? [{ hospitalId: req.user.hospitalId }] : []),
          { hospitalId: null }
        ]
      }).select('title test totalAmount basePrice').lean()
    ]);

    const billByReqId = new Map();
    labBillsForReqs.forEach((b) => {
      if (b.labRequestId) billByReqId.set(String(b.labRequestId), b);
    });

    const catalogPriceMap = new Map();
    catalogTests.forEach((ct) => {
      const price = Number(ct.totalAmount ?? ct.basePrice ?? 0);
      if (ct.title) catalogPriceMap.set(ct.title.trim().toLowerCase(), price);
      if (ct.test) catalogPriceMap.set(ct.test.trim().toLowerCase(), price);
    });

    // 1. Medicines aggregation: { name, dosageForm, strength, totalQty, prescriptionCount, dosageSummary }
    const medicineMap = new Map();
    let totalMedicinesGiven = 0;

    prescriptions.forEach((pres) => {
      (pres.medicines || []).forEach((med) => {
        const rawName = (med.medicine || '').trim();
        if (!rawName) return;
        const key = rawName.toLowerCase();
        const qty = Number(med.qty) || 1;
        totalMedicinesGiven += qty;

        if (!medicineMap.has(key)) {
          medicineMap.set(key, {
            medicineName: rawName,
            dosageForm: med.dosageForm || 'Tablet',
            strength: med.strength || '',
            totalQty: 0,
            prescriptionCount: 0,
            dosageSummary: med.duration ? `${med.dose || ''} (${med.duration})` : (med.dose || '-')
          });
        }
        const item = medicineMap.get(key);
        item.totalQty += qty;
        item.prescriptionCount += 1;
        if (!item.strength && med.strength) item.strength = med.strength;
      });
    });

    const medicineList = Array.from(medicineMap.values()).sort((a, b) => b.totalQty - a.totalQty);

    // 2. Lab requests aggregation:
    // Daily breakdown: Map date string (YYYY-MM-DD) -> { date, requestCount, testsCount, testsSummary }
    const dailyLabMap = new Map();
    let totalTestsGiven = 0;

    labRequests.forEach((reqItem) => {
      const bDate = reqItem.bookingDate || reqItem.createdAt;
      const dateKey = bDate ? new Date(bDate).toISOString().slice(0, 10) : 'Unknown';
      const testsCount = (reqItem.tests || []).length;
      totalTestsGiven += testsCount;

      if (!dailyLabMap.has(dateKey)) {
        dailyLabMap.set(dateKey, {
          date: dateKey,
          requestCount: 0,
          testsCount: 0,
          testsSummary: []
        });
      }
      const dayData = dailyLabMap.get(dateKey);
      dayData.requestCount += 1;
      dayData.testsCount += testsCount;
      (reqItem.tests || []).forEach(t => {
        if (t && !dayData.testsSummary.includes(t)) {
          dayData.testsSummary.push(t);
        }
      });
    });

    const dailyLabList = Array.from(dailyLabMap.values()).sort((a, b) => b.date.localeCompare(a.date));

    // Summary of top tests with prices
    const testFrequencyMap = new Map();
    const labTestDetails = [];
    let totalLabAmount = 0;

    labRequests.forEach((reqItem) => {
      const reqBill = billByReqId.get(String(reqItem._id));
      const billDetails = Array.isArray(reqBill?.testDetails) ? reqBill.testDetails : [];
      const bDate = reqItem.bookingDate || reqItem.createdAt;
      const patName = reqItem.patientId?.patientName || 'Patient';
      const patUhid = reqItem.patientId?.uhid || '';

      (reqItem.tests || []).forEach((t) => {
        const testName = (t || '').trim();
        if (!testName) return;

        const lower = testName.toLowerCase();
        const matchedDetail = billDetails.find((bd) => (bd.name || '').trim().toLowerCase() === lower);
        const unitPrice = matchedDetail
          ? Number(matchedDetail.totalAmount ?? matchedDetail.basePrice ?? 0)
          : (catalogPriceMap.get(lower) || 0);

        totalLabAmount += unitPrice;

        const existing = testFrequencyMap.get(testName) || { testName, count: 0, totalPrice: 0 };
        existing.count += 1;
        existing.totalPrice = Number((existing.totalPrice + unitPrice).toFixed(2));
        testFrequencyMap.set(testName, existing);

        labTestDetails.push({
          date: bDate,
          labId: reqItem.labId || '',
          patientName: patName,
          uhid: patUhid,
          testName,
          price: Number(unitPrice.toFixed(2)),
          paymentStatus: reqBill?.paymentStatus || 'Unpaid'
        });
      });
    });

    const topTests = Array.from(testFrequencyMap.values())
      .map((item) => ({
        testName: item.testName,
        count: item.count,
        unitPrice: item.count > 0 ? Number((item.totalPrice / item.count).toFixed(2)) : 0,
        totalPrice: item.totalPrice
      }))
      .sort((a, b) => b.totalPrice - a.totalPrice || b.count - a.count);

    // 4. Amount collected for this doctor broken down by Cash, UPI, Debit Card, Credit Card
    const paymentCollection = { cash: 0, upi: 0, debitCard: 0, creditCard: 0, other: 0, total: 0 };
    const addCollectedByMode = (modeStr, amt) => {
      const n = Number(amt || 0);
      if (n <= 0 || Number.isNaN(n)) return;
      const m = String(modeStr || 'Cash').trim().toLowerCase();
      if (m.includes('debit')) paymentCollection.debitCard += n;
      else if (m.includes('credit') && m.includes('card')) paymentCollection.creditCard += n;
      else if (m === 'credit') paymentCollection.creditCard += n;
      else if (m.includes('upi') || m.includes('gpay') || m.includes('phonepe') || m.includes('paytm') || m.includes('qr')) paymentCollection.upi += n;
      else if (m.includes('cash')) paymentCollection.cash += n;
      else paymentCollection.other += n;
      paymentCollection.total += n;
    };

    visits.forEach((v) => {
      if (v.isRefunded || v.paymentStatus === 'Refunded' || v.paymentStatus === 'Not Paid') return;
      if (String(v.visitType || '').toLowerCase() === 'lab') return; // Lab visits counted via LabBill below
      const fee = Number(v.paidAmount !== undefined && v.paidAmount > 0 ? v.paidAmount : (v.netOpdFee ?? v.opdFee ?? 0));
      if (fee <= 0) return;
      const sp = v.splitPayments;
      if (v.paymentMode === 'Split' && sp && (Number(sp.amount1 || 0) > 0 || Number(sp.amount2 || 0) > 0)) {
        addCollectedByMode(sp.mode1 || 'Cash', sp.amount1);
        addCollectedByMode(sp.mode2 || 'UPI', sp.amount2);
      } else if (v.paymentMode && String(v.paymentMode).toLowerCase() !== 'credit' && String(v.paymentMode).toLowerCase() !== 'pending') {
        addCollectedByMode(v.paymentMode, fee);
      } else if (v.paymentStatus === 'Paid' || v.paymentStatus === 'Partial') {
        addCollectedByMode('Cash', fee);
      }
    });

    const doctorLabBills = await LabBill.find(hospitalFilter(req, {
      status: { $ne: 'Cancelled' },
      $or: [
        { doctorId },
        ...(labRequestIds.length > 0 ? [{ labRequestId: { $in: labRequestIds } }] : [])
      ],
      ...(Object.keys(dateFilter).length > 0 ? { createdAt: dateFilter } : {})
    })).lean();

    doctorLabBills.forEach((lb) => {
      if (Array.isArray(lb.payments) && lb.payments.length > 0) {
        lb.payments.forEach((p) => addCollectedByMode(p.paymentMethod || 'Cash', p.amount));
      } else if (Number(lb.paidAmount || 0) > 0) {
        addCollectedByMode(lb.paymentMode || 'Cash', lb.paidAmount);
      }
    });

    Object.keys(paymentCollection).forEach((k) => {
      paymentCollection[k] = Number(paymentCollection[k].toFixed(2));
    });

    const opdConsultations = visits
      .filter((v) => String(v.visitType || '').toLowerCase() !== 'lab')
      .map((v) => {
        const feeAmt = (v.isRefunded || v.paymentStatus === 'Refunded' || v.paymentStatus === 'Not Paid')
          ? 0
          : Number(v.paidAmount !== undefined && v.paidAmount > 0 ? v.paidAmount : (v.netOpdFee ?? v.opdFee ?? 0));
        return {
          _id: v._id,
          registrationNumber: v.registrationNumber || '-',
          registrationDate: v.registrationDate || v.createdAt,
          patientName: v.patientId?.patientName || 'Patient',
          uhid: v.patientId?.uhid || '',
          mobile: v.patientId?.mobile || '',
          visitType: v.visitType || 'OPD',
          revisitType: v.revisitType || '',
          consultationStatus: v.consultationStatus || 'pending',
          paymentMode: v.paymentMode || 'Cash',
          paymentStatus: v.paymentStatus || 'Paid',
          amount: Number(feeAmt.toFixed(2))
        };
      });
    const totalOpdAmount = Number(opdConsultations.reduce((sum, c) => sum + Number(c.amount || 0), 0).toFixed(2));

    res.status(200).json({
      doctor,
      paymentCollection,
      metrics: {
        totalPrescriptions: prescriptions.length,
        totalMedicinesUnique: medicineList.length,
        totalMedicinesQuantity: totalMedicinesGiven,
        totalLabRequests: labRequests.length,
        totalTestsPrescribed: totalTestsGiven,
        totalLabAmount: Number(totalLabAmount.toFixed(2)),
        totalOpdConsultations: opdConsultations.length,
        totalOpdAmount,
        totalVisits: visits.length,
        completedVisits: visits.filter(v => v.consultationStatus === 'completed').length,
        pendingVisits: visits.filter(v => v.consultationStatus !== 'completed').length
      },
      medicines: medicineList,
      dailyLabRequests: dailyLabList,
      topTests,
      labTestDetails,
      opdConsultations,
      recentPrescriptions: prescriptions.slice(0, 15),
      recentLabRequests: labRequests.slice(0, 20)
    });
  } catch (error) {
    console.error('Get Doctor Detailed Tracking Error:', error);
    res.status(500).json({ message: 'Server error loading doctor tracking details' });
  }
};

const getPaymentDetails = async (req, res) => {
  try {
    const filter = hospitalFilter(req);
    const { period = 'today', date, startDate, endDate, startTime, endTime, source = 'all', startIso, endIso } = req.query;

    const parseTimeParts = (tStr, defH, defM) => {
      if (tStr && /^\d{1,2}:\d{2}$/.test(String(tStr).trim())) {
        const [h, m] = String(tStr).trim().split(':').map(Number);
        if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return [h, m];
      }
      return [defH, defM];
    };
    const [sH, sM] = parseTimeParts(startTime, 0, 0);
    const [eH, eM] = parseTimeParts(endTime, 23, 59);

    const now = new Date();
    let startBoundary = null;
    let endBoundary = null;

    const parsedStartIso = startIso ? new Date(startIso) : null;
    const parsedEndIso = endIso ? new Date(endIso) : null;
    const hasStartIso = Boolean(parsedStartIso && !isNaN(parsedStartIso.getTime()));
    const hasEndIso = Boolean(parsedEndIso && !isNaN(parsedEndIso.getTime()));
    if (hasStartIso || hasEndIso) {
      if (hasStartIso) startBoundary = parsedStartIso;
      if (hasEndIso) endBoundary = parsedEndIso;
    } else if (period === 'today') {
      startBoundary = new Date(now.getFullYear(), now.getMonth(), now.getDate(), sH, sM, 0, 0);
      endBoundary = new Date(now.getFullYear(), now.getMonth(), now.getDate(), eH, eM, 59, 999);
    } else if (period === 'yesterday') {
      const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      startBoundary = new Date(y.getFullYear(), y.getMonth(), y.getDate(), sH, sM, 0, 0);
      endBoundary = new Date(y.getFullYear(), y.getMonth(), y.getDate(), eH, eM, 59, 999);
    } else if (period === 'single' && date) {
      const [yy, mm, dd] = String(date).split('-').map(Number);
      if (yy && mm && dd) {
        startBoundary = new Date(yy, mm - 1, dd, sH, sM, 0, 0);
        endBoundary = new Date(yy, mm - 1, dd, eH, eM, 59, 999);
      }
    } else if (period === 'weekly') {
      const w = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      startBoundary = new Date(w.getFullYear(), w.getMonth(), w.getDate(), 0, 0, 0, 0);
      endBoundary = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (period === 'monthly') {
      startBoundary = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      endBoundary = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (period === 'custom') {
      if (startDate) {
        const [yy, mm, dd] = String(startDate).split('-').map(Number);
        if (yy && mm && dd) startBoundary = new Date(yy, mm - 1, dd, sH, sM, 0, 0);
      }
      if (endDate) {
        const [yy, mm, dd] = String(endDate).split('-').map(Number);
        if (yy && mm && dd) endBoundary = new Date(yy, mm - 1, dd, eH, eM, 59, 999);
      }
    }

    const inDateRange = (dVal) => {
      if (!startBoundary && !endBoundary) return true;
      const d = new Date(dVal || Date.now());
      if (isNaN(d.getTime())) return false;
      if (startBoundary && d < startBoundary) return false;
      if (endBoundary && d > endBoundary) return false;
      return true;
    };

    const classifyMode = (modeStr) => {
      const m = String(modeStr || '').toLowerCase();
      if (m.includes('upi')) return 'upi';
      if (m.includes('cash')) return 'cash';
      if (m.includes('debit')) return 'debitCard';
      if (m.includes('credit')) return 'creditCard';
      return 'other';
    };

    const AdvancePayment = require('../models/AdvancePayment');
    const [bills, allVisits, labBills, pharmacyBills, advancePayments, labTestCatalog, hospitalDoctors] = await Promise.all([
      Billing.find({ ...filter, status: { $ne: 'Cancelled' } })
        .populate('patientId', 'patientName uhid mobile')
        .lean(),
      Visit.find(filter)
        .populate('patientId', 'patientName uhid mobile')
        .populate('doctorId', 'doctorName username')
        .lean(),
      LabBill.find(filter)
        .populate('patientId', 'patientName uhid mobile')
        .populate('doctorId', 'doctorName username')
        .lean(),
      PharmacyBill.find({ ...filter, status: { $ne: 'Cancelled' } })
        .populate('patientId', 'patientName uhid mobile')
        .lean(),
      AdvancePayment.find(filter)
        .populate('patientId', 'patientName uhid mobile')
        .lean(),
      LabTest.find(filter).select('testName category').lean(),
      User.find({
        ...filter,
        isActive: { $ne: false },
        $or: [
          { role: { $in: ['doctor', 'nursing', 'clinic', 'Doctor'] } },
          { doctorName: { $exists: true, $ne: '' } }
        ]
      }).select('doctorName username department role').sort({ doctorName: 1, username: 1 }).lean()
    ]);

    const allDoctorsList = Array.from(new Set(
      (hospitalDoctors || [])
        .map((d) => {
          const raw = String(d.doctorName || d.username || '').trim();
          if (!raw) return '';
          return /^dr\.?\s/i.test(raw) ? raw : `Dr. ${raw}`;
        })
        .filter(Boolean)
    )).sort();

    const labTestCategoryMap = new Map();
    (labTestCatalog || []).forEach((lt) => {
      const nameKey = String(lt.testName || '').trim().toLowerCase();
      const cat = String(lt.category || '').trim().toUpperCase();
      if (nameKey && cat) labTestCategoryMap.set(nameKey, cat);
    });
    const normalizeLabCat = (rawCat, itemName) => {
      let cat = String(rawCat || '').trim().toUpperCase();
      if (!cat && itemName) {
        cat = labTestCategoryMap.get(String(itemName).trim().toLowerCase()) || '';
      }
      if (cat === 'DIGITAL X-RAY' || cat === 'DIGITAL X RAY') cat = 'DIGITAL XRAY';
      return cat;
    };

    const billedSourceIds = new Set();
    const billedLabNos = new Set();
    bills.forEach((b) => {
      (b.items || []).forEach((it) => {
        if (it.sourceId) billedSourceIds.add(String(it.sourceId));
      });
      if (b.billNo) billedSourceIds.add(String(b.billNo));
      if (b.invoiceNo) billedSourceIds.add(String(b.invoiceNo));
    });

    const transactions = [];

    // 1. LabBill payments (received money)
    labBills.forEach((lb) => {
      if (lb.billNo) billedLabNos.add(String(lb.billNo));
      if (lb.labId) billedLabNos.add(String(lb.labId));

      // Exclude credit bills for lab (unpaid / partial / due > 0) and IPD patient lab bills from Payment Collection Ledger
      const isIpdLab = Boolean(lb.isIpd || lb.ipdNumber || lb.admissionId);
      const isLabCreditBill = Number(lb.dueAmount || 0) > 0 || lb.paymentStatus === 'Unpaid' || lb.paymentStatus === 'Partial';
      if (isLabCreditBill || (source !== 'credit' && isIpdLab)) return;

      const patName = lb.patientId?.patientName || 'Patient';
      const uhid = lb.patientId?.uhid || '';
      const docName = lb.doctorId?.doctorName || lb.doctorId?.username || '';
      const refNo = lb.billNo || (lb.labId ? `LAB${lb.labId}` : String(lb._id).slice(-6));
      const rawItems = (Array.isArray(lb.testDetails) && lb.testDetails.length > 0)
        ? lb.testDetails
        : (Array.isArray(lb.items) ? lb.items : []);
      const serviceCategories = Array.from(
        new Set(
          rawItems
            .map(it => normalizeLabCat(it?.category, it?.name || it?.testName || it?.itemName))
            .filter(Boolean)
        )
      );
      const effectiveServiceCategories = serviceCategories.length > 0 ? serviceCategories : ['LAB'];

      if (Array.isArray(lb.payments) && lb.payments.length > 0) {
        lb.payments.forEach((p, idx) => {
          const amt = Number(p.amount || 0);
          if (amt <= 0) return;
          const dt = p.date || lb.createdAt;
          if (!inDateRange(dt)) return;
          const bucket = classifyMode(p.paymentMethod);
          const isCreditCol = Boolean(lb.isIpd || idx > 0 || /credit|due/i.test(p.remarks || ''));
          transactions.push({
            id: `lab_${lb._id}_${idx}`,
            date: dt,
            source: 'Lab',
            serviceCategories: effectiveServiceCategories,
            referenceNo: refNo,
            patientName: patName,
            uhid,
            doctorName: docName ? `Dr. ${docName}` : '-',
            paymentMode: p.paymentMethod || 'Cash',
            isCreditCollection: isCreditCol,
            cashAmount: bucket === 'cash' ? amt : 0,
            upiAmount: bucket === 'upi' ? amt : 0,
            debitCardAmount: bucket === 'debitCard' ? amt : 0,
            creditCardAmount: bucket === 'creditCard' ? amt : 0,
            otherAmount: bucket === 'other' ? amt : 0,
            totalAmount: amt
          });
        });
      } else if (Number(lb.paidAmount || 0) > 0 && inDateRange(lb.createdAt)) {
        const amt = Number(lb.paidAmount || 0);
        transactions.push({
          id: `lab_${lb._id}`,
          date: lb.createdAt,
          source: 'Lab',
          serviceCategories: effectiveServiceCategories,
          referenceNo: refNo,
          patientName: patName,
          uhid,
          doctorName: docName ? `Dr. ${docName}` : '-',
          paymentMode: 'Cash',
          isCreditCollection: Boolean(lb.isIpd),
          cashAmount: amt,
          upiAmount: 0,
          debitCardAmount: 0,
          creditCardAmount: 0,
          otherAmount: 0,
          totalAmount: amt
        });
      }
    });

    // 2. Reception OPD Visit payments (not already counted inside Billing, and excluding Lab visits counted via LabBill)
    allVisits.forEach((v) => {
      if (v.visitType === 'Lab' || v.slot === 'Lab Walk-in' || (v.department && v.department.toLowerCase().includes('lab'))) {
        return;
      }
      const isAlreadyInBill = billedSourceIds.has(String(v._id)) || (v.billNumber && billedSourceIds.has(String(v.billNumber)));
      if (isAlreadyInBill) return;

      let netPaid = 0;
      if (v.paymentStatus === 'Paid') {
        netPaid = Number(v.netOpdFee || 0);
      } else if (v.paymentStatus === 'Refunded' || v.isRefunded) {
        const paidFee = Number(v.netOpdFee || 0);
        const refAmt = v.refundAmount !== undefined && v.refundAmount !== null ? Number(v.refundAmount) : paidFee;
        netPaid = Math.max(0, paidFee - refAmt);
      }
      if (netPaid <= 0) return;

      const dt = v.registrationDate || v.createdAt;
      if (!inDateRange(dt)) return;

      let cashAmt = 0;
      let upiAmt = 0;
      let debitCardAmt = 0;
      let creditCardAmt = 0;
      let otherAmt = 0;

      if (Array.isArray(v.mixedPayments) && v.mixedPayments.length > 0) {
        v.mixedPayments.forEach((mp) => {
          const a = Number(mp.amount || 0);
          if (a <= 0) return;
          const b = classifyMode(mp.mode || mp.method);
          if (b === 'cash') cashAmt += a;
          else if (b === 'upi') upiAmt += a;
          else if (b === 'debitCard') debitCardAmt += a;
          else if (b === 'creditCard') creditCardAmt += a;
          else otherAmt += a;
        });
      } else if (v.splitPayments && (Number(v.splitPayments.cash || 0) > 0 || Number(v.splitPayments.upi || 0) > 0)) {
        cashAmt = Number(v.splitPayments.cash || 0);
        upiAmt = Number(v.splitPayments.upi || 0);
      } else {
        const b = classifyMode(v.paymentMode || 'Cash');
        if (b === 'cash') cashAmt = netPaid;
        else if (b === 'upi') upiAmt = netPaid;
        else if (b === 'debitCard') debitCardAmt = netPaid;
        else if (b === 'creditCard') creditCardAmt = netPaid;
        else otherAmt = netPaid;
      }

      const rawSum = cashAmt + upiAmt + debitCardAmt + creditCardAmt + otherAmt;
      if (rawSum <= 0) {
        cashAmt = netPaid;
      } else if (Math.abs(rawSum - netPaid) > 0.01 && rawSum > 0) {
        const ratio = netPaid / rawSum;
        cashAmt = Number((cashAmt * ratio).toFixed(2));
        upiAmt = Number((upiAmt * ratio).toFixed(2));
        debitCardAmt = Number((debitCardAmt * ratio).toFixed(2));
        creditCardAmt = Number((creditCardAmt * ratio).toFixed(2));
        otherAmt = Number((otherAmt * ratio).toFixed(2));
      }

      const docName = v.doctorId?.doctorName || v.doctorId?.username || '';
      transactions.push({
        id: `opd_${v._id}`,
        date: dt,
        source: 'OPD',
        referenceNo: v.billNumber || v.registrationNumber || '-',
        patientName: v.patientId?.patientName || 'Patient',
        uhid: v.patientId?.uhid || v.uhid || '',
        doctorName: docName ? `Dr. ${docName}` : '-',
        paymentMode: v.paymentMode || 'Cash',
        cashAmount: Number(cashAmt.toFixed(2)),
        upiAmount: Number(upiAmt.toFixed(2)),
        debitCardAmount: Number(debitCardAmt.toFixed(2)),
        creditCardAmount: Number(creditCardAmt.toFixed(2)),
        otherAmount: Number(otherAmt.toFixed(2)),
        totalAmount: Number(netPaid.toFixed(2))
      });
    });

    // 3. General Billing payments (OPD / Lab / IPD / General)
    bills.forEach((b) => {
      // Avoid double counting LabBills already processed above
      if (b.billType === 'Lab' && ((b.billNo && billedLabNos.has(String(b.billNo))) || (b.invoiceNo && billedLabNos.has(String(b.invoiceNo))))) {
        return;
      }
      if (Number(b.amountPaid || 0) <= 0 && (!Array.isArray(b.payments) || b.payments.length === 0)) return;

      const mappedSource = b.billType === 'Lab' ? 'Lab' : (b.billType === 'OPD' ? 'OPD' : 'IPD / Billing');
      if (mappedSource === 'Lab' && (
        Number(b.dueAmount || 0) > 0 ||
        b.paymentStatus === 'Unpaid' ||
        b.paymentStatus === 'Partial' ||
        (source !== 'credit' && (b.isIpd || b.ipdNumber || b.admissionId))
      )) {
        return;
      }
      const billLabCats = mappedSource === 'Lab'
        ? Array.from(new Set((Array.isArray(b.items) ? b.items : []).map(it => normalizeLabCat(it?.category, it?.itemName || it?.name)).filter(Boolean)))
        : [];
      const effectiveBillLabCats = mappedSource === 'Lab' ? (billLabCats.length > 0 ? billLabCats : ['LAB']) : undefined;
      const patName = b.patientId?.patientName || b.patientDetails?.patientName || 'Patient';
      const uhid = b.patientId?.uhid || b.patientDetails?.uhid || '';
      const refNo = b.invoiceNo || b.billNo || String(b._id).slice(-6);

      if (Array.isArray(b.payments) && b.payments.length > 0) {
        b.payments.forEach((p, idx) => {
          const amt = Number(p.amount || 0);
          if (amt <= 0) return;
          const dt = p.date || b.billDate || b.createdAt;
          if (!inDateRange(dt)) return;
          const bucket = classifyMode(p.paymentMode);
          transactions.push({
            id: `bill_${b._id}_${idx}`,
            date: dt,
            source: mappedSource,
            ...(effectiveBillLabCats ? { serviceCategories: effectiveBillLabCats } : {}),
            referenceNo: refNo,
            patientName: patName,
            uhid,
            doctorName: b.doctorName || '-',
            paymentMode: p.paymentMode || 'Cash',
            cashAmount: bucket === 'cash' ? amt : 0,
            upiAmount: bucket === 'upi' ? amt : 0,
            debitCardAmount: bucket === 'debitCard' ? amt : 0,
            creditCardAmount: bucket === 'creditCard' ? amt : 0,
            otherAmount: bucket === 'other' ? amt : 0,
            totalAmount: amt
          });
        });
      } else {
        const dt = b.billDate || b.createdAt;
        if (!inDateRange(dt)) return;
        const paid = Number(b.amountPaid || 0);
        if (paid <= 0) return;
        let cashAmt = 0;
        let upiAmt = 0;
        let debitCardAmt = 0;
        let creditCardAmt = 0;
        let otherAmt = 0;
        if (Array.isArray(b.mixedPayments) && b.mixedPayments.length > 0) {
          b.mixedPayments.forEach((mp) => {
            const a = Number(mp.amount || 0);
            const bucket = classifyMode(mp.mode);
            if (bucket === 'cash') cashAmt += a;
            else if (bucket === 'upi') upiAmt += a;
            else if (bucket === 'debitCard') debitCardAmt += a;
            else if (bucket === 'creditCard') creditCardAmt += a;
            else otherAmt += a;
          });
        } else {
          const bucket = classifyMode(b.paymentMode || 'Cash');
          if (bucket === 'cash') cashAmt = paid;
          else if (bucket === 'upi') upiAmt = paid;
          else if (bucket === 'debitCard') debitCardAmt = paid;
          else if (bucket === 'creditCard') creditCardAmt = paid;
          else otherAmt = paid;
        }
        transactions.push({
          id: `bill_${b._id}`,
          date: dt,
          source: mappedSource,
          ...(effectiveBillLabCats ? { serviceCategories: effectiveBillLabCats } : {}),
          referenceNo: refNo,
          patientName: patName,
          uhid,
          doctorName: b.doctorName || '-',
          paymentMode: b.paymentMode || 'Cash',
          cashAmount: Number(cashAmt.toFixed(2)),
          upiAmount: Number(upiAmt.toFixed(2)),
          debitCardAmount: Number(debitCardAmt.toFixed(2)),
          creditCardAmount: Number(creditCardAmt.toFixed(2)),
          otherAmount: Number(otherAmt.toFixed(2)),
          totalAmount: Number(paid.toFixed(2))
        });
      }
    });

    // 4. Pharmacy Billing payments & medicine breakdown
    const pharmacyMedicineMap = new Map();
    let totalPharmacyMedicinesQty = 0;

    pharmacyBills.forEach((pb) => {
      const paid = Number(pb.paidAmount || 0);
      if (paid <= 0) return;
      const dt = pb.billDate || pb.createdAt;
      if (!inDateRange(dt)) return;

      let cashAmt = 0;
      let upiAmt = 0;
      let debitCardAmt = 0;
      let creditCardAmt = 0;
      let otherAmt = 0;

      if (Array.isArray(pb.mixedPayments) && pb.mixedPayments.length > 0) {
        pb.mixedPayments.forEach((mp) => {
          const a = Number(mp.amount || 0);
          if (a <= 0) return;
          const b = classifyMode(mp.method);
          if (b === 'cash') cashAmt += a;
          else if (b === 'upi') upiAmt += a;
          else if (b === 'debitCard') debitCardAmt += a;
          else if (b === 'creditCard') creditCardAmt += a;
          else otherAmt += a;
        });
      } else {
        const b = classifyMode(pb.paymentMethod || 'Cash');
        if (b === 'cash') cashAmt = paid;
        else if (b === 'upi') upiAmt = paid;
        else if (b === 'debitCard') debitCardAmt = paid;
        else if (b === 'creditCard') creditCardAmt = paid;
        else otherAmt = paid;
      }

      const rawSum = cashAmt + upiAmt + debitCardAmt + creditCardAmt + otherAmt;
      if (rawSum <= 0) {
        cashAmt = paid;
      } else if (Math.abs(rawSum - paid) > 0.01 && rawSum > 0) {
        const ratio = paid / rawSum;
        cashAmt = Number((cashAmt * ratio).toFixed(2));
        upiAmt = Number((upiAmt * ratio).toFixed(2));
        debitCardAmt = Number((debitCardAmt * ratio).toFixed(2));
        creditCardAmt = Number((creditCardAmt * ratio).toFixed(2));
        otherAmt = Number((otherAmt * ratio).toFixed(2));
      }

      const itemsList = (pb.items || []).map((it) => {
        const netQty = Math.max(0, Number(it.quantity || 0) - Number(it.returnedQty || 0));
        const amt = Number(it.amount || 0);
        const name = (it.itemName || '').trim() || 'Medicine';
        if (netQty > 0) {
          totalPharmacyMedicinesQty += netQty;
          const key = name.toLowerCase();
          const prev = pharmacyMedicineMap.get(key) || {
            medicineName: name,
            totalQty: 0,
            billsCount: 0,
            totalAmount: 0
          };
          prev.totalQty += netQty;
          prev.billsCount += 1;
          prev.totalAmount = Number((prev.totalAmount + amt).toFixed(2));
          pharmacyMedicineMap.set(key, prev);
        }
        return {
          medicineName: name,
          quantity: netQty,
          unitPrice: Number(it.unitPrice || 0),
          amount: amt
        };
      });

      transactions.push({
        id: `pharm_${pb._id}`,
        date: dt,
        source: 'Pharmacy',
        referenceNo: pb.billNumber || String(pb._id).slice(-6),
        patientName: pb.patientId?.patientName || pb.customerDetails?.name || 'Walk-in Customer',
        uhid: pb.patientId?.uhid || '',
        doctorName: pb.doctorName ? (pb.doctorName.startsWith('Dr.') ? pb.doctorName : `Dr. ${pb.doctorName}`) : '-',
        paymentMode: pb.paymentMethod || 'Cash',
        cashAmount: Number(cashAmt.toFixed(2)),
        upiAmount: Number(upiAmt.toFixed(2)),
        debitCardAmount: Number(debitCardAmt.toFixed(2)),
        creditCardAmount: Number(creditCardAmt.toFixed(2)),
        otherAmount: Number(otherAmt.toFixed(2)),
        totalAmount: Number(paid.toFixed(2)),
        items: itemsList
      });
    });

    advancePayments.forEach((adv) => {
      const amt = Number(adv.amount || 0);
      if (amt <= 0) return;
      const dt = adv.createdAt || adv.date;
      if (!inDateRange(dt)) return;
      const b = classifyMode(adv.paymentMode || 'Cash');
      transactions.push({
        id: `adv_${adv._id}`,
        date: dt,
        source: 'IPD / Billing',
        referenceNo: adv.receiptNo || (adv.ipdNumber ? `ADV (${adv.ipdNumber})` : 'ADV'),
        patientName: adv.patientId?.patientName || 'Patient',
        uhid: adv.patientId?.uhid || adv.uhid || '',
        doctorName: adv.collectedByName ? `By ${adv.collectedByName}` : 'IPD Advance',
        paymentMode: adv.paymentMode || 'Cash',
        cashAmount: b === 'cash' ? amt : 0,
        upiAmount: b === 'upi' ? amt : 0,
        debitCardAmount: b === 'debitCard' ? amt : 0,
        creditCardAmount: b === 'creditCard' ? amt : 0,
        otherAmount: b === 'other' ? amt : 0,
        totalAmount: Number(amt.toFixed(2))
      });
    });

    const pharmacyMedicinesSummary = Array.from(pharmacyMedicineMap.values())
      .sort((a, b) => b.totalAmount - a.totalAmount || b.totalQty - a.totalQty);

    const filteredTransactions = transactions
      .filter((tx) => {
        if (source === 'lab') return tx.source === 'Lab';
        if (source === 'opd') return tx.source === 'OPD';
        if (source === 'pharmacy') return tx.source === 'Pharmacy';
        if (source === 'billing') return tx.source === 'IPD / Billing';
        if (source === 'credit') return Boolean(tx.isCreditCollection);
        return true;
      })
      .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

    const makeBucket = () => ({ count: 0, cash: 0, upi: 0, debitCard: 0, creditCard: 0, cashPlusUpi: 0, other: 0, total: 0 });
    const summary = {
      cashTotal: 0,
      upiTotal: 0,
      debitCardTotal: 0,
      creditCardTotal: 0,
      cashPlusUpiTotal: 0,
      otherTotal: 0,
      grandTotal: 0,
      totalCount: filteredTransactions.length,
      opd: makeBucket(),
      lab: makeBucket(),
      pharmacy: { ...makeBucket(), totalMedicinesQty: totalPharmacyMedicinesQty },
      otherBilling: makeBucket()
    };

    filteredTransactions.forEach((tx) => {
      summary.cashTotal += tx.cashAmount;
      summary.upiTotal += tx.upiAmount;
      summary.debitCardTotal += tx.debitCardAmount || 0;
      summary.creditCardTotal += tx.creditCardAmount || 0;
      summary.otherTotal += tx.otherAmount;
      summary.grandTotal += tx.totalAmount;

      const target = tx.source === 'Lab'
        ? summary.lab
        : tx.source === 'OPD'
        ? summary.opd
        : tx.source === 'Pharmacy'
        ? summary.pharmacy
        : summary.otherBilling;
      target.count += 1;
      target.cash += tx.cashAmount;
      target.upi += tx.upiAmount;
      target.debitCard += tx.debitCardAmount || 0;
      target.creditCard += tx.creditCardAmount || 0;
      target.other += tx.otherAmount;
      target.total += tx.totalAmount;
    });

    const roundBucket = (b) => {
      b.cash = Number(b.cash.toFixed(2));
      b.upi = Number(b.upi.toFixed(2));
      b.debitCard = Number(b.debitCard.toFixed(2));
      b.creditCard = Number(b.creditCard.toFixed(2));
      b.cashPlusUpi = Number((b.cash + b.upi).toFixed(2));
      b.other = Number(b.other.toFixed(2));
      b.total = Number(b.total.toFixed(2));
    };
    roundBucket(summary.opd);
    roundBucket(summary.lab);
    roundBucket(summary.pharmacy);
    roundBucket(summary.otherBilling);

    const IpdMedicine = require('../models/IpdMedicine');
    const IpdConsumable = require('../models/IpdConsumable');
    const IpdLabTest = require('../models/IpdLabTest');

    const [unbilledIpdMeds, unbilledIpdConsumables, unbilledIpdLabs] = await Promise.all([
      IpdMedicine.find({ ...filter, billed: false }).populate('patientId', 'patientName uhid').lean(),
      IpdConsumable.find({ ...filter, billed: false }).populate('patientId', 'patientName uhid').lean(),
      IpdLabTest.find({ ...filter, billed: false }).populate('patientId', 'patientName uhid').lean()
    ]);

    const ipdCreditBills = [];

    labBills.forEach((lb) => {
      const due = Math.max(0, Number(lb.dueAmount || 0));
      if (due <= 0 || !inDateRange(lb.createdAt)) return;
      ipdCreditBills.push({
        id: `credit_lab_${lb._id}`,
        date: lb.createdAt,
        source: lb.isIpd ? 'IPD Lab Credit' : 'Lab Credit',
        referenceNo: lb.billNo || lb.labId || '-',
        patientName: lb.patientId?.patientName || 'Patient',
        uhid: lb.patientId?.uhid || '',
        ipdNumber: lb.ipdNumber || '',
        totalAmount: Number(lb.totalAmount || 0),
        paidAmount: Number(lb.paidAmount || 0),
        dueAmount: due,
        status: lb.paymentStatus || 'Unpaid'
      });
    });

    bills.forEach((b) => {
      if (b.billType !== 'IPD' && b.billType !== 'BedCharge') return;
      const due = Math.max(0, Number(b.dueAmount || 0));
      if (due <= 0 || !inDateRange(b.createdAt)) return;
      ipdCreditBills.push({
        id: `credit_bill_${b._id}`,
        date: b.createdAt,
        source: 'IPD Billing Credit',
        referenceNo: b.invoiceNo || b.billNo || '-',
        patientName: b.patientName || b.patientId?.patientName || 'Patient',
        uhid: b.uhid || b.patientId?.uhid || '',
        ipdNumber: '',
        totalAmount: Number(b.grandTotal || 0),
        paidAmount: Number(b.amountPaid || 0),
        dueAmount: due,
        status: b.paymentStatus || 'Unpaid'
      });
    });

    unbilledIpdMeds.forEach((m) => {
      const amt = Number(m.totalPrice || (Number(m.unitPrice || 0) * Number(m.quantity || 1)) || 0);
      if (amt <= 0 || !inDateRange(m.createdAt)) return;
      ipdCreditBills.push({
        id: `credit_med_${m._id}`,
        date: m.createdAt,
        source: 'IPD Medicine',
        referenceNo: m.medicineName || 'Medicine',
        patientName: m.patientId?.patientName || 'Patient',
        uhid: m.patientId?.uhid || '',
        ipdNumber: '',
        totalAmount: amt,
        paidAmount: 0,
        dueAmount: amt,
        status: 'Unpaid'
      });
    });

    unbilledIpdConsumables.forEach((c) => {
      const amt = Number(c.totalPrice || (Number(c.unitPrice || 0) * Number(c.quantity || 1)) || 0);
      if (amt <= 0 || !inDateRange(c.createdAt)) return;
      ipdCreditBills.push({
        id: `credit_srv_${c._id}`,
        date: c.createdAt,
        source: 'IPD Service / Consumable',
        referenceNo: c.itemName || 'Service',
        patientName: c.patientId?.patientName || 'Patient',
        uhid: c.patientId?.uhid || '',
        ipdNumber: '',
        totalAmount: amt,
        paidAmount: 0,
        dueAmount: amt,
        status: 'Unpaid'
      });
    });

    unbilledIpdLabs.forEach((t) => {
      const amt = Number(t.testPrice || 0);
      if (amt <= 0 || !inDateRange(t.createdAt)) return;
      ipdCreditBills.push({
        id: `credit_ipdlab_${t._id}`,
        date: t.createdAt,
        source: 'IPD Lab Order',
        referenceNo: t.testName || 'Lab Test',
        patientName: t.patientId?.patientName || 'Patient',
        uhid: t.patientId?.uhid || '',
        ipdNumber: '',
        totalAmount: amt,
        paidAmount: 0,
        dueAmount: amt,
        status: 'Unpaid'
      });
    });

    ipdCreditBills.sort((a, b) => new Date(b.date) - new Date(a.date));
    const creditPendingTotal = ipdCreditBills.reduce((sum, item) => sum + Number(item.dueAmount || 0), 0);

    summary.cashTotal = Number(summary.cashTotal.toFixed(2));
    summary.upiTotal = Number(summary.upiTotal.toFixed(2));
    summary.cashPlusUpiTotal = Number((summary.cashTotal + summary.upiTotal).toFixed(2));
    summary.otherTotal = Number(summary.otherTotal.toFixed(2));
    summary.grandTotal = Number(summary.grandTotal.toFixed(2));
    summary.creditPendingTotal = Number(creditPendingTotal.toFixed(2));
    summary.creditBillsCount = ipdCreditBills.length;

    res.json({
      summary,
      transactions: filteredTransactions,
      ipdCreditBills,
      pharmacyMedicinesSummary,
      doctors: allDoctorsList
    });
  } catch (error) {
    console.error('Get Payment Details Error:', error);
    res.status(500).json({ message: 'Server error loading payment details' });
  }
};

const getPatientPaymentTrail = async (req, res) => {
  try {
    const filter = hospitalFilter(req);
    const { query = '', patientId = '', uhid = '' } = req.query;

    // 1. Search patients when query is provided without specific patientId/uhid
    if (!patientId && !uhid) {
      const q = String(query || '').trim();
      if (!q) {
        return res.status(200).json({ patients: [] });
      }
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');

      const matchedAdmissions = await IpdAdmission.find({ ...filter, ipdNumber: regex })
        .select('patientId')
        .limit(10)
        .lean();
      const admPatientIds = matchedAdmissions.map((a) => a.patientId).filter(Boolean);

      const orConds = [
        { patientName: regex },
        { uhid: regex },
        { mobile: regex }
      ];
      if (admPatientIds.length > 0) {
        orConds.push({ _id: { $in: admPatientIds } });
      }

      const patients = await Patient.find({ ...filter, $or: orConds })
        .select('patientName uhid mobile age gender')
        .sort({ createdAt: -1 })
        .limit(15)
        .lean();

      return res.status(200).json({ patients });
    }

    // 2. Load specific patient
    const patQuery = { ...filter };
    if (patientId) patQuery._id = patientId;
    else if (uhid) patQuery.uhid = String(uhid).trim();

    const patient = await Patient.findOne(patQuery)
      .select('patientName uhid mobile age gender address')
      .lean();

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    const AdvancePayment = require('../models/AdvancePayment');
    const [admissions, bills, visits, labBills, pharmacyBills, advancePayments] = await Promise.all([
      IpdAdmission.find({ ...filter, patientId: patient._id })
        .select('ipdNumber status admissionDate dischargeDate ward bedNumber')
        .sort({ createdAt: -1 })
        .lean(),
      Billing.find({ ...filter, patientId: patient._id, status: { $ne: 'Cancelled' } }).lean(),
      Visit.find({ ...filter, patientId: patient._id })
        .populate('doctorId', 'doctorName username')
        .lean(),
      LabBill.find({ ...filter, patientId: patient._id }).lean(),
      PharmacyBill.find({ ...filter, patientId: patient._id, status: { $ne: 'Cancelled' } }).lean(),
      AdvancePayment.find({ ...filter, patientId: patient._id }).lean()
    ]);

    const billedSourceIds = new Set();
    const billedBillNos = new Set();
    bills.forEach((b) => {
      (b.items || []).forEach((it) => {
        if (it.sourceId) billedSourceIds.add(String(it.sourceId));
      });
      if (b.billNo) billedBillNos.add(String(b.billNo));
      if (b.invoiceNo) billedBillNos.add(String(b.invoiceNo));
    });

    const trail = [];
    let totalBilled = 0;
    let totalPaid = 0;
    let totalAdvance = 0;

    // A. IPD Advance Payments
    advancePayments.forEach((adv) => {
      const amt = Number(adv.amount || 0);
      if (amt <= 0) return;
      totalAdvance += amt;
      totalPaid += amt;
      trail.push({
        id: `adv_${adv._id}`,
        sortOrder: 2,
        date: adv.createdAt || adv.date,
        stage: 'Record Advance',
        source: 'IPD Advance',
        referenceNo: adv.receiptNo || adv.ipdNumber || 'ADV',
        paymentMode: adv.paymentMode || 'Cash',
        billedAmount: 0,
        paidAmount: Number(amt.toFixed(2)),
        remarks: adv.remarks || (adv.ipdNumber ? `IPD: ${adv.ipdNumber}` : ''),
        recordedBy: adv.collectedByName || 'Reception'
      });
    });

    // B. Consolidated / General Billing Invoices
    bills.forEach((b) => {
      const refNo = b.invoiceNo || b.billNo || String(b._id).slice(-6);
      const billCharge = Number(b.grandTotal ?? b.totalAmount ?? 0);
      if (billCharge > 0) {
        totalBilled += billCharge;
        trail.push({
          id: `bill_charge_${b._id}`,
          sortOrder: 1,
          date: b.billDate || b.createdAt,
          stage: b.billType === 'IPD' ? 'IPD Bill Generated' : `${b.billType || 'General'} Bill Generated`,
          source: b.billType || 'Billing',
          referenceNo: refNo,
          paymentMode: '-',
          billedAmount: Number(billCharge.toFixed(2)),
          paidAmount: 0,
          remarks: b.remarks || '',
          recordedBy: b.createdByName || '-'
        });
      }

      if (Array.isArray(b.payments) && b.payments.length > 0) {
        b.payments.forEach((p, idx) => {
          const amt = Number(p.amount || 0);
          if (amt <= 0) return;
          totalPaid += amt;
          const isFinal = b.billType === 'IPD' && idx === b.payments.length - 1 && Number(b.dueAmount || 0) <= 0;
          trail.push({
            id: `bill_pay_${b._id}_${idx}`,
            sortOrder: 2,
            date: p.date || b.billDate || b.createdAt,
            stage: isFinal ? 'Final Closing Payment' : 'Bill Payment',
            source: b.billType || 'Billing',
            referenceNo: refNo,
            paymentMode: p.paymentMode || 'Cash',
            billedAmount: 0,
            paidAmount: Number(amt.toFixed(2)),
            remarks: p.remarks || '',
            recordedBy: p.collectedByName || '-'
          });
        });
      } else if (Number(b.amountPaid || 0) > 0) {
        const amt = Number(b.amountPaid || 0);
        totalPaid += amt;
        const isFinal = b.billType === 'IPD' && Number(b.dueAmount || 0) <= 0;
        trail.push({
          id: `bill_pay_${b._id}`,
          sortOrder: 2,
          date: b.billDate || b.createdAt,
          stage: isFinal ? 'Final Closing Payment' : 'Bill Payment',
          source: b.billType || 'Billing',
          referenceNo: refNo,
          paymentMode: b.paymentMode || 'Cash',
          billedAmount: 0,
          paidAmount: Number(amt.toFixed(2)),
          remarks: '',
          recordedBy: '-'
        });
      }
    });

    // C. Standalone OPD Visits (not already consolidated into Billing)
    visits.forEach((v) => {
      if (v.visitType === 'Lab' || v.slot === 'Lab Walk-in' || (v.department && v.department.toLowerCase().includes('lab'))) {
        return;
      }
      if (billedSourceIds.has(String(v._id)) || (v.billNumber && billedBillNos.has(String(v.billNumber)))) {
        return;
      }
      const fee = Number(v.netOpdFee || 0);
      const refNo = v.billNumber || v.registrationNumber || '-';
      const dt = v.registrationDate || v.createdAt;
      if (fee > 0) {
        totalBilled += fee;
        trail.push({
          id: `opd_charge_${v._id}`,
          sortOrder: 1,
          date: dt,
          stage: 'OPD Registration Fee',
          source: 'OPD',
          referenceNo: refNo,
          paymentMode: '-',
          billedAmount: Number(fee.toFixed(2)),
          paidAmount: 0,
          remarks: v.doctorId?.doctorName ? `Dr. ${v.doctorId.doctorName}` : '',
          recordedBy: 'Reception'
        });
      }
      let netPaid = 0;
      if (v.paymentStatus === 'Paid') {
        netPaid = fee;
      } else if (v.paymentStatus === 'Refunded' || v.isRefunded) {
        const refAmt = v.refundAmount !== undefined && v.refundAmount !== null ? Number(v.refundAmount) : fee;
        netPaid = Math.max(0, fee - refAmt);
      }
      if (netPaid > 0) {
        totalPaid += netPaid;
        trail.push({
          id: `opd_pay_${v._id}`,
          sortOrder: 2,
          date: dt,
          stage: 'OPD Payment',
          source: 'OPD',
          referenceNo: refNo,
          paymentMode: v.paymentMode || 'Cash',
          billedAmount: 0,
          paidAmount: Number(netPaid.toFixed(2)),
          remarks: '',
          recordedBy: 'Reception'
        });
      }
    });

    // D. Standalone Lab Bills (not already consolidated into Billing)
    labBills.forEach((lb) => {
      if ((lb.billNo && billedBillNos.has(String(lb.billNo))) || (lb.labId && billedBillNos.has(String(lb.labId)))) {
        return;
      }
      const refNo = lb.billNo || (lb.labId ? `LAB${lb.labId}` : String(lb._id).slice(-6));
      const charge = Number(lb.totalAmount ?? lb.grandTotal ?? 0);
      if (charge > 0) {
        totalBilled += charge;
        trail.push({
          id: `lab_charge_${lb._id}`,
          sortOrder: 1,
          date: lb.createdAt,
          stage: lb.isIpd ? 'Lab Bill (IPD)' : 'Lab Bill',
          source: 'Lab',
          referenceNo: refNo,
          paymentMode: '-',
          billedAmount: Number(charge.toFixed(2)),
          paidAmount: 0,
          remarks: lb.paymentStatus === 'Unpaid' ? 'Credit / Unpaid' : '',
          recordedBy: 'Lab'
        });
      }
      if (Array.isArray(lb.payments) && lb.payments.length > 0) {
        lb.payments.forEach((p, idx) => {
          const amt = Number(p.amount || 0);
          if (amt <= 0) return;
          totalPaid += amt;
          trail.push({
            id: `lab_pay_${lb._id}_${idx}`,
            sortOrder: 2,
            date: p.date || lb.createdAt,
            stage: idx === 0 ? 'Lab Payment' : 'Lab Credit Settlement',
            source: 'Lab',
            referenceNo: refNo,
            paymentMode: p.paymentMethod || 'Cash',
            billedAmount: 0,
            paidAmount: Number(amt.toFixed(2)),
            remarks: p.remarks || '',
            recordedBy: 'Reception/Lab'
          });
        });
      } else if (Number(lb.paidAmount || 0) > 0) {
        const amt = Number(lb.paidAmount || 0);
        totalPaid += amt;
        trail.push({
          id: `lab_pay_${lb._id}`,
          sortOrder: 2,
          date: lb.createdAt,
          stage: 'Lab Payment',
          source: 'Lab',
          referenceNo: refNo,
          paymentMode: 'Cash',
          billedAmount: 0,
          paidAmount: Number(amt.toFixed(2)),
          remarks: '',
          recordedBy: 'Reception/Lab'
        });
      }
    });

    // E. Pharmacy Bills
    pharmacyBills.forEach((pb) => {
      const refNo = pb.billNumber || String(pb._id).slice(-6);
      const dt = pb.billDate || pb.createdAt;
      const charge = Number(pb.grandTotal ?? pb.totalAmount ?? 0);
      if (charge > 0) {
        totalBilled += charge;
        trail.push({
          id: `pharm_charge_${pb._id}`,
          sortOrder: 1,
          date: dt,
          stage: pb.isIpd ? 'Pharmacy Bill (IPD)' : 'Pharmacy Bill',
          source: 'Pharmacy',
          referenceNo: refNo,
          paymentMode: '-',
          billedAmount: Number(charge.toFixed(2)),
          paidAmount: 0,
          remarks: `${(pb.items || []).length} item(s)`,
          recordedBy: 'Pharmacy'
        });
      }
      const paid = Number(pb.paidAmount || 0);
      if (paid > 0) {
        totalPaid += paid;
        trail.push({
          id: `pharm_pay_${pb._id}`,
          sortOrder: 2,
          date: dt,
          stage: 'Pharmacy Payment',
          source: 'Pharmacy',
          referenceNo: refNo,
          paymentMode: pb.paymentMethod || 'Cash',
          billedAmount: 0,
          paidAmount: Number(paid.toFixed(2)),
          remarks: '',
          recordedBy: 'Pharmacy'
        });
      }
    });

    // Sort chronologically (charges before payments at identical timestamp)
    trail.sort((a, b) => {
      const tDiff = new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime();
      if (tDiff !== 0) return tDiff;
      return (a.sortOrder || 0) - (b.sortOrder || 0);
    });

    let runningBalance = 0;
    const trailWithBalance = trail.map((row) => {
      runningBalance = Number((runningBalance + Number(row.billedAmount || 0) - Number(row.paidAmount || 0)).toFixed(2));
      return {
        ...row,
        runningBalance
      };
    });

    const remainingDue = Number((totalBilled - totalPaid).toFixed(2));

    res.status(200).json({
      patient,
      admissions,
      summary: {
        totalBilled: Number(totalBilled.toFixed(2)),
        totalPaid: Number(totalPaid.toFixed(2)),
        totalAdvance: Number(totalAdvance.toFixed(2)),
        remainingDue
      },
      trail: trailWithBalance
    });
  } catch (error) {
    console.error('getPatientPaymentTrail error:', error);
    res.status(500).json({ message: 'Failed to load patient payment trail', error: error.message });
  }
};

module.exports = {
  getHospitalSettings,
  createOrUpdateHospitalSettings,
  uploadLogo,
  deleteLogo,
  createUser,
  getUsers,
  updateUser,
  deleteUser,
  createDepartment,
  getDepartments,
  updateDepartment,
  deleteDepartment,
  getDoctors,
  updateDoctorAvailability,
  getDoctorAvailability,
  getHospitalTracking,
  getPaymentDetails,
  getPatientPaymentTrail,
  getDoctorTracking,
  getDoctorDetailedTracking,
  getDeleteDataPermission,
  deletePatientData,
  searchDeleteItems,
  deletePharmacyInvoice,
  deleteGeneralInvoice,
  deletePrescription,
  getPatientSummary,
  getUserLimit,
  getPatientTrackingTimeline,
  getPatientBills,
  searchBills,
  updateBillDate,
  getClinicSettingPermission,
  getClinicSettings,
  saveClinicSettings
};
