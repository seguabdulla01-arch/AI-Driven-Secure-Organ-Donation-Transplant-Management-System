// routes/recipient.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { isRecipient } = require('../middleware/auth');
const { encrypt, decrypt } = require('../utils/encryption');

// GET /recipient/login
router.get('/login', (req, res) => {
  if (req.session.recipient) return res.redirect('/recipient/dashboard');
  res.render('recipient/login', { error: req.flash('error'), success: req.flash('success') });
});

// POST /recipient/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const [allRecipients] = await db.execute('SELECT * FROM recipients');
    const recipient = allRecipients.find(r => decrypt(r.email) === email);
    if (!recipient) { req.flash('error', 'Invalid credentials'); return res.redirect('/recipient/login'); }
    const valid = await bcrypt.compare(password, recipient.password);
    if (!valid) { req.flash('error', 'Invalid credentials'); return res.redirect('/recipient/login'); }
    req.session.recipient = { id: recipient.id, name: decrypt(recipient.name), email: decrypt(recipient.email) };
    res.redirect('/recipient/dashboard');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Server error');
    res.redirect('/recipient/login');
  }
});

// GET /recipient/register
router.get('/register', async (req, res) => {
  const [hospitals] = await db.execute('SELECT id, name FROM hospitals WHERE status="approved"');
  res.render('recipient/register', { error: req.flash('error'), success: req.flash('success'), hospitals });
});

// POST /recipient/register
router.post('/register', async (req, res) => {
  const { name, email, password, phone, blood_group, organ_needed, medical_info, hospital_id } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    await db.execute(
      'INSERT INTO recipients (name, email, password, phone, blood_group, organ_needed, medical_info, hospital_id) VALUES (?,?,?,?,?,?,?,?)',
      [encrypt(name), encrypt(email), hashedPassword, encrypt(phone), blood_group, organ_needed, encrypt(medical_info), hospital_id || null]
    );
    req.flash('success', 'Registration submitted! Awaiting admin approval.');
    res.redirect('/recipient/login');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Registration failed');
    res.redirect('/recipient/register');
  }
});

// GET /recipient/dashboard
router.get('/dashboard', isRecipient, async (req, res) => {
  const rid = req.session.recipient.id;
  const [[matchCount]] = await db.execute('SELECT COUNT(*) as count FROM matches WHERE recipient_id=?', [rid]);
  const [[historyCount]] = await db.execute('SELECT COUNT(*) as count FROM matches WHERE recipient_id=? AND status="completed"', [rid]);
  const [[hospitalCount]] = await db.execute('SELECT COUNT(*) as count FROM hospitals WHERE status="approved"');
  const [recipient] = await db.execute('SELECT * FROM recipients WHERE id=?', [rid]);
  res.render('recipient/dashboard', {
    recipient: req.session.recipient,
    status: recipient[0].status,
    stats: { matches: matchCount.count, history: historyCount.count, hospitals: hospitalCount.count }
  });
});

// GET /recipient/profile
router.get('/profile', isRecipient, async (req, res) => {
  const [rows] = await db.execute('SELECT * FROM recipients WHERE id=?', [req.session.recipient.id]);
  const r = rows[0];
  const profile = { ...r, name: decrypt(r.name), email: decrypt(r.email), phone: decrypt(r.phone), medical_info: decrypt(r.medical_info) };
  res.render('recipient/profile', { recipient: req.session.recipient, profile, success: req.flash('success') });
});

// GET /recipient/matches
router.get('/matches', isRecipient, async (req, res) => {
  const [matches] = await db.execute(`
    SELECT m.*, d.name as donor_name_enc, h.name as hospital_name
    FROM matches m
    JOIN donors d ON m.donor_id = d.id
    JOIN hospitals h ON m.hospital_id = h.id
    WHERE m.recipient_id = ?
    ORDER BY m.created_at DESC
  `, [req.session.recipient.id]);
  const decrypted = matches.map(m => ({ ...m, donor_name: decrypt(m.donor_name_enc) }));
  res.render('recipient/matches', { recipient: req.session.recipient, matches: decrypted });
});

// GET /recipient/history
router.get('/history', isRecipient, async (req, res) => {
  const [matches] = await db.execute(`
    SELECT m.*, d.name as donor_name_enc, h.name as hospital_name
    FROM matches m
    JOIN donors d ON m.donor_id = d.id
    JOIN hospitals h ON m.hospital_id = h.id
    WHERE m.recipient_id = ? AND m.status IN ('approved','completed')
    ORDER BY m.created_at DESC
  `, [req.session.recipient.id]);
  const decrypted = matches.map(m => ({ ...m, donor_name: decrypt(m.donor_name_enc) }));
  res.render('recipient/history', { recipient: req.session.recipient, matches: decrypted });
});

// GET /recipient/logout
router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

module.exports = router;
