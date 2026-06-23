// routes/hospital.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { isHospital } = require('../middleware/auth');
const { decrypt } = require('../utils/encryption');

// GET /hospital/login
router.get('/login', (req, res) => {
  if (req.session.hospital) return res.redirect('/hospital/dashboard');
  res.render('hospital/login', { error: req.flash('error'), success: req.flash('success') });
});

// POST /hospital/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const [rows] = await db.execute('SELECT * FROM hospitals WHERE email = ?', [email]);
    if (!rows.length) { req.flash('error', 'Invalid credentials'); return res.redirect('/hospital/login'); }
    if (rows[0].status !== 'approved') { req.flash('error', 'Your hospital registration is pending admin approval'); return res.redirect('/hospital/login'); }
    const valid = await bcrypt.compare(password, rows[0].password);
    if (!valid) { req.flash('error', 'Invalid credentials'); return res.redirect('/hospital/login'); }
    req.session.hospital = { id: rows[0].id, name: rows[0].name, email: rows[0].email };
    res.redirect('/hospital/dashboard');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Server error');
    res.redirect('/hospital/login');
  }
});

// GET /hospital/register
router.get('/register', (req, res) => {
  res.render('hospital/register', { error: req.flash('error'), success: req.flash('success') });
});

// POST /hospital/register
router.post('/register', async (req, res) => {
  const { name, email, password, phone, hospital_type, country, state, city, address } = req.body;
  try {
    const [existing] = await db.execute('SELECT id FROM hospitals WHERE email = ?', [email]);
    if (existing.length) { req.flash('error', 'Email already registered'); return res.redirect('/hospital/register'); }
    const hashedPassword = await bcrypt.hash(password, 10);
    await db.execute(
      'INSERT INTO hospitals (name, email, password, phone, hospital_type, country, state, city, address) VALUES (?,?,?,?,?,?,?,?,?)',
      [name, email, hashedPassword, phone, hospital_type, country, state, city, address]
    );
    req.flash('success', 'Registration submitted! Awaiting admin approval.');
    res.redirect('/hospital/login');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Registration failed');
    res.redirect('/hospital/register');
  }
});

// GET /hospital/dashboard
router.get('/dashboard', isHospital, async (req, res) => {
  const hid = req.session.hospital.id;
  const [[donorCount]] = await db.execute('SELECT COUNT(*) as count FROM donors WHERE hospital_id=? AND status="approved"', [hid]);
  const [[recipientCount]] = await db.execute('SELECT COUNT(*) as count FROM recipients WHERE hospital_id=? AND status="approved"', [hid]);
  const [[matchCount]] = await db.execute('SELECT COUNT(*) as count FROM matches WHERE hospital_id=?', [hid]);
  const [[consentCount]] = await db.execute('SELECT COUNT(*) as count FROM consents WHERE hospital_id=? AND status="pending"', [hid]);
  res.render('hospital/dashboard', {
    hospital: req.session.hospital,
    stats: { donors: donorCount.count, recipients: recipientCount.count, matches: matchCount.count, pendingConsents: consentCount.count }
  });
});

// GET /hospital/profile
router.get('/profile', isHospital, async (req, res) => {
  const [rows] = await db.execute('SELECT * FROM hospitals WHERE id=?', [req.session.hospital.id]);
  res.render('hospital/profile', { hospital: req.session.hospital, profile: rows[0] });
});

// GET /hospital/consents
router.get('/consents', isHospital, async (req, res) => {
  const [consents] = await db.execute(`
    SELECT c.*, d.name as donor_name_enc, d.medical_info as donor_medical_enc
    FROM consents c
    JOIN donors d ON c.donor_id = d.id
    WHERE c.hospital_id = ?
  `, [req.session.hospital.id]);
  const decrypted = consents.map(c => ({ ...c, donor_name: decrypt(c.donor_name_enc), donor_medical: decrypt(c.donor_medical_enc) }));
  res.render('hospital/consents', { hospital: req.session.hospital, consents: decrypted, success: req.flash('success') });
});

// POST /hospital/consents/approve/:id
router.post('/consents/approve/:id', isHospital, async (req, res) => {
  await db.execute("UPDATE consents SET status='approved' WHERE id=? AND hospital_id=?", [req.params.id, req.session.hospital.id]);
  req.flash('success', 'Consent approved');
  res.redirect('/hospital/consents');
});

// GET /hospital/matches
router.get('/matches', isHospital, async (req, res) => {
  const hid = req.session.hospital.id;
  // Get compatible donor-recipient pairs (same blood group + organ)
  const [pairs] = await db.execute(`
    SELECT d.id as donor_id, d.name as donor_name_enc, d.blood_group as donor_blood, d.organ_to_donate, d.medical_info as donor_medical_enc,
           r.id as recipient_id, r.name as recipient_name_enc, r.blood_group as recipient_blood, r.organ_needed, r.medical_info as recipient_medical_enc,
           c.status as consent_status,
           (SELECT id FROM matches WHERE donor_id=d.id AND recipient_id=r.id AND hospital_id=?) as match_id
    FROM donors d
    JOIN consents c ON c.donor_id = d.id AND c.hospital_id = ?
    JOIN recipients r ON r.blood_group = d.blood_group AND r.organ_needed = d.organ_to_donate AND r.hospital_id = ?
    WHERE d.hospital_id = ? AND d.status='approved' AND r.status='approved'
  `, [hid, hid, hid, hid]);

  const decrypted = pairs.map(p => ({
    ...p,
    donor_name: decrypt(p.donor_name_enc),
    donor_medical: decrypt(p.donor_medical_enc),
    recipient_name: decrypt(p.recipient_name_enc),
    recipient_medical: decrypt(p.recipient_medical_enc)
  }));
  res.render('hospital/matches', { hospital: req.session.hospital, pairs: decrypted, success: req.flash('success') });
});

// POST /hospital/matches/approve
router.post('/matches/approve', isHospital, async (req, res) => {
  const { donor_id, recipient_id } = req.body;
  const hid = req.session.hospital.id;
  const today = new Date().toISOString().split('T')[0];
  const [existing] = await db.execute('SELECT id FROM matches WHERE donor_id=? AND recipient_id=? AND hospital_id=?', [donor_id, recipient_id, hid]);
  if (!existing.length) {
    await db.execute('INSERT INTO matches (donor_id, recipient_id, hospital_id, match_date, status) VALUES (?,?,?,?,?)', [donor_id, recipient_id, hid, today, 'approved']);
  }
  req.flash('success', 'Match approved successfully');
  res.redirect('/hospital/matches');
});

// GET /hospital/history
router.get('/history', isHospital, async (req, res) => {
  const [matches] = await db.execute(`
    SELECT m.*, d.name as donor_name_enc, r.name as recipient_name_enc
    FROM matches m
    JOIN donors d ON m.donor_id = d.id
    JOIN recipients r ON m.recipient_id = r.id
    WHERE m.hospital_id = ?
    ORDER BY m.created_at DESC
  `, [req.session.hospital.id]);
  const decrypted = matches.map(m => ({ ...m, donor_name: decrypt(m.donor_name_enc), recipient_name: decrypt(m.recipient_name_enc) }));
  res.render('hospital/history', { hospital: req.session.hospital, matches: decrypted });
});

// GET /hospital/logout
router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

module.exports = router;
