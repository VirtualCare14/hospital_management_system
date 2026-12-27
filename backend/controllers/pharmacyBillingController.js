const PharmacyBill = require('../models/PharmacyBill');
const Billing = require('../models/Billing');
const PharmacySetting = require('../models/PharmacySetting');
const PharmacyStockMovement = require('../models/PharmacyStockMovement');
const PharmacyInventory = require('../models/PharmacyInventory');
const Prescription = require('../models/Prescription');
const Patient = require('../models/Patient');
const Visit = require('../models/Visit');
const HospitalSettings = require('../models/HospitalSettings');
const IpdAdmission = require('../models/IpdAdmission');

const tenantFilter = (req, query = {}) => (
  req.user.hospitalId ? { ...query, hospitalId: req.user.hospitalId } : query
);

// @desc    Search patients with prescription details
// @route   GET /api/pharmacy/billing/prescriptions
// @access  Private
const searchPrescriptions = async (req, res) => {
  try {
    const { search } = req.query;
    let query = tenantFilter(req);

    if (search) {
      // 1. Search Patient records by Name, UHID, Mobile
      const patients = await Patient.find(tenantFilter(req, {
        $or: [
          { patientName: { $regex: search, $options: 'i' } },
          { uhid: { $regex: search, $options: 'i' } },
          { mobile: { $regex: search, $options: 'i' } }
        ]
      }));
      const matchedPatientIds = patients.map(p => p._id);

      // 2. Search Visit records by OPD registration number
      const visits = await Visit.find(tenantFilter(req, {
        registrationNumber: { $regex: search, $options: 'i' },
        visitType: 'OPD'
      }));
      const visitPatientIds = visits.map(v => v.patientId);

      // Combine matching patient IDs
      const combinedPatientIds = [...new Set([...matchedPatientIds, ...visitPatientIds])];
      query.patientId = { $in: combinedPatientIds };
    }

    const prescriptions = await Prescription.find(query)
      .populate('patientId', 'patientName uhid mobile gender dob age')
      .populate('doctorId', 'doctorName username department')
      .sort({ updatedAt: -1 });

    // Fetch all billed prescription IDs from PharmacyBill and Billing
    const billedPharmacyBills = await PharmacyBill.find(tenantFilter(req, {
      status: { $ne: 'Cancelled' },
      prescriptionId: { $ne: null }
    }), 'prescriptionId');

    const billedInvoices = await Billing.find(tenantFilter(req, {
      status: { $ne: 'Cancelled' },
      'items.sourceModel': 'Prescription'
    }), 'items');

    const billedPrescriptionIdSet = new Set();
    billedPharmacyBills.forEach(b => {
      if (b.prescriptionId) billedPrescriptionIdSet.add(b.prescriptionId.toString());
    });
    billedInvoices.forEach(b => {
      if (b.items) {
        b.items.forEach(item => {
          if (item.sourceModel === 'Prescription' && item.sourceId) {
            billedPrescriptionIdSet.add(item.sourceId.toString());
          }
        });
      }
    });

    // Exclude prescriptions that have already been billed
    const unbilledPrescriptions = prescriptions.filter(p => !billedPrescriptionIdSet.has(p._id.toString()));

    const formatted = await Promise.all(unbilledPrescriptions.map(async (p) => {
      // Find latest OPD visit to fetch OPD Registration Number and Consultation Date
      const latestVisit = await Visit.findOne(tenantFilter(req, {
        patientId: p.patientId?._id,
        visitType: 'OPD'
      })).sort({ registrationDate: -1 });

      const patientObj = p.patientId
        ? (typeof p.patientId.toObject === 'function' ? p.patientId.toObject() : { ...p.patientId })
        : null;
      if (patientObj && (patientObj.age === undefined || patientObj.age === null || patientObj.age === '') && patientObj.dob) {
        const dobDate = new Date(patientObj.dob);
        if (!Number.isNaN(dobDate.getTime())) {
          const calcAge = new Date().getFullYear() - dobDate.getFullYear();
          if (calcAge >= 0 && calcAge <= 150) patientObj.age = calcAge;
        }
      }

      return {
        _id: p._id,
        patientDetails: patientObj,
        doctorName: p.doctorId?.doctorName || p.doctorId?.username || 'N/A',
        consultationDate: p.updatedAt,
        prescriptionDetails: {
          medicines: p.medicines || [],
          language: p.language || 'English',
          pdfUrl: p.pdfUrl || ''
        },
        opdRegistrationNumber: latestVisit?.registrationNumber || 'N/A',
        visitDate: latestVisit?.registrationDate || null
      };
    }));

    res.status(200).json(formatted);
  } catch (error) {
    console.error('Search Prescriptions Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Create a pharmacy bill (Deduct stock, log movement)
// @route   POST /api/pharmacy/billing/bills
// @access  Private
const createBill = async (req, res) => {
  try {
    const {
      prescriptionId,
      patientId,
      customerDetails,
      doctorId,
      doctorName,
      items,
      subTotal,
      discount,
      gstAmount,
      grandTotal,
      paidAmount,
      paymentMethod,
      mixedPayments,
      paymentStatus,
      remarks
    } = req.body;

    const hospitalId = req.user.hospitalId;
    const userId = req.user._id;

    if (!hospitalId) {
      return res.status(400).json({ message: 'Hospital context is missing. Please re-login.' });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Bill must contain at least one item' });
    }

    if (!paymentMethod || !['Cash', 'UPI', 'Card', 'Credit Card', 'Debit Card', 'Bank Transfer', 'Mixed Payment'].includes(paymentMethod)) {
      return res.status(400).json({ message: 'Invalid or missing payment method' });
    }

    if (!paymentStatus || !['Paid', 'Partially Paid', 'Unpaid'].includes(paymentStatus)) {
      return res.status(400).json({ message: 'Invalid or missing payment status' });
    }

    const gTotal = Number(grandTotal) || 0;
    const pAmount = Number(paidAmount) || 0;
    const balanceAmount = Math.max(0, gTotal - pAmount);

    // Verify stock and deduct
    for (const item of items) {
      if (!item.itemName || typeof item.itemName !== 'string') {
        return res.status(400).json({ message: 'Invalid or missing medicine name' });
      }

      if (!item.batch || typeof item.batch !== 'string') {
        return res.status(400).json({ message: `Missing batch for ${item.itemName}` });
      }

      if (typeof item.quantity !== 'number' || isNaN(item.quantity) || item.quantity <= 0) {
        return res.status(400).json({ message: `Invalid quantity for ${item.itemName}. Must be a positive decimal/integer.` });
      }

      if (typeof item.unitPrice !== 'number' || isNaN(item.unitPrice) || item.unitPrice < 0) {
        return res.status(400).json({ message: `Invalid unit price for ${item.itemName}` });
      }

      if (typeof item.amount !== 'number' || isNaN(item.amount) || item.amount < 0) {
        return res.status(400).json({ message: `Invalid amount for ${item.itemName}` });
      }

      const invItem = await PharmacyInventory.findOne({
        hospitalId,
        itemName: { $regex: new RegExp('^' + item.itemName.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&') + '$', 'i') },
        batch: item.batch
      });

      if (!invItem) {
        return res.status(400).json({ message: `Inventory batch not found for ${item.itemName} (Batch: ${item.batch})` });
      }

      // Expired check
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (new Date(invItem.expiry) <= today) {
        return res.status(400).json({ message: `Cannot bill expired medicine ${item.itemName} (Batch: ${item.batch})` });
      }

      const unitsPerPack = invItem.unitsPerPack || 1;
      const unitsSold = Math.round((item.quantity * unitsPerPack) * 10000) / 10000;

      if (typeof item.gstPercentage === 'number' && (item.gstPercentage < 0 || item.gstPercentage > 100)) {
        return res.status(400).json({ message: `Invalid GST percentage for ${item.itemName}. Must be between 0 and 100.` });
      }

      if (unitsSold <= 0) {
        return res.status(400).json({ message: `Calculated units to sell for ${item.itemName} is invalid (0 or negative)` });
      }

      const availableUnits = invItem.quantityUnits || invItem.quantity || 0;
      if (availableUnits < unitsSold) {
        return res.status(400).json({
          message: `Insufficient stock for ${item.itemName} (Batch: ${item.batch}). Available: ${availableUnits} units, Requested: ${unitsSold} units (${item.quantity} packs)`
        });
      }

      // Deduct quantity
      const previousStock = availableUnits;
      invItem.quantityUnits = availableUnits - unitsSold;
      invItem.quantity = invItem.quantityUnits; // keep in sync
      await invItem.save();

      // Create Stock Movement log (movement quantity is in units)
      await PharmacyStockMovement.create({
        hospitalId,
        itemName: item.itemName,
        batch: item.batch,
        type: 'Sale',
        quantity: -unitsSold,
        previousStock,
        newStock: invItem.quantityUnits,
        performedBy: userId,
        remarks: `Sold via Bill generation (Qty: ${item.quantity} packs)`
      });
    }

    // Generate unique Bill Number (finding the highest number + collision safeguard)
    let nextNum = 10001;
    const latestBill = await PharmacyBill.findOne({ hospitalId })
      .sort({ billNumber: -1 })
      .select('billNumber');

    if (latestBill && latestBill.billNumber) {
      const match = latestBill.billNumber.match(/PB-(\d+)/);
      if (match) {
        nextNum = parseInt(match[1]) + 1;
      }
    } else {
      const count = await PharmacyBill.countDocuments({ hospitalId });
      nextNum = 10001 + count;
    }

    let billNumber;
    let isUnique = false;
    let attempts = 0;
    while (!isUnique && attempts < 50) {
      billNumber = `PB-${nextNum + attempts}`;
      const existing = await PharmacyBill.findOne({ hospitalId, billNumber });
      if (!existing) {
        isUnique = true;
      } else {
        attempts++;
      }
    }

    if (!isUnique) {
      billNumber = `PB-${nextNum}-${Date.now()}`;
    }

    let admissionId = null;
    if (patientId) {
      const activeAdmission = await IpdAdmission.findOne({ patientId, status: { $ne: 'Discharged' } });
      if (activeAdmission) {
        admissionId = activeAdmission._id;
      }
    }

    const finalBill = await PharmacyBill.create({
      hospitalId,
      billNumber,
      prescriptionId: prescriptionId || null,
      admissionId,
      patientId: patientId || null,
      customerDetails: customerDetails || { name: '', mobile: '', age: null, gender: '' },
      doctorId: doctorId || null,
      doctorName: doctorName || '',
      items,
      subTotal: Number(subTotal) || 0,
      discount: Number(discount) || 0,
      gstAmount: Number(gstAmount) || 0,
      grandTotal: gTotal,
      paidAmount: pAmount,
      balanceAmount,
      paymentMethod,
      mixedPayments: mixedPayments || [],
      paymentStatus,
      remarks: remarks || '',
      status: 'Active',
      auditTrail: [{
        action: 'Bill Created',
        performedBy: userId,
        performedByName: req.user.doctorName || req.user.username || 'System',
        timestamp: new Date(),
        remarks: `Bill generated with amount ₹${gTotal.toFixed(2)}`
      }]
    });

    // Update Stock movements with bill references
    await PharmacyStockMovement.updateMany(
      { hospitalId, referenceId: null, timestamp: { $gte: new Date(Date.now() - 15000) } },
      { referenceId: finalBill._id }
    );

    res.status(201).json({ message: 'Pharmacy bill created successfully', bill: finalBill });
  } catch (error) {
    console.error('Create Bill Error:', error);
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(val => val.message);
      return res.status(400).json({ message: `Validation Error: ${messages.join(', ')}` });
    }
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get pharmacy bills list
// @route   GET /api/pharmacy/billing/bills
// @access  Private
const getBills = async (req, res) => {
  try {
    const { search, paymentStatus, fromDate, toDate } = req.query;
    let query = tenantFilter(req);

    if (paymentStatus) query.paymentStatus = paymentStatus;

    if (fromDate || toDate) {
      query.billDate = {};
      if (fromDate) query.billDate.$gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        query.billDate.$lte = end;
      }
    }

    const bills = await PharmacyBill.find(query)
      .populate('patientId', 'patientName uhid mobile')
      .populate('doctorId', 'doctorName username')
      .sort({ createdAt: -1 });

    let filtered = bills;
    if (search) {
      const regex = new RegExp(search, 'i');
      filtered = bills.filter(b => 
        b.billNumber?.match(regex) ||
        b.patientId?.patientName?.match(regex) ||
        b.customerDetails?.name?.match(regex) ||
        b.customerDetails?.mobile?.match(regex) ||
        b.doctorName?.match(regex)
      );
    }

    res.status(200).json(filtered);
  } catch (error) {
    console.error('Get Bills Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get single bill details (including hospital settings and pharmacy settings)
// @route   GET /api/pharmacy/billing/bills/:id
// @access  Private
const getBillDetails = async (req, res) => {
  try {
    const bill = await PharmacyBill.findOne(tenantFilter(req, { _id: req.params.id }))
      .populate('patientId', 'patientName uhid dob gender mobile address')
      .populate('doctorId', 'doctorName username department');

    if (!bill) {
      return res.status(404).json({ message: 'Bill not found' });
    }

    // Load hospital info
    const hospitalSettings = await HospitalSettings.findOne({ hospitalId: req.user.hospitalId });
    const pharmacySetting = await PharmacySetting.findOne({ hospitalId: req.user.hospitalId });

    res.status(200).json({
      bill,
      hospitalSettings,
      pharmacySetting
    });
  } catch (error) {
    console.error('Get Bill Details Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Process medicine returns (Accept / Reject returns, update stock)
// @route   POST /api/pharmacy/billing/bills/:id/returns
// @access  Private
const processReturn = async (req, res) => {
  try {
    const { items, remarks } = req.body;
    const hospitalId = req.user.hospitalId;
    const userId = req.user._id;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Return details list is required' });
    }

    const bill = await PharmacyBill.findOne(tenantFilter(req, { _id: req.params.id }));
    if (!bill) {
      return res.status(404).json({ message: 'Bill not found' });
    }

    let hasAcceptedReturn = false;

    for (const ret of items) {
      const billItem = bill.items.find(it => it.itemName.toLowerCase() === ret.itemName.toLowerCase() && it.batch === ret.batch);
      if (!billItem) {
        return res.status(400).json({ message: `Item ${ret.itemName} (Batch: ${ret.batch}) not found in the original invoice` });
      }

      const returnQty = parseFloat(ret.quantity) || 0;
      if (returnQty <= 0) continue;

      if (billItem.returnedQty + returnQty > billItem.quantity + 1e-9) {
        return res.status(400).json({
          message: `Cannot return ${returnQty} of ${ret.itemName}. Max returnable quantity: ${(billItem.quantity - billItem.returnedQty).toFixed(3)}`
        });
      }

      billItem.returnedQty += returnQty;

      if (ret.returnAccepted) {
        hasAcceptedReturn = true;
        // Increase stock back in inventory
        const invItem = await PharmacyInventory.findOne({
          hospitalId,
          itemName: { $regex: new RegExp('^' + ret.itemName.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&') + '$', 'i') },
          batch: ret.batch
        });

        if (invItem) {
          const unitsPerPack = billItem.unitsPerPack || 1;
          const unitsReturned = Math.round(returnQty * unitsPerPack);
          const previousStock = invItem.quantityUnits || invItem.quantity || 0;
          invItem.quantityUnits = previousStock + unitsReturned;
          invItem.quantity = invItem.quantityUnits;
          await invItem.save();

          // Log Stock Movement (quantity and stock levels logged in units)
          await PharmacyStockMovement.create({
            hospitalId,
            itemName: ret.itemName,
            batch: ret.batch,
            type: 'Sales Return',
            quantity: unitsReturned,
            previousStock,
            newStock: invItem.quantityUnits,
            referenceId: bill._id,
            performedBy: userId,
            remarks: `Sales Return accepted (Refunded): Qty ${returnQty} packs (${unitsReturned} units)`
          });
        }
      } else {
        // Rejected returns log
        const unitsPerPack = billItem.unitsPerPack || 1;
        const unitsReturned = Math.round(returnQty * unitsPerPack);
        await PharmacyStockMovement.create({
          hospitalId,
          itemName: ret.itemName,
          batch: ret.batch,
          type: 'Manual Adjustment',
          quantity: 0,
          previousStock: 0,
          newStock: 0,
          referenceId: bill._id,
          performedBy: userId,
          remarks: `Sales Return rejected (Wasted/Damaged): Qty ${returnQty} packs (${unitsReturned} units)`
        });
      }
    }

    // Recalculate bill amounts and totals based on effective quantities
    let newSubTotal = 0;
    let newDiscount = 0;
    let newGstAmount = 0;
    let newGrandTotal = 0;

    for (const item of bill.items) {
      const unitsPerPack = item.unitsPerPack || 1;
      const effectiveQty = item.quantity - item.returnedQty;
      const effectiveQtyUnits = effectiveQty * unitsPerPack;
      
      const gstPercentage = item.gstPercentage || 0;
      const unitPriceExGst = item.unitPrice / (1 + gstPercentage / 100);
      
      const itemSubtotal = unitPriceExGst * effectiveQtyUnits;
      const itemDiscount = itemSubtotal * ((item.discount || 0) / 100);
      const taxableAmount = itemSubtotal - itemDiscount;
      const itemGst = taxableAmount * (gstPercentage / 100);
      const itemTotal = taxableAmount + itemGst;

      item.gstAmount = Number(itemGst.toFixed(2)) || 0;
      item.amount = Number(itemTotal.toFixed(2)) || 0;

      if (gstPercentage === 0) {
        newSubTotal += itemSubtotal;
      } else {
        const itemRowMrp = item.unitPrice * effectiveQtyUnits;
        newSubTotal += itemRowMrp;
      }
      newDiscount += itemDiscount;
      newGstAmount += itemGst;
      newGrandTotal += itemTotal;
    }

    bill.subTotal = Number(newSubTotal.toFixed(2)) || 0;
    bill.discount = Number(newDiscount.toFixed(2)) || 0;
    bill.gstAmount = Number(newGstAmount.toFixed(2)) || 0;
    bill.grandTotal = Number(newGrandTotal.toFixed(2)) || 0;

    // Refund handling: adjust paidAmount and balanceAmount dynamically
    if (bill.paidAmount > bill.grandTotal) {
      bill.paidAmount = bill.grandTotal;
    }
    bill.balanceAmount = Math.max(0, bill.grandTotal - bill.paidAmount);

    // Update payment status dynamically
    if (bill.balanceAmount === 0) {
      bill.paymentStatus = 'Paid';
    } else if (bill.paidAmount > 0) {
      bill.paymentStatus = 'Partially Paid';
    } else {
      bill.paymentStatus = 'Unpaid';
    }

    // Determine status of invoice
    const allItemsReturned = bill.items.every(it => it.returnedQty === it.quantity);
    const someItemsReturned = bill.items.some(it => it.returnedQty > 0);

    bill.status = allItemsReturned ? 'Returned' : (someItemsReturned ? 'Partially Returned' : 'Active');

    bill.auditTrail.push({
      action: 'Returns Processed',
      performedBy: userId,
      performedByName: req.user.doctorName || req.user.username || 'Pharmacist',
      timestamp: new Date(),
      remarks: remarks || `Returned quantities verified. Status: ${bill.status}`
    });

    await bill.save();

    res.status(200).json({ message: `Returns processed successfully. Status: ${bill.status}`, bill });
  } catch (error) {
    console.error('Process Return Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get pharmacy settings
// @route   GET /api/pharmacy/billing/settings
// @access  Private
const getSettings = async (req, res) => {
  try {
    let settings = await PharmacySetting.findOne({ hospitalId: req.user.hospitalId });
    if (!settings) {
      settings = await PharmacySetting.create({
        hospitalId: req.user.hospitalId
      });
    }
    res.status(200).json(settings);
  } catch (error) {
    console.error('Get Settings Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update pharmacy settings
// @route   PUT /api/pharmacy/billing/settings
// @access  Private
const updateSettings = async (req, res) => {
  try {
    const { gstEnabled, emailAddress, gstNumber, termsAndConditions, thankYouMessage } = req.body;
    let settings = await PharmacySetting.findOne({ hospitalId: req.user.hospitalId });
    
    if (settings) {
      settings.gstEnabled = gstEnabled !== undefined ? gstEnabled : settings.gstEnabled;
      settings.emailAddress = emailAddress !== undefined ? emailAddress : settings.emailAddress;
      settings.gstNumber = gstNumber !== undefined ? gstNumber : settings.gstNumber;
      settings.termsAndConditions = termsAndConditions !== undefined ? termsAndConditions : settings.termsAndConditions;
      settings.thankYouMessage = thankYouMessage !== undefined ? thankYouMessage : settings.thankYouMessage;
      await settings.save();
    } else {
      settings = await PharmacySetting.create({
        hospitalId: req.user.hospitalId,
        gstEnabled,
        emailAddress,
        gstNumber,
        termsAndConditions,
        thankYouMessage
      });
    }

    res.status(200).json({ message: 'Settings updated successfully', settings });
  } catch (error) {
    console.error('Update Settings Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get Today's Statistics
// @route   GET /api/pharmacy/billing/dashboard
// @access  Private
const getDashboardStats = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const query = {
      hospitalId: req.user.hospitalId,
      billDate: { $gte: today, $lt: tomorrow }
    };

    const todayBills = await PharmacyBill.find(query);
    const totalBills = todayBills.length;
    const totalRevenue = todayBills.reduce((sum, b) => sum + b.grandTotal, 0);
    const totalGSTCollected = todayBills.reduce((sum, b) => sum + b.gstAmount, 0);

    let totalMedicinesSold = 0;
    todayBills.forEach(b => {
      b.items.forEach(it => {
        totalMedicinesSold += it.quantity;
      });
    });

    res.status(200).json({
      totalBills,
      totalRevenue,
      totalMedicinesSold,
      totalGSTCollected
    });
  } catch (error) {
    console.error('Get Dashboard Stats Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get pharmacy reports
// @route   GET /api/pharmacy/billing/reports
// @access  Private
const getReports = async (req, res) => {
  try {
    const { reportType } = req.query; // 'sales' | 'financial' | 'inventory'
    const hospitalId = req.user.hospitalId;

    if (reportType === 'sales') {
      const bills = await PharmacyBill.find({ hospitalId }).populate('patientId', 'patientName');
      
      const dailySales = {};
      const monthlySales = {};
      const yearlySales = {};
      const medicineSales = {};
      const doctorSales = {};
      const patientSales = {};

      bills.forEach(b => {
        const dateStr = b.billDate.toISOString().split('T')[0];
        const monthStr = dateStr.substring(0, 7); // YYYY-MM
        const yearStr = dateStr.substring(0, 4); // YYYY

        dailySales[dateStr] = (dailySales[dateStr] || 0) + b.grandTotal;
        monthlySales[monthStr] = (monthlySales[monthStr] || 0) + b.grandTotal;
        yearlySales[yearStr] = (yearlySales[yearStr] || 0) + b.grandTotal;

        const docName = b.doctorName || 'Walk-in / Direct';
        doctorSales[docName] = (doctorSales[docName] || 0) + b.grandTotal;

        const patName = b.patientId?.patientName || b.customerDetails?.name || 'Walk-in Customer';
        patientSales[patName] = (patientSales[patName] || 0) + b.grandTotal;

        b.items.forEach(it => {
          if (!medicineSales[it.itemName]) {
            medicineSales[it.itemName] = { quantity: 0, revenue: 0 };
          }
          medicineSales[it.itemName].quantity += it.quantity;
          medicineSales[it.itemName].revenue += it.amount;
        });
      });

      return res.status(200).json({
        dailySales: Object.entries(dailySales).map(([date, val]) => ({ date, amount: val })).sort((a,b) => b.date.localeCompare(a.date)).slice(0, 30),
        monthlySales: Object.entries(monthlySales).map(([month, amount]) => ({ month, amount })).sort((a,b) => b.month.localeCompare(a.month)),
        yearlySales: Object.entries(yearlySales).map(([year, amount]) => ({ year, amount })).sort((a,b) => b.year.localeCompare(a.year)),
        doctorSales: Object.entries(doctorSales).map(([doctor, amount]) => ({ doctor, amount })).sort((a,b) => b.amount - a.amount),
        patientSales: Object.entries(patientSales).map(([patient, amount]) => ({ patient, amount })).sort((a,b) => b.amount - a.amount).slice(0, 20),
        medicineSales: Object.entries(medicineSales).map(([medicine, data]) => ({ medicine, quantity: data.quantity, revenue: data.revenue })).sort((a,b) => b.revenue - a.revenue)
      });
    }

    if (reportType === 'financial') {
      const bills = await PharmacyBill.find({ hospitalId }).populate('patientId', 'patientName');
      
      const gstReport = [];
      const discountReport = [];
      const revenueReport = [];
      const outstandingPayments = [];

      bills.forEach(b => {
        const dateStr = b.billDate.toISOString().split('T')[0];
        gstReport.push({ billNumber: b.billNumber, date: dateStr, amount: b.gstAmount });
        discountReport.push({ billNumber: b.billNumber, date: dateStr, amount: b.discount });
        revenueReport.push({ billNumber: b.billNumber, date: dateStr, amount: b.grandTotal });

        if (b.paymentStatus !== 'Paid' && b.balanceAmount > 0) {
          outstandingPayments.push({
            billNumber: b.billNumber,
            date: dateStr,
            customerName: b.patientId?.patientName || b.customerDetails?.name || 'Walk-in Customer',
            grandTotal: b.grandTotal,
            paidAmount: b.paidAmount,
            balanceAmount: b.balanceAmount,
            status: b.paymentStatus
          });
        }
      });

      return res.status(200).json({
        gstReport: gstReport.slice(-50),
        discountReport: discountReport.slice(-50),
        revenueReport: revenueReport.slice(-50),
        outstandingPayments
      });
    }

    if (reportType === 'inventory') {
      const movements = await PharmacyStockMovement.find({ hospitalId })
        .populate('performedBy', 'username doctorName')
        .sort({ timestamp: -1 })
        .limit(50);

      const lowStock = await PharmacyInventory.find({
        hospitalId,
        quantity: { $lt: 50 }
      }).sort({ quantity: 1 });

      const bills = await PharmacyBill.find({ hospitalId });
      const quantitiesMap = {};
      
      bills.forEach(b => {
        b.items.forEach(it => {
          quantitiesMap[it.itemName] = (quantitiesMap[it.itemName] || 0) + it.quantity;
        });
      });

      const sortedSold = Object.entries(quantitiesMap)
        .map(([medicine, quantity]) => ({ medicine, quantity }))
        .sort((a, b) => b.quantity - a.quantity);

      const fastMoving = sortedSold.slice(0, 10);
      const slowMoving = sortedSold.slice(-10).reverse();

      return res.status(200).json({
        movements,
        lowStock,
        fastMoving,
        slowMoving
      });
    }

    res.status(400).json({ message: 'Invalid report type' });
  } catch (error) {
    console.error('Get Reports Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
  searchPrescriptions,
  createBill,
  getBills,
  getBillDetails,
  processReturn,
  getSettings,
  updateSettings,
  getDashboardStats,
  getReports
};
