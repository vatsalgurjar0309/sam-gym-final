/**
 * SAM GYM Management System – Google Apps Script Backend
 * File: Code.gs
 *
 * Deployment: Publish → Deploy as Web App
 *   - Execute as: Me
 *   - Who has access: Only myself  (or "Anyone" only if you want cross-device
 *     access WITHOUT an OAuth prompt – see README for the trade-offs)
 *
 * Spreadsheet: Create a Google Sheet named "SAM GYM DATABASE"
 * with four worksheets: Members | Payments | Plans | Settings
 */

// ─── CONFIGURATION ─────────────────────────────────────────────────────────────
// Paste your Spreadsheet ID here (the long string from the Sheet URL).
var SPREADSHEET_ID = '10r-VV08sfd45kuMKQt0wDiAJ5pRlPkgefzJ4eaH5Pz8';

var SHEET = {
  MEMBERS:       'Members',
  PAYMENTS:      'Payments',
  PLANS:         'Plans',
  SETTINGS:      'Settings',
  DIET_PROFILES: 'DietProfiles'
};

// ─── CORS / HTTP ENTRY POINTS ───────────────────────────────────────────────────
function doGet(e)  { return handleRequest(e); }
function doPost(e) { return handleRequest(e); }

function handleRequest(e) {
  try {
    var params = e.parameter || {};
    var action = params.action || '';
    var body   = {};

    // Parse JSON body for POST
    if (e.postData && e.postData.contents) {
      try { body = JSON.parse(e.postData.contents); } catch(err) {}
    }

    var result = route(action, params, body);
    return jsonResponse(result);
  } catch (err) {
    return jsonResponse({ success: false, error: err.message });
  }
}

function route(action, params, body) {
  switch (action) {
    // Members
    case 'getMembers':    return getMembers();
    case 'addMember':     return addMember(body);
    case 'updateMember':  return updateMember(body);
    case 'deleteMember':  return deleteMember(params.id || body.id);

    // Payments
    case 'getPayments':   return getPayments();
    case 'addPayment':    return addPayment(body);
    case 'updatePayment': return updatePayment(body);
    case 'deletePayment': return deletePayment(params.id || body.id);

    // Plans
    case 'getPlans':      return getPlans();
    case 'addPlan':       return addPlan(body);
    case 'updatePlan':    return updatePlan(body);
    case 'deletePlan':    return deletePlan(params.id || body.id);

    // Settings
    case 'getSettings':   return getSettings();
    case 'updateSettings':return updateSettings(body);

    // Diet Profiles / QR Intake
    case 'getDietProfiles':   return getDietProfiles();
    case 'submitIntake':      return submitIntake(body);
    case 'updateDietProfile': return updateDietProfile(body);
    case 'deleteDietProfile': return deleteDietProfile(params.id || body.id);

    // Migration helper
    case 'migrateData':   return migrateData(body);

    // Health check
    case 'ping':          return { success: true, message: 'SAM GYM API is running' };

    default:
      return { success: false, error: 'Unknown action: ' + action };
  }
}

// ─── HELPERS ───────────────────────────────────────────────────────────────────
function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function getSheet(name) {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  return sh;
}

function ensureHeaders(sh, headers) {
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#16A34A')
      .setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  }
}

function sheetToObjects(sh, headers) {
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  var data = sh.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return data
    .filter(function(row) { return row[0] !== '' && row[0] !== null; })
    .map(function(row) {
      var obj = {};
      headers.forEach(function(h, i) { obj[h] = row[i] !== undefined ? String(row[i]) : ''; });
      return obj;
    });
}

function findRowById(sh, id, idColIndex) {
  idColIndex = idColIndex || 0;
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return -1;
  var ids = sh.getRange(2, idColIndex + 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return i + 2; // 1-based row
  }
  return -1;
}

function sanitize(val, fallback) {
  if (val === undefined || val === null || val === '') return (fallback !== undefined ? fallback : '');
  return String(val).trim();
}

function today() {
  var d = new Date();
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

// ─── MEMBER HEADERS ────────────────────────────────────────────────────────────
var MEMBER_HEADERS = [
  'id','name','phone','email','gender',
  'joinDate','plan','planName','startDate','duration','expiry',
  'total','paid','payStatus','notes','createdAt'
];

// ─── MEMBERS CRUD ──────────────────────────────────────────────────────────────
function getMembers() {
  var sh = getSheet(SHEET.MEMBERS);
  ensureHeaders(sh, MEMBER_HEADERS);
  var members = sheetToObjects(sh, MEMBER_HEADERS);
  // Cast numeric fields
  members = members.map(function(m) {
    m.total    = Number(m.total)    || 0;
    m.paid     = Number(m.paid)     || 0;
    m.duration = Number(m.duration) || 1;
    return m;
  });
  return { success: true, data: members };
}

function addMember(body) {
  if (!body.name)  throw new Error('name is required');
  if (!body.phone) throw new Error('phone is required');

  var sh = getSheet(SHEET.MEMBERS);
  ensureHeaders(sh, MEMBER_HEADERS);

  // Duplicate check by ID
  if (body.id && findRowById(sh, body.id, 0) > 0) {
    throw new Error('Member with ID ' + body.id + ' already exists');
  }

  var id = body.id || generateId('SGM', sh, 0, 4);
  var row = MEMBER_HEADERS.map(function(h) {
    if (h === 'id') return id;
    if (h === 'createdAt') return body.createdAt || today();
    var v = body[h];
    return (v !== undefined && v !== null) ? String(v) : '';
  });
  sh.appendRow(row);
  return { success: true, data: { id: id }, message: 'Member added' };
}

function updateMember(body) {
  if (!body.id) throw new Error('id is required');
  var sh = getSheet(SHEET.MEMBERS);
  ensureHeaders(sh, MEMBER_HEADERS);
  var row = findRowById(sh, body.id, 0);
  if (row < 0) throw new Error('Member not found: ' + body.id);

  var existing = sh.getRange(row, 1, 1, MEMBER_HEADERS.length).getValues()[0];
  var updated = MEMBER_HEADERS.map(function(h, i) {
    if (h === 'id')        return existing[0];
    if (h === 'createdAt') return existing[MEMBER_HEADERS.indexOf('createdAt')];
    var v = body[h];
    return (v !== undefined && v !== null) ? String(v) : existing[i];
  });
  sh.getRange(row, 1, 1, MEMBER_HEADERS.length).setValues([updated]);
  return { success: true, message: 'Member updated' };
}

function deleteMember(id) {
  if (!id) throw new Error('id is required');
  var sh = getSheet(SHEET.MEMBERS);
  var row = findRowById(sh, id, 0);
  if (row < 0) throw new Error('Member not found: ' + id);
  sh.deleteRow(row);
  return { success: true, message: 'Member deleted' };
}

// ─── PAYMENT HEADERS ───────────────────────────────────────────────────────────
var PAYMENT_HEADERS = [
  'id','memberId','memberName','amount','date','method','status','notes'
];

// ─── PAYMENTS CRUD ─────────────────────────────────────────────────────────────
function getPayments() {
  var sh = getSheet(SHEET.PAYMENTS);
  ensureHeaders(sh, PAYMENT_HEADERS);
  var payments = sheetToObjects(sh, PAYMENT_HEADERS);
  payments = payments.map(function(p) {
    p.amount = Number(p.amount) || 0;
    return p;
  });
  return { success: true, data: payments };
}

function addPayment(body) {
  if (!body.memberId) throw new Error('memberId is required');
  if (!body.amount)   throw new Error('amount is required');

  var sh = getSheet(SHEET.PAYMENTS);
  ensureHeaders(sh, PAYMENT_HEADERS);

  if (body.id && findRowById(sh, body.id, 0) > 0) {
    throw new Error('Payment with ID ' + body.id + ' already exists');
  }

  var id = body.id || generateId('TRX', sh, 0, 4);
  var row = PAYMENT_HEADERS.map(function(h) {
    if (h === 'id') return id;
    var v = body[h];
    return (v !== undefined && v !== null) ? String(v) : '';
  });
  sh.appendRow(row);
  return { success: true, data: { id: id }, message: 'Payment added' };
}

function updatePayment(body) {
  if (!body.id) throw new Error('id is required');
  var sh = getSheet(SHEET.PAYMENTS);
  ensureHeaders(sh, PAYMENT_HEADERS);
  var row = findRowById(sh, body.id, 0);
  if (row < 0) throw new Error('Payment not found: ' + body.id);

  var existing = sh.getRange(row, 1, 1, PAYMENT_HEADERS.length).getValues()[0];
  var updated = PAYMENT_HEADERS.map(function(h, i) {
    if (h === 'id') return existing[0];
    var v = body[h];
    return (v !== undefined && v !== null) ? String(v) : existing[i];
  });
  sh.getRange(row, 1, 1, PAYMENT_HEADERS.length).setValues([updated]);
  return { success: true, message: 'Payment updated' };
}

function deletePayment(id) {
  if (!id) throw new Error('id is required');
  var sh = getSheet(SHEET.PAYMENTS);
  var row = findRowById(sh, id, 0);
  if (row < 0) throw new Error('Payment not found: ' + id);
  sh.deleteRow(row);
  return { success: true, message: 'Payment deleted' };
}

// ─── PLAN HEADERS ──────────────────────────────────────────────────────────────
var PLAN_HEADERS = ['id','name','duration','price','active'];

// ─── PLANS CRUD ────────────────────────────────────────────────────────────────
function getPlans() {
  var sh = getSheet(SHEET.PLANS);
  ensureHeaders(sh, PLAN_HEADERS);
  var plans = sheetToObjects(sh, PLAN_HEADERS);
  plans = plans.map(function(p) {
    p.duration = Number(p.duration) || 1;
    p.price    = Number(p.price)    || 0;
    p.active   = (p.active === 'true' || p.active === true);
    return p;
  });
  return { success: true, data: plans };
}

function addPlan(body) {
  if (!body.name)     throw new Error('name is required');
  if (!body.duration) throw new Error('duration is required');

  var sh = getSheet(SHEET.PLANS);
  ensureHeaders(sh, PLAN_HEADERS);

  if (body.id && findRowById(sh, body.id, 0) > 0) {
    throw new Error('Plan with ID ' + body.id + ' already exists');
  }

  var id = body.id || ('plan' + Date.now());
  var row = PLAN_HEADERS.map(function(h) {
    if (h === 'id') return id;
    var v = body[h];
    return (v !== undefined && v !== null) ? String(v) : '';
  });
  sh.appendRow(row);
  return { success: true, data: { id: id }, message: 'Plan added' };
}

function updatePlan(body) {
  if (!body.id) throw new Error('id is required');
  var sh = getSheet(SHEET.PLANS);
  ensureHeaders(sh, PLAN_HEADERS);
  var row = findRowById(sh, body.id, 0);
  if (row < 0) throw new Error('Plan not found: ' + body.id);

  var existing = sh.getRange(row, 1, 1, PLAN_HEADERS.length).getValues()[0];
  var updated = PLAN_HEADERS.map(function(h, i) {
    if (h === 'id') return existing[0];
    var v = body[h];
    return (v !== undefined && v !== null) ? String(v) : existing[i];
  });
  sh.getRange(row, 1, 1, PLAN_HEADERS.length).setValues([updated]);
  return { success: true, message: 'Plan updated' };
}

function deletePlan(id) {
  if (!id) throw new Error('id is required');
  var sh = getSheet(SHEET.PLANS);
  var row = findRowById(sh, id, 0);
  if (row < 0) throw new Error('Plan not found: ' + id);
  sh.deleteRow(row);
  return { success: true, message: 'Plan deleted' };
}

// ─── SETTINGS ──────────────────────────────────────────────────────────────────
var SETTINGS_HEADERS = ['key','value'];

function getSettings() {
  var sh = getSheet(SHEET.SETTINGS);
  ensureHeaders(sh, SETTINGS_HEADERS);
  var rows = sheetToObjects(sh, SETTINGS_HEADERS);
  var map = {};
  rows.forEach(function(r) { map[r.key] = r.value; });

  // Reconstruct settings object
  var settings = {
    gymName:     map['gymName']     || 'SAM GYM',
    ownerName:   map['ownerName']   || 'Gym Owner',
    contact:     map['contact']     || '',
    address:     map['address']     || '',
    countryCode: map['countryCode'] || '91',
    reminderDays:Number(map['reminderDays']) || 7,
    templates: {
      expiry:   map['tpl_expiry']   || defaultExpiryTemplate(),
      expired:  map['tpl_expired']  || defaultExpiredTemplate(),
      payment:  map['tpl_payment']  || defaultPaymentTemplate()
    }
  };
  return { success: true, data: settings };
}

function updateSettings(body) {
  var sh = getSheet(SHEET.SETTINGS);
  ensureHeaders(sh, SETTINGS_HEADERS);

  var flat = {
    gymName:     body.gymName     || 'SAM GYM',
    ownerName:   body.ownerName   || '',
    contact:     body.contact     || '',
    address:     body.address     || '',
    countryCode: body.countryCode || '91',
    reminderDays:String(body.reminderDays || 7),
    tpl_expiry:  (body.templates && body.templates.expiry)  || defaultExpiryTemplate(),
    tpl_expired: (body.templates && body.templates.expired) || defaultExpiredTemplate(),
    tpl_payment: (body.templates && body.templates.payment) || defaultPaymentTemplate()
  };

  Object.keys(flat).forEach(function(key) {
    var row = findRowById(sh, key, 0); // key is in col 0 (index 0, sheet col 1)
    if (row > 0) {
      sh.getRange(row, 2).setValue(flat[key]);
    } else {
      sh.appendRow([key, flat[key]]);
    }
  });
  return { success: true, message: 'Settings saved' };
}

// ─── MIGRATION ─────────────────────────────────────────────────────────────────
/**
 * Accepts { members, payments, plans, settings } and bulk-inserts only
 * records whose IDs don't yet exist in the sheet.
 */
function migrateData(body) {
  var results = { members: 0, payments: 0, plans: 0, settings: false };

  if (body.members && Array.isArray(body.members)) {
    var sh = getSheet(SHEET.MEMBERS);
    ensureHeaders(sh, MEMBER_HEADERS);
    body.members.forEach(function(m) {
      if (!m.id) return;
      if (findRowById(sh, m.id, 0) > 0) return; // skip existing
      var row = MEMBER_HEADERS.map(function(h) {
        var v = m[h]; return (v !== undefined && v !== null) ? String(v) : '';
      });
      sh.appendRow(row);
      results.members++;
    });
  }

  if (body.payments && Array.isArray(body.payments)) {
    var sh2 = getSheet(SHEET.PAYMENTS);
    ensureHeaders(sh2, PAYMENT_HEADERS);
    body.payments.forEach(function(p) {
      if (!p.id) return;
      if (findRowById(sh2, p.id, 0) > 0) return;
      var row = PAYMENT_HEADERS.map(function(h) {
        var v = p[h]; return (v !== undefined && v !== null) ? String(v) : '';
      });
      sh2.appendRow(row);
      results.payments++;
    });
  }

  if (body.plans && Array.isArray(body.plans)) {
    var sh3 = getSheet(SHEET.PLANS);
    ensureHeaders(sh3, PLAN_HEADERS);
    body.plans.forEach(function(pl) {
      if (!pl.id) return;
      if (findRowById(sh3, pl.id, 0) > 0) return;
      var row = PLAN_HEADERS.map(function(h) {
        var v = pl[h]; return (v !== undefined && v !== null) ? String(v) : '';
      });
      sh3.appendRow(row);
      results.plans++;
    });
  }

  if (body.settings) {
    updateSettings(body.settings);
    results.settings = true;
  }

  return { success: true, data: results, message: 'Migration complete' };
}

// ─── ID GENERATION ─────────────────────────────────────────────────────────────
function generateId(prefix, sh, idColIndex, padLen) {
  var lastRow = sh.getLastRow();
  var maxNum = 0;
  if (lastRow >= 2) {
    var ids = sh.getRange(2, idColIndex + 1, lastRow - 1, 1).getValues();
    ids.forEach(function(r) {
      var n = parseInt(String(r[0]).replace(/\D/g, ''), 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    });
  }
  return prefix + String(maxNum + 1).padStart(padLen, '0');
}

// ─── DEFAULT TEMPLATES ─────────────────────────────────────────────────────────
function defaultExpiryTemplate() {
  return 'Hello {name}!\n\nYour SAM GYM membership is expiring on {expiry_date}.\n\nPlease renew your membership to continue your fitness journey.\n\nThank you!\nSAM GYM';
}
function defaultExpiredTemplate() {
  return 'Hello {name}!\n\nYour SAM GYM membership has expired.\n\nWe would love to have you continue your fitness journey with us.\n\nPlease contact us for membership renewal.\n\nThank you!\nSAM GYM';
}
function defaultPaymentTemplate() {
  return 'Hello {name}!\n\nThis is a friendly reminder regarding your pending payment of \u20b9{amount} at SAM GYM.\n\nPlease complete your payment at your convenience.\n\nThank you!\nSAM GYM';
}

// ─── SPREADSHEET SETUP HELPER ──────────────────────────────────────────────────
/**
 * Run this function ONCE from the Apps Script editor to initialise all sheets.
 * Go to Run → setupSpreadsheet after pasting this code.
 */
// ─── DIET PROFILES / GOOGLE FORM INTAKE CRUD ──────────────────────────────────
var DIET_HEADERS = [
  'id','name','phone','age','gender',
  'heightCm','weightKg','bmi','bmiCategory',
  'activity','goal','dietPref','allergies',
  'targetCalories','proteinG','carbsG','fatG',
  'dietPlanJson','status','memberId','createdAt','sourceKey'
];

function getDietProfiles() {
  try { syncFormResponses(); } catch (err) {}
  var sh = getSheet(SHEET.DIET_PROFILES);
  ensureHeaders(sh, DIET_HEADERS);
  var list = sheetToObjects(sh, DIET_HEADERS);
  list = list.map(function(d) {
    d.age            = Number(d.age)            || 0;
    d.heightCm       = Number(d.heightCm)       || 0;
    d.weightKg       = Number(d.weightKg)       || 0;
    d.bmi            = Number(d.bmi)            || 0;
    d.targetCalories = Number(d.targetCalories) || 0;
    d.proteinG       = Number(d.proteinG)       || 0;
    d.carbsG         = Number(d.carbsG)         || 0;
    d.fatG           = Number(d.fatG)           || 0;
    return d;
  });
  return { success: true, data: list };
}

function findFormResponsesSheet() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var n = sheets[i].getName();
    if (n === 'Form Responses 1' || n.indexOf('Form Responses') === 0) return sheets[i];
  }
  return null;
}

function parseHeightToCm(raw) {
  var s = String(raw || '').trim().toLowerCase();
  if (!s) return 0;
  var ftIn = s.match(/(\d+)\s*(?:ft|')\s*(\d+)?/);
  if (ftIn) {
    var ft = Number(ftIn[1]) || 0;
    var inc = Number(ftIn[2]) || 0;
    return Math.round(((ft * 12) + inc) * 2.54 * 10) / 10;
  }
  var num = parseFloat(s.replace(/[^\d.]/g, '')) || 0;
  if (num > 0 && num < 9) {
    // Likely feet (e.g. 5.8)
    var wholeFt = Math.floor(num);
    var decIn = Math.round((num - wholeFt) * 10);
    return Math.round(((wholeFt * 12) + decIn) * 2.54 * 10) / 10;
  }
  return Math.round(num * 10) / 10;
}

function normalizeDietPref(raw) {
  var s = String(raw || '').toLowerCase();
  if (s.indexOf('egg') > -1) return 'Eggetarian';
  if (s.indexOf('non') > -1) return 'Non-Veg';
  return 'Veg';
}

function normalizeGoal(raw) {
  var s = String(raw || '').toLowerCase();
  if (s.indexOf('loss') > -1 || s.indexOf('fat') > -1 || s.indexOf('slim') > -1) return 'Fat Loss';
  if (s.indexOf('gain') > -1 || s.indexOf('bulk') > -1 || s.indexOf('muscle') > -1) return 'Muscle Gain';
  if (s.indexOf('strength') > -1 || s.indexOf('stamina') > -1) return 'Strength';
  return 'Maintenance';
}

function normalizeActivity(raw) {
  var s = String(raw || '').toLowerCase();
  if (s.indexOf('sedentary') > -1 || s.indexOf('desk') > -1) return 'sedentary';
  if (s.indexOf('light') > -1) return 'light';
  if (s.indexOf('very') > -1 || s.indexOf('intense') > -1 || s.indexOf('6') > -1) return 'very';
  return 'moderate';
}

function buildDietPlanServer(p) {
  var s = p.gender === 'Female' ? -161 : 5;
  var bmr = (10 * p.weightKg) + (6.25 * p.heightCm) - (5 * p.age) + s;
  var multMap = { sedentary: 1.2, light: 1.375, moderate: 1.55, very: 1.725 };
  var tdee = bmr * (multMap[p.activity] || 1.55);

  var cal = tdee;
  if (p.goal === 'Fat Loss') cal = tdee - 450;
  else if (p.goal === 'Muscle Gain') cal = tdee + 350;
  else if (p.goal === 'Strength') cal = tdee + 200;

  var floor = p.gender === 'Female' ? 1250 : 1500;
  cal = Math.max(floor, Math.round(cal / 10) * 10);

  var proPerKg = (p.goal === 'Muscle Gain' || p.goal === 'Fat Loss') ? 1.8 : 1.5;
  var proteinG = Math.round(p.weightKg * proPerKg);
  var fatG = Math.round((cal * 0.25) / 9);
  var carbsG = Math.max(60, Math.round((cal - (proteinG * 4) - (fatG * 9)) / 4));

  var isLoss = p.goal === 'Fat Loss';
  var isGain = p.goal === 'Muscle Gain' || p.goal === 'Strength';
  var carbPortion = isLoss ? 'Moderate portion (1-2 rotis or 1 cup rice)' : (isGain ? 'Generous portion (2-3 rotis or 1.5 cups rice)' : 'Balanced portion (2 rotis or 1 cup rice)');

  var meals = [];
  meals.push({
    name: 'Early Morning', time: '6:30 - 7:00 AM', icon: 'fa-sun',
    items: '1 glass lukewarm water with lemon + 5 soaked almonds + 2 walnuts.' + (isLoss ? ' (Optional: 1 cup green tea / black coffee).' : '')
  });

  if (p.dietPref === 'Veg') {
    meals.push({ name: 'Breakfast', time: '8:00 - 9:00 AM', icon: 'fa-mug-hot', items: isLoss ? '2 Moong Dal Chillas with mint chutney + 100g low-fat paneer bhurji OR 1 bowl vegetable oats.' : '1 large bowl masala oats/daliya with 250ml milk + 100g paneer bhurji + 1 banana + 1 tbsp peanut butter.' });
    meals.push({ name: 'Mid-Morning Snack', time: '11:00 - 11:30 AM', icon: 'fa-apple-whole', items: '1 seasonal fruit (apple / papaya / guava) + 1 cup roasted chana or buttermilk (chaas).' });
    meals.push({ name: 'Lunch', time: '1:30 - 2:30 PM', icon: 'fa-bowl-rice', items: carbPortion + ' + 1 large bowl thick dal/rajma/chole + 100g paneer or soya chunks sabzi + 1 bowl curd + salad.' });
    meals.push({ name: 'Pre / Post-Workout', time: '5:00 - 7:00 PM', icon: 'fa-bolt', items: 'Pre: 1 banana + black coffee. Post: 1 scoop whey/plant protein OR 50g boiled soya chunks / 150g paneer + sprouts.' });
    meals.push({ name: 'Dinner', time: '8:30 - 9:30 PM', icon: 'fa-moon', items: isLoss ? '150g grilled/tandoori paneer or tofu + stir-fried veggies + 1 bowl clear soup/dal.' : '2 multigrain rotis + 150g paneer/soya curry + green vegetable + 1 bowl salad.' });
  } else if (p.dietPref === 'Eggetarian') {
    meals.push({ name: 'Breakfast', time: '8:00 - 9:00 AM', icon: 'fa-mug-hot', items: isLoss ? '4 egg whites + 1 whole egg omelette with veggies + 2 multigrain toast.' : '4 whole eggs omelette + 2-3 brown bread toast + 1 banana + 1 glass milk.' });
    meals.push({ name: 'Mid-Morning Snack', time: '11:00 - 11:30 AM', icon: 'fa-apple-whole', items: '1 seasonal fruit + 1 handful roasted makhana or chana + green tea.' });
    meals.push({ name: 'Lunch', time: '1:30 - 2:30 PM', icon: 'fa-bowl-rice', items: carbPortion + ' + 1 bowl dal + 100g paneer/soya or 3 boiled egg whites curry + 1 bowl curd + salad.' });
    meals.push({ name: 'Pre / Post-Workout', time: '5:00 - 7:00 PM', icon: 'fa-bolt', items: 'Pre: 1 banana / sweet potato + black coffee. Post: 5 boiled egg whites (or 1 scoop whey) + 1 fruit.' });
    meals.push({ name: 'Dinner', time: '8:30 - 9:30 PM', icon: 'fa-moon', items: isLoss ? '4 egg white bhurji / 120g grilled paneer + sauteed veggies + 1 bowl soup.' : '2 multigrain rotis + 3-4 egg curry or 150g paneer bhurji + green sabzi + salad.' });
  } else {
    meals.push({ name: 'Breakfast', time: '8:00 - 9:00 AM', icon: 'fa-mug-hot', items: isLoss ? '4 egg whites + 1 whole egg scramble + 1 bowl oats in water/skimmed milk.' : '4 whole eggs omelette + 1 bowl oats with milk, banana & 1 tbsp peanut butter.' });
    meals.push({ name: 'Mid-Morning Snack', time: '11:00 - 11:30 AM', icon: 'fa-apple-whole', items: '1 apple/orange/papaya + 10 almonds or 1 cup buttermilk.' });
    meals.push({ name: 'Lunch', time: '1:30 - 2:30 PM', icon: 'fa-bowl-rice', items: carbPortion + ' + 150g grilled/curry chicken breast or fish + 1 bowl dal + fresh salad + curd.' });
    meals.push({ name: 'Pre / Post-Workout', time: '5:00 - 7:00 PM', icon: 'fa-bolt', items: 'Pre: 1 banana + black coffee. Post: 1 scoop whey protein OR 5 boiled egg whites / 120g boiled chicken breast.' });
    meals.push({ name: 'Dinner', time: '8:30 - 9:30 PM', icon: 'fa-moon', items: isLoss ? '150-180g grilled chicken breast or fish + steamed veggies + 1 bowl clear soup.' : '2 rotis or 1 cup rice + 180g chicken/fish curry + green veggies + salad.' });
  }

  var waterL = Math.max(2.5, Math.round(p.weightKg * 0.04 * 10) / 10);
  return {
    targetCalories: cal,
    proteinG: proteinG,
    carbsG: carbsG,
    fatG: fatG,
    waterText: waterL + ' - ' + (waterL + 0.5).toFixed(1) + ' Liters / day',
    meals: meals
  };
}

function syncFormResponses() {
  var formSh = findFormResponsesSheet();
  if (!formSh || formSh.getLastRow() < 2) return 0;

  var dietSh = getSheet(SHEET.DIET_PROFILES);
  ensureHeaders(dietSh, DIET_HEADERS);

  // Build set of already-imported sourceKeys
  var existingKeys = {};
  var dLast = dietSh.getLastRow();
  if (dLast >= 2) {
    var keyCol = DIET_HEADERS.indexOf('sourceKey') + 1;
    var keys = dietSh.getRange(2, keyCol, dLast - 1, 1).getValues();
    keys.forEach(function(r) { if (r[0]) existingKeys[String(r[0])] = true; });
  }

  var lastCol = formSh.getLastColumn();
  var headers = formSh.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) { return String(h).toLowerCase().trim(); });
  var rows = formSh.getRange(2, 1, formSh.getLastRow() - 1, lastCol).getValues();

  function colIdx(patterns) {
    for (var p = 0; p < patterns.length; p++) {
      for (var i = 0; i < headers.length; i++) {
        if (headers[i].indexOf(patterns[p]) > -1) return i;
      }
    }
    return -1;
  }

  var iTime   = colIdx(['timestamp']);
  var iName   = colIdx(['name']);
  var iPhone  = colIdx(['phone', 'mobile', 'whatsapp', 'contact', 'number']);
  var iAge    = colIdx(['age']);
  var iGender = colIdx(['gender', 'sex']);
  var iHeight = colIdx(['height']);
  var iWeight = colIdx(['weight']);
  var iAct    = colIdx(['activity', 'workout', 'exercise']);
  var iGoal   = colIdx(['goal', 'target', 'objective']);
  var iDiet   = colIdx(['diet', 'veg', 'food', 'preference']);
  var iAllerg = colIdx(['allerg', 'medical', 'note', 'dislike']);

  var added = 0;
  rows.forEach(function(r, idx) {
    var name = iName > -1 ? String(r[iName] || '').trim() : '';
    var phone = iPhone > -1 ? String(r[iPhone] || '').trim() : '';
    if (!name && !phone) return;

    var ts = iTime > -1 ? String(r[iTime] || '') : String(idx + 2);
    var sourceKey = 'GF|' + ts + '|' + phone;
    if (existingKeys[sourceKey]) return;

    var age = iAge > -1 ? (parseInt(r[iAge], 10) || 25) : 25;
    var genderRaw = iGender > -1 ? String(r[iGender] || 'Male').trim() : 'Male';
    var gender = genderRaw.toLowerCase().indexOf('fem') > -1 ? 'Female' : (genderRaw.toLowerCase().indexOf('oth') > -1 ? 'Other' : 'Male');
    var heightCm = iHeight > -1 ? (parseHeightToCm(r[iHeight]) || 170) : 170;
    var weightKg = iWeight > -1 ? (parseFloat(String(r[iWeight]).replace(/[^\d.]/g, '')) || 65) : 65;

    var hm = heightCm / 100;
    var bmi = Math.round((weightKg / (hm * hm)) * 10) / 10;
    var bmiCategory = bmi < 18.5 ? 'Underweight' : (bmi < 25 ? 'Normal' : (bmi < 30 ? 'Overweight' : 'Obese'));

    var activity  = iAct > -1 ? normalizeActivity(r[iAct]) : 'moderate';
    var goal      = iGoal > -1 ? normalizeGoal(r[iGoal]) : 'Fat Loss';
    var dietPref  = iDiet > -1 ? normalizeDietPref(r[iDiet]) : 'Veg';
    var allergies = iAllerg > -1 ? String(r[iAllerg] || '').trim() : '';

    var plan = buildDietPlanServer({
      age: age, gender: gender, heightCm: heightCm, weightKg: weightKg,
      activity: activity, goal: goal, dietPref: dietPref
    });

    var id = generateId('DP', dietSh, 0, 4);
    var createdAt = today();
    if (iTime > -1 && r[iTime] instanceof Date) {
      createdAt = Utilities.formatDate(r[iTime], Session.getScriptTimeZone(), 'yyyy-MM-dd');
    }

    var newRow = [
      id, name, phone, age, gender,
      heightCm, weightKg, bmi, bmiCategory,
      activity, goal, dietPref, allergies,
      plan.targetCalories, plan.proteinG, plan.carbsG, plan.fatG,
      JSON.stringify(plan), 'Pending', '', createdAt, sourceKey
    ];
    dietSh.appendRow(newRow);
    existingKeys[sourceKey] = true;
    added++;
  });

  return added;
}

function submitIntake(body) {
  if (!body.name)  throw new Error('name is required');
  if (!body.phone) throw new Error('phone is required');

  var sh = getSheet(SHEET.DIET_PROFILES);
  ensureHeaders(sh, DIET_HEADERS);

  var id = body.id || generateId('DP', sh, 0, 4);
  var row = DIET_HEADERS.map(function(h) {
    if (h === 'id')        return id;
    if (h === 'status')    return body.status || 'Pending';
    if (h === 'createdAt') return body.createdAt || today();
    if (h === 'dietPlanJson') {
      if (typeof body.dietPlanJson === 'string') return body.dietPlanJson;
      if (body.dietPlan) return JSON.stringify(body.dietPlan);
      return '';
    }
    var v = body[h];
    return (v !== undefined && v !== null) ? String(v) : '';
  });
  sh.appendRow(row);
  return { success: true, data: { id: id }, message: 'Intake submitted' };
}

function updateDietProfile(body) {
  if (!body.id) throw new Error('id is required');
  var sh = getSheet(SHEET.DIET_PROFILES);
  ensureHeaders(sh, DIET_HEADERS);
  var row = findRowById(sh, body.id, 0);
  if (row < 0) throw new Error('Diet profile not found: ' + body.id);

  var existing = sh.getRange(row, 1, 1, DIET_HEADERS.length).getValues()[0];
  var updated = DIET_HEADERS.map(function(h, i) {
    if (h === 'id')        return existing[0];
    if (h === 'createdAt') return existing[DIET_HEADERS.indexOf('createdAt')];
    if (h === 'dietPlanJson' && body.dietPlan) return JSON.stringify(body.dietPlan);
    var v = body[h];
    return (v !== undefined && v !== null) ? String(v) : existing[i];
  });
  sh.getRange(row, 1, 1, DIET_HEADERS.length).setValues([updated]);
  return { success: true, message: 'Diet profile updated' };
}

function deleteDietProfile(id) {
  if (!id) throw new Error('id is required');
  var sh = getSheet(SHEET.DIET_PROFILES);
  var row = findRowById(sh, id, 0);
  if (row < 0) throw new Error('Diet profile not found: ' + id);
  sh.deleteRow(row);
  return { success: true, message: 'Diet profile deleted' };
}

function setupSpreadsheet() {
  getSheet(SHEET.MEMBERS);       ensureHeaders(getSheet(SHEET.MEMBERS),       MEMBER_HEADERS);
  getSheet(SHEET.PAYMENTS);      ensureHeaders(getSheet(SHEET.PAYMENTS),      PAYMENT_HEADERS);
  getSheet(SHEET.PLANS);         ensureHeaders(getSheet(SHEET.PLANS),         PLAN_HEADERS);
  getSheet(SHEET.SETTINGS);      ensureHeaders(getSheet(SHEET.SETTINGS),      SETTINGS_HEADERS);
  getSheet(SHEET.DIET_PROFILES); ensureHeaders(getSheet(SHEET.DIET_PROFILES), DIET_HEADERS);

  // Seed default settings if empty
  var sh = getSheet(SHEET.SETTINGS);
  if (sh.getLastRow() < 2) {
    updateSettings({
      gymName:'SAM GYM', ownerName:'Gym Owner', contact:'', address:'',
      countryCode:'91', reminderDays:7,
      templates:{
        expiry: defaultExpiryTemplate(),
        expired:defaultExpiredTemplate(),
        payment:defaultPaymentTemplate()
      }
    });
  }

  Logger.log('✅ SAM GYM DATABASE sheets initialised successfully!');
}

/**
 * Run this function ONCE from the Apps Script editor to automatically
 * create the entire Google Form with all fields and link it to this Spreadsheet!
 */
function createIntakeGoogleForm() {
  var form = FormApp.create('SAM GYM - Member Intake & Diet Form');
  form.setDescription('Fill in your details and food preference so we can prepare your personalized diet plan.');

  form.addTextItem().setTitle('Full Name').setRequired(true);
  form.addTextItem().setTitle('Phone / WhatsApp Number').setRequired(true);
  form.addTextItem().setTitle('Age (Years)').setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Gender')
    .setChoiceValues(['Male', 'Female', 'Other'])
    .setRequired(true);

  form.addTextItem().setTitle('Height (cm or ft/in, e.g. 175 or 5\'9")').setRequired(true);
  form.addTextItem().setTitle('Weight (kg)').setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Activity Level')
    .setChoiceValues(['Sedentary', 'Lightly Active', 'Moderately Active', 'Very Active'])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Fitness Goal')
    .setChoiceValues(['Fat Loss', 'Muscle Gain', 'Maintenance', 'Strength'])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Diet Preference')
    .setChoiceValues(['Veg', 'Eggetarian', 'Non-Veg'])
    .setRequired(true);

  form.addParagraphTextItem().setTitle('Allergies / Medical Notes (Optional)').setRequired(false);

  var activeSs = SpreadsheetApp.getActiveSpreadsheet();
  var targetSsId = activeSs ? activeSs.getId() : SPREADSHEET_ID;
  form.setDestination(FormApp.DestinationType.SPREADSHEET, targetSsId);
  try { form.setPublished(true); } catch (e) {}

  var publishedUrl = form.getPublishedUrl();
  var editUrl = form.getEditUrl();
  Logger.log('✅ Google Form created & linked to your Spreadsheet!');
  Logger.log('📲 Member Form Link (Paste this in QR & Diet Plans): ' + publishedUrl);
  Logger.log('✏️ Edit Form Link: ' + editUrl);
  return { publishedUrl: publishedUrl, editUrl: editUrl };
}
