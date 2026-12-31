const HospitalSettings = require('../models/HospitalSettings');
const Hospital = require('../models/Hospital');
const { v2: cloudinary } = require('cloudinary');
const asyncHandler = require('../utils/asyncHandler');

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'df3dcum5n',
  api_key: process.env.CLOUDINARY_API_KEY || '772968243941522',
  api_secret: process.env.CLOUDINARY_API_SECRET || 'hnOybQ01s3e3AfYAmm3fBjF2TPk'
});

// @desc    Get hospital settings
// @route   GET /api/admin/hospital-settings
// @access  Private/Admin
const getHospitalSettings = asyncHandler(async (req, res) => {
  try {
    let settings = null;
    if (req.user && req.user.hospitalId) {
      settings = await HospitalSettings.findOne({ hospitalId: req.user.hospitalId });
      if (!settings) {
        const hospitalDoc = await Hospital.findById(req.user.hospitalId).select('name');
        return res.status(200).json({
          exists: false,
          data: hospitalDoc?.name
            ? { hospitalId: req.user.hospitalId, hospitalName: hospitalDoc.name }
            : null
        });
      }
    } else {
      settings = await HospitalSettings.findOne({});
    }
    
    if (!settings) {
      return res.status(200).json({
        exists: false,
        data: null
      });
    }

    const outData = settings.toObject ? settings.toObject() : { ...settings };
    if (!outData.hospitalName && req.user?.hospitalId) {
      const hospitalDoc = await Hospital.findById(req.user.hospitalId).select('name');
      if (hospitalDoc?.name) outData.hospitalName = hospitalDoc.name;
    }

    res.status(200).json({
      exists: true,
      data: outData
    });
  } catch (error) {
    console.error('Get Hospital Settings Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @desc    Create or update hospital settings
// @route   POST /api/admin/hospital-settings
// @access  Private/Admin
const createOrUpdateHospitalSettings = asyncHandler(async (req, res) => {
  try {
    const { 
      hospitalName, mobileNumbers, phoneNumbers, address, hospitalHeading, logoUrl, logoPublicId,
      alternateMobileNumber, emailAddress, website, gstNumber, panNumber, registrationNumber, dlNumber, invoiceFooterMessage,
      invoicePrefix, invoiceCounter, invoiceFormat,
      gstEnabled, gstPercentage, gstRules,
      discountEnabled, discountReasons,
      discountPercentage, discountFixedAmount, patientSpecificDiscounts,
      sdtPricingInBilling, accessDiscount, receptionSeePatientDue, receptionAccountsEnabled, dueModificationEnabled, allowInvoiceEdit,
      slipValidityDays,
      medicationGracePeriod, medicationMissedThreshold,
      letterheadImageUrl, letterheadImagePublicId, letterheadHeaderHeight, letterheadFooterHeight,
      useSystemLetterhead,
      letterheadType, customLetterheadUrl, customLetterheadPublicId, customLetterheadFileType,
      customLetterheadHeaderHeight, customLetterheadFooterHeight,
      customLetterheadLeftMargin, customLetterheadRightMargin
    } = req.body;
    
    // Process phoneNumbers structured list if provided
    let formattedPhoneNumbers = [];
    if (Array.isArray(phoneNumbers) && phoneNumbers.length > 0) {
      formattedPhoneNumbers = phoneNumbers
        .filter(p => p && p.number && String(p.number).trim().length > 0)
        .map(p => ({
          name: (p.name || '').trim(),
          number: String(p.number).trim()
        }));
    }

    let mobNums = Array.isArray(mobileNumbers) ? mobileNumbers.map(n => String(n).trim()).filter(n => n.length > 0) : [];
    if (formattedPhoneNumbers.length > 0) {
      mobNums = formattedPhoneNumbers.map(p => p.name ? `${p.name}: ${p.number}` : p.number);
    }

    // Validate required fields
    if (!hospitalName || (mobNums.length === 0 && formattedPhoneNumbers.length === 0) || !address) {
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
    
    const settingsData = {
      hospitalName,
      mobileNumbers: mobNums,
      phoneNumbers: formattedPhoneNumbers,
      address,
      hospitalHeading: hospitalHeading || '',
      logoUrl: newLogoData ? newLogoData.url : (settings ? settings.logoUrl : ''),
      logoPublicId: newLogoData ? newLogoData.publicId : (settings ? settings.logoPublicId : ''),
      letterheadImageUrl: letterheadImageUrl !== undefined ? letterheadImageUrl : (settings ? settings.letterheadImageUrl : ''),
      letterheadImagePublicId: letterheadImagePublicId !== undefined ? letterheadImagePublicId : (settings ? settings.letterheadImagePublicId : ''),
      letterheadHeaderHeight: letterheadHeaderHeight !== undefined ? Number(letterheadHeaderHeight) : (settings ? settings.letterheadHeaderHeight : 4.60),
      letterheadFooterHeight: letterheadFooterHeight !== undefined ? Number(letterheadFooterHeight) : (settings ? settings.letterheadFooterHeight : 3.40),
      useSystemLetterhead: useSystemLetterhead !== undefined ? Boolean(useSystemLetterhead) : (settings ? (settings.useSystemLetterhead !== undefined ? settings.useSystemLetterhead : true) : true),
      letterheadType: letterheadType !== undefined ? letterheadType : (settings ? (settings.letterheadType || (useSystemLetterhead === false ? 'photo' : 'system')) : 'system'),
      customLetterheadUrl: customLetterheadUrl !== undefined ? customLetterheadUrl : (settings ? (settings.customLetterheadUrl || '') : ''),
      customLetterheadPublicId: customLetterheadPublicId !== undefined ? customLetterheadPublicId : (settings ? (settings.customLetterheadPublicId || '') : ''),
      customLetterheadFileType: customLetterheadFileType !== undefined ? customLetterheadFileType : (settings ? (settings.customLetterheadFileType || 'pdf') : 'pdf'),
      customLetterheadHeaderHeight: customLetterheadHeaderHeight !== undefined ? Number(customLetterheadHeaderHeight) : (settings && settings.customLetterheadHeaderHeight !== undefined ? settings.customLetterheadHeaderHeight : 45),
      customLetterheadFooterHeight: customLetterheadFooterHeight !== undefined ? Number(customLetterheadFooterHeight) : (settings && settings.customLetterheadFooterHeight !== undefined ? settings.customLetterheadFooterHeight : 30),
      customLetterheadLeftMargin: customLetterheadLeftMargin !== undefined ? Number(customLetterheadLeftMargin) : (settings && settings.customLetterheadLeftMargin !== undefined ? settings.customLetterheadLeftMargin : 12),
      customLetterheadRightMargin: customLetterheadRightMargin !== undefined ? Number(customLetterheadRightMargin) : (settings && settings.customLetterheadRightMargin !== undefined ? settings.customLetterheadRightMargin : 12),
      alternateMobileNumber: alternateMobileNumber || '',
      emailAddress: emailAddress || '',
      website: website || '',
      gstNumber: gstNumber || '',
      panNumber: panNumber || '',
      registrationNumber: registrationNumber || '',
      dlNumber: dlNumber || '',
      invoiceFooterMessage: invoiceFooterMessage || '',
      invoicePrefix: invoicePrefix || 'HOSP-INV-2026-',
      invoiceCounter: invoiceCounter !== undefined ? Number(invoiceCounter) : 1,
      invoiceFormat: invoiceFormat || '{PREFIX}{COUNTER}',
      gstEnabled: gstEnabled !== undefined ? Boolean(gstEnabled) : true,
      gstPercentage: gstPercentage !== undefined ? Number(gstPercentage) : 18,
      gstRules: gstRules || '',
      discountEnabled: discountEnabled !== undefined ? Boolean(discountEnabled) : true,
      discountReasons: discountReasons || ['General Discount', 'Staff Discount', 'EWS Discount', 'Emergency Discount'],
      discountPercentage: discountPercentage !== undefined ? Number(discountPercentage) : 0,
      discountFixedAmount: discountFixedAmount !== undefined ? Number(discountFixedAmount) : 0,
      patientSpecificDiscounts: patientSpecificDiscounts || 'Staff:10,EWS:100',
      sdtPricingInBilling: sdtPricingInBilling !== undefined ? Boolean(sdtPricingInBilling) : true,
      accessDiscount: accessDiscount !== undefined ? Boolean(accessDiscount) : false,
      receptionSeePatientDue: receptionSeePatientDue !== undefined ? Boolean(receptionSeePatientDue) : false,
      receptionAccountsEnabled: receptionAccountsEnabled !== undefined ? Boolean(receptionAccountsEnabled) : true,
      dueModificationEnabled: dueModificationEnabled !== undefined ? Boolean(dueModificationEnabled) : false,
      allowInvoiceEdit: allowInvoiceEdit !== undefined ? Boolean(allowInvoiceEdit) : false,
      slipValidityDays: slipValidityDays !== undefined ? Math.max(0, parseInt(slipValidityDays, 10) || 0) : 0,
      medicationGracePeriod: medicationGracePeriod !== undefined ? Number(medicationGracePeriod) : 30,
      medicationMissedThreshold: medicationMissedThreshold !== undefined ? Number(medicationMissedThreshold) : 60
    };

    if (settings) {
      // Generate audit logs for modifications to GST and Discounts
      const auditLogs = [];
      const fieldsToCheck = [
        { key: 'discountEnabled', label: 'Discount Active Status' },
        { key: 'discountPercentage', label: 'Standard Discount Percentage' },
        { key: 'discountFixedAmount', label: 'Standard Discount Fixed Amount' },
        { key: 'patientSpecificDiscounts', label: 'Patient Specific Discount Rules' },
        { key: 'gstEnabled', label: 'GST Active Status' },
        { key: 'gstPercentage', label: 'GST Percentage Rate' },
        { key: 'accessDiscount', label: 'Direct Access Discount Permission' },
        { key: 'receptionAccountsEnabled', label: 'Reception Accounts & Closing Access' },
        { key: 'allowInvoiceEdit', label: 'Edit Finalized Invoice Permission' },
        { key: 'slipValidityDays', label: 'OPD Slip Validity (Days)' }
      ];

      fieldsToCheck.forEach(field => {
        const reqValue = settingsData[field.key];
        if (reqValue !== undefined && settings[field.key] !== undefined) {
          const oldStr = String(settings[field.key]);
          const newStr = String(reqValue);
          if (oldStr !== newStr) {
            auditLogs.push({
              fieldChanged: field.label,
              oldValue: oldStr,
              newValue: newStr,
              performedBy: req.user._id,
              performedByName: req.user.username || 'Admin'
            });
          }
        }
      });

      if (auditLogs.length > 0) {
        settingsData.$push = { settingsAuditTrail: { $each: auditLogs } };
      }

      // Update existing settings
      settings = await HospitalSettings.findByIdAndUpdate(
        settings._id,
        settingsData,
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
        ...settingsData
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
});

// @desc    Upload logo to Cloudinary
// @route   POST /api/admin/hospital-settings/upload-logo
// @access  Private/Admin
const uploadLogo = asyncHandler(async (req, res) => {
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
});

// @desc    Delete logo from Cloudinary
// @route   DELETE /api/admin/hospital-settings/delete-logo
// @access  Private/Admin
const deleteLogo = asyncHandler(async (req, res) => {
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
});

// @desc    Upload letterhead to Cloudinary (high-resolution rectangle banner format)
// @route   POST /api/admin/hospital-settings/upload-letterhead
// @access  Private/Admin
const uploadLetterhead = asyncHandler(async (req, res) => {
  try {
    const { imageData, folder = 'hms/hospital-letterheads', fileType = 'pdf' } = req.body;
    
    if (!imageData) {
      return res.status(400).json({ message: 'Letterhead file data is required' });
    }
    
    const isCloudinaryConfigured = Boolean(
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
    );

    const isPdf = fileType === 'pdf' || (typeof imageData === 'string' && (imageData.startsWith('data:application/pdf') || imageData.includes('.pdf')));

    if (!isCloudinaryConfigured) {
      // Local or test environment fallback
      return res.status(200).json({
        url: imageData,
        publicId: 'local-letterhead-' + Date.now(),
        fileType: isPdf ? 'pdf' : 'image'
      });
    }
    
    // Upload to Cloudinary with auto format support (PDF & Images)
    const uploaded = await cloudinary.uploader.upload(imageData, {
      folder,
      resource_type: isPdf ? 'auto' : 'image',
      transformation: (!isPdf && typeof imageData === 'string' && imageData.startsWith('data:image')) ? {
        width: 2400,
        crop: 'limit'
      } : undefined
    });
    
    res.status(200).json({
      url: uploaded.secure_url,
      publicId: uploaded.public_id,
      fileType: isPdf ? 'pdf' : 'image'
    });
  } catch (error) {
    console.error('Letterhead Upload Error:', error);
    res.status(500).json({ message: error.message || 'Letterhead upload failed' });
  }
});

// @desc    Delete letterhead from Cloudinary
// @route   DELETE /api/admin/hospital-settings/delete-letterhead
// @access  Private/Admin
const deleteLetterhead = asyncHandler(async (req, res) => {
  try {
    const { publicId } = req.body;
    
    if (!publicId) {
      return res.status(400).json({ message: 'Public ID is required' });
    }
    
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    
    res.status(200).json({ message: 'Letterhead deleted successfully' });
  } catch (error) {
    console.error('Letterhead Delete Error:', error);
    res.status(500).json({ message: error.message || 'Letterhead deletion failed' });
  }
});

module.exports = {
  getHospitalSettings,
  createOrUpdateHospitalSettings,
  uploadLogo,
  deleteLogo,
  uploadLetterhead,
  deleteLetterhead
};
