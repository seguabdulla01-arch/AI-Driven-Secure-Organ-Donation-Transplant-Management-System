require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

async function check() {
    try {
        const connection = await mysql.createConnection({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASS,
            database: process.env.DB_NAME,
        });

        const [rows] = await connection.query('SELECT * FROM admins');
        console.log("Admins:", rows);

        if (rows.length > 0) {
            const match = await bcrypt.compare('admin123', rows[0].password);
            console.log("Password 'admin123' matches hash:", match);
        }

        process.exit(0);
    } catch (err) {
        console.error("ERROR:", err);
        process.exit(1);
    }
}
check();
