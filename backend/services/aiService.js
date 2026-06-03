const axios = require('axios');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

// Helper function to call AI service
async function callAIService(endpoint, method = 'GET', data = null) {
  try {
    const config = {
      method,
      url: `${AI_SERVICE_URL}${endpoint}`,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    if (data) {
      config.data = data;
    }

    const response = await axios(config);
    return response.data;
  } catch (error) {
    console.error(`Error calling AI service ${endpoint}:`, error.message);
    if (error.response) {
      throw new Error(error.response.data.detail || error.response.data.message || 'AI service error');
    }
    throw error;
  }
}

// Get embedding
async function getEmbedding(text) {
  const response = await callAIService('/embeddings', 'POST', { text });
  return response.embedding;
}

// Generate chat completion
async function generateChatCompletion(messages, options = {}) {
  const {
    model = 'gpt-4',
    temperature = 0.7,
    max_tokens = 500
  } = options;

  const response = await callAIService('/chat', 'POST', {
    messages,
    model,
    temperature,
    max_tokens
  });

  return response.response;
}

// Store content in vector DB
async function storeInVectorDB(interviewId, fileId, filename, content, pageNumber = null) {
  const requestData = {
    interview_id: interviewId,
    file_id: fileId,
    filename: filename,
    content: content
  };
  
  // Add page_number if provided
  if (pageNumber !== null && pageNumber !== undefined) {
    requestData.page_number = pageNumber;
  }
  
  const response = await callAIService('/vector/store', 'POST', requestData);

  return {
    success: response.success,
    chunksCount: response.chunks_count
  };
}

// Search in vector DB
async function searchVectorDB(interviewId, query, topK = 5) {
  const response = await callAIService('/vector/search', 'POST', {
    interview_id: interviewId,
    query: query,
    top_k: topK
  });

  return response.results;
}

// Delete interview vectors
async function deleteInterviewVectors(interviewId) {
  const response = await callAIService(`/vector/interview/${interviewId}`, 'DELETE');
  return response;
}

// Delete vectors for a specific file
async function deleteFileVectors(interviewId, fileId) {
  try {
    const response = await callAIService(`/vector/file/${interviewId}/${fileId}`, 'DELETE');
    return response;
  } catch (error) {
    console.error(`Error deleting vectors for file ${fileId}:`, error);
    // Re-throw to let caller handle
    throw error;
  }
}

// Health check
async function checkAIServiceHealth() {
  try {
    const response = await callAIService('/health', 'GET');
    return response;
  } catch (error) {
    return { status: 'unhealthy', error: error.message };
  }
}

// Transcribe audio using Whisper (multipart upload to AI service)
async function transcribeAudio(audioBuffer, filename = 'audio.webm') {
  const mimeTypes = {
    webm: 'audio/webm',
    ogg: 'audio/ogg',
    mp4: 'audio/mp4',
    wav: 'audio/wav',
    mp3: 'audio/mpeg'
  };
  const extension = filename.split('.').pop()?.toLowerCase() || 'webm';
  const mimeType = mimeTypes[extension] || 'audio/webm';

  const form = new FormData();
  const blob = new Blob([audioBuffer], { type: mimeType });
  form.append('file', blob, filename);

  const response = await fetch(`${AI_SERVICE_URL}/transcribe/file`, {
    method: 'POST',
    body: form
  });

  if (!response.ok) {
    let detail = 'Transcription failed';
    try {
      const errorBody = await response.json();
      detail = errorBody.detail || detail;
    } catch (error) {
      // ignore parse errors
    }
    throw new Error(detail);
  }

  const data = await response.json();
  return data.text || '';
}

module.exports = {
  getEmbedding,
  generateChatCompletion,
  storeInVectorDB,
  searchVectorDB,
  deleteInterviewVectors,
  deleteFileVectors,
  checkAIServiceHealth,
  transcribeAudio
};

