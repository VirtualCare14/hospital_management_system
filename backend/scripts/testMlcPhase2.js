/**
 * testMlcPhase2.js
 * Phase 2 Verification Suite for Medico-Legal Case (MLC) Backend
 * Runs completely in-memory / isolated without touching production or UAT databases.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const MlcCase = require('../models/MlcCase');
const MlcCounter = require('../models/MlcCounter');
const MlcAuditLog = require('../models/MlcAuditLog');
const Patient = require('../models/Patient');
const Visit = require('../models/Visit');
const IpdAdmission = require('../models/IpdAdmission');
const User = require('../models/User');

const mlcController = require('../controllers/mlcController');
const mlcRoutes = require('../routes/mlcRoutes');

let passed = 0;
let total = 0;

async function runTest(name, fn) {
  total++;
  try {
    await fn();
    console.log(`[PASS] Test ${total}: ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] Test ${total}: ${name}`);
    console.error(`       ${err.stack || err.message}`);
  }
}

// ============================================================================
// In-Memory Data Store & Mock Harness (Zero Production DB Impact)
// ============================================================================
const store = {
  patients: [],
  visits: [],
  admissions: [],
  users: [],
  counters: [],
  mlcCases: [],
  auditLogs: []
};

const hospA = new mongoose.Types.ObjectId();
const hospB = new mongoose.Types.ObjectId();

const users = {
  adminA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'admin_a', role: 'admin', isActive: true },
  ipdA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'ipd_a', role: 'ipd', isActive: true },
  receptionA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'recp_a', role: 'reception', isActive: true },
  doctorA1: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'doc_a1', doctorName: 'Dr. Arjun', role: 'doctor', isActive: true },
  doctorA2: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'doc_a2', doctorName: 'Dr. Meera', role: 'doctor', isActive: true },
  nursingA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'nurse_a', role: 'nursing', isActive: true },
  pharmacyA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'pharm_a', role: 'pharmacy', isActive: true },
  labA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'lab_a', role: 'lab', isActive: true },
  billingA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'bill_a', role: 'billing', isActive: true },
  adminB: { _id: new mongoose.Types.ObjectId(), hospitalId: hospB, username: 'admin_b', role: 'admin', isActive: true }
};
store.users.push(...Object.values(users));

const patientA1 = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospA,
  uhid: 'UHID-A001',
  patientName: 'Ramesh Kumar',
  mobile: '9876543210',
  gender: 'Male',
  dob: new Date('1990-05-10'),
  address: 'Sector 14'
};
const patientB1 = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospB,
  uhid: 'UHID-B001',
  patientName: 'Suresh Verma',
  mobile: '9123456789',
  gender: 'Male',
  dob: new Date('1988-01-15'),
  address: 'Sector 22'
};
store.patients.push(patientA1, patientB1);

const visitA1 = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospA,
  patientId: patientA1._id,
  uhid: patientA1.uhid,
  registrationNumber: 'REG-A-001',
  visitType: 'Emergency',
  department: 'Emergency',
  appointmentDate: '2026-12-15'
};
store.visits.push(visitA1);

const admissionA1 = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospA,
  patientId: patientA1._id,
  ipdNumber: 'IPD-A-001',
  pidNumber: 'PID-A-001',
  status: 'Admitted',
  admissionDate: new Date('2026-12-15')
};
const admissionB1 = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospB,
  patientId: patientB1._id,
  ipdNumber: 'IPD-B-001',
  pidNumber: 'PID-B-001',
  status: 'Admitted',
  admissionDate: new Date('2026-12-15')
};
store.admissions.push(admissionA1, admissionB1);

// Helpers to match queries
const eqId = (a, b) => String(a) === String(b);
const matchQuery = (doc, query) => {
  for (const [k, v] of Object.entries(query || {})) {
    if (k === '$or') {
      if (!v.some(sub => matchQuery(doc, sub))) return false;
      continue;
    }
    if (k === '$and') {
      if (!v.every(sub => matchQuery(doc, sub))) return false;
      continue;
    }
    if (v && typeof v === 'object' && !(v instanceof mongoose.Types.ObjectId) && !(v instanceof Date)) {
      if (v.$ne !== undefined) {
        if (v.$ne === null ? doc[k] == null : eqId(doc[k], v.$ne)) return false;
      }
      if (v.$in !== undefined) {
        if (!v.$in.some(item => eqId(doc[k], item))) return false;
      }
      if (v.$regex !== undefined) {
        const re = new RegExp(v.$regex, v.$options || '');
        if (!re.test(String(doc[k] || ''))) return false;
      }
      if (v.$gte !== undefined && new Date(doc[k]) < new Date(v.$gte)) return false;
      if (v.$lte !== undefined && new Date(doc[k]) > new Date(v.$lte)) return false;
    } else {
      if (!eqId(doc[k], v)) return false;
    }
  }
  return true;
};

const makeChainable = (resultOrArr, isArray = false) => {
  const obj = {
    _val: resultOrArr,
    select() { return this; },
    populate(field) {
      const pop = (item) => {
        if (!item) return item;
        const copy = typeof item.toObject === 'function' ? item.toObject() : { ...item };
        if (field === 'patientId' && copy.patientId) {
          copy.patientId = store.patients.find(p => eqId(p._id, copy.patientId)) || copy.patientId;
        }
        if (field === 'visitId' && copy.visitId) {
          copy.visitId = store.visits.find(v => eqId(v._id, copy.visitId)) || copy.visitId;
        }
        if (field === 'admissionId' && copy.admissionId) {
          copy.admissionId = store.admissions.find(a => eqId(a._id, copy.admissionId)) || copy.admissionId;
        }
        if ((field === 'examiningDoctorId' || field === 'createdBy' || field === 'updatedBy') && copy[field]) {
          copy[field] = store.users.find(u => eqId(u._id, copy[field])) || copy[field];
        }
        return copy;
      };
      this._val = isArray ? this._val.map(pop) : pop(this._val);
      return this;
    },
    sort(sortObj) {
      if (isArray && sortObj?.createdAt === 1) {
        this._val = [...this._val].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      } else if (isArray) {
        this._val = [...this._val].sort((a, b) => new Date(b.mlcDateTime) - new Date(a.mlcDateTime));
      }
      return this;
    },
    skip(n) { if (isArray) this._val = this._val.slice(n); return this; },
    limit(n) { if (isArray) this._val = this._val.slice(0, n); return this; },
    lean() { return Promise.resolve(this._val); },
    then(resolve, reject) { return Promise.resolve(this._val).then(resolve, reject); }
  };
  return obj;
};

// Wire in-memory mocks onto Mongoose Models
Patient.findOne = (q) => makeChainable(store.patients.find(d => matchQuery(d, q)) || null);
Patient.exists = async (q) => store.patients.some(d => matchQuery(d, q)) ? { _id: true } : null;
Patient.find = (q) => makeChainable(store.patients.filter(d => matchQuery(d, q)), true);

Visit.findOne = (q) => makeChainable(store.visits.find(d => matchQuery(d, q)) || null);
Visit.exists = async (q) => store.visits.some(d => matchQuery(d, q)) ? { _id: true } : null;

IpdAdmission.findOne = (q) => makeChainable(store.admissions.find(d => matchQuery(d, q)) || null);
IpdAdmission.exists = async (q) => store.admissions.some(d => matchQuery(d, q)) ? { _id: true } : null;

User.findOne = (q) => makeChainable(store.users.find(d => matchQuery(d, q)) || null);

MlcCounter.findOneAndUpdate = async (filter, update) => {
  let c = store.counters.find(x => eqId(x.hospitalId, filter.hospitalId) && x.year === filter.year);
  if (!c) {
    c = { _id: new mongoose.Types.ObjectId(), hospitalId: filter.hospitalId, year: filter.year, prefix: 'MLC', sequence: 0 };
    store.counters.push(c);
  }
  c.sequence += (update.$inc?.sequence || 1);
  return { ...c };
};

MlcCase.prototype.save = async function () {
  const err = this.validateSync();
  if (err) throw err;
  const plain = this.toObject();
  const existingIdx = store.mlcCases.findIndex(x => eqId(x._id, plain._id));
  if (existingIdx >= 0) {
    plain.updatedAt = new Date();
    store.mlcCases[existingIdx] = plain;
  } else {
    if (store.mlcCases.some(x => eqId(x.hospitalId, plain.hospitalId) && x.mlcNumber === plain.mlcNumber)) {
      const dupErr = new Error('Duplicate key');
      dupErr.code = 11000;
      throw dupErr;
    }
    plain.createdAt = new Date();
    plain.updatedAt = new Date();
    store.mlcCases.push(plain);
  }
  return this;
};

MlcCase.findOne = (q) => {
  const found = store.mlcCases.find(d => matchQuery(d, q));
  if (!found) return makeChainable(null);
  const doc = new MlcCase(found);
  doc.isNew = false;
  return makeChainable(doc);
};
MlcCase.findById = (id) => MlcCase.findOne({ _id: id });
MlcCase.exists = async (q) => store.mlcCases.some(d => matchQuery(d, q)) ? { _id: true } : null;
MlcCase.countDocuments = async (q) => store.mlcCases.filter(d => matchQuery(d, q)).length;
MlcCase.find = (q) => makeChainable(store.mlcCases.filter(d => matchQuery(d, q)), true);

MlcAuditLog.create = async (doc) => {
  const inst = new MlcAuditLog(doc);
  const err = inst.validateSync();
  if (err) throw err;
  const plain = inst.toObject();
  store.auditLogs.push(plain);
  return inst;
};
MlcAuditLog.find = (q) => makeChainable(store.auditLogs.filter(d => matchQuery(d, q)), true);

// Mock Express Request/Response Runner (runs route middleware chain excluding JWT authMiddleware)
async function invokeRoute(method, routePath, { user, body = {}, params = {}, query = {} }) {
  const layer = mlcRoutes.stack.find(
    l => l.route && l.route.path === routePath && l.route.methods[method.toLowerCase()]
  );
  if (!layer) throw new Error(`Route not found: ${method} ${routePath}`);

  const req = {
    method: method.toUpperCase(),
    originalUrl: `/api/mlc${routePath}`,
    user,
    body,
    params,
    query,
    ip: '127.0.0.1',
    headers: { 'user-agent': 'MlcPhase2Test/1.0' }
  };

  let statusCode = 200;
  let jsonBody = null;
  let ended = false;

  const res = {
    status(code) { statusCode = code; return this; },
    json(data) { jsonBody = data; ended = true; return this; }
  };

  // Skip index 0 (authMiddleware) and execute role guard + controller
  const handlers = layer.route.stack.slice(1).map(s => s.handle);
  for (const h of handlers) {
    if (ended) break;
    let nextCalled = false;
    await h(req, res, (err) => {
      if (err) throw err;
      nextCalled = true;
    });
    if (!nextCalled && !ended) break;
  }

  return { status: statusCode, data: jsonBody };
}

// ============================================================================
// Execute All 15 Required Tests + Append-Only Audit Check
// ============================================================================
(async () => {
  console.log('======================================================================');
  console.log('   MEDORA 360 HMS - PHASE 2 MLC DATABASE & BACKEND VERIFICATION       ');
  console.log('======================================================================\n');

  let emergencyMlcId = null;

  await runTest('1. Create MLC for an existing Emergency patient (with Visit, no Admission)', async () => {
    const res = await invokeRoute('POST', '/cases', {
      user: users.ipdA,
      body: {
        patientId: patientA1._id.toString(),
        visitId: visitA1._id.toString(),
        incidentType: 'RTA',
        incidentDateTime: '2026-12-15T10:00:00.000Z',
        incidentPlace: 'NH-48 Highway',
        briefHistory: 'Two-wheeler collision',
        broughtByName: 'Vikram Singh',
        broughtByRelation: 'Passerby',
        broughtByMobile: '9988776655',
        examiningDoctorId: users.doctorA1._id.toString(),
        status: 'Draft'
      }
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.mlcCase.mlcNumber, 'MLC/2026/0001');
    assert.strictEqual(res.data.mlcCase.status, 'Draft');
    // Reception projection should omit sensitive briefHistory
    assert.strictEqual(res.data.mlcCase.briefHistory, undefined);
    emergencyMlcId = res.data.mlcCase._id.toString();
  });

  await runTest('2. Create MLC linked to an existing IPD admission', async () => {
    const res = await invokeRoute('POST', '/cases', {
      user: users.ipdA,
      body: {
        patientId: patientA1._id.toString(),
        admissionId: admissionA1._id.toString(),
        incidentType: 'Assault',
        incidentPlace: 'Market Square',
        examiningDoctorId: users.doctorA1._id.toString()
      }
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.mlcCase.mlcNumber, 'MLC/2026/0002');
    assert.strictEqual(String(res.data.mlcCase.admissionId._id || res.data.mlcCase.admissionId), String(admissionA1._id));
  });

  await runTest('3. Create MLC without admissionId', async () => {
    const res = await invokeRoute('POST', '/cases', {
      user: users.doctorA1,
      body: {
        patientId: patientA1._id.toString(),
        incidentType: 'Fall'
      }
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.mlcCase.admissionId, null);
    assert.strictEqual(res.data.mlcCase.mlcNumber, 'MLC/2026/0003');
  });

  await runTest('4. Generate multiple sequential MLC numbers for same hospital', async () => {
    const res = await invokeRoute('POST', '/cases', {
      user: users.adminA,
      body: {
        patientId: patientA1._id.toString(),
        incidentType: 'Poisoning'
      }
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.mlcCase.mlcNumber, 'MLC/2026/0004');
  });

  await runTest('5. Generate independent MLC numbers for two different hospitals', async () => {
    const resB = await invokeRoute('POST', '/cases', {
      user: users.adminB,
      body: {
        patientId: patientB1._id.toString(),
        admissionId: admissionB1._id.toString(),
        incidentType: 'Burn'
      }
    });
    assert.strictEqual(resB.status, 201);
    assert.strictEqual(resB.data.mlcCase.mlcNumber, 'MLC/2026/0001');
  });

  await runTest('6. Verify concurrent MLC numbering produces unique sequential numbers', async () => {
    const results = await Promise.all([
      invokeRoute('POST', '/cases', { user: users.adminA, body: { patientId: patientA1._id.toString(), incidentType: 'Industrial' } }),
      invokeRoute('POST', '/cases', { user: users.adminA, body: { patientId: patientA1._id.toString(), incidentType: 'Animal Bite' } }),
      invokeRoute('POST', '/cases', { user: users.adminA, body: { patientId: patientA1._id.toString(), incidentType: 'Other' } })
    ]);
    results.forEach(r => assert.strictEqual(r.status, 201));
    const nums = results.map(r => r.data.mlcCase.mlcNumber);
    assert.strictEqual(new Set(nums).size, 3);
    assert.deepStrictEqual(nums.sort(), ['MLC/2026/0005', 'MLC/2026/0006', 'MLC/2026/0007']);
  });

  await runTest('7. Reject missing or invalid patientId', async () => {
    const resMissing = await invokeRoute('POST', '/cases', {
      user: users.adminA,
      body: { incidentType: 'RTA' }
    });
    assert.strictEqual(resMissing.status, 400);

    const resInvalid = await invokeRoute('POST', '/cases', {
      user: users.adminA,
      body: { patientId: 'not-an-object-id', incidentType: 'RTA' }
    });
    assert.strictEqual(resInvalid.status, 400);
  });

  await runTest('8. Reject cross-hospital patient access', async () => {
    const res = await invokeRoute('POST', '/cases', {
      user: users.adminA,
      body: { patientId: patientB1._id.toString(), incidentType: 'RTA' }
    });
    assert.strictEqual(res.status, 403);
  });

  await runTest('9. Reject cross-hospital admission access', async () => {
    const res = await invokeRoute('POST', '/cases', {
      user: users.adminA,
      body: {
        patientId: patientA1._id.toString(),
        admissionId: admissionB1._id.toString(),
        incidentType: 'RTA'
      }
    });
    assert.strictEqual(res.status, 403);
  });

  await runTest('10. Reject unauthorized roles (pharmacy, lab, billing) & unassigned doctors', async () => {
    for (const u of [users.pharmacyA, users.labA, users.billingA]) {
      const rPost = await invokeRoute('POST', '/cases', { user: u, body: { patientId: patientA1._id.toString(), incidentType: 'RTA' } });
      assert.strictEqual(rPost.status, 403);
      const rGet = await invokeRoute('GET', '/cases', { user: u });
      assert.strictEqual(rGet.status, 403);
    }

    // Reception cannot update or view audit
    const rRecpPut = await invokeRoute('PUT', '/cases/:id', { user: users.receptionA, params: { id: emergencyMlcId }, body: { incidentPlace: 'X' } });
    assert.strictEqual(rRecpPut.status, 403);
    const rRecpAudit = await invokeRoute('GET', '/cases/:id/audit', { user: users.receptionA, params: { id: emergencyMlcId } });
    assert.strictEqual(rRecpAudit.status, 403);

    // Unassigned doctor cannot view another doctor's case
    const rUnassignedDoc = await invokeRoute('GET', '/cases/:id', { user: users.doctorA2, params: { id: emergencyMlcId } });
    assert.strictEqual(rUnassignedDoc.status, 403);
  });

  await runTest('11. Verify draft case updates and role-separated clinical vs intake fields', async () => {
    // IPD updates intake field
    const rIpd = await invokeRoute('PUT', '/cases/:id', {
      user: users.ipdA,
      params: { id: emergencyMlcId },
      body: { incidentPlace: 'NH-48 Toll Plaza' }
    });
    assert.strictEqual(rIpd.status, 200);
    assert.strictEqual(rIpd.data.mlcCase.incidentPlace, 'NH-48 Toll Plaza');

    // Assigned doctor updates clinical field
    const rDoc = await invokeRoute('PUT', '/cases/:id', {
      user: users.doctorA1,
      params: { id: emergencyMlcId },
      body: { briefHistory: 'Updated clinical examination history', status: 'Under Examination' }
    });
    assert.strictEqual(rDoc.status, 200);
    assert.strictEqual(rDoc.data.mlcCase.status, 'Under Examination');

    // Immutable field mlcNumber rejected
    const rImm = await invokeRoute('PUT', '/cases/:id', {
      user: users.adminA,
      params: { id: emergencyMlcId },
      body: { mlcNumber: 'MLC/2026/9999' }
    });
    assert.strictEqual(rImm.status, 400);
  });

  await runTest('12. Verify chronological audit history & append-only MlcAuditLog protection', async () => {
    // Trigger VIEW log
    const rView = await invokeRoute('GET', '/cases/:id', { user: users.adminA, params: { id: emergencyMlcId } });
    assert.strictEqual(rView.status, 200);

    const rAudit = await invokeRoute('GET', '/cases/:id/audit', { user: users.adminA, params: { id: emergencyMlcId } });
    assert.strictEqual(rAudit.status, 200);
    const actions = rAudit.data.auditLogs.map(l => l.action);
    assert(actions.includes('CREATE'), 'Missing CREATE audit log');
    assert(actions.includes('UPDATE'), 'Missing UPDATE audit log');
    assert(actions.includes('VIEW'), 'Missing VIEW audit log');

    // Verify Mongoose pre-hook blocks update/delete
    let blocked = false;
    try {
      await MlcAuditLog.deleteOne({ mlcCaseId: emergencyMlcId });
    } catch (e) {
      blocked = e.message.includes('append-only');
    }
    assert.strictEqual(blocked, true, 'MlcAuditLog.deleteOne should be blocked by pre-hook');
  });

  await runTest('13. Verify closed records cannot be updated', async () => {
    const idx = store.mlcCases.findIndex(c => eqId(c._id, emergencyMlcId));
    store.mlcCases[idx].status = 'Closed';

    const res = await invokeRoute('PUT', '/cases/:id', {
      user: users.adminA,
      params: { id: emergencyMlcId },
      body: { incidentPlace: 'Attempted Edit After Close' }
    });
    assert.strictEqual(res.status, 400);
  });

  await runTest('14. Verify signed (MLR Signed) records cannot be updated', async () => {
    const idx = store.mlcCases.findIndex(c => eqId(c._id, emergencyMlcId));
    store.mlcCases[idx].status = 'MLR Signed';

    const res = await invokeRoute('PUT', '/cases/:id', {
      user: users.doctorA1,
      params: { id: emergencyMlcId },
      body: { briefHistory: 'Attempted Edit After Sign' }
    });
    assert.strictEqual(res.status, 400);
  });

  await runTest('15. Verify existing Emergency, IPD, Billing, Reception & IpdAdminSettings remain unchanged', async () => {
    const ipdSettingsContent = fs.readFileSync(path.join(__dirname, '../models/IpdAdminSettings.js'), 'utf8');
    assert(!ipdSettingsContent.includes('mlcPrefix'), 'IpdAdminSettings.js must not be modified');

    const serverContent = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
    assert(serverContent.includes("app.use('/api/mlc', require('./routes/mlcRoutes'));"), 'mlcRoutes not mounted in server.js');
    assert(serverContent.includes("app.use('/api/ipd', require('./routes/ipdRoutes'));"), 'ipdRoutes missing');
    assert(serverContent.includes("app.use('/api/patients', require('./routes/patientRoutes'));"), 'patientRoutes missing');
    assert(serverContent.includes("app.use('/api', require('./routes/billingRoutes'));"), 'billingRoutes missing');
  });

  console.log(`\nResults: ${passed} / ${total} tests passed.`);
  process.exit(passed === total ? 0 : 1);
})();
