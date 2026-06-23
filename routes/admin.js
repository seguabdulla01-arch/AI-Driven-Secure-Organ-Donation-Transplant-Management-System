// routes/admin.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { isAdmin } = require('../middleware/auth');
const { decrypt } = require('../utils/encryption');

// GET /admin/login
router.get('/login', (req, res) => {
  if (req.session.admin) return res.redirect('/admin/dashboard');
  res.render('admin/login', { error: req.flash('error'), success: req.flash('success') });
});

// POST /admin/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const [rows] = await db.execute('SELECT * FROM admins WHERE email = ?', [email]);
    if (!rows.length) { req.flash('error', 'Invalid credentials'); return res.redirect('/admin/login'); }
    const valid = await bcrypt.compare(password, rows[0].password);
    if (!valid) { req.flash('error', 'Invalid credentials'); return res.redirect('/admin/login'); }
    req.session.admin = { id: rows[0].id, email: rows[0].email };
    res.redirect('/admin/dashboard');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Server error');
    res.redirect('/admin/login');
  }
});

// GET /admin/dashboard
router.get('/dashboard', isAdmin, async (req, res) => {
  try {
    const [[donorCount]] = await db.execute('SELECT COUNT(*) as count FROM donors WHERE status="approved"');
    const [[recipientCount]] = await db.execute('SELECT COUNT(*) as count FROM recipients WHERE status="approved"');
    const [[hospitalCount]] = await db.execute('SELECT COUNT(*) as count FROM hospitals WHERE status="approved"');
    const [[pendingCount]] = await db.execute(
      `SELECT COUNT(*) as count FROM (
        SELECT id FROM donors WHERE status='pending'
        UNION ALL SELECT id FROM recipients WHERE status='pending'
        UNION ALL SELECT id FROM hospitals WHERE status='pending'
      ) t`
    );
    res.render('admin/dashboard', {
      admin: req.session.admin,
      stats: {
        donors: donorCount.count,
        recipients: recipientCount.count,
        hospitals: hospitalCount.count,
        pending: pendingCount.count
      }
    });
  } catch (err) {
    console.error(err);
    res.render('admin/dashboard', { admin: req.session.admin, stats: { donors: 0, recipients: 0, hospitals: 0, pending: 0 } });
  }
});

// GET /admin/pending
router.get('/pending', isAdmin, async (req, res) => {
  try {
    const [donors] = await db.execute('SELECT * FROM donors WHERE status="pending"');
    const [recipients] = await db.execute('SELECT * FROM recipients WHERE status="pending"');
    const [hospitals] = await db.execute('SELECT * FROM hospitals WHERE status="pending"');
    // Decrypt sensitive fields
    const decryptedDonors = donors.map(d => ({ ...d, name: decrypt(d.name), email: decrypt(d.email), phone: decrypt(d.phone), medical_info: decrypt(d.medical_info) }));
    const decryptedRecipients = recipients.map(r => ({ ...r, name: decrypt(r.name), email: decrypt(r.email), phone: decrypt(r.phone), medical_info: decrypt(r.medical_info) }));
    res.render('admin/pending', { admin: req.session.admin, donors: decryptedDonors, recipients: decryptedRecipients, hospitals, success: req.flash('success'), error: req.flash('error') });
  } catch (err) {
    console.error(err);
    res.redirect('/admin/dashboard');
  }
});

// POST /admin/approve/:type/:id
router.post('/approve/:type/:id', isAdmin, async (req, res) => {
  const { type, id } = req.params;
  const tables = { donor: 'donors', recipient: 'recipients', hospital: 'hospitals' };
  if (!tables[type]) return res.redirect('/admin/pending');
  await db.execute(`UPDATE ${tables[type]} SET status='approved' WHERE id=?`, [id]);
  req.flash('success', `${type} approved successfully`);
  res.redirect('/admin/pending');
});

// POST /admin/reject/:type/:id
router.post('/reject/:type/:id', isAdmin, async (req, res) => {
  const { type, id } = req.params;
  const tables = { donor: 'donors', recipient: 'recipients', hospital: 'hospitals' };
  if (!tables[type]) return res.redirect('/admin/pending');
  await db.execute(`UPDATE ${tables[type]} SET status='rejected' WHERE id=?`, [id]);
  req.flash('success', `${type} rejected`);
  res.redirect('/admin/pending');
});

// GET /admin/donors
router.get('/donors', isAdmin, async (req, res) => {
  const [donors] = await db.execute('SELECT * FROM donors');
  const decrypted = donors.map(d => ({ ...d, name: decrypt(d.name), email: decrypt(d.email), phone: decrypt(d.phone), medical_info: decrypt(d.medical_info) }));
  res.render('admin/donors', { admin: req.session.admin, donors: decrypted });
});

// GET /admin/recipients
router.get('/recipients', isAdmin, async (req, res) => {
  const [recipients] = await db.execute('SELECT * FROM recipients');
  const decrypted = recipients.map(r => ({ ...r, name: decrypt(r.name), email: decrypt(r.email), phone: decrypt(r.phone), medical_info: decrypt(r.medical_info) }));
  res.render('admin/recipients', { admin: req.session.admin, recipients: decrypted });
});

// GET /admin/hospitals
router.get('/hospitals', isAdmin, async (req, res) => {
  const [hospitals] = await db.execute('SELECT * FROM hospitals');
  res.render('admin/hospitals', { admin: req.session.admin, hospitals });
});

// GET /admin/matches
router.get('/matches', isAdmin, async (req, res) => {
  const [matches] = await db.execute(`
    SELECT m.*, 
      d.name as donor_name_enc, d.blood_group as donor_blood, d.organ_to_donate as donor_organ,
      r.name as recipient_name_enc, r.blood_group as recipient_blood, r.organ_needed as recipient_organ,
      h.name as hospital_name
    FROM matches m
    JOIN donors d ON m.donor_id = d.id
    JOIN recipients r ON m.recipient_id = r.id
    JOIN hospitals h ON m.hospital_id = h.id
  `);
  const decrypted = matches.map(m => ({ ...m, donor_name: decrypt(m.donor_name_enc), recipient_name: decrypt(m.recipient_name_enc) }));
  res.render('admin/matches', { admin: req.session.admin, matches: decrypted });
});

// GET /admin/consents
router.get('/consents', isAdmin, async (req, res) => {
  const [consents] = await db.execute(`
    SELECT c.*, d.name as donor_name_enc, h.name as hospital_name
    FROM consents c
    JOIN donors d ON c.donor_id = d.id
    JOIN hospitals h ON c.hospital_id = h.id
  `);
  const decrypted = consents.map(c => ({ ...c, donor_name: decrypt(c.donor_name_enc) }));
  res.render('admin/consents', { admin: req.session.admin, consents: decrypted });
});

// GET /admin/logout
router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

module.exports = router;
