const mongoose = require('mongoose');
const path = require('path');
const LabTest = require('../models/LabTest');
const LabTestCategory = require('../models/LabTestCategory');
const Hospital = require('../models/Hospital');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const XRAY_CATEGORY_NAME = 'XRAY';
const XRAY_CATEGORY_KEY = 'xray';

const XRAY_TESTS = [
  // Remaining non-duplicate existing X-ray tests
  { title: 'Cervical Spine X-ray', price: 550, description: 'Radiographic examination of the cervical vertebrae (neck spine).' },
  { title: 'Thoracic Spine X-ray', price: 550, description: 'Radiographic evaluation of thoracic/dorsal vertebrae.' },
  { title: 'Lumbar Spine X-ray', price: 600, description: 'Radiographic evaluation of lumbar and lumbosacral spine.' },
  { title: 'Whole Spine X-ray', price: 1200, description: 'Full-length spine radiograph for scoliosis, kyphosis, or alignment.' },
  { title: 'Skull X-ray', price: 500, description: 'Radiographic examination of cranial bones, vault, and facial bones.' },
  { title: 'PNS X-ray', price: 450, description: 'Paranasal Sinuses view (Water\'s view) for sinusitis and sinus pathology.' },
  { title: 'Nasal Bone X-ray', price: 400, description: 'Radiographic examination for nasal bone fracture or trauma.' },
  { title: 'Shoulder X-ray', price: 450, description: 'Radiographic view of shoulder joint, humerus head, and glenoid.' },
  { title: 'Clavicle X-ray', price: 400, description: 'Radiograph of collarbone (clavicle) for fracture or dislocation.' },
  { title: 'Arm X-ray', price: 400, description: 'Radiographic evaluation of humerus bone and surrounding soft tissue.' },
  { title: 'Elbow X-ray', price: 400, description: 'Radiographic examination of elbow joint (AP and Lateral views).' },
  { title: 'Forearm X-ray', price: 400, description: 'Radiographic evaluation of radius and ulna bones.' },
  { title: 'Wrist X-ray', price: 400, description: 'Radiograph of wrist joint and carpal bones for injury or arthritis.' },
  { title: 'Hand X-ray', price: 400, description: 'Radiographic evaluation of metacarpals and phalanges of hand.' },
  { title: 'Finger X-ray', price: 350, description: 'Detailed radiograph of individual digit/finger phalanges and joints.' },
  { title: 'Pelvis X-ray', price: 500, description: 'Anteroposterior radiograph of pelvic girdle, sacroiliac joints, and hips.' },
  { title: 'Hip X-ray', price: 500, description: 'Radiographic evaluation of hip joint, femoral head, and acetabulum.' },
  { title: 'Femur X-ray', price: 450, description: 'Radiograph of thigh bone (femur) including hip or knee joint.' },
  { title: 'Knee X-ray', price: 450, description: 'Radiographic view of knee joint, patella, and femorotibial joint space.' },
  { title: 'Leg X-ray', price: 450, description: 'Radiographic evaluation of tibia and fibula bones of lower leg.' },
  { title: 'Ankle X-ray', price: 400, description: 'Radiographic examination of ankle mortise, talus, and malleoli.' },
  { title: 'Foot X-ray', price: 400, description: 'Radiograph of tarsals, metatarsals, and phalanges of foot.' },
  { title: 'Heel X-ray (Calcaneum)', price: 400, description: 'Radiographic evaluation of heel bone (calcaneus) for spur or fracture.' },
  { title: 'Abdomen X-ray (KUB)', price: 500, description: 'Kidneys, Ureters, and Bladder plain abdominal radiograph for stones or obstruction.' },
  { title: 'Dental X-ray', price: 250, description: 'Intraoral periapical or bitewing dental radiograph for tooth and bone root.' },
  { title: 'OPG (Orthopantomogram)', price: 600, description: 'Panoramic dental radiograph showing upper and lower jaws and all teeth.' },
  { title: 'Ribs X-ray', price: 500, description: 'Radiographic evaluation of rib cage for fractures, lesions, or trauma.' },
  { title: 'Sternum X-ray', price: 450, description: 'Lateral and oblique views of breastbone (sternum).' },
  { title: 'Sacrum X-ray', price: 500, description: 'Radiograph of sacral vertebrae for trauma, fracture, or coccydynia.' },
  { title: 'Coccyx X-ray', price: 500, description: 'Radiographic evaluation of tailbone (coccyx) for fracture or subluxation.' },
  { title: 'SI Joint X-ray', price: 550, description: 'Radiograph of sacroiliac joints for sacroiliitis or ankylosing spondylitis.' },
  { title: 'Mandible X-ray', price: 450, description: 'Radiographic examination of lower jawbone (mandible).' },
  { title: 'Neck Soft Tissue X-ray', price: 450, description: 'Lateral soft tissue view of neck to evaluate airway, adenoids, or foreign body.' },
  { title: 'Barium Swallow', price: 1200, description: 'Fluoroscopic / radiographic study of esophagus using barium contrast.' },
  { title: 'HSG (Hysterosalpingography)', price: 1800, description: 'Fluoroscopic examination of uterus and fallopian tubes using contrast.' },
  { title: 'IVU (Intravenous Urography)', price: 2000, description: 'Intravenous contrast study evaluating renal excretion, ureters, and bladder.' },

  // X-Ray Price List (103 view-based tests)
  { title: 'Chest PA', price: 600, description: 'Chest — PA view' },
  { title: 'Chest AP', price: 600, description: 'Chest — AP view' },
  { title: 'Chest Lateral', price: 600, description: 'Chest — Lateral view' },
  { title: 'Chest AP Supine', price: 600, description: 'Chest — AP Supine view' },
  { title: 'Chest AP Erect', price: 600, description: 'Chest — AP Erect view' },
  { title: 'Skull AP', price: 600, description: 'Skull — AP view' },
  { title: 'Skull PA', price: 600, description: 'Skull — PA view' },
  { title: 'Skull Lateral', price: 600, description: 'Skull — Lateral view' },
  { title: "Skull Towne's", price: 600, description: "Skull — Towne's view" },
  { title: 'Skull Caldwell', price: 600, description: 'Skull — Caldwell view' },
  { title: 'Skull Waters', price: 600, description: 'Skull — Waters view' },
  { title: 'Skull SMV (Submentovertex)', price: 600, description: 'Skull — SMV (Submentovertex) view' },
  { title: 'Cervical Spine AP', price: 800, description: 'Cervical Spine — AP view' },
  { title: 'Cervical Spine Lateral', price: 800, description: 'Cervical Spine — Lateral view' },
  { title: 'Cervical Spine Open Mouth (Odontoid)', price: 800, description: 'Cervical Spine — Open Mouth (Odontoid) view' },
  { title: 'Cervical Spine Oblique', price: 800, description: 'Cervical Spine — Oblique view' },
  { title: 'Cervical Spine Flexion', price: 800, description: 'Cervical Spine — Flexion view' },
  { title: 'Cervical Spine Extension', price: 800, description: 'Cervical Spine — Extension view' },
  { title: 'Thoracic Spine AP', price: 800, description: 'Thoracic Spine — AP view' },
  { title: 'Thoracic Spine Lateral', price: 800, description: 'Thoracic Spine — Lateral view' },
  { title: 'Thoracic Spine Oblique', price: 800, description: 'Thoracic Spine — Oblique view' },
  { title: 'Lumbar Spine AP', price: 800, description: 'Lumbar Spine — AP view' },
  { title: 'Lumbar Spine Lateral', price: 800, description: 'Lumbar Spine — Lateral view' },
  { title: 'Lumbar Spine Oblique', price: 800, description: 'Lumbar Spine — Oblique view' },
  { title: 'Lumbar Spine Flexion', price: 800, description: 'Lumbar Spine — Flexion view' },
  { title: 'Lumbar Spine Extension', price: 800, description: 'Lumbar Spine — Extension view' },
  { title: 'Lumbar Spine L5-S1 Spot', price: 800, description: 'Lumbar Spine — L5-S1 Spot view' },
  { title: 'Sacrum & Coccyx AP', price: 600, description: 'Sacrum & Coccyx — AP view' },
  { title: 'Sacrum & Coccyx Lateral', price: 600, description: 'Sacrum & Coccyx — Lateral view' },
  { title: 'Sacrum & Coccyx Oblique', price: 600, description: 'Sacrum & Coccyx — Oblique view' },
  { title: 'Shoulder AP', price: 600, description: 'Shoulder — AP view' },
  { title: 'Shoulder Axillary', price: 600, description: 'Shoulder — Axillary view' },
  { title: 'Shoulder Y View', price: 600, description: 'Shoulder — Y View' },
  { title: 'Clavicle AP', price: 600, description: 'Clavicle — AP view' },
  { title: 'Scapula AP', price: 600, description: 'Scapula — AP view' },
  { title: 'Scapula Lateral', price: 600, description: 'Scapula — Lateral view' },
  { title: 'Humerus AP', price: 600, description: 'Humerus — AP view' },
  { title: 'Humerus Lateral', price: 600, description: 'Humerus — Lateral view' },
  { title: 'Elbow AP', price: 600, description: 'Elbow — AP view' },
  { title: 'Elbow Lateral', price: 600, description: 'Elbow — Lateral view' },
  { title: 'Elbow Oblique', price: 600, description: 'Elbow — Oblique view' },
  { title: 'Forearm AP', price: 600, description: 'Forearm — AP view' },
  { title: 'Forearm Lateral', price: 600, description: 'Forearm — Lateral view' },
  { title: 'Wrist PA', price: 600, description: 'Wrist — PA view' },
  { title: 'Wrist Lateral', price: 600, description: 'Wrist — Lateral view' },
  { title: 'Wrist Oblique', price: 600, description: 'Wrist — Oblique view' },
  { title: 'Hand PA', price: 600, description: 'Hand — PA view' },
  { title: 'Hand Oblique', price: 600, description: 'Hand — Oblique view' },
  { title: 'Hand Lateral', price: 600, description: 'Hand — Lateral view' },
  { title: 'Fingers AP', price: 600, description: 'Fingers — AP view' },
  { title: 'Fingers Oblique', price: 600, description: 'Fingers — Oblique view' },
  { title: 'Fingers Lateral', price: 600, description: 'Fingers — Lateral view' },
  { title: 'Thumb AP', price: 600, description: 'Thumb — AP view' },
  { title: 'Thumb Oblique', price: 600, description: 'Thumb — Oblique view' },
  { title: 'Thumb Lateral', price: 600, description: 'Thumb — Lateral view' },
  { title: 'Pelvis AP', price: 600, description: 'Pelvis — AP view' },
  { title: 'Pelvis Inlet', price: 600, description: 'Pelvis — Inlet view' },
  { title: 'Pelvis Outlet', price: 600, description: 'Pelvis — Outlet view' },
  { title: 'Hip AP', price: 600, description: 'Hip — AP view' },
  { title: 'Hip Lateral', price: 600, description: 'Hip — Lateral view' },
  { title: 'Hip Frog-leg', price: 600, description: 'Hip — Frog-leg view' },
  { title: 'Femur AP', price: 600, description: 'Femur — AP view' },
  { title: 'Femur Lateral', price: 600, description: 'Femur — Lateral view' },
  { title: 'Knee AP', price: 600, description: 'Knee — AP view' },
  { title: 'Knee Lateral', price: 600, description: 'Knee — Lateral view' },
  { title: 'Knee Oblique', price: 600, description: 'Knee — Oblique view' },
  { title: 'Knee Skyline', price: 600, description: 'Knee — Skyline view' },
  { title: 'Patella AP', price: 600, description: 'Patella — AP view' },
  { title: 'Patella Lateral', price: 600, description: 'Patella — Lateral view' },
  { title: 'Patella Skyline', price: 600, description: 'Patella — Skyline view' },
  { title: 'Tibia & Fibula AP', price: 600, description: 'Tibia & Fibula — AP view' },
  { title: 'Tibia & Fibula Lateral', price: 600, description: 'Tibia & Fibula — Lateral view' },
  { title: 'Ankle AP', price: 600, description: 'Ankle — AP view' },
  { title: 'Ankle Lateral', price: 600, description: 'Ankle — Lateral view' },
  { title: 'Ankle Mortise', price: 600, description: 'Ankle — Mortise view' },
  { title: 'Foot AP', price: 600, description: 'Foot — AP view' },
  { title: 'Foot Oblique', price: 600, description: 'Foot — Oblique view' },
  { title: 'Foot Lateral', price: 600, description: 'Foot — Lateral view' },
  { title: 'Calcaneum Axial', price: 600, description: 'Calcaneum — Axial view' },
  { title: 'Calcaneum Lateral', price: 600, description: 'Calcaneum — Lateral view' },
  { title: 'Toes AP', price: 600, description: 'Toes — AP view' },
  { title: 'Toes Oblique', price: 600, description: 'Toes — Oblique view' },
  { title: 'Toes Lateral', price: 600, description: 'Toes — Lateral view' },
  { title: 'Abdomen / KUB AP Supine (KUB)', price: 600, description: 'Abdomen / KUB — AP Supine (KUB) view' },
  { title: 'Abdomen / KUB AP Erect', price: 600, description: 'Abdomen / KUB — AP Erect view' },
  { title: 'Abdomen / KUB Prone', price: 600, description: 'Abdomen / KUB — Prone view' },
  { title: 'Paranasal Sinuses (PNS) Waters', price: 600, description: 'Paranasal Sinuses (PNS) — Waters view' },
  { title: 'Paranasal Sinuses (PNS) Caldwell', price: 600, description: 'Paranasal Sinuses (PNS) — Caldwell view' },
  { title: 'Paranasal Sinuses (PNS) Lateral', price: 600, description: 'Paranasal Sinuses (PNS) — Lateral view' },
  { title: 'Nasal Bone Lateral', price: 600, description: 'Nasal Bone — Lateral view' },
  { title: 'Nasal Bone Waters', price: 600, description: 'Nasal Bone — Waters view' },
  { title: 'Mandible AP', price: 600, description: 'Mandible — AP view' },
  { title: 'Mandible Oblique', price: 600, description: 'Mandible — Oblique view' },
  { title: 'Mandible PA', price: 600, description: 'Mandible — PA view' },
  { title: 'Ribs AP', price: 600, description: 'Ribs — AP view' },
  { title: 'Ribs Oblique', price: 600, description: 'Ribs — Oblique view' },
  { title: 'Sacroiliac Joint AP', price: 600, description: 'Sacroiliac Joint — AP view' },
  { title: 'Sacroiliac Joint Oblique', price: 600, description: 'Sacroiliac Joint — Oblique view' },
  { title: 'Temporomandibular Joint (TMJ) Open Mouth', price: 600, description: 'Temporomandibular Joint (TMJ) — Open Mouth view' },
  { title: 'Temporomandibular Joint (TMJ) Closed Mouth', price: 600, description: 'Temporomandibular Joint (TMJ) — Closed Mouth view' },
  { title: 'Heel Axial', price: 600, description: 'Heel — Axial view' },
  { title: 'Heel Lateral', price: 600, description: 'Heel — Lateral view' },
  { title: 'Bone Age Left Hand PA', price: 600, description: 'Bone Age — Left Hand PA view' }
];

const normalizeKey = (value) => String(value || '').trim().toLowerCase();

const defaultParameters = [
  {
    name: 'Findings',
    fieldType: 'Text',
    referenceRange: 'Normal radiological appearance of the visualized structures.',
    unit: '',
    description: 'Radiological observation and findings',
    status: 'Active'
  },
  {
    name: 'Impression',
    fieldType: 'Text',
    referenceRange: 'No significant abnormality detected.',
    unit: '',
    description: 'Radiological impression / conclusion',
    status: 'Active'
  }
];

const ensureXrayCategoryForHospital = async (hospitalId) => {
  const resolvedHospitalId = hospitalId || null;
  // Ensure 'XRAY' category exists cleanly
  const filter = { hospitalId: resolvedHospitalId, nameKey: XRAY_CATEGORY_KEY };
  const update = {
    $set: {
      name: XRAY_CATEGORY_NAME,
      nameKey: XRAY_CATEGORY_KEY,
      status: 'Active'
    },
    $setOnInsert: {
      hospitalId: resolvedHospitalId
    }
  };
  await LabTestCategory.findOneAndUpdate(filter, update, {
    upsert: true,
    returnDocument: 'after',
    setDefaultsOnInsert: true
  }).catch(err => {
    if (err.code !== 11000) console.warn('Xray category ensure notice:', err.message);
  });
};

const ensureXrayTest = async (testItem, hospitalId = null) => {
  const key = normalizeKey(testItem.title);
  const filter = {
    hospitalId: hospitalId || null,
    categoryKey: XRAY_CATEGORY_KEY,
    testKey: key
  };

  const update = {
    $set: {
      category: XRAY_CATEGORY_NAME,
      categoryKey: XRAY_CATEGORY_KEY,
      test: testItem.title,
      testKey: key,
      title: testItem.title,
      description: testItem.description || `${testItem.title} – diagnostic X-ray investigation.`,
      status: 'Active'
    },
    $setOnInsert: {
      hospitalId: hospitalId || null,
      basePrice: Number(testItem.price) || 400,
      taxPercentage: 0,
      totalAmount: Number(testItem.price) || 400,
      isManualTotal: false,
      notes: '',
      interpretation: '',
      parameters: defaultParameters,
      revenueShare: 0,
      forGender: 'Both'
    }
  };

  return LabTest.findOneAndUpdate(filter, update, {
    upsert: true,
    returnDocument: 'after',
    setDefaultsOnInsert: true
  });
};

const seedXrayTests = async () => {
  try {
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hospital_management';
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(uri);
    }

    console.log(`Ensuring global X-ray category and ${XRAY_TESTS.length} tests...`);
    await ensureXrayCategoryForHospital(null);

    // Remove legacy duplicates replaced by <Body Part> <View> format
    const duplicateLegacyKeys = ['chest x-ray (pa)', 'chest x-ray (ap)', 'chest x-ray (lateral)'];
    await LabTest.deleteMany({
      categoryKey: XRAY_CATEGORY_KEY,
      testKey: { $in: duplicateLegacyKeys }
    });

    let createdCount = 0;
    for (const testItem of XRAY_TESTS) {
      await ensureXrayTest(testItem, null);
      createdCount++;
    }

    // Also ensure category is available for all active hospitals
    const hospitals = await Hospital.find({ isActive: true }).select('_id');
    for (const hospital of hospitals) {
      await ensureXrayCategoryForHospital(hospital._id);
    }

    console.log(`✓ Successfully seeded ${createdCount} X-ray tests globally and ensured category for ${hospitals.length} hospital(s)!`);
    return { success: true, count: createdCount };
  } catch (error) {
    console.error('Error seeding X-ray tests:', error);
    throw error;
  }
};

if (require.main === module) {
  seedXrayTests()
    .then(() => mongoose.connection.close())
    .catch((err) => {
      console.error(err);
      mongoose.connection.close();
      process.exit(1);
    });
}

module.exports = {
  XRAY_CATEGORY_NAME,
  XRAY_CATEGORY_KEY,
  XRAY_TESTS,
  ensureXrayCategoryForHospital,
  ensureXrayTest,
  seedXrayTests
};

