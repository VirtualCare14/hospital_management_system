/**
 * testMlcPhase4B.js
 * Isolated Unit & Mock Verification Suite for MLC Phase 4B:
 * Police Intimation, Evidence Upload, Chain of Custody, and Case Closure.
 * Zero MongoDB connections, zero database writes, zero real Cloudinary uploads.
 */

const assert = require('assert');
const crypto = require('crypto');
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
  visits: [],
  admissions: [],
  users: [],
  counters: [],
  mlcCases: [],
  mlcDocuments: [],
  auditLogs: []
};

const cloudinaryCalls = {
  uploads: [],
  destroys: [],
  shouldFailUpload: false
};

const hospA = new mongoose.Types.ObjectId();
const hospB = new mongoose.Types.ObjectId();

const users = {
  adminA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'admin_a', role: 'admin', isActive: true },
  docAssigned: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'doc_1', doctorName: 'Dr. Arjun', role: 'doctor', isActive: true },
  docOther: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'doc_2', doctorName: 'Dr. Meera', role: 'doctor', isActive: true },
  ipdA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'ipd_a', role: 'ipd', isActive: true },
  receptionA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'recp_a', role: 'reception', isActive: true },
  nursingA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'nurse_a', role: 'nursing', isActive: true },
  pharmacyA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'pharm_a', role: 'pharmacy', isActive: true },
  labA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'lab_a', role: 'lab', isActive: true },
  billingA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'bill_a', role: 'billing', isActive: true },
  clinicA: { _id: new mongoose.Types.ObjectId(), hospitalId: hospA, username: 'clinic_a', role: 'clinic', isActive: true },
  adminHospB: { _id: new mongoose.Types.ObjectId(), hospitalId: hospB, username: 'admin_b', role: 'admin', isActive: true },
  docHospB: { _id: new mongoose.Types.ObjectId(), hospitalId: hospB, username: 'doc_b', doctorName: 'Dr. B', role: 'doctor', isActive: true }
};
store.users.push(...Object.values(users));

const patA = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospA,
  uhid: 'UHID-A-4B',
  patientName: 'Rohan Patient',
  mobile: '9876543210',
  gender: 'Male',
  dob: new Date('1991-03-15'),
  address: 'Confidential Street 4B'
};
store.patients.push(patA);

const admA = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospA,
  patientId: patA._id,
  ipdNumber: 'IPD-4B-001',
  pidNumber: 'PID-4B-001',
  status: 'Admitted',
  admissionDate: new Date()
};
store.admissions.push(admA);

const eqId = (a, b) => String(a) === String(b);

const getByPath = (obj, path) => {
  const parts = path.split('.');
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[p];
  }
  return cur;
};

const setByPath = (obj, path, value) => {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (!cur[p] || typeof cur[p] !== 'object') cur[p] = {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
};

const matchQuery = (doc, query) => {
  for (const [k, v] of Object.entries(query || {})) {
    if (k === '$or') { if (!v.some(s => matchQuery(doc, s))) return false; continue; }
    if (k === '$and') { if (!v.every(s => matchQuery(doc, s))) return false; continue; }
    const val = getByPath(doc, k);
    if (v && typeof v === 'object' && !(v instanceof mongoose.Types.ObjectId) && !(v instanceof Date)) {
      if (v.$ne !== undefined) {
        if (v.$ne === null ? val == null : (val === v.$ne || eqId(val, v.$ne))) return false;
      }
      if (v.$in !== undefined && !v.$in.some(item => eqId(val, item))) return false;
      if (v.$nin !== undefined && v.$nin.some(item => val === item)) return false;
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
        if (field === 'admissionId' && copy.admissionId) copy.admissionId = store.admissions.find(a => eqId(a._id, copy.admissionId)) || copy.admissionId;
        if (['examiningDoctorId', 'signedBy', 'createdBy', 'updatedBy', 'closedBy'].includes(field) && copy[field]) {
          copy[field] = store.users.find(u => eqId(u._id, copy[field])) || copy[field];
        }
        return copy;
      };
      q._result = Array.isArray(q._result) ? q._result.map(resolveSingle) : resolveSingle(q._result);
      return q;
    },
    select() { return q; },
    sort(sortObj) {
      if (Array.isArray(q._result) && sortObj) {
        const [field, dir] = Object.entries(sortObj)[0];
        q._result = [...q._result].sort((a, b) => (new Date(a[field]) - new Date(b[field])) * dir);
      }
      return q;
    },
    lean() { return q; },
    then(resolve, reject) { return Promise.resolve(q._result).then(resolve, reject); }
  };
  return q;
};

const wrapMlcDoc = (raw) => {
  if (!raw) return null;
  const doc = { ...raw };
  doc.toObject = () => JSON.parse(JSON.stringify(raw));
  return doc;
};

// Mock Cloudinary
cloudinary.uploader.upload = async (uri, opts) => {
  if (cloudinaryCalls.shouldFailUpload) {
    throw new Error('Simulated Cloudinary outage');
  }
  const id = `medora360/mlc/mock_${cloudinaryCalls.uploads.length + 1}`;
  cloudinaryCalls.uploads.push({ uri, opts, public_id: id });
  return {
    public_id: id,
    secure_url: `https://res.cloudinary.com/mock/raw/upload/${id}`
  };
};

cloudinary.uploader.destroy = async (publicId, opts) => {
  cloudinaryCalls.destroys.push({ publicId, opts });
  return { result: 'ok' };
};

// Mock Mongoose models
Patient.findOne = (q) => buildQueryObj(store.patients.find(p => matchQuery(p, q)) || null);
Visit.findOne = () => buildQueryObj(null);
IpdAdmission.findOne = (q) => buildQueryObj(store.admissions.find(a => matchQuery(a, q)) || null);
User.findOne = (q) => buildQueryObj(store.users.find(u => matchQuery(u, q)) || null);

MlcCounter.findOneAndUpdate = async ({ hospitalId, year }) => {
  let c = store.counters.find(x => eqId(x.hospitalId, hospitalId) && x.year === year);
  if (!c) {
    c = { hospitalId, year, prefix: 'MLC', sequence: 0 };
    store.counters.push(c);
  }
  c.sequence += 1;
  return { ...c };
};

MlcCase.prototype.save = async function () {
  const err = this.validateSync();
  if (err) throw err;
  const plain = this.toObject();
  const idx = store.mlcCases.findIndex(x => eqId(x._id, plain._id));
  if (idx >= 0) {
    plain.updatedAt = new Date();
    store.mlcCases[idx] = plain;
  } else {
    plain.createdAt = new Date();
    plain.updatedAt = new Date();
    store.mlcCases.push(plain);
  }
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
  const current = store.mlcCases[idx];
  const updated = JSON.parse(JSON.stringify(current));
  if (update.$set) {
    for (const [k, v] of Object.entries(update.$set)) {
      setByPath(updated, k, v);
    }
    if (Array.isArray(updated.injuries)) {
      updated.injuries = updated.injuries.map(inj => (
        inj._id ? inj : { ...inj, _id: new mongoose.Types.ObjectId() }
      ));
    }
  }
  if (update.$inc) {
    for (const [k, v] of Object.entries(update.$inc)) {
      setByPath(updated, k, (getByPath(updated, k) || 0) + v);
    }
  }
  if (update.$push) {
    for (const [k, v] of Object.entries(update.$push)) {
      const arr = getByPath(updated, k) || [];
      arr.push(v);
      setByPath(updated, k, arr);
    }
  }
  updated.updatedAt = new Date();
  store.mlcCases[idx] = updated;
  const doc = new MlcCase(updated);
  doc.isNew = false;
  return buildQueryObj(doc);
};

let simulateDocCreateFailure = false;

MlcDocument.create = async (data) => {
  if (simulateDocCreateFailure) {
    throw new Error('Simulated MongoDB persistence failure');
  }
  const doc = {
    _id: new mongoose.Types.ObjectId(),
    ...data,
    isArchived: false,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  store.mlcDocuments.push(doc);
  return doc;
};

MlcDocument.find = (q) => {
  const matches = store.mlcDocuments.filter(d => matchQuery(d, q));
  return buildQueryObj(matches);
};

MlcDocument.findOne = (q) => {
  const found = store.mlcDocuments.find(d => matchQuery(d, q));
  return buildQueryObj(found || null);
};

MlcDocument.findOneAndUpdate = (q, update) => {
  const idx = store.mlcDocuments.findIndex(d => matchQuery(d, q));
  if (idx === -1) return buildQueryObj(null);
  const current = store.mlcDocuments[idx];
  const updated = JSON.parse(JSON.stringify(current));
  if (update.$set) {
    for (const [k, v] of Object.entries(update.$set)) {
      setByPath(updated, k, v);
    }
  }
  if (update.$push) {
    for (const [k, v] of Object.entries(update.$push)) {
      const arr = getByPath(updated, k) || [];
      arr.push(v);
      setByPath(updated, k, arr);
    }
  }
  updated.updatedAt = new Date();
  store.mlcDocuments[idx] = updated;
  return buildQueryObj(updated);
};

MlcAuditLog.create = async (data) => {
  const log = { _id: new mongoose.Types.ObjectId(), ...data, createdAt: new Date() };
  store.auditLogs.push(log);
  return log;
};

MlcAuditLog.find = (q) => buildQueryObj(store.auditLogs.filter(l => matchQuery(l, q)));

const dispatchRoute = async (method, path, { user, params = {}, body = {}, query = {} }) => {
  const layer = mlcRoutes.stack.find(
    l => l.route && l.route.path === path && l.route.methods[method.toLowerCase()]
  );
  if (!layer) throw new Error(`Route not found: ${method} ${path}`);

  const handlers = layer.route.stack.map(s => s.handle).slice(1); // skip authMiddleware
  const req = {
    user,
    params,
    body,
    query,
    headers: { 'user-agent': 'Phase4BTest/1.0' },
    ip: '127.0.0.1'
  };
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
    const fn = handlers[idx++];
    await fn(req, res, next);
  };
  await next();
  return { status: statusCode, data: jsonPayload };
};

const samplePngBytes = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const samplePngDataUri = `data:image/png;base64,${samplePngBytes.toString('base64')}`;
const samplePdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n', 'utf8');
const samplePdfDataUri = `data:application/pdf;base64,${samplePdfBytes.toString('base64')}`;

(async () => {
  console.log('=== MLC PHASE 4B ISOLATED MOCK VERIFICATION ===\n');

  // Seed a primary MLC case
  const createRes = await dispatchRoute('POST', '/cases', {
    user: users.ipdA,
    body: {
      patientId: patA._id,
      admissionId: admA._id,
      incidentType: 'RTA',
      examiningDoctorId: users.docAssigned._id
    }
  });
  assert.strictEqual(createRes.status, 201);
  const caseId = String(createRes.data.mlcCase._id);

  await runTest('Record valid police intimation and create POLICE_INTIMATION_RECORDED audit', async () => {
    const intimationDate = new Date(Date.now() - 3600 * 1000).toISOString();
    const res = await dispatchRoute('PATCH', '/cases/:id/police-intimation', {
      user: users.ipdA,
      params: { id: caseId },
      body: {
        policeStation: 'Sector 86 Police Station',
        intimationDateTime: intimationDate,
        intimationMode: 'Written',
        ioName: 'SI Rajesh Kumar',
        ioBadgeNumber: 'HR-4421',
        gdOrFirNumber: 'GD-2026-99'
      }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.mlcCase.policeIntimation.policeStation, 'Sector 86 Police Station');
    assert.strictEqual(res.data.mlcCase.policeIntimation.intimationMode, 'Written');
    assert.ok(store.auditLogs.some(l => l.action === 'POLICE_INTIMATION_RECORDED' && eqId(l.mlcCaseId, caseId)));
  });

  await runTest('Reject future police intimation date', async () => {
    // Create a second case without intimation yet
    const c2 = await dispatchRoute('POST', '/cases', {
      user: users.ipdA,
      body: { patientId: patA._id, incidentType: 'Assault', examiningDoctorId: users.docAssigned._id }
    });
    const futureDate = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const res = await dispatchRoute('PATCH', '/cases/:id/police-intimation', {
      user: users.docAssigned,
      params: { id: String(c2.data.mlcCase._id) },
      body: {
        policeStation: 'City PS',
        intimationDateTime: futureDate,
        intimationMode: 'Email'
      }
    });
    assert.strictEqual(res.status, 400);
  });

  await runTest('Reject acknowledgment date preceding intimation date', async () => {
    const tooEarlyAck = new Date(Date.now() - 7200 * 1000).toISOString();
    const res = await dispatchRoute('PATCH', '/cases/:id/police-intimation', {
      user: users.adminA,
      params: { id: caseId },
      body: {
        acknowledgmentNumber: 'ACK-EARLY',
        acknowledgmentReceivedAt: tooEarlyAck
      }
    });
    assert.strictEqual(res.status, 400);
  });

  await runTest('Update police acknowledgment separately while preserving original intimation fields', async () => {
    const beforeIntimation = store.mlcCases.find(c => eqId(c._id, caseId)).policeIntimation;
    const ackTime = new Date(Date.now() - 600 * 1000).toISOString();
    const res = await dispatchRoute('PATCH', '/cases/:id/police-intimation', {
      user: users.adminA,
      params: { id: caseId },
      body: {
        policeStation: 'TAMPERED PS',
        intimationMode: 'Fax',
        acknowledgmentNumber: 'ACK-2026-501',
        acknowledgmentReceivedAt: ackTime
      }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.mlcCase.policeIntimation.policeStation, beforeIntimation.policeStation);
    assert.strictEqual(res.data.mlcCase.policeIntimation.intimationMode, beforeIntimation.intimationMode);
    assert.strictEqual(res.data.mlcCase.policeIntimation.acknowledgmentNumber, 'ACK-2026-501');
    assert.ok(store.auditLogs.some(l => l.action === 'POLICE_ACK_UPDATED' && eqId(l.mlcCaseId, caseId)));
  });

  await runTest('Police intimation pre-signoff does not block examination, injuries, or MLR signing', async () => {
    const examRes = await dispatchRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned,
      params: { id: caseId },
      body: {
        consciousnessLevel: 'Conscious',
        gcsScore: 15,
        provisionalOpinion: 'Simple',
        clinicalNotes: 'Patient alert and oriented, abrasion on forearm.'
      }
    });
    assert.strictEqual(examRes.status, 200);

    const injRes = await dispatchRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: caseId },
      body: {
        injuries: [{ injuryType: 'Abrasion', anatomicalSite: 'Left Forearm', nature: 'Simple', dimensions: '3x1 cm' }]
      }
    });
    assert.strictEqual(injRes.status, 200);
  });

  let doc1Id = null;
  let doc2Id = null;

  await runTest('Upload valid PNG/PDF evidence -> server SHA-256 checksum & initial COLLECTED custody', async () => {
    const expectedHash = crypto.createHash('sha256').update(samplePngBytes).digest('hex');
    const res = await dispatchRoute('POST', '/cases/:id/documents', {
      user: users.docAssigned,
      params: { id: caseId },
      body: {
        category: 'Wound Photo',
        title: 'Forearm Abrasion Photo',
        originalFileName: 'forearm.png',
        fileData: samplePngDataUri,
        sha256Checksum: 'client-fake-checksum-should-be-ignored'
      }
    });
    assert.strictEqual(res.status, 201);
    doc1Id = String(res.data.document._id);
    assert.strictEqual(res.data.document.sha256Checksum, expectedHash);
    assert.strictEqual(res.data.document.custodyLog.length, 1);
    assert.strictEqual(res.data.document.custodyLog[0].event, 'COLLECTED');
    assert.ok(store.auditLogs.some(l => l.action === 'DOCUMENT_UPLOADED' && eqId(l.mlcCaseId, caseId)));

    const pdfRes = await dispatchRoute('POST', '/cases/:id/documents', {
      user: users.ipdA,
      params: { id: caseId },
      body: {
        category: 'Police Intimation',
        title: 'Police Memo Scan',
        originalFileName: 'memo.pdf',
        fileData: samplePdfDataUri
      }
    });
    assert.strictEqual(pdfRes.status, 201);
    doc2Id = String(pdfRes.data.document._id);
  });

  await runTest('Reject unsupported MIME type on evidence upload', async () => {
    const res = await dispatchRoute('POST', '/cases/:id/documents', {
      user: users.adminA,
      params: { id: caseId },
      body: {
        category: 'Other',
        title: 'Malicious Script',
        fileData: `data:text/html;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`
      }
    });
    assert.strictEqual(res.status, 400);
  });

  await runTest('Reject oversized evidence upload', async () => {
    const prevLimit = process.env.MLC_MAX_EVIDENCE_BYTES;
    process.env.MLC_MAX_EVIDENCE_BYTES = '10';
    try {
      const res = await dispatchRoute('POST', '/cases/:id/documents', {
        user: users.adminA,
        params: { id: caseId },
        body: {
          category: 'Wound Photo',
          title: 'Too Large Image',
          fileData: samplePngDataUri
        }
      });
      assert.strictEqual(res.status, 400);
    } finally {
      if (prevLimit === undefined) delete process.env.MLC_MAX_EVIDENCE_BYTES;
      else process.env.MLC_MAX_EVIDENCE_BYTES = prevLimit;
    }
  });

  await runTest('Clean up newly uploaded Cloudinary object on DB persistence failure without deleting existing evidence', async () => {
    const beforeDocCount = store.mlcDocuments.length;
    const beforeDestroys = cloudinaryCalls.destroys.length;
    simulateDocCreateFailure = true;
    try {
      const res = await dispatchRoute('POST', '/cases/:id/documents', {
        user: users.adminA,
        params: { id: caseId },
        body: {
          category: 'Radiology / X-Ray',
          title: 'Failing DB Save Doc',
          fileData: samplePngDataUri
        }
      });
      assert.strictEqual(res.status, 500);
      assert.strictEqual(store.mlcDocuments.length, beforeDocCount);
      assert.strictEqual(cloudinaryCalls.destroys.length, beforeDestroys + 1);
    } finally {
      simulateDocCreateFailure = false;
    }
  });

  await runTest('Append valid custody events (SEALED, TRANSFERRED_TO_IO, LAB_SUBMITTED) and audit CUSTODY_UPDATED', async () => {
    const sRes = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', {
      user: users.ipdA,
      params: { id: caseId, docId: doc1Id },
      body: { eventType: 'SEALED', remarks: 'Sealed in evidence envelope #12' }
    });
    assert.strictEqual(sRes.status, 200);
    assert.strictEqual(sRes.data.document.custodyLog.length, 2);

    const tRes = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', {
      user: users.docAssigned,
      params: { id: caseId, docId: doc1Id },
      body: { eventType: 'TRANSFERRED_TO_IO', recipient: 'SI Rajesh Kumar (HR-4421)', remarks: 'Handed over with receipt' }
    });
    assert.strictEqual(tRes.status, 200);
    assert.strictEqual(tRes.data.document.custodyLog.length, 3);
    assert.ok(store.auditLogs.some(l => l.action === 'CUSTODY_UPDATED' && eqId(l.mlcCaseId, caseId)));
  });

  await runTest('Reject TRANSFERRED_TO_IO and LAB_SUBMITTED without recipient', async () => {
    const r1 = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', {
      user: users.adminA,
      params: { id: caseId, docId: doc1Id },
      body: { eventType: 'TRANSFERRED_TO_IO', remarks: 'Missing recipient' }
    });
    assert.strictEqual(r1.status, 400);

    const r2 = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', {
      user: users.adminA,
      params: { id: caseId, docId: doc1Id },
      body: { eventType: 'LAB_SUBMITTED' }
    });
    assert.strictEqual(r2.status, 400);
  });

  await runTest('Archive requires admin, mandatory reason, and pre-signoff state', async () => {
    // Non-admin rejected
    const nonAdmin = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', {
      user: users.docAssigned,
      params: { id: caseId, docId: doc2Id },
      body: { eventType: 'ARCHIVED', reason: 'Duplicate scan' }
    });
    assert.strictEqual(nonAdmin.status, 403);

    // Admin without reason rejected
    const noReason = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', {
      user: users.adminA,
      params: { id: caseId, docId: doc2Id },
      body: { eventType: 'ARCHIVED' }
    });
    assert.strictEqual(noReason.status, 400);

    // Admin pre-signoff with reason succeeds
    const okArchive = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', {
      user: users.adminA,
      params: { id: caseId, docId: doc2Id },
      body: { eventType: 'ARCHIVED', reason: 'Blurry duplicate upload replaced by clear scan' }
    });
    assert.strictEqual(okArchive.status, 200);
    assert.strictEqual(okArchive.data.document.isArchived, true);
    assert.ok(store.auditLogs.some(l => l.action === 'DOCUMENT_ARCHIVED' && eqId(l.mlcCaseId, caseId)));

    // Sign MLR, then archiving another doc must return 409
    const signRes = await dispatchRoute('POST', '/cases/:id/sign', {
      user: users.docAssigned,
      params: { id: caseId },
      body: { confirmSign: true }
    });
    assert.strictEqual(signRes.status, 200);

    const postSignArchive = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', {
      user: users.adminA,
      params: { id: caseId, docId: doc1Id },
      body: { eventType: 'ARCHIVED', reason: 'Try after signoff' }
    });
    assert.strictEqual(postSignArchive.status, 409);
  });

  await runTest('MlcDocument blocks delete operations and exposes no delete route', async () => {
    const deleteRoutes = mlcRoutes.stack.filter(l => l.route && l.route.methods.delete);
    assert.strictEqual(deleteRoutes.length, 0);
    assert.ok(MlcDocument.schema.s.hooks._pres.has('deleteOne'));
    assert.ok(MlcDocument.schema.s.hooks._pres.has('findOneAndDelete'));
    assert.ok(MlcDocument.schema.s.hooks._pres.has('deleteMany'));
  });

  await runTest('Concurrent custody update returns 409 Conflict', async () => {
    const origFindOneAndUpdate = MlcDocument.findOneAndUpdate;
    let first = true;
    MlcDocument.findOneAndUpdate = (...args) => {
      if (first) {
        first = false;
        return buildQueryObj(null); // Simulate concurrent $size mismatch
      }
      return origFindOneAndUpdate(...args);
    };
    try {
      const res = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', {
        user: users.adminA,
        params: { id: caseId, docId: doc1Id },
        body: { eventType: 'LAB_SUBMITTED', recipient: 'FSL Lab' }
      });
      assert.strictEqual(res.status, 409);
    } finally {
      MlcDocument.findOneAndUpdate = origFindOneAndUpdate;
    }
  });

  await runTest('GET /cases/:id/documents returns documents and logs DOCUMENT_VIEWED', async () => {
    const res = await dispatchRoute('GET', '/cases/:id/documents', {
      user: users.docAssigned,
      params: { id: caseId }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.documents.length, 2);
    assert.ok(store.auditLogs.some(l => l.action === 'DOCUMENT_VIEWED' && eqId(l.mlcCaseId, caseId)));
  });

  await runTest('Unauthorized roles (reception, nursing, pharmacy, lab, billing, clinic) receive 403 on all Phase 4B endpoints', async () => {
    const deniedUsers = [users.receptionA, users.nursingA, users.pharmacyA, users.labA, users.billingA, users.clinicA];
    for (const u of deniedUsers) {
      const r1 = await dispatchRoute('PATCH', '/cases/:id/police-intimation', { user: u, params: { id: caseId }, body: {} });
      const r2 = await dispatchRoute('POST', '/cases/:id/documents', { user: u, params: { id: caseId }, body: {} });
      const r3 = await dispatchRoute('GET', '/cases/:id/documents', { user: u, params: { id: caseId } });
      const r4 = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', { user: u, params: { id: caseId, docId: doc1Id }, body: {} });
      const r5 = await dispatchRoute('PATCH', '/cases/:id/close', { user: u, params: { id: caseId }, body: {} });
      assert.strictEqual(r1.status, 403);
      assert.strictEqual(r2.status, 403);
      assert.strictEqual(r3.status, 403);
      assert.strictEqual(r4.status, 403);
      assert.strictEqual(r5.status, 403);
    }
    // Also ipd cannot close MLC case
    const rIpdClose = await dispatchRoute('PATCH', '/cases/:id/close', { user: users.ipdA, params: { id: caseId }, body: {} });
    assert.strictEqual(rIpdClose.status, 403);
  });

  await runTest('Cross-hospital isolation returns 403 across Phase 4B endpoints', async () => {
    const r1 = await dispatchRoute('PATCH', '/cases/:id/police-intimation', { user: users.adminHospB, params: { id: caseId }, body: {} });
    const r2 = await dispatchRoute('POST', '/cases/:id/documents', { user: users.adminHospB, params: { id: caseId }, body: {} });
    const r3 = await dispatchRoute('GET', '/cases/:id/documents', { user: users.adminHospB, params: { id: caseId } });
    const r4 = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', { user: users.adminHospB, params: { id: caseId, docId: doc1Id }, body: {} });
    const r5 = await dispatchRoute('PATCH', '/cases/:id/close', { user: users.adminHospB, params: { id: caseId }, body: {} });
    assert.strictEqual(r1.status, 403);
    assert.strictEqual(r2.status, 403);
    assert.strictEqual(r3.status, 403);
    assert.strictEqual(r4.status, 403);
    assert.strictEqual(r5.status, 403);
  });

  await runTest('Unassigned doctor receives 403 across Phase 4B endpoints', async () => {
    const r1 = await dispatchRoute('PATCH', '/cases/:id/police-intimation', { user: users.docOther, params: { id: caseId }, body: {} });
    const r2 = await dispatchRoute('POST', '/cases/:id/documents', { user: users.docOther, params: { id: caseId }, body: {} });
    const r3 = await dispatchRoute('GET', '/cases/:id/documents', { user: users.docOther, params: { id: caseId } });
    const r4 = await dispatchRoute('POST', '/cases/:id/documents/:docId/custody', { user: users.docOther, params: { id: caseId, docId: doc1Id }, body: {} });
    const r5 = await dispatchRoute('PATCH', '/cases/:id/close', { user: users.docOther, params: { id: caseId }, body: {} });
    assert.strictEqual(r1.status, 403);
    assert.strictEqual(r2.status, 403);
    assert.strictEqual(r3.status, 403);
    assert.strictEqual(r4.status, 403);
    assert.strictEqual(r5.status, 403);
  });

  await runTest('Close MLC case with acknowledgment, preserve signedSnapshot & IpdAdmission.status, reject duplicate close', async () => {
    const snapshotBefore = JSON.stringify(store.mlcCases.find(c => eqId(c._id, caseId)).signedSnapshot);

    const closeRes = await dispatchRoute('PATCH', '/cases/:id/close', {
      user: users.docAssigned,
      params: { id: caseId },
      body: {
        closureReason: 'MLR Completed & Police Intimated',
        closureRemarks: 'MLR signed and handed over to SI Rajesh Kumar with ACK-2026-501.'
      }
    });
    assert.strictEqual(closeRes.status, 200);
    assert.strictEqual(closeRes.data.mlcCase.status, 'Closed');
    assert.strictEqual(closeRes.data.mlcCase.closureReason, 'MLR Completed & Police Intimated');
    assert.strictEqual(JSON.stringify(closeRes.data.mlcCase.signedSnapshot), snapshotBefore);
    assert.strictEqual(admA.status, 'Admitted'); // IPD Admission status untouched
    assert.ok(store.auditLogs.some(l => l.action === 'CASE_CLOSED' && eqId(l.mlcCaseId, caseId)));

    // Duplicate close rejected
    const dupRes = await dispatchRoute('PATCH', '/cases/:id/close', {
      user: users.adminA,
      params: { id: caseId },
      body: {
        closureReason: 'MLR Completed & Police Intimated',
        closureRemarks: 'Attempt duplicate closure'
      }
    });
    assert.strictEqual(dupRes.status, 409);

    // Case without police acknowledgment requires noAckJustification
    const cNoAck = await dispatchRoute('POST', '/cases', {
      user: users.ipdA,
      body: { patientId: patA._id, incidentType: 'Fall', examiningDoctorId: users.docAssigned._id }
    });
    const noAckFail = await dispatchRoute('PATCH', '/cases/:id/close', {
      user: users.adminA,
      params: { id: String(cNoAck.data.mlcCase._id) },
      body: {
        closureReason: 'Administrative Closure',
        closureRemarks: 'Closing case registered in error.'
      }
    });
    assert.strictEqual(noAckFail.status, 400);

    const noAckOk = await dispatchRoute('PATCH', '/cases/:id/close', {
      user: users.adminA,
      params: { id: String(cNoAck.data.mlcCase._id) },
      body: {
        closureReason: 'Administrative Closure',
        closureRemarks: 'Closing duplicate case.',
        noAckJustification: 'Duplicate registration before police memo dispatch.'
      }
    });
    assert.strictEqual(noAckOk.status, 200);
    assert.strictEqual(noAckOk.data.mlcCase.status, 'Closed');
  });

  console.log(`\n=== SUMMARY: ${passed}/${total} Phase 4B Tests Passed ===`);
  if (passed !== total) process.exit(1);
})();
