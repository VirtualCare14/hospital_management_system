/**
 * testMlcPhase4A.js
 * Isolated Unit & Mock Verification Suite for MLC Phase 4A:
 * Examination, Injury Documentation, MLR Sign-off, and Post-Signature Addendum.
 * Zero MongoDB connections or database writes.
 */

const assert = require('assert');
const mongoose = require('mongoose');

const MlcCase = require('../models/MlcCase');
const MlcCounter = require('../models/MlcCounter');
const MlcAuditLog = require('../models/MlcAuditLog');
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
  auditLogs: []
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
  docHospB: { _id: new mongoose.Types.ObjectId(), hospitalId: hospB, username: 'doc_b', doctorName: 'Dr. B', role: 'doctor', isActive: true }
};
store.users.push(...Object.values(users));

const patA = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospA,
  uhid: 'UHID-A-4A',
  patientName: 'Vikram Patient',
  mobile: '9876543210',
  gender: 'Male',
  dob: new Date('1992-01-01'),
  address: 'Confidential Address'
};
store.patients.push(patA);

const admA = {
  _id: new mongoose.Types.ObjectId(),
  hospitalId: hospA,
  patientId: patA._id,
  ipdNumber: 'IPD-4A-001',
  pidNumber: 'PID-4A-001',
  status: 'Admitted',
  admissionDate: new Date()
};
store.admissions.push(admA);

const eqId = (a, b) => String(a) === String(b);
const matchQuery = (doc, query) => {
  for (const [k, v] of Object.entries(query || {})) {
    if (k === '$or') { if (!v.some(s => matchQuery(doc, s))) return false; continue; }
    if (k === '$and') { if (!v.every(s => matchQuery(doc, s))) return false; continue; }
    if (v && typeof v === 'object' && !(v instanceof mongoose.Types.ObjectId) && !(v instanceof Date)) {
      if (v.$ne !== undefined) {
        if (v.$ne === null ? doc[k] == null : (doc[k] === v.$ne || eqId(doc[k], v.$ne))) return false;
      }
      if (v.$in !== undefined && !v.$in.some(item => eqId(doc[k], item))) return false;
      if (v.$nin !== undefined && v.$nin.some(item => doc[k] === item)) return false;
      if (v.$size !== undefined && (!Array.isArray(doc[k]) || doc[k].length !== v.$size)) return false;
      if (v.$exists !== undefined && ((v.$exists && doc[k] === undefined) || (!v.$exists && doc[k] !== undefined))) return false;
    } else if (!eqId(doc[k], v)) {
      return false;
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
        if (field === 'patientId' && copy.patientId) copy.patientId = store.patients.find(p => eqId(p._id, copy.patientId)) || copy.patientId;
        if (field === 'admissionId' && copy.admissionId) copy.admissionId = store.admissions.find(a => eqId(a._id, copy.admissionId)) || copy.admissionId;
        if (['examiningDoctorId', 'signedBy', 'createdBy', 'updatedBy'].includes(field) && copy[field]) {
          copy[field] = store.users.find(u => eqId(u._id, copy[field])) || copy[field];
        }
        return copy;
      };
      this._val = isArray ? this._val.map(pop) : pop(this._val);
      return this;
    },
    sort() { return this; },
    skip(n) { if (isArray) this._val = this._val.slice(n); return this; },
    limit(n) { if (isArray) this._val = this._val.slice(0, n); return this; },
    lean() { return Promise.resolve(this._val); },
    then(resolve, reject) { return Promise.resolve(this._val).then(resolve, reject); }
  };
  return obj;
};

Patient.findOne = (q) => makeChainable(store.patients.find(d => matchQuery(d, q)) || null);
Patient.exists = async (q) => store.patients.some(d => matchQuery(d, q)) ? { _id: true } : null;
IpdAdmission.findOne = (q) => makeChainable(store.admissions.find(d => matchQuery(d, q)) || null);
IpdAdmission.find = (q) => makeChainable(store.admissions.filter(d => matchQuery(d, q)), true);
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
  const found = store.mlcCases.find(d => matchQuery(d, q));
  if (!found) return makeChainable(null);
  const doc = new MlcCase(found);
  doc.isNew = false;
  return makeChainable(doc);
};
MlcCase.exists = async (q) => store.mlcCases.some(d => matchQuery(d, q)) ? { _id: true } : null;

const defaultMlcFindOneAndUpdate = async (filter, update) => {
  const idx = store.mlcCases.findIndex(d => matchQuery(d, filter));
  if (idx < 0) return null;
  const target = { ...store.mlcCases[idx] };
  if (update.$set) {
    Object.assign(target, update.$set);
    if (Array.isArray(target.injuries)) {
      target.injuries = target.injuries.map(inj => (
        inj._id ? inj : { ...inj, _id: new mongoose.Types.ObjectId() }
      ));
    }
  }
  if (update.$inc) {
    for (const [k, amt] of Object.entries(update.$inc)) {
      target[k] = (target[k] ?? 1) + amt;
    }
  }
  if (update.$push) {
    for (const [k, val] of Object.entries(update.$push)) {
      target[k] = [...(target[k] || []), val];
    }
  }
  store.mlcCases[idx] = target;
  const doc = new MlcCase(target);
  doc.isNew = false;
  return doc;
};
MlcCase.findOneAndUpdate = defaultMlcFindOneAndUpdate;

MlcAuditLog.create = async (doc) => {
  const inst = new MlcAuditLog(doc);
  const err = inst.validateSync();
  if (err) throw err;
  store.auditLogs.push(inst.toObject());
  return inst;
};
MlcAuditLog.find = (q) => makeChainable(store.auditLogs.filter(d => matchQuery(d, q)), true);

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
    headers: { 'user-agent': 'MlcPhase4ATest/1.0' },
    header() { return undefined; }
  };

  let statusCode = 200;
  let jsonBody = null;
  let ended = false;
  const res = {
    status(code) { statusCode = code; return this; },
    json(data) { jsonBody = data; ended = true; return this; }
  };

  const handlers = layer.route.stack.slice(1).map(s => s.handle);
  for (const h of handlers) {
    if (ended) break;
    let nextCalled = false;
    await h(req, res, (err) => { if (err) throw err; nextCalled = true; });
    if (!nextCalled && !ended) break;
  }

  return { status: statusCode, data: jsonBody };
}

(async () => {
  console.log('======================================================================');
  console.log('   MEDORA 360 HMS - PHASE 4A CLINICAL, INJURIES, SIGN & AMEND TESTS   ');
  console.log('======================================================================\n');

  // Create case assigned to docAssigned
  const createRes = await invokeRoute('POST', '/cases', {
    user: users.ipdA,
    body: {
      patientId: patA._id.toString(),
      admissionId: admA._id.toString(),
      incidentType: 'RTA',
      incidentPlace: 'Highway 48',
      examiningDoctorId: users.docAssigned._id.toString()
    }
  });
  assert.strictEqual(createRes.status, 201);
  const caseId = createRes.data.mlcCase._id.toString();

  await runTest('1. Sign-off rejected before examination and injury documentation', async () => {
    const r = await invokeRoute('POST', '/cases/:id/sign', {
      user: users.docAssigned,
      params: { id: caseId },
      body: { confirmSign: true }
    });
    assert.strictEqual(r.status, 400);
  });

  await runTest('2. Unauthorized roles (admin, unassigned doc, ipd, reception, nursing, pharmacy, lab, billing) blocked from examination/injuries/sign/amend', async () => {
    const blockedUsers = [
      users.adminA,
      users.docOther,
      users.docHospB,
      users.ipdA,
      users.receptionA,
      users.nursingA,
      users.pharmacyA,
      users.labA,
      users.billingA
    ];

    for (const u of blockedUsers) {
      const rExam = await invokeRoute('PUT', '/cases/:id/examination', {
        user: u, params: { id: caseId }, body: { clinicalNotes: 'X', provisionalOpinion: 'Simple' }
      });
      assert.strictEqual(rExam.status, 403, `Expected 403 on examination for ${u.role}`);

      const rInj = await invokeRoute('PUT', '/cases/:id/injuries', {
        user: u, params: { id: caseId }, body: { injuries: [{ injuryType: 'Abrasion', anatomicalSite: 'Arm', nature: 'Simple' }] }
      });
      assert.strictEqual(rInj.status, 403, `Expected 403 on injuries for ${u.role}`);

      const rSign = await invokeRoute('POST', '/cases/:id/sign', {
        user: u, params: { id: caseId }, body: { confirmSign: true }
      });
      assert.strictEqual(rSign.status, 403, `Expected 403 on sign for ${u.role}`);

      const rAmend = await invokeRoute('POST', '/cases/:id/amend', {
        user: u, params: { id: caseId }, body: { fieldChanged: 'examination.clinicalNotes', newValue: 'Y', reason: 'Fix' }
      });
      assert.strictEqual(rAmend.status, 403, `Expected 403 on amend for ${u.role}`);
    }
  });

  await runTest('3. Examination validation (GCS 3-15, provisionalOpinion enum, meaningful findings)', async () => {
    const rBadGcs = await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned, params: { id: caseId }, body: { gcsScore: 16, clinicalNotes: 'Test' }
    });
    assert.strictEqual(rBadGcs.status, 400);

    const rBadOpinion = await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned, params: { id: caseId }, body: { provisionalOpinion: 'INVALID', clinicalNotes: 'Test' }
    });
    assert.strictEqual(rBadOpinion.status, 400);

    const rEmpty = await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned, params: { id: caseId }, body: { gcsScore: 15 }
    });
    assert.strictEqual(rEmpty.status, 400);

    const rOk = await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned,
      params: { id: caseId },
      body: {
        consciousnessLevel: 'Alert and Oriented',
        gcsScore: 15,
        pupils: 'PERRLA',
        intoxicationSigns: false,
        smellOfAlcohol: false,
        provisionalOpinion: 'Grievous',
        clinicalNotes: 'Patient conscious, laceration over right forearm.',
        vitalsAtArrival: { pulseRate: 88, bloodPressure: '120/80', spo2: 98 },
        samplesPreserved: [{ sampleType: 'Blood EDTA', sealed: true, handedOverTo: 'IO Sharma' }]
      }
    });
    assert.strictEqual(rOk.status, 200);
    assert.strictEqual(rOk.data.mlcCase.status, 'Under Examination');
    assert.strictEqual(rOk.data.mlcCase.examination.gcsScore, 15);
  });

  await runTest('4. Injury documentation validation, server srNo generation, and ADD/UPDATE/REMOVE audit events', async () => {
    // Duplicate srNo rejected
    const rDupSr = await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: caseId },
      body: {
        injuries: [
          { srNo: 1, injuryType: 'Laceration', anatomicalSite: 'Right Forearm', nature: 'Simple' },
          { srNo: 1, injuryType: 'Abrasion', anatomicalSite: 'Left Knee', nature: 'Simple' }
        ]
      }
    });
    assert.strictEqual(rDupSr.status, 400);

    // Add 2 injuries
    const rAdd = await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: caseId },
      body: {
        injuries: [
          { injuryType: 'Laceration', anatomicalSite: 'Right Forearm', dimensions: '4cm x 1cm', nature: 'Simple' },
          { injuryType: 'Fracture', anatomicalSite: 'Right Clavicle', weaponOrObject: 'Blunt', nature: 'Grievous' }
        ]
      }
    });
    assert.strictEqual(rAdd.status, 200);
    assert.strictEqual(rAdd.data.mlcCase.injuries.length, 2);
    assert.strictEqual(rAdd.data.mlcCase.injuries[0].srNo, 1);
    assert.strictEqual(rAdd.data.mlcCase.injuries[1].srNo, 2);

    // Update injury 1 and remove injury 2
    const firstId = rAdd.data.mlcCase.injuries[0]._id;
    const rUpdRem = await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: caseId },
      body: {
        injuries: [
          { _id: firstId, injuryType: 'Laceration', anatomicalSite: 'Right Forearm', dimensions: '5cm x 1cm', nature: 'Grievous' }
        ]
      }
    });
    assert.strictEqual(rUpdRem.status, 200);
    assert.strictEqual(rUpdRem.data.mlcCase.injuries.length, 1);

    const actions = store.auditLogs.filter(l => eqId(l.mlcCaseId, caseId)).map(l => l.action);
    assert(actions.includes('EXAMINATION_UPDATE'));
    assert(actions.includes('INJURY_ADDED'));
    assert(actions.includes('INJURY_UPDATED'));
    assert(actions.includes('INJURY_REMOVED'));
  });

  await runTest('5. MLR sign-off requires explicit confirmation, locks signedSnapshot, and handles concurrent duplicate sign', async () => {
    const rNoConfirm = await invokeRoute('POST', '/cases/:id/sign', {
      user: users.docAssigned, params: { id: caseId }, body: {}
    });
    assert.strictEqual(rNoConfirm.status, 400);

    const [s1, s2] = await Promise.all([
      invokeRoute('POST', '/cases/:id/sign', { user: users.docAssigned, params: { id: caseId }, body: { confirmSign: true } }),
      invokeRoute('POST', '/cases/:id/sign', { user: users.docAssigned, params: { id: caseId }, body: { confirmSign: true } })
    ]);
    assert.deepStrictEqual([s1.status, s2.status].sort(), [200, 409]);

    const signedDoc = store.mlcCases.find(c => eqId(c._id, caseId));
    assert.strictEqual(signedDoc.isSigned, true);
    assert.strictEqual(signedDoc.status, 'MLR Signed');
    assert(signedDoc.signedSnapshot && signedDoc.signedSnapshot.injuries.length === 1);
  });

  await runTest('6. Signed MLR blocks normal PUT, examination, and injury edits', async () => {
    const rPut = await invokeRoute('PUT', '/cases/:id', {
      user: users.docAssigned, params: { id: caseId }, body: { briefHistory: 'Tamper' }
    });
    assert.strictEqual(rPut.status, 400);

    const rExam = await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned, params: { id: caseId }, body: { clinicalNotes: 'Tamper' }
    });
    assert.strictEqual(rExam.status, 400);

    const rInj = await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned, params: { id: caseId }, body: { injuries: [] }
    });
    assert.strictEqual(rInj.status, 400);
  });

  await runTest('7. Post-signature addendum requires reason, preserves signedSnapshot, keeps status MLR Signed', async () => {
    const origSnapshotJson = JSON.stringify(store.mlcCases.find(c => eqId(c._id, caseId)).signedSnapshot);

    const rNoReason = await invokeRoute('POST', '/cases/:id/amend', {
      user: users.docAssigned,
      params: { id: caseId },
      body: { fieldChanged: 'examination.provisionalOpinion', newValue: 'Dangerous to Life' }
    });
    assert.strictEqual(rNoReason.status, 400);

    const rAmend1 = await invokeRoute('POST', '/cases/:id/amend', {
      user: users.docAssigned,
      params: { id: caseId },
      body: {
        fieldChanged: 'examination.provisionalOpinion',
        newValue: 'Dangerous to Life',
        reason: 'CT scan revealed internal hemorrhage'
      }
    });
    assert.strictEqual(rAmend1.status, 200);
    assert.strictEqual(rAmend1.data.amendment.version, 1);
    assert.strictEqual(rAmend1.data.amendment.previousValue, 'Grievous');
    assert.strictEqual(rAmend1.data.mlcCase.status, 'MLR Signed');

    const afterSnapshotJson = JSON.stringify(store.mlcCases.find(c => eqId(c._id, caseId)).signedSnapshot);
    assert.strictEqual(afterSnapshotJson, origSnapshotJson, 'signedSnapshot must remain permanently unchanged');

    const auditActions = store.auditLogs.filter(l => eqId(l.mlcCaseId, caseId)).map(l => l.action);
    assert(auditActions.includes('MLR_SIGNED'));
    assert(auditActions.includes('MLR_AMENDED'));
  });

  await runTest('8. Existing read projections for ipd and nursing do not expose clinical/signed fields; reception receives 403', async () => {
    const recRes = await invokeRoute('GET', '/cases/:id', { user: users.receptionA, params: { id: caseId } });
    assert.strictEqual(recRes.status, 403);
    for (const u of [users.ipdA, users.nursingA]) {
      const r = await invokeRoute('GET', '/cases/:id', { user: u, params: { id: caseId } });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.data.mlcCase.examination, undefined);
      assert.strictEqual(r.data.mlcCase.injuries, undefined);
      assert.strictEqual(r.data.mlcCase.signedSnapshot, undefined);
      assert.strictEqual(r.data.mlcCase.amendments, undefined);
    }
  });

  // =========================================================================
  // Phase 4A.1 Hardening Regression Tests (12 New Tests)
  // =========================================================================
  const createNoInjuryCase = async () => {
    const r = await invokeRoute('POST', '/cases', {
      user: users.ipdA,
      body: {
        patientId: patA._id.toString(),
        admissionId: admA._id.toString(),
        incidentType: 'Poisoning',
        examiningDoctorId: users.docAssigned._id.toString()
      }
    });
    assert.strictEqual(r.status, 201);
    return r.data.mlcCase._id.toString();
  };

  await runTest('9. (4A.1 #1) Explicit no-injury documentation accepted when clinicalNotes exist', async () => {
    const nidCaseId = await createNoInjuryCase();
    // Without clinicalNotes, noInjuryIdentified=true is rejected
    const rNoNotes = await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: nidCaseId },
      body: { injuries: [], noInjuryIdentified: true }
    });
    assert.strictEqual(rNoNotes.status, 400);

    // Add examination with valid clinicalNotes
    const rExam = await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned,
      params: { id: nidCaseId },
      body: { clinicalNotes: 'Suspected organophosphate ingestion; no external trauma.', provisionalOpinion: 'Pending Investigation' }
    });
    assert.strictEqual(rExam.status, 200);

    const rNoInj = await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: nidCaseId },
      body: { injuries: [], noInjuryIdentified: true }
    });
    assert.strictEqual(rNoInj.status, 200);
    assert.strictEqual(rNoInj.data.mlcCase.noInjuryIdentified, true);
  });

  await runTest('10. (4A.1 #2) Empty injuries without explicit noInjuryIdentified=true cannot sign', async () => {
    const emptyCaseId = await createNoInjuryCase();
    await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned,
      params: { id: emptyCaseId },
      body: { clinicalNotes: 'Examined patient.', provisionalOpinion: 'Simple' }
    });
    // Sending empty injuries without noInjuryIdentified=true must NOT auto-set flag
    const rEmpty = await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: emptyCaseId },
      body: { injuries: [] }
    });
    assert.strictEqual(rEmpty.status, 200);
    assert.strictEqual(rEmpty.data.mlcCase.noInjuryIdentified, false);

    const rSign = await invokeRoute('POST', '/cases/:id/sign', {
      user: users.docAssigned,
      params: { id: emptyCaseId },
      body: { confirmSign: true }
    });
    assert.strictEqual(rSign.status, 400);
  });

  await runTest('11. (4A.1 #3) No-injury MLR can sign with valid clinical notes and preserves flag in signedSnapshot', async () => {
    const signNidId = await createNoInjuryCase();
    await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned,
      params: { id: signNidId },
      body: { clinicalNotes: 'Alleged poisoning; no external injuries observed.', provisionalOpinion: 'Pending Investigation' }
    });
    await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: signNidId },
      body: { injuries: [], noInjuryIdentified: true }
    });
    const rSign = await invokeRoute('POST', '/cases/:id/sign', {
      user: users.docAssigned,
      params: { id: signNidId },
      body: { confirmSign: true }
    });
    assert.strictEqual(rSign.status, 200);
    assert.strictEqual(rSign.data.mlcCase.signedSnapshot.noInjuryIdentified, true);
    assert.strictEqual(rSign.data.mlcCase.signedSnapshot.injuries.length, 0);
  });

  await runTest('12. (4A.1 #4) Adding an injury clears noInjuryIdentified and rejects conflicting true flag', async () => {
    const clrCaseId = await createNoInjuryCase();
    await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned,
      params: { id: clrCaseId },
      body: { clinicalNotes: 'Initial exam.', provisionalOpinion: 'Simple' }
    });
    await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: clrCaseId },
      body: { injuries: [], noInjuryIdentified: true }
    });

    // Reject injuries + noInjuryIdentified: true
    const rConflict = await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: clrCaseId },
      body: { injuries: [{ injuryType: 'Abrasion', anatomicalSite: 'Knee', nature: 'Simple' }], noInjuryIdentified: true }
    });
    assert.strictEqual(rConflict.status, 400);

    // Adding an injury clears noInjuryIdentified to false
    const rCleared = await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: clrCaseId },
      body: { injuries: [{ injuryType: 'Abrasion', anatomicalSite: 'Knee', nature: 'Simple' }] }
    });
    assert.strictEqual(rCleared.status, 200);
    assert.strictEqual(rCleared.data.mlcCase.noInjuryIdentified, false);
  });

  await runTest('13. (4A.1 #5-7) Addendum rejects arbitrary fields, prototype-pollution paths, and signedSnapshot/metadata', async () => {
    const rejectedFields = [
      'arbitraryField',
      '__proto__',
      'constructor',
      'prototype',
      'examination.__proto__',
      'signedSnapshot',
      'signedSnapshot.mlcNumber',
      'amendments',
      'isSigned',
      'signedBy',
      'signedAt',
      'status'
    ];
    for (const f of rejectedFields) {
      const r = await invokeRoute('POST', '/cases/:id/amend', {
        user: users.docAssigned,
        params: { id: caseId },
        body: { fieldChanged: f, newValue: 'malicious', reason: 'Test' }
      });
      assert.strictEqual(r.status, 400, `Expected 400 for disallowed fieldChanged="${f}"`);
    }
  });

  await runTest('14. (4A.1 #8) Previous addendum value comes exclusively from stored data (ignores client previousValue)', async () => {
    const rAmend2 = await invokeRoute('POST', '/cases/:id/amend', {
      user: users.docAssigned,
      params: { id: caseId },
      body: {
        fieldChanged: 'examination.provisionalOpinion',
        previousValue: 'FAKE_CLIENT_VALUE',
        newValue: 'Simple',
        reason: 'Final specialist review downgraded severity'
      }
    });
    assert.strictEqual(rAmend2.status, 200);
    // Must be 'Dangerous to Life' from addendum v1, NOT 'FAKE_CLIENT_VALUE'
    assert.strictEqual(rAmend2.data.amendment.previousValue, 'Dangerous to Life');
    assert.strictEqual(rAmend2.data.amendment.version, 2);
  });

  await runTest('15. (4A.1 #9) Examination update racing with sign-off returns 409', async () => {
    const raceCaseId = await createNoInjuryCase();
    await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned,
      params: { id: raceCaseId },
      body: { clinicalNotes: 'Initial notes.', provisionalOpinion: 'Simple' }
    });
    await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: raceCaseId },
      body: { injuries: [{ injuryType: 'Abrasion', anatomicalSite: 'Hand', nature: 'Simple' }] }
    });

    // Simulate sign-off completing after examination read but before examination write
    const origFindOneAndUpdate = MlcCase.findOneAndUpdate;
    let simulatedSignOnce = false;
    MlcCase.findOneAndUpdate = async (filter, update) => {
      if (!simulatedSignOnce && update.$set?.examination) {
        simulatedSignOnce = true;
        const idx = store.mlcCases.findIndex(c => eqId(c._id, raceCaseId));
        store.mlcCases[idx].isSigned = true;
        store.mlcCases[idx].status = 'MLR Signed';
      }
      return defaultMlcFindOneAndUpdate(filter, update);
    };

    const rRace = await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned,
      params: { id: raceCaseId },
      body: { clinicalNotes: 'Racing exam update', provisionalOpinion: 'Grievous' }
    });
    MlcCase.findOneAndUpdate = defaultMlcFindOneAndUpdate;
    assert.strictEqual(rRace.status, 409);
  });

  await runTest('16. (4A.1 #10) Injury update racing with sign-off returns 409', async () => {
    const raceInjId = await createNoInjuryCase();
    await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned,
      params: { id: raceInjId },
      body: { clinicalNotes: 'Initial notes.', provisionalOpinion: 'Simple' }
    });

    const origFindOneAndUpdate = MlcCase.findOneAndUpdate;
    let simulatedSignOnce = false;
    MlcCase.findOneAndUpdate = async (filter, update) => {
      if (!simulatedSignOnce && update.$set?.injuries) {
        simulatedSignOnce = true;
        const idx = store.mlcCases.findIndex(c => eqId(c._id, raceInjId));
        store.mlcCases[idx].isSigned = true;
        store.mlcCases[idx].status = 'MLR Signed';
      }
      return defaultMlcFindOneAndUpdate(filter, update);
    };

    const rRace = await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: raceInjId },
      body: { injuries: [{ injuryType: 'Burn', anatomicalSite: 'Chest', nature: 'Grievous' }] }
    });
    MlcCase.findOneAndUpdate = defaultMlcFindOneAndUpdate;
    assert.strictEqual(rRace.status, 409);
  });

  await runTest('17. (4A.1 #11) Stale snapshot sign-off (clinicalVersion changed concurrently) returns 409', async () => {
    const staleCaseId = await createNoInjuryCase();
    await invokeRoute('PUT', '/cases/:id/examination', {
      user: users.docAssigned,
      params: { id: staleCaseId },
      body: { clinicalNotes: 'Exam v1', provisionalOpinion: 'Simple' }
    });
    await invokeRoute('PUT', '/cases/:id/injuries', {
      user: users.docAssigned,
      params: { id: staleCaseId },
      body: { injuries: [{ injuryType: 'Abrasion', anatomicalSite: 'Face', nature: 'Simple' }] }
    });

    let bumpedOnce = false;
    MlcCase.findOneAndUpdate = async (filter, update) => {
      if (!bumpedOnce && update.$set?.signedSnapshot) {
        bumpedOnce = true;
        const idx = store.mlcCases.findIndex(c => eqId(c._id, staleCaseId));
        store.mlcCases[idx].clinicalVersion = (store.mlcCases[idx].clinicalVersion || 1) + 1;
      }
      return defaultMlcFindOneAndUpdate(filter, update);
    };

    const rStale = await invokeRoute('POST', '/cases/:id/sign', {
      user: users.docAssigned,
      params: { id: staleCaseId },
      body: { confirmSign: true }
    });
    MlcCase.findOneAndUpdate = defaultMlcFindOneAndUpdate;
    assert.strictEqual(rStale.status, 409);
  });

  await runTest('18. (4A.1 #12) Concurrent addenda cannot create duplicate versions (returns 409 on conflict)', async () => {
    const [a1, a2] = await Promise.all([
      invokeRoute('POST', '/cases/:id/amend', {
        user: users.docAssigned,
        params: { id: caseId },
        body: { fieldChanged: 'briefHistory', newValue: 'Clarified RTA impact speed', reason: 'Patient regained consciousness' }
      }),
      invokeRoute('POST', '/cases/:id/amend', {
        user: users.docAssigned,
        params: { id: caseId },
        body: { fieldChanged: 'incidentPlace', newValue: 'NH-48 Km 32', reason: 'Verified police memo' }
      })
    ]);
    assert.deepStrictEqual([a1.status, a2.status].sort(), [200, 409]);
    const finalDoc = store.mlcCases.find(c => eqId(c._id, caseId));
    const versions = finalDoc.amendments.map(a => a.version);
    assert.strictEqual(new Set(versions).size, versions.length, 'Amendment versions must be strictly unique');
  });

  console.log(`\nResults: ${passed} / ${total} tests passed.`);
  process.exit(passed === total ? 0 : 1);
})();
