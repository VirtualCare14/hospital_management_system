/**
 * testMlcPhase4B_1.js
 * Isolated Mock Verification Suite for MLC Phase 4B.1 Hardening:
 * 1. Police status independence (policeIntimation.intimationStatus)
 * 2. Cloudinary / DB / Audit failure consistency
 * 3. Closure noAckJustification persistence & immutability
 * 4. Custody / Archive / Audit failure consistency
 * Zero MongoDB connections, zero database writes, zero real Cloudinary uploads.
 */

const assert = require('assert');
const mongoose = require('mongoose');
const cloudinary = require('cloudinary').v2;

const MlcCase = require('../models/MlcCase');
const MlcCounter = require('../models/MlcCounter');
const MlcAuditLog = require('../models/MlcAuditLog');
const MlcDocument = require('../models/MlcDocument');
const Patient = require('../models/Patient');
const Visit = require('../models/Visit');
const IpdAdmission = require('../models/IpdAdmission');
const User = require('../models/User');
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

const store = {
  patients: [],
  admissions: [],
  users: [],
  counters: [],
  mlcCases: [],
  mlcDocuments: [],
  auditLogs: []
};

const flags = {
  failCloudinaryUpload: false,
  failDocCreate: false,
  failAuditCreate: false
};

const cloudinaryCalls = {
  uploads: [],
  destroys: []
};

const hospA = new mongoose.Types.ObjectId();
const users = {
  adminA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'admin_a', role: 'admin', isActive: true },
  docA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'doc_a', doctorName: 'Dr. Arjun', role: 'doctor', isActive: true },
  ipdA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'ipd_a', role: 'ipd', isActive: true }
};
store.users.push(...Object.values(users));

const patA = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospA,
  uhid: 'UHID-4B1',
  patientName: 'Test Patient 4B1',
  mobile: '9876543210',
  gender: 'Male',
  dob: new Date('1990-01-01'),
  address: 'Address 4B1'
};
store.patients.push(patA);

const eqId = (a, b) => String(a) === String(b);
const getByPath = (obj, path) => path.split('.').reduce((cur, p) => (cur == null || typeof cur !== 'object' ? undefined : cur[p]), obj);
const setByPath = (obj, path, value) => {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
};

const matchQuery = (doc, query) => {
  for (const [k, v] of Object.entries(query || {})) {
    if (k === '$or') { if (!v.some(s => matchQuery(doc, s))) return false; continue; }
    if (k === '$and') { if (!v.every(s => matchQuery(doc, s))) return false; continue; }
    const val = getByPath(doc, k);
    if (v && typeof v === 'object' && !(v instanceof mongoose.Types.ObjectId) && !(v instanceof Date)) {
      if (v.$ne !== undefined && (v.$ne === null ? val == null : (val === v.$ne || eqId(val, v.$ne)))) return false;
      if (v.$in !== undefined && !v.$in.some(item => eqId(val, item))) return false;
      if (v.$size !== undefined && (!Array.isArray(val) || val.length !== v.$size)) return false;
      if (v.$exists !== undefined && ((v.$exists && val === undefined) || (!v.$exists && val !== undefined))) return false;
    } else if (!eqId(val, v)) {
      return false;
    }
  }
  return true;
};

const buildQueryObj = (result) => {
  const q = {
    _result: result,
    populate(field) {
      const resolveSingle = (doc) => {
        if (!doc) return doc;
        const copy = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
        if (field === 'patientId' && copy.patientId) copy.patientId = store.patients.find(p => eqId(p._id, copy.patientId)) || copy.patientId;
        if (['examiningDoctorId', 'signedBy', 'createdBy', 'updatedBy', 'closedBy'].includes(field) && copy[field]) {
          copy[field] = store.users.find(u => eqId(u._id, copy[field])) || copy[field];
        }
        return copy;
      };
      q._result = Array.isArray(q._result) ? q._result.map(resolveSingle) : resolveSingle(q._result);
      return q;
    },
    select() { return q; },
    sort() { return q; },
    lean() { return q; },
    then(resolve, reject) { return Promise.resolve(q._result).then(resolve, reject); }
  };
  return q;
};

cloudinary.uploader.upload = async (uri, opts) => {
  if (flags.failCloudinaryUpload) throw new Error('Simulated Cloudinary upload failure');
  const id = `medora360/mlc/4b1_${cloudinaryCalls.uploads.length + 1}`;
  cloudinaryCalls.uploads.push({ uri, opts, public_id: id });
  return { public_id: id, secure_url: `https://res.cloudinary.com/mock/raw/upload/${id}` };
};
cloudinary.uploader.destroy = async (publicId, opts) => {
  cloudinaryCalls.destroys.push({ publicId, opts });
  return { result: 'ok' };
};

Patient.findOne = (q) => buildQueryObj(store.patients.find(p => matchQuery(p, q)) || null);
Visit.findOne = () => buildQueryObj(null);
IpdAdmission.findOne = () => buildQueryObj(null);
User.findOne = (q) => buildQueryObj(store.users.find(u => matchQuery(u, q)) || null);
MlcCounter.findOneAndUpdate = async ({ hospitalId, year }) => {
  let c = store.counters.find(x => eqId(x.hospitalId, hospitalId) && x.year === year);
  if (!c) { c = { hospitalId, year, prefix: 'MLC', sequence: 0 }; store.counters.push(c); }
  c.sequence += 1;
  return { ...c };
};

MlcCase.prototype.save = async function () {
  const plain = this.toObject();
  const idx = store.mlcCases.findIndex(x => eqId(x._id, plain._id));
  if (idx >= 0) store.mlcCases[idx] = plain;
  else store.mlcCases.push(plain);
  return this;
};
MlcCase.findOne = (q) => {
  const found = store.mlcCases.find(c => matchQuery(c, q));
  if (!found) return buildQueryObj(null);
  const doc = new MlcCase(found);
  doc.isNew = false;
  return buildQueryObj(doc);
};
MlcCase.exists = async (q) => (store.mlcCases.some(c => matchQuery(c, q)) ? { _id: true } : null);
MlcCase.findOneAndUpdate = (q, update) => {
  const idx = store.mlcCases.findIndex(c => matchQuery(c, q));
  if (idx === -1) return buildQueryObj(null);
  const updated = JSON.parse(JSON.stringify(store.mlcCases[idx]));
  if (update.$set) for (const [k, v] of Object.entries(update.$set)) setByPath(updated, k, v);
  if (update.$inc) for (const [k, v] of Object.entries(update.$inc)) setByPath(updated, k, (getByPath(updated, k) || 0) + v);
  if (update.$push) {
    for (const [k, v] of Object.entries(update.$push)) {
      const arr = getByPath(updated, k) || [];
      arr.push(v);
      setByPath(updated, k, arr);
    }
  }
  store.mlcCases[idx] = updated;
  const doc = new MlcCase(updated);
  doc.isNew = false;
  return buildQueryObj(doc);
};

MlcDocument.create = async (data) => {
  if (flags.failDocCreate) throw new Error('Simulated MlcDocument.create failure');
  const doc = { _id: new mongoose.Types.ObjectId(), ...data, isArchived: false, createdAt: new Date(), updatedAt: new Date() };
  store.mlcDocuments.push(doc);
  return doc;
};
MlcDocument.findOne = (q) => buildQueryObj(store.mlcDocuments.find(d => matchQuery(d, q)) || null);
MlcDocument.findOneAndUpdate = (q, update) => {
  const idx = store.mlcDocuments.findIndex(d => matchQuery(d, q));
  if (idx === -1) return buildQueryObj(null);
  const updated = JSON.parse(JSON.stringify(store.mlcDocuments[idx]));
  if (update.$set) for (const [k, v] of Object.entries(update.$set)) setByPath(updated, k, v);
  if (update.$push) {
    for (const [k, v] of Object.entries(update.$push)) {
      const arr = getByPath(updated, k) || [];
      arr.push(v);
      setByPath(updated, k, arr);
    }
  }
  store.mlcDocuments[idx] = updated;
  return buildQueryObj(updated);
};

MlcAuditLog.create = async (data) => {
  if (flags.failAuditCreate) throw new Error('Simulated MlcAuditLog.create failure');
  const log = { _id: new mongoose.Types.ObjectId(), ...data, createdAt: new Date() };
  store.auditLogs.push(log);
  return log;
};

const dispatchRoute = async (method, path, { user, params = {}, body = {}, query = {} }) => {
  const layer = mlcRoutes.stack.find(l => l.route && l.route.path === path && l.route.methods[method.toLowerCase()]);
  const handlers = layer.route.stack.map(s => s.handle).slice(1);
  const req = { user, params, body, query, headers: { 'user-agent': 'Phase4B1Test/1.0' }, ip: '127.0.0.1' };
  let statusCode = 200;
  let jsonPayload = null;
  let sent = false;
  const res = {
    status(c) { statusCode = c; return res; },
    json(p) { jsonPayload = p; sent = true; return res; }
  };
  let idx = 0;
  const next = async () => {
    if (sent || idx >= handlers.length) return;
    await handlers[idx++](req, res, next);
  };
  await next();
  return { status: statusCode, data: jsonPayload };
};

const samplePngDataUri = `data:image/png;base64,${Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64')}`;

(async () => {
  console.log('=== MLC PHASE 4B.1 HARDENING ISOLATED MOCK TESTS ===\n');

  const cRes = await dispatchRoute('POST', '/cases', {
    user: users.ipdA,
    body: { patientId: patA._id, incidentType: 'RTA', examiningDoctorId: users.docA._id }
  });
  assert.strictEqual(cRes.status, 201);
  const caseId = String(cRes.data.mlcCase._id);

  // Complete exam + injuries + sign MLR first
  await dispatchRoute('PUT', '/cases/:id/examination', {
    user: users.docA,
    params: { id: caseId },
    body: { consciousnessLevel: 'Conscious', gcsScore: 15, provisionalOpinion: 'Simple', clinicalNotes: 'Minor abrasion' }
  });
  await dispatchRoute('PUT', '/cases/:id/injuries', {
    user: users.docA,
    params: { id: caseId },
    body: { injuries: [{ injuryType: 'Abrasion', anatomicalSite: 'Arm', nature: 'Simple' }] }
  });
  const signRes = await dispatchRoute('POST', '/cases/:id/sign', {
    user: users.docA,
    params: { id: caseId },
    body: { confirmSign: true }
  });
  assert.strictEqual(signRes.status, 200);
  const snapshotBefore = JSON.stringify(store.mlcCases.find(c => eqId(c._id, caseId)).signedSnapshot);

  await runTest('FIX 1: Police intimation on MLR Signed case sets policeIntimation.intimationStatus without overwriting status or signedSnapshot', async () => {
    const res = await dispatchRoute('PATCH', '/cases/:id/police-intimation', {
      user: users.ipdA,
      params: { id: caseId },
      body: {
        policeStation: 'Central PS',
        intimationDateTime: new Date(Date.now() - 3600000).toISOString(),
        intimationMode: 'Written'
      }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.mlcCase.status, 'MLR Signed');
    assert.strictEqual(res.data.mlcCase.policeIntimation.intimationStatus, 'Intimated');
    assert.strictEqual(JSON.stringify(store.mlcCases.find(c => eqId(c._id, caseId)).signedSnapshot), snapshotBefore);

    const ackRes = await dispatchRoute('PATCH', '/cases/:id/police-intimation', {
      user: users.adminA,
      params: { id: caseId },
      body: { acknowledgmentNumber: 'ACK-4B1-01', acknowledgmentReceivedAt: new Date(Date.now() - 600000).toISOString() }
    });
    assert.strictEqual(ackRes.status, 200);
    assert.strictEqual(ackRes.data.mlcCase.status, 'MLR Signed');
    assert.strictEqual(ackRes.data.mlcCase.policeIntimation.intimationStatus, 'Acknowledged');
  });

  await runTest('FIX 2a: Cloudinary upload failure leaves zero MlcDocument records and zero destroy calls', async () => {
    const prevDocs = store.mlcDocuments.length;
    const prevDestroys = cloudinaryCalls.destroys.length;
    flags.failCloudinaryUpload = true;
    try {
      const res = await dispatchRoute('POST', '/cases/:id/documents', {
        user: users.docA,
        params: { id: caseId },
        body: { category: 'Wound Photo', title: 'Fail Upload', fileData: samplePngDataUri }
      });
      assert.strictEqual(res.status, 500);
      assert.strictEqual(store.mlcDocuments.length, prevDocs);
      assert.strictEqual(cloudinaryCalls.destroys.length, prevDestroys);
    } finally {
      flags.failCloudinaryUpload = false;
    }
  });

  await runTest('FIX 2b: MlcDocument.create failure after Cloudinary upload cleans up ONLY the newly uploaded asset', async () => {
    const okDoc = await dispatchRoute('POST', '/cases/:id/documents', {
      user: users.docA,
      params: { id: caseId },
      body: { category: 'Wound Photo', title: 'Valid Existing Photo', fileData: samplePngDataUri }
    });
    assert.strictEqual(okDoc.status, 201);
    const existingPublicId = okDoc.data.document.cloudinaryPublicId;

    const prevDocs = store.mlcDocuments.length;
    const prevDestroys = cloudinaryCalls.destroys.length;
    flags.failDocCreate = true;
    try {
      const failRes = await dispatchRoute('POST', '/cases/:id/documents', {
        user: users.docA,
        params: { id: caseId },
        body: { category: 'Wound Photo', title: 'DB Fail Photo', fileData: samplePngDataUri }
      });
      assert.strictEqual(failRes.status, 500);
      assert.strictEqual(store.mlcDocuments.length, prevDocs);
      assert.strictEqual(cloudinaryCalls.destroys.length, prevDestroys + 1);
      assert.notStrictEqual(cloudinaryCalls.destroys[cloudinaryCalls.destroys.length - 1].publicId, existingPublicId);
    } finally {
      flags.failDocCreate = false;
    }
  });

  await runTest('FIX 2c: MlcAuditLog.create failure after MlcDocument.create succeeds does NOT destroy persisted Cloudinary asset', async () => {
    const prevDocs = store.mlcDocuments.length;
    const prevDestroys = cloudinaryCalls.destroys.length;
    flags.failAuditCreate = true;
    try {
      const res = await dispatchRoute('POST', '/cases/:id/documents', {
        user: users.docA,
        params: { id: caseId },
        body: { category: 'Lab Report', title: 'Audit Fail Doc', fileData: samplePngDataUri }
      });
      assert.strictEqual(res.status, 500);
      assert.strictEqual(store.mlcDocuments.length, prevDocs + 1);
      assert.strictEqual(cloudinaryCalls.destroys.length, prevDestroys); // NEVER destroyed while persisted doc exists
    } finally {
      flags.failAuditCreate = false;
    }
  });

  await runTest('FIX 3: Closure without ack persists noAckJustification, includes it in CASE_CLOSED audit, preserves signedSnapshot, and blocks generic update', async () => {
    const c2Res = await dispatchRoute('POST', '/cases', {
      user: users.ipdA,
      body: { patientId: patA._id, incidentType: 'Fall', examiningDoctorId: users.docA._id }
    });
    const c2Id = String(c2Res.data.mlcCase._id);
    const snapBefore = store.mlcCases.find(c => eqId(c._id, c2Id)).signedSnapshot;

    const closeRes = await dispatchRoute('PATCH', '/cases/:id/close', {
      user: users.adminA,
      params: { id: c2Id },
      body: {
        closureReason: 'Police Intimation Not Applicable (Documented Justification)',
        closureRemarks: 'Accidental domestic fall, non-cognizable.',
        noAckJustification: 'Patient confirmed accidental domestic fall; police intimation waived per protocol.'
      }
    });
    assert.strictEqual(closeRes.status, 200);
    assert.strictEqual(
      closeRes.data.mlcCase.noAckJustification,
      'Patient confirmed accidental domestic fall; police intimation waived per protocol.'
    );
    assert.strictEqual(store.mlcCases.find(c => eqId(c._id, c2Id)).signedSnapshot, snapBefore);

    const closeAudit = store.auditLogs.find(l => l.action === 'CASE_CLOSED' && eqId(l.mlcCaseId, c2Id));
    assert.ok(closeAudit);
    assert.strictEqual(
      closeAudit.diff.after.noAckJustification,
      'Patient confirmed accidental domestic fall; police intimation waived per protocol.'
    );

    const tamperRes = await dispatchRoute('PUT', '/cases/:id', {
      user: users.adminA,
      params: { id: c2Id },
      body: { noAckJustification: 'Tampered justification' }
    });
    assert.strictEqual(tamperRes.status, 400);
  });

  await runTest('FIX 4: Custody/Archive audit failure returns 500 (never 200) while preserving append-only custodyLog; concurrent custody returns 409', async () => {
    const docId = String(store.mlcDocuments[0]._id);
    const prevLogLen = store.mlcDocuments[0].custodyLog.length;

    flags.failAuditCreate = true;
    try {
      const custodyFail = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', {
        user: users.ipdA,
        params: { id: caseId, docId },
        body: { eventType: 'SEALED', remarks: 'Sealed for audit failure test' }
      });
      assert.strictEqual(custodyFail.status, 500);
      assert.strictEqual(store.mlcDocuments[0].custodyLog.length, prevLogLen + 1);
    } finally {
      flags.failAuditCreate = false;
    }

    // Pre-signoff case for archive audit failure test
    const c3Res = await dispatchRoute('POST', '/cases', {
      user: users.ipdA,
      body: { patientId: patA._id, incidentType: 'Assault', examiningDoctorId: users.docA._id }
    });
    const c3Id = String(c3Res.data.mlcCase._id);
    const doc3Res = await dispatchRoute('POST', '/cases/:id/documents', {
      user: users.docA,
      params: { id: c3Id },
      body: { category: 'Wound Photo', title: 'Archive Audit Fail Test', fileData: samplePngDataUri }
    });
    const doc3Id = String(doc3Res.data.document._id);

    flags.failAuditCreate = true;
    try {
      const archFail = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', {
        user: users.adminA,
        params: { id: c3Id, docId: doc3Id },
        body: { eventType: 'ARCHIVED', reason: 'Duplicate blurry upload' }
      });
      assert.strictEqual(archFail.status, 500);
    } finally {
      flags.failAuditCreate = false;
    }

    // Concurrent custody request returns 409 without creating audit
    const origFindOneAndUpdate = MlcDocument.findOneAndUpdate;
    MlcDocument.findOneAndUpdate = () => buildQueryObj(null);
    const auditCountBefore = store.auditLogs.length;
    try {
      const conflictRes = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', {
        user: users.ipdA,
        params: { id: caseId, docId },
        body: { eventType: 'LAB_SUBMITTED', recipient: 'FSL Lab' }
      });
      assert.strictEqual(conflictRes.status, 409);
      assert.strictEqual(store.auditLogs.length, auditCountBefore);
    } finally {
      MlcDocument.findOneAndUpdate = origFindOneAndUpdate;
    }
  });

  console.log(`\n=== SUMMARY: ${passed}/${total} Phase 4B.1 Tests Passed ===`);
  if (passed !== total) process.exit(1);
})();
