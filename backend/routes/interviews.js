const express = require('express');
const router = express.Router();
const interviewController = require('../controllers/interviewController');
const fileController = require('../controllers/fileController');
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs-extra');

// Configure multer for file uploads
const uploadsDir = path.join(__dirname, '../uploads');
fs.ensureDirSync(uploadsDir);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}-${file.originalname}`;
    cb(null, uniqueName);
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

// Interview routes - specific routes must come before parameterized routes
router.get('/', interviewController.getAllInterviews);
router.post('/', interviewController.createInterview);

// Interview actions (must come before /:interviewId)
router.post('/:interviewId/train', interviewController.trainInterview);
router.post('/:interviewId/start', interviewController.startInterview);

// Message routes (nested under interviews)
router.get('/:interviewId/messages', interviewController.getInterviewMessages);
router.post('/:interviewId/process', interviewController.processTranscript);
router.post('/:interviewId/transcribe', audioUpload.single('audio'), interviewController.transcribeAudio);
router.post('/:interviewId/generate-answer', interviewController.generateAnswer);
router.post('/:interviewId/ask-question', interviewController.askQuestion);

// Specific update routes (must come before generic PUT /:interviewId)
router.put('/:interviewId/mode', interviewController.updateInterviewMode);
router.put('/:interviewId/context', interviewController.updateInterviewContext);

// File routes (nested under interviews)
router.post('/:interviewId/upload', upload.array('files', 20), fileController.uploadFiles);
router.post('/:interviewId/files/:fileId/retrain', fileController.retrainFile);
router.delete('/:interviewId/files/:fileId', fileController.deleteFile);

// Generic interview routes (must come last)
router.get('/:interviewId', interviewController.getInterviewById);
router.put('/:interviewId', interviewController.updateInterview); // For name/description only
router.delete('/:interviewId', interviewController.deleteInterview);

module.exports = router;

