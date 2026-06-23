require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

async function fix() {
    try {
        const connection = await mysql.createConnection({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASS,
            database: process.env.DB_NAME,
        });

        // Hash 'admin123'
        const newHash = await bcrypt.hash('admin123', 10);

        // Update DB
        await connection.query('UPDATE admins SET password = ? WHERE email = ?', [newHash, 'admin@organdonation.com']);

        console.log("Admin password hash updated successfully to admin123!");
        process.exit(0);
    } catch (err) {
        console.error("ERROR:", err);
        process.exit(1);
    }
}
fix();
