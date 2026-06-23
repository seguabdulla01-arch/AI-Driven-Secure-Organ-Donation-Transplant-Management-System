require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { encrypt } = require('../utils/encryption');

async function seed() {
    try {
        const connection = await mysql.createConnection({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASS,
            database: process.env.DB_NAME
        });

        const hash = await bcrypt.hash('password123', 10);

        // 1. Create a Hospital (Already Approved)
        await connection.query(
            `INSERT INTO hospitals (name, email, password, phone, hospital_type, country, state, city, address, status) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ['City General Hospital', 'hospital@example.com', hash, '1234567890', 'Public', 'USA', 'NY', 'New York', '123 Health Ave', 'approved']
        );

        // Get the hospital ID
        const [hospitals] = await connection.query("SELECT id FROM hospitals WHERE email = 'hospital@example.com'");
        const hid = hospitals[0].id;

        // 2. Create a Donor (Approved)
        await connection.query(
            `INSERT INTO donors (name, email, password, phone, blood_group, organ_to_donate, medical_info, hospital_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [encrypt('John Doe'), encrypt('donor@example.com'), hash, encrypt('555-0101'), 'O+', 'Kidney', encrypt('No major issues'), hid, 'approved']
        );

        // 3. Create a Recipient (Approved)
        await connection.query(
            `INSERT INTO recipients (name, email, password, phone, blood_group, organ_needed, medical_info, hospital_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [encrypt('Jane Smith'), encrypt('recipient@example.com'), hash, encrypt('555-0102'), 'O+', 'Kidney', encrypt('In urgent need'), hid, 'approved']
        );

        console.log("Dummy accounts successfully seeded!");
        process.exit(0);
    } catch (err) {
        console.error("ERROR:", err.message);
        process.exit(1);
    }
}

seed();
