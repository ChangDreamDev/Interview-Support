const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { checkAIServiceHealth } = require('./services/aiService');
const { testConnection } = require('./config/database');
const { sequelize } = require('./models');
const apiRoutes = require('./routes');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// API routes
app.use('/api', apiRoutes);

// Initialize database connection
async function initializeDatabase() {
  const connected = await testConnection();
  if (connected) {
    // Check database connection and tables
    try {
      // Verify tables exist (migrations should be run separately)
      const [results] = await sequelize.query("SHOW TABLES LIKE 'interviews'");
      if (results.length === 0) {
        console.warn('⚠️  Database tables not found. Please run migrations:');
        console.warn('   npm run migrate');
        console.warn('   Or: npx sequelize-cli db:migrate');
      } else {
        console.log('✓ Database connection verified.');
      }
    } catch (error) {
      console.error('Error checking database tables:', error);
    }
  } else {
    console.error('Failed to connect to database. Please check your MySQL configuration.');
    process.exit(1);
  }
}

// Check AI service health on startup
checkAIServiceHealth().then(health => {
  console.log('AI Service Health:', health);
}).catch(err => {
  console.warn('AI Service not available:', err.message);
});

// Initialize database on startup
initializeDatabase().catch(err => {
  console.error('Database initialization failed:', err);
  process.exit(1);
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
