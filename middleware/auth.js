// middleware/auth.js

function isAdmin(req, res, next) {
  if (req.session && req.session.admin) return next();
  res.redirect('/admin/login');
}

function isHospital(req, res, next) {
  if (req.session && req.session.hospital) return next();
  res.redirect('/hospital/login');
}

function isDonor(req, res, next) {
  if (req.session && req.session.donor) return next();
  res.redirect('/donor/login');
}

function isRecipient(req, res, next) {
  if (req.session && req.session.recipient) return next();
  res.redirect('/recipient/login');
}

module.exports = { isAdmin, isHospital, isDonor, isRecipient };
