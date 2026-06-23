// routes/donor.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { isDonor } = require('../middleware/auth');
const { encrypt, decrypt } = require('../utils/encryption');

// GET /donor/login
router.get('/login', (req, res) => {
  if (req.session.donor) return res.redirect('/donor/dashboard');
  res.render('donor/login', { error: req.flash('error'), success: req.flash('success') });
});

// POST /donor/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const [allDonors] = await db.execute('SELECT * FROM donors');
    const donor = allDonors.find(d => decrypt(d.email) === email);
    if (!donor) { req.flash('error', 'Invalid credentials'); return res.redirect('/donor/login'); }
    const valid = await bcrypt.compare(password, donor.password);
    if (!valid) { req.flash('error', 'Invalid credentials'); return res.redirect('/donor/login'); }
    req.session.donor = { id: donor.id, name: decrypt(donor.name), email: decrypt(donor.email) };
    res.redirect('/donor/dashboard');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Server error');
    res.redirect('/donor/login');
  }
});

// GET /donor/register
router.get('/register', async (req, res) => {
  const [hospitals] = await db.execute('SELECT id, name FROM hospitals WHERE status="approved"');
  res.render('donor/register', { error: req.flash('error'), success: req.flash('success'), hospitals });
});

// POST /donor/register
router.post('/register', async (req, res) => {
  const { name, email, password, phone, blood_group, organ_to_donate, medical_info, hospital_id } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    await db.execute(
      'INSERT INTO donors (name, email, password, phone, blood_group, organ_to_donate, medical_info, hospital_id) VALUES (?,?,?,?,?,?,?,?)',
      [encrypt(name), encrypt(email), hashedPassword, encrypt(phone), blood_group, organ_to_donate, encrypt(medical_info), hospital_id || null]
    );
    // Auto create consent if hospital selected
    if (hospital_id) {
      const [newDonor] = await db.execute('SELECT id FROM donors ORDER BY id DESC LIMIT 1');
      if (newDonor.length) {
        await db.execute('INSERT INTO consents (donor_id, hospital_id) VALUES (?,?)', [newDonor[0].id, hospital_id]);
      }
    }
    req.flash('success', 'Registration submitted! Awaiting admin approval.');
    res.redirect('/donor/login');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Registration failed');
    res.redirect('/donor/register');
  }
});

// GET /donor/dashboard
router.get('/dashboard', isDonor, async (req, res) => {
  const did = req.session.donor.id;
  const [[consentCount]] = await db.execute('SELECT COUNT(*) as count FROM consents WHERE donor_id=?', [did]);
  const [[matchCount]] = await db.execute('SELECT COUNT(*) as count FROM matches WHERE donor_id=?', [did]);
  const [donor] = await db.execute('SELECT * FROM donors WHERE id=?', [did]);
  res.render('donor/dashboard', {
    donor: req.session.donor,
    status: donor[0].status,
    stats: { consents: consentCount.count, matches: matchCount.count }
  });
});

// GET /donor/profile
router.get('/profile', isDonor, async (req, res) => {
  const [rows] = await db.execute('SELECT * FROM donors WHERE id=?', [req.session.donor.id]);
  const d = rows[0];
  const profile = { ...d, name: decrypt(d.name), email: decrypt(d.email), phone: decrypt(d.phone), medical_info: decrypt(d.medical_info) };
  res.render('donor/profile', { donor: req.session.donor, profile });
});

// GET /donor/consents
router.get('/consents', isDonor, async (req, res) => {
  const [consents] = await db.execute(`
    SELECT c.*, h.name as hospital_name
    FROM consents c JOIN hospitals h ON c.hospital_id = h.id
    WHERE c.donor_id = ?
  `, [req.session.donor.id]);
  res.render('donor/consents', { donor: req.session.donor, consents });
});

// GET /donor/matches
router.get('/matches', isDonor, async (req, res) => {
  const [matches] = await db.execute(`
    SELECT m.*, r.name as recipient_name_enc, h.name as hospital_name
    FROM matches m
    JOIN recipients r ON m.recipient_id = r.id
    JOIN hospitals h ON m.hospital_id = h.id
    WHERE m.donor_id = ?
    ORDER BY m.created_at DESC
  `, [req.session.donor.id]);
  const decrypted = matches.map(m => ({ ...m, recipient_name: decrypt(m.recipient_name_enc) }));
  res.render('donor/matches', { donor: req.session.donor, matches: decrypted });
});

// GET /donor/logout
router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

module.exports = router;
