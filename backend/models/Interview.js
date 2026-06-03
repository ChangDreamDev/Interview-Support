const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Interview = sequelize.define('Interview', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'New Interview'
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  context: {
    type: DataTypes.TEXT,
    allowNull: true,
    defaultValue: ''
  },
  mode: {
    type: DataTypes.ENUM('auto', 'manual'),
    allowNull: false,
    defaultValue: 'auto'
  },
  isTrained: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'is_trained'
  }
}, {
  tableName: 'interviews',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  underscored: true
});

module.exports = Interview;

