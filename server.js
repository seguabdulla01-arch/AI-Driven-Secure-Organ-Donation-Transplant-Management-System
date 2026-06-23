// server.js - Main entry point
require('dotenv').config();
const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const bodyParser = require('body-parser');
const path = require('path');

const app = express();

// ===== VIEW ENGINE =====
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ===== STATIC FILES =====
app.use(express.static(path.join(__dirname, 'public')));

// ===== MIDDLEWARE =====
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

// ===== SESSION =====
app.use(session({
  secret: 'organ_donation_secret_2025',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 } // 1 day
}));

// ===== FLASH MESSAGES =====
app.use(flash());

// ===== ROUTES =====
const adminRoutes    = require('./routes/admin');
const hospitalRoutes = require('./routes/hospital');
const donorRoutes    = require('./routes/donor');
const recipientRoutes = require('./routes/recipient');

app.use('/admin',     adminRoutes);
app.use('/hospital',  hospitalRoutes);
app.use('/donor',     donorRoutes);
app.use('/recipient', recipientRoutes);

// ===== HOME PAGE =====
app.get('/', (req, res) => {
  res.render('index');
});

// ===== 404 PAGE =====
app.use((req, res) => {
  res.status(404).send(`
    <div style="font-family:sans-serif;text-align:center;padding:80px">
      <h1 style="color:#1abc9c">404 - Page Not Found</h1>
      <p>The page you're looking for doesn't exist.</p>
      <a href="/" style="color:#1abc9c">← Go Home</a>
    </div>
  `);
});

// ===== START SERVER =====
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════════╗');
  console.log('  ║   Secure Organ Donation System           ║');
  console.log('  ║   Running at http://localhost:' + PORT + '       ║');
  console.log('  ║   AES-256 Encrypted | Node.js + MySQL    ║');
  console.log('  ╚══════════════════════════════════════════╝');
  console.log('');
  console.log('  Admin Login → http://localhost:' + PORT + '/admin/login');
  console.log('  Email: admin@organdonation.com');
  console.log('  Password: admin123');
  console.log('');
});
