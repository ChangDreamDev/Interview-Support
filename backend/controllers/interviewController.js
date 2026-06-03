const { Interview, File, Message } = require('../models');
const { sequelize } = require('../config/database');
const { storeInVectorDB, searchVectorDB, generateChatCompletion, deleteFileVectors, deleteInterviewVectors } = require('../services/aiService');
const fs = require('fs-extra');

// Get all interviews
exports.getAllInterviews = async (req, res) => {
  try {
    const interviews = await Interview.findAll({
      include: [{
        model: File,
        as: 'files',
        attributes: ['id', 'trained', 'error']
      }],
      order: [[sequelize.col('Interview.created_at'), 'DESC']]
    });
    
    const interviewList = interviews.map(interview => {
      const files = interview.files || [];
      const untrainedFiles = files.filter(f => 
        (f.trained === 'failed' || f.trained === 'training') && 
        !f.error
      );
      
      return {
        id: interview.id,
        name: interview.name,
        description: interview.description,
        createdAt: interview.createdAt,
        filesCount: files.length,
        untrainedFilesCount: untrainedFiles.length,
        hasUntrainedFiles: untrainedFiles.length > 0,
        isTrained: interview.isTrained,
        mode: interview.mode
      };
    });
    
    res.json({ success: true, interviews: interviewList });
  } catch (error) {
    console.error('Error getting interviews:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Get interview by ID
exports.getInterviewById = async (req, res) => {
  try {
    const { interviewId } = req.params;
    
    const interview = await Interview.findByPk(interviewId, {
      include: [
        { model: File, as: 'files' }
      ]
    });
    
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    res.json({ success: true, interview: interview.toJSON() });
  } catch (error) {
    console.error('Error getting interview:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Create new interview
exports.createInterview = async (req, res) => {
  try {
    const { name, description } = req.body;
    
    const interview = await Interview.create({
      name: name || `Interview ${new Date().toLocaleDateString()}`,
      description: description || '',
      context: '',
      mode: 'auto',
      isTrained: false
    });
    
    res.json({ success: true, interview: interview.toJSON() });
  } catch (error) {
    console.error('Error creating interview:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Update interview (name, description only)
exports.updateInterview = async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { name, description } = req.body;
    
    const interview = await Interview.findByPk(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    if (name !== undefined) interview.name = name;
    if (description !== undefined) interview.description = description;
    
    await interview.save();
    
    res.json({ success: true, interview: interview.toJSON() });
  } catch (error) {
    console.error('Error updating interview:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Update interview mode
exports.updateInterviewMode = async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { mode } = req.body;
    
    if (!mode || !['auto', 'manual'].includes(mode)) {
      return res.status(400).json({ success: false, error: 'Mode must be either "auto" or "manual"' });
    }
    
    const interview = await Interview.findByPk(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    interview.mode = mode;
    await interview.save();
    
    res.json({ success: true, interview: interview.toJSON() });
  } catch (error) {
    console.error('Error updating interview mode:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Update additional context (delete old and store new)
exports.updateInterviewContext = async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { context } = req.body;
    
    const interview = await Interview.findByPk(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    const contextChanged = context !== interview.context;
    
    // If context changed, set isTrained to false
    if (contextChanged) {
      interview.isTrained = false;
    }
    
    // Delete old context from vector DB if it exists
    if (interview.context && interview.context.trim()) {
      try {
        // Delete vectors with file_id = 'context' for this interview
        await deleteFileVectors(interviewId, 'context');
        console.log(`Deleted old context vectors for interview ${interviewId}`);
      } catch (deleteError) {
        console.error('Error deleting old context from vector DB:', deleteError);
        // Continue even if deletion fails (might not exist)
      }
    }
    
    // Update context in database
    interview.context = context || '';
    await interview.save();
    
    // Store new context in vector DB if provided
    if (context && context.trim()) {
      try {
        // Use 'context' as fileId to identify context vectors
        await storeInVectorDB(interviewId, 'context', 'Additional Context', context);
        console.log(`Stored new context for interview ${interviewId} in vector DB`);
        
        // Set isTrained to true after successful storage
        interview.isTrained = true;
        await interview.save();
      } catch (vectorError) {
        console.error('Error storing context in vector DB:', vectorError);
        // Keep isTrained as false if vector storage fails
      }
    } else {
      // If context is empty, set isTrained to false
      interview.isTrained = false;
      await interview.save();
    }
    
    res.json({ success: true, interview: interview.toJSON() });
  } catch (error) {
    console.error('Error updating interview context:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Delete interview
exports.deleteInterview = async (req, res) => {
  try {
    const { interviewId } = req.params;
    
    const interview = await Interview.findByPk(interviewId, {
      include: [
        { model: File, as: 'files' }
      ]
    });
    
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    // 1. Delete all vectors from vector DB (including context and file vectors)
    try {
      await deleteInterviewVectors(interviewId);
      console.log(`Deleted all vectors for interview ${interviewId} from vector DB`);
    } catch (vectorError) {
      console.error(`Error deleting vectors for interview ${interviewId}:`, vectorError);
      // Continue with deletion even if vector deletion fails
    }
    
    // 2. Delete all physical files from disk
    const files = interview.files || [];
    for (const file of files) {
      try {
        if (file.filePath && await fs.pathExists(file.filePath)) {
          await fs.remove(file.filePath);
          console.log(`Deleted physical file: ${file.filePath}`);
        }
      } catch (fileError) {
        console.warn(`Error deleting physical file ${file.filePath}:`, fileError);
        // Continue with other files even if one fails
      }
    }
    
    // 3. Delete all messages associated with interview
    try {
      await Message.destroy({
        where: { interviewId: interviewId }
      });
      console.log(`Deleted messages for interview ${interviewId}`);
    } catch (messageError) {
      console.warn(`Error deleting messages for interview ${interviewId}:`, messageError);
      // Continue with deletion even if message deletion fails
    }
    
    // 4. Delete all file records (physical files already deleted above)
    try {
      await File.destroy({
        where: { interviewId: interviewId }
      });
      console.log(`Deleted file records for interview ${interviewId}`);
    } catch (fileError) {
      console.warn(`Error deleting file records for interview ${interviewId}:`, fileError);
      // Continue with deletion even if file deletion fails
    }
    
    // 7. Finally, delete the interview record itself
    await interview.destroy();
    console.log(`Deleted interview ${interviewId}`);
    
    res.json({ success: true, message: 'Interview and all associated data deleted successfully' });
  } catch (error) {
    console.error('Error deleting interview:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Train interview (retrain untrained files)
exports.trainInterview = async (req, res) => {
  try {
    const { interviewId } = req.params;
    
    const interview = await Interview.findByPk(interviewId, {
      include: [{ model: File, as: 'files' }]
    });
    
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    if (!interview.files || interview.files.length === 0) {
      return res.status(400).json({ success: false, error: 'No files to train' });
    }
    
    // Get untrained files (files that failed training or haven't been trained)
    const untrainedFiles = interview.files.filter(file => 
      (file.trained === 'failed' || file.trained === 'training') && 
      !file.error
    );
    
    if (untrainedFiles.length === 0) {
      return res.status(400).json({ success: false, error: 'No untrained files to retrain' });
    }
    
    // Import file processor to read content from files
    const { readFileContent } = require('../services/fileProcessor');
    
    // Process and store each untrained file in vector DB
    const results = [];
    for (const file of untrainedFiles) {
      try {
        // Read content from file path (not from database)
        let content = '';
        try {
          content = await readFileContent(file.filePath);
        } catch (readError) {
          throw new Error(`Failed to read file: ${readError.message}`);
        }
        
        if (!content || !content.trim()) {
          results.push({ filename: file.filename, success: false, error: 'File is empty or could not be read' });
          continue;
        }
        
        // Set status to training
        file.trained = 'training';
        await file.save();
        
        const result = await storeInVectorDB(interviewId, file.id, file.filename, content);
        // Update file trained status to trained
        file.trained = 'trained';
        await file.save();
        
        results.push({ 
          filename: file.filename, 
          success: true, 
          chunksCount: result.chunksCount 
        });
      } catch (error) {
        console.error(`Error training file ${file.filename}:`, error);
        // Set status to failed if training failed
        file.trained = 'failed';
        await file.save();
        results.push({ filename: file.filename, success: false, error: error.message });
      }
    }
    
    // Check if all files are now trained
    const allFiles = await File.findAll({ where: { interviewId: interviewId } });
    const allTrained = allFiles.every(f => f.trained === 'trained' || f.error);
    
    if (allTrained) {
      interview.isTrained = true;
      await interview.save();
    }
    
    res.json({ 
      success: true, 
      results,
      message: 'Training completed',
      retrainedCount: results.filter(r => r.success).length
    });
  } catch (error) {
    console.error('Training error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Start interview session
exports.startInterview = async (req, res) => {
  try {
    const { interviewId } = req.params;
    
    const interview = await Interview.findByPk(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    res.json({ success: true, interview: interview.toJSON() });
  } catch (error) {
    console.error('Error starting interview:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Get messages for an interview
exports.getInterviewMessages = async (req, res) => {
  try {
    const { interviewId } = req.params;
    
    const interview = await Interview.findByPk(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    const messages = await Message.findAll({
      where: { interviewId: interviewId },
      order: [['timestamp', 'ASC']]
    });
    
    res.json({ success: true, messages: messages });
  } catch (error) {
    console.error('Error getting messages:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Process transcript (auto or manual mode)
exports.processTranscript = async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { transcript, speaker, mode } = req.body;
    
    const interview = await Interview.findByPk(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    if (!transcript || !transcript.trim()) {
      return res.status(400).json({ success: false, error: 'Transcript is required' });
    }
    
    const currentMode = mode || interview.mode;
    
    // Add transcript to messages
    await Message.create({
      interviewId: interviewId,
      role: speaker === 'opponent' ? 'assistant' : 'user',
      speaker: speaker,
      content: transcript.trim(),
      timestamp: new Date()
    });
    
    // Generate answer based on mode
    let aiResponse = null;
    
    // Auto mode: auto-answer opponent questions
    // Manual mode: only answer when explicitly requested (handled by separate endpoint)
    if (currentMode === 'auto' && speaker === 'opponent') {
      aiResponse = await generateAnswerHelper(interview, transcript);
      
      if (aiResponse) {
        await Message.create({
          interviewId: interviewId,
          role: 'assistant',
          speaker: 'ai',
          content: aiResponse,
          timestamp: new Date()
        });
      }
    }
    
    res.json({ 
      success: true, 
      response: aiResponse
    });
  } catch (error) {
    console.error('Error processing transcript:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Transcribe audio chunk using Whisper (fallback for Electron / when Web Speech API fails)
exports.transcribeAudio = async (req, res) => {
  try {
    const { interviewId } = req.params;

    const interview = await Interview.findByPk(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }

    if (!req.file || req.file.size < 1000) {
      return res.json({ success: true, text: '' });
    }

    const { transcribeAudio } = require('../services/aiService');
    const text = await transcribeAudio(req.file.buffer, req.file.originalname || 'recording.webm');

    res.json({ success: true, text });
  } catch (error) {
    console.error('Error transcribing audio:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Generate answer manually (for manual mode)
exports.generateAnswer = async (req, res) => {
  try {
    const { interviewId } = req.params;
    
    const interview = await Interview.findByPk(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    // Get the last opponent message
    const lastOpponentMessage = await Message.findOne({
      where: { 
        interviewId: interviewId,
        speaker: 'opponent'
      },
      order: [['timestamp', 'DESC']]
    });
    
    if (!lastOpponentMessage) {
      return res.status(400).json({ 
        success: false, 
        error: 'No opponent question found. Please wait for a question.' 
      });
    }
    
    const aiResponse = await generateAnswerHelper(interview, lastOpponentMessage.content);
    
    if (aiResponse) {
      await Message.create({
        interviewId: interviewId,
        role: 'assistant',
        speaker: 'ai',
        content: aiResponse,
        timestamp: new Date()
      });
    }
    
    res.json({ 
      success: true, 
      response: aiResponse
    });
  } catch (error) {
    console.error('Error generating answer:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Ask question and get AI suggestion
exports.askQuestion = async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { question } = req.body;
    
    if (!question || !question.trim()) {
      return res.status(400).json({ success: false, error: 'Question is required' });
    }
    
    const interview = await Interview.findByPk(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, error: 'Interview not found' });
    }
    
    const aiResponse = await generateAnswerHelper(interview, question.trim());
    
    if (aiResponse) {
      await Message.create({
        interviewId: interviewId,
        role: 'assistant',
        speaker: 'ai',
        content: aiResponse,
        timestamp: new Date()
      });
    }
    
    res.json({ 
      success: true, 
      response: aiResponse
    });
  } catch (error) {
    console.error('Error asking question:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Helper function to generate answer
async function generateAnswerHelper(interview, question) {
  try {
    const { searchVectorDB, generateChatCompletion } = require('../services/aiService');
    let context = '';
    
    // Get context from vector DB if trained
    if (interview.isTrained) {
      const vectorResults = await searchVectorDB(interview.id, question, 5);
      context = vectorResults.map(r => r.content).join('\n\n');
    } else {
      // Use file contents from database
      const files = await File.findAll({ where: { interviewId: interview.id } });
      // Read content from files instead of database
      const { readFileContent } = require('../services/fileProcessor');
      const fileContents = [];
      for (const file of files) {
        try {
          if (!file.error && file.filePath) {
            const content = await readFileContent(file.filePath);
            if (content && content.trim()) {
              fileContents.push(content);
            }
          }
        } catch (error) {
          console.error(`Error reading file ${file.filename}:`, error);
        }
      }
      context = fileContents.join('\n\n');
    }
    
    // Add interview context
    if (interview.context) {
      context = `${interview.context}\n\n${context}`;
    }
    
    // Get conversation history from database
    const messages = await Message.findAll({
      where: { interviewId: interview.id },
      order: [['timestamp', 'ASC']],
      limit: 10
    });
    
    const conversationHistory = messages.map(msg => ({
      role: msg.role,
      content: msg.content
    }));
    
    // Create system prompt
    const systemPrompt = `You are an AI assistant helping the user during an interview. 
Based on the provided context, conversation history, and the opponent's question, provide a helpful answer.

${context ? `Context:\n${context}\n\n` : ''}

Be concise, professional, and help the user respond effectively.`;

    // Call AI service
    const aiMessages = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory,
      { role: 'user', content: `Opponent asked: "${question}"` }
    ];
    
    return await generateChatCompletion(aiMessages, {
      model: process.env.OPENAI_MODEL || 'gpt-4',
      temperature: 0.7,
      max_tokens: 500
    });
  } catch (error) {
    console.error('Error generating answer:', error);
    throw error;
  }
}
