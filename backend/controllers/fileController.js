const { Interview, File } = require('../models');
const { processFiles, readFileContent } = require('../services/fileProcessor');
const { storeInVectorDB, deleteFileVectors } = require('../services/aiService');
const fs = require('fs-extra');
const path = require('path');

// Upload files for interview
exports.uploadFiles = async (req, res) => {
  try {
    const { interviewId } = req.params;
    
    const interview = await Interview.findByPk(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ success: false, error: 'No files uploaded' });
    }
    
    const processedFiles = await processFiles(files);
    
    // Step 1: Save files to database immediately with 'training' status if they have content
    const savedFiles = [];
    const filesToTrain = []; // Store file records and content for async training
    
    for (const file of processedFiles) {
      // Determine initial status: 'training' if file has content and no error, otherwise 'failed'
      const initialStatus = (!file.error && file.content && file.content.trim()) ? 'training' : 'failed';
      
      const fileRecord = await File.create({
        interviewId: interviewId,
        filename: file.filename,
        originalFilename: file.filename,
        filePath: file.path,
        // Don't store content in database
        size: file.size || 0,
        error: file.error || null,
        trained: initialStatus // Set to 'training' immediately if file has content
      });
      
      savedFiles.push(fileRecord);
      
      // Store file info for async training (only if file has content and no error)
      if (!file.error && file.content && file.content.trim()) {
        filesToTrain.push({
          fileRecord: fileRecord,
          content: file.content,
          pages: file.pages || [], // Include pages if available
          filename: file.filename
        });
      }
    }
    
    // Step 2: Send response immediately with files showing 'training' status
    res.json({ 
      success: true, 
      files: savedFiles.map(f => ({ 
        id: f.id,
        filename: f.filename,
        originalFilename: f.originalFilename,
        size: f.size,
        error: f.error,
        trained: f.trained,
        createdAt: f.createdAt
      }))
    });
    
    // Step 3: Handle training asynchronously after response is sent
    // This runs in the background and doesn't block the response
    if (filesToTrain.length > 0) {
      // Process training for each file asynchronously
      filesToTrain.forEach(({ fileRecord, content, pages, filename }) => {
        // Train asynchronously - don't await, let it run in background
        (async () => {
          try {
            // If pages are available, send each page separately to AI service
            if (pages && pages.length > 0) {
              console.log(`Pages length: ${pages.length}`);
              for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
                const pageContent = pages[pageIndex];
                if (pageContent && pageContent.trim()) {
                  // Page numbers are 1-indexed
                  await storeInVectorDB(interviewId, fileRecord.id, filename, pageContent, pageIndex + 1);
                }
              }
            } else {
              // Fallback: use full content (no page number)
              await storeInVectorDB(interviewId, fileRecord.id, filename, content);
            }
            fileRecord.trained = 'trained';
            await fileRecord.save();
            console.log(`Successfully trained file: ${filename}`);
          } catch (trainError) {
            console.error(`Error auto-training file ${filename}:`, trainError);
            fileRecord.trained = 'failed';
            await fileRecord.save();
          }
        })().catch(err => {
          console.error(`Unhandled error in async training for file ${filename}:`, err);
        });
      });
    }
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Delete file
exports.deleteFile = async (req, res) => {
  try {
    const { interviewId, fileId } = req.params;
    
    const interview = await Interview.findByPk(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    const file = await File.findOne({
      where: { 
        id: fileId,
        interviewId: interviewId
      }
    });
    
    if (!file) {
      return res.status(404).json({ success: false, error: 'File not found' });
    }
    
    // Delete vectors from vector DB if file was trained
    if (file.trained === 'trained') {
      try {
        await deleteFileVectors(interviewId, fileId);
        console.log(`Deleted vectors for file ${fileId}`);
      } catch (vectorError) {
        console.error(`Error deleting vectors for file ${fileId}:`, vectorError);
        // Continue with file deletion even if vector deletion fails
      }
    }
    
    // Delete physical file if it exists
    try {
      if (file.filePath && await fs.pathExists(file.filePath)) {
        await fs.remove(file.filePath);
      }
    } catch (fileError) {
      console.warn('Error deleting physical file:', fileError);
      // Continue with database deletion even if file deletion fails
    }
    
    // Delete from database
    await file.destroy();
    
    // Check if there are any remaining trained files
    const remainingTrainedFiles = await File.count({
      where: {
        interviewId: interviewId,
        trained: 'trained'
      }
    });
    
    // Update interview training status
    if (remainingTrainedFiles === 0) {
      interview.isTrained = false;
      await interview.save();
    }
    
    res.json({ success: true, message: 'File deleted successfully' });
  } catch (error) {
    console.error('Error deleting file:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Retrain a single file
exports.retrainFile = async (req, res) => {
  try {
    const { interviewId, fileId } = req.params;
    
    const interview = await Interview.findByPk(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    const file = await File.findOne({
      where: { 
        id: fileId,
        interviewId: interviewId
      }
    });
    
    if (!file) {
      return res.status(404).json({ success: false, error: 'File not found' });
    }
    
    if (file.error) {
      return res.status(400).json({ success: false, error: 'File has processing errors and cannot be trained' });
    }
    
    // Delete existing vectors if file was previously trained
    if (file.trained === 'trained') {
      try {
        await deleteFileVectors(interviewId, fileId);
      } catch (vectorError) {
        console.warn(`Error deleting existing vectors for file ${fileId}:`, vectorError);
        // Continue with retraining even if vector deletion fails
      }
    }
    
    // Read content from file path
    let content = '';
    try {
      content = await readFileContent(file.filePath);
    } catch (readError) {
      file.trained = 'failed';
      await file.save();
      return res.status(400).json({ success: false, error: `Failed to read file: ${readError.message}` });
    }
    
    if (!content || !content.trim()) {
      file.trained = 'failed';
      await file.save();
      return res.status(400).json({ success: false, error: 'File is empty or could not be read' });
    }
    
    // Set status to training
    file.trained = 'training';
    await file.save();
    
    try {
      // Store in vector DB
      const result = await storeInVectorDB(interviewId, file.id, file.filename, content);
      
      // Update file trained status to trained
      file.trained = 'trained';
      await file.save();
      
      // Update interview training status
      interview.isTrained = true;
      await interview.save();
      
      res.json({ 
        success: true, 
        message: 'File retrained successfully',
        chunksCount: result.chunksCount,
        file: {
          id: file.id,
          filename: file.filename,
          originalFilename: file.originalFilename,
          size: file.size,
          error: file.error,
          trained: file.trained,
          createdAt: file.createdAt
        }
      });
    } catch (trainError) {
      console.error(`Error retraining file ${file.filename}:`, trainError);
      file.trained = 'failed';
      await file.save();
      res.status(500).json({ success: false, error: trainError.message });
    }
  } catch (error) {
    console.error('Error retraining file:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

