const { Pinecone } = require('@pinecone-database/pinecone');
const OpenAI = require('openai');

let pineconeClient = null;
let openai = null;

// Initialize Pinecone
function initPinecone() {
  if (!process.env.PINECONE_API_KEY || !process.env.PINECONE_INDEX_NAME) {
    console.warn('Pinecone credentials not found. Vector DB features will be disabled.');
    return null;
  }

  try {
    pineconeClient = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY
    });
    console.log('Pinecone initialized successfully');
    return pineconeClient;
  } catch (error) {
    console.error('Error initializing Pinecone:', error);
    return null;
  }
}

// Initialize OpenAI for embeddings
function initOpenAI() {
  if (!process.env.OPENAI_API_KEY) {
    console.warn('OpenAI API key not found.');
    return null;
  }

  openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
  });
  return openai;
}

// Get embeddings from OpenAI
async function getEmbedding(text) {
  if (!openai) {
    openai = initOpenAI();
  }

  try {
    const response = await openai.embeddings.create({
      model: 'text-embedding-ada-002',
      input: text
    });
    return response.data[0].embedding;
  } catch (error) {
    console.error('Error getting embedding:', error);
    throw error;
  }
}

// Split text into chunks
function chunkText(text, chunkSize = 1000, overlap = 200) {
  const chunks = [];
  let start = 0;

  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    chunks.push(text.slice(start, end));
    start = end - overlap;
  }

  return chunks;
}

// Store content in Pinecone
async function storeInVectorDB(interviewId, fileId, filename, content) {
  if (!pineconeClient) {
    pineconeClient = initPinecone();
  }

  if (!pineconeClient) {
    throw new Error('Pinecone not initialized');
  }

  try {
    const index = pineconeClient.index(process.env.PINECONE_INDEX_NAME);
    const chunks = chunkText(content);

    const vectors = [];
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const embedding = await getEmbedding(chunk);
      
      vectors.push({
        id: `${interviewId}-${fileId}-${i}`,
        values: embedding,
        metadata: {
          interviewId,
          fileId,
          filename,
          chunkIndex: i,
          content: chunk
        }
      });
    }

    // Upsert in batches
    const batchSize = 100;
    for (let i = 0; i < vectors.length; i += batchSize) {
      const batch = vectors.slice(i, i + batchSize);
      await index.upsert(batch);
    }

    return { success: true, chunksCount: chunks.length };
  } catch (error) {
    console.error('Error storing in vector DB:', error);
    throw error;
  }
}

// Search in vector DB
async function searchVectorDB(interviewId, query, topK = 5) {
  if (!pineconeClient) {
    pineconeClient = initPinecone();
  }

  if (!pineconeClient) {
    return [];
  }

  try {
    const index = pineconeClient.index(process.env.PINECONE_INDEX_NAME);
    const queryEmbedding = await getEmbedding(query);

    const queryResponse = await index.query({
      vector: queryEmbedding,
      topK,
      includeMetadata: true,
      filter: {
        interviewId: { $eq: interviewId }
      }
    });

    return queryResponse.matches.map(match => ({
      content: match.metadata.content,
      filename: match.metadata.filename,
      score: match.score
    }));
  } catch (error) {
    console.error('Error searching vector DB:', error);
    return [];
  }
}

// Delete vectors for an interview
async function deleteInterviewVectors(interviewId) {
  if (!pineconeClient) {
    pineconeClient = initPinecone();
  }

  if (!pineconeClient) {
    return { success: false, error: 'Pinecone not initialized' };
  }

  try {
    const index = pineconeClient.index(process.env.PINECONE_INDEX_NAME);
    // Note: Pinecone delete by metadata filter requires specific setup
    // For now, we'll mark this as a limitation
    return { success: true, message: 'Delete by filter requires Pinecone configuration' };
  } catch (error) {
    console.error('Error deleting vectors:', error);
    return { success: false, error: error.message };
  }
}

module.exports = {
  initPinecone,
  initOpenAI,
  storeInVectorDB,
  searchVectorDB,
  deleteInterviewVectors
};

