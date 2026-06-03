const { sequelize } = require('../config/database');
const Interview = require('./Interview');
const Message = require('./Message');
const File = require('./File');

// Define associations
Interview.hasMany(File, { foreignKey: 'interviewId', as: 'files' });
Interview.hasMany(Message, { foreignKey: 'interviewId', as: 'messages' });

Message.belongsTo(Interview, { foreignKey: 'interviewId', as: 'interview' });

File.belongsTo(Interview, { foreignKey: 'interviewId', as: 'interview' });

// Check if migrations are needed (for development only)
// In production, use migrations: npx sequelize-cli db:migrate
async function syncDatabase(force = false) {
  try {
    // Only sync in development if migrations haven't been run
    if (process.env.NODE_ENV === 'development' && force === false) {
      // Check if tables exist
      const [results] = await sequelize.query("SHOW TABLES LIKE 'interviews'");
      if (results.length === 0) {
        console.log('No tables found. Running migrations...');
        console.log('Please run: npx sequelize-cli db:migrate');
        console.log('Or set NODE_ENV=development and use sync (not recommended for production)');
      }
    }
  } catch (error) {
    console.error('Error checking database:', error);
    throw error;
  }
}

module.exports = {
  sequelize,
  Interview,
  Message,
  File,
  syncDatabase
};

