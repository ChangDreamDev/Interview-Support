const mysql = require('mysql2/promise');
require('dotenv').config();

async function createDatabase() {
  let connection;
  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || ''
    });

    const dbName = process.env.DB_NAME || 'interview_supportor';

    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
    console.log(`✓ Database '${dbName}' created or already exists.`);
    
    await connection.end();
    console.log('✓ Database initialization completed.');
  } catch (error) {
    console.error('✗ Error creating database:', error.message);
    if (connection) {
      await connection.end();
    }
    process.exit(1);
  }
}

createDatabase();

