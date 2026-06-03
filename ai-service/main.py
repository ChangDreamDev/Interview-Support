from fastapi import FastAPI, HTTPException, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import os
import io
import base64
from dotenv import load_dotenv
import openai
from pinecone import Pinecone
import uvicorn
import tiktoken

load_dotenv()

app = FastAPI(title="AI Service", version="1.0.0")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize OpenAI
openai_client = openai.OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

# Initialize tokenizer for token counting
# Use cl100k_base encoding (used by GPT-4 and text-embedding models)
try:
    tokenizer = tiktoken.get_encoding("cl100k_base")
except Exception as e:
    print(f"Warning: Could not initialize tokenizer: {e}")
    tokenizer = None

# Initialize Pinecone
pinecone_api_key = os.getenv("PINECONE_API_KEY")
pinecone_index_name = os.getenv("PINECONE_INDEX_NAME", "interview-support")
pinecone_client = None

if pinecone_api_key:
    try:
        pinecone_client = Pinecone(api_key=pinecone_api_key)
        print(f"Pinecone initialized. Index: {pinecone_index_name}")
    except Exception as e:
        print(f"Warning: Pinecone initialization failed: {e}")
else:
    print("Warning: PINECONE_API_KEY not found. Vector DB features will be disabled.")

# Request/Response models
class EmbeddingRequest(BaseModel):
    text: str

class EmbeddingResponse(BaseModel):
    embedding: List[float]
    model: str

class ChatRequest(BaseModel):
    messages: List[dict]
    model: Optional[str] = "gpt-4"
    temperature: Optional[float] = 0.7
    max_tokens: Optional[int] = 500

class ChatResponse(BaseModel):
    response: str
    model: str

class VectorStoreRequest(BaseModel):
    interview_id: str
    file_id: str
    filename: str
    content: str
    page_number: Optional[int] = None

class VectorStoreResponse(BaseModel):
    success: bool
    chunks_count: int
    message: str

class VectorSearchRequest(BaseModel):
    interview_id: str
    query: str
    top_k: Optional[int] = 5

class VectorSearchResponse(BaseModel):
    results: List[dict]
    query: str

class HealthResponse(BaseModel):
    status: str
    openai_configured: bool
    pinecone_configured: bool

class TranscribeRequest(BaseModel):
    audio_base64: str
    filename: Optional[str] = "audio.webm"

class TranscribeResponse(BaseModel):
    text: str

# Helper functions
def count_tokens(text: str) -> int:
    """Count tokens in text using tiktoken."""
    if not tokenizer:
        # Fallback: approximate 1 token = 4 characters
        return len(text) // 4
    try:
        return len(tokenizer.encode(text))
    except Exception as e:
        print(f"Error counting tokens: {e}")
        # Fallback: approximate 1 token = 4 characters
        return len(text) // 4

def chunk_text(text: str, max_tokens: int = 1024) -> List[str]:
    """Split text into chunks by newlines, grouping lines until max_tokens."""
    if not text:
        return []
    
    # Validate parameters
    if max_tokens <= 0:
        max_tokens = 1024
    
    # Split content by newlines
    lines = text.split('\n')
    
    # Filter out empty lines
    lines = [line.strip() for line in lines if line.strip()]
    
    if not lines:
        return []
    print(f"==================================\nContent: {lines[len(lines) - 1]}")
    chunks = []
    current_chunk_lines = []
    current_chunk_tokens = 0
    last_line = None  # Store the last line for overlap
    
    for line in lines:
        # Count tokens for this line
        line_tokens = count_tokens(line)
        
        # If adding this line would exceed max_tokens, start a new chunk
        if current_chunk_tokens + line_tokens > max_tokens and current_chunk_lines:
            # Save current chunk
            chunk_text = '\n'.join(current_chunk_lines)
            if chunk_text.strip():
                chunks.append(chunk_text)
            
            # Store the last line of current chunk for overlap
            last_line = current_chunk_lines[-1] if len(current_chunk_lines) > 0 else None
            
            # Start new chunk with overlap (last line of previous chunk) + current line
            if last_line:
                overlap_tokens = count_tokens(last_line)
                current_chunk_lines = [last_line, line]
                current_chunk_tokens = overlap_tokens + line_tokens
            else:
                current_chunk_lines = [line]
                current_chunk_tokens = line_tokens
        else:
            # Add line to current chunk
            current_chunk_lines.append(line)
            current_chunk_tokens += line_tokens
    
    # Add the last chunk
    if current_chunk_lines:
        chunk_text = '\n'.join(current_chunk_lines)
        if chunk_text.strip():
            chunks.append(chunk_text)
    
    return chunks if chunks else [text.strip()] if text.strip() else []

async def get_embedding(text: str) -> List[float]:
    """Get embedding from OpenAI."""
    try:
        if not openai_client:
            raise Exception("OpenAI client not initialized")
        
        # Use text-embedding-3-large with 1024 dimensions to match Pinecone index
        # Alternative: text-embedding-3-small with dimensions=1024
        embedding_model = os.getenv("EMBEDDING_MODEL", "text-embedding-3-large")
        embedding_dimensions = int(os.getenv("EMBEDDING_DIMENSIONS", "1024"))
        
        response = openai_client.embeddings.create(
            model=embedding_model,
            input=text,
            dimensions=embedding_dimensions if embedding_model.startswith("text-embedding-3") else None
        )
        
        embedding = response.data[0].embedding
        
        # Validate embedding dimension
        if len(embedding) != embedding_dimensions:
            print(f"Warning: Embedding dimension mismatch. Expected {embedding_dimensions}, got {len(embedding)}")
        
        return embedding
    except Exception as e:
        import traceback
        error_detail = f"Error getting embedding: {str(e)}\n{traceback.format_exc()}"
        print(error_detail)
        raise Exception(f"Error getting embedding: {str(e)}")

# API Endpoints

@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint."""
    return {
        "status": "healthy",
        "openai_configured": openai_client.api_key is not None,
        "pinecone_configured": pinecone_client is not None
    }

@app.post("/embeddings", response_model=EmbeddingResponse)
async def create_embedding(request: EmbeddingRequest):
    """Create embedding for text."""
    try:
        embedding = await get_embedding(request.text)
        return {
            "embedding": embedding,
            "model": "text-embedding-ada-002"
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/chat", response_model=ChatResponse)
async def chat_completion(request: ChatRequest):
    """Generate chat completion using OpenAI."""
    try:
        response = openai_client.chat.completions.create(
            model=request.model,
            messages=request.messages,
            temperature=request.temperature,
            max_tokens=request.max_tokens
        )
        
        return {
            "response": response.choices[0].message.content,
            "model": request.model
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generating chat completion: {str(e)}")

@app.post("/transcribe", response_model=TranscribeResponse)
async def transcribe_audio(request: TranscribeRequest):
    """Transcribe audio using OpenAI Whisper (base64 JSON)."""
    if not openai_client.api_key:
        raise HTTPException(status_code=500, detail="OpenAI API key not configured")

    try:
        audio_bytes = base64.b64decode(request.audio_base64)
        filename = request.filename or "audio.webm"
        text = await _transcribe_audio_bytes(audio_bytes, filename)
        return {"text": text}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error transcribing audio: {str(e)}")

@app.post("/transcribe/file", response_model=TranscribeResponse)
async def transcribe_audio_file(file: UploadFile = File(...)):
    """Transcribe uploaded audio file using OpenAI Whisper."""
    if not openai_client.api_key:
        raise HTTPException(status_code=500, detail="OpenAI API key not configured")

    try:
        audio_bytes = await file.read()
        filename = file.filename or "audio.webm"
        text = await _transcribe_audio_bytes(audio_bytes, filename)
        return {"text": text}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error transcribing audio: {str(e)}")

async def _transcribe_audio_bytes(audio_bytes: bytes, filename: str) -> str:
    if not audio_bytes or len(audio_bytes) < 1000:
        return ""

    audio_file = io.BytesIO(audio_bytes)
    if not filename.endswith((".webm", ".ogg", ".mp4", ".wav", ".mp3", ".m4a", ".flac", ".oga", ".mpeg", ".mpga")):
        filename = f"{filename}.webm"
    audio_file.name = filename

    transcript = openai_client.audio.transcriptions.create(
        model="whisper-1",
        file=audio_file,
        language="en"
    )

    return (transcript.text or "").strip()

@app.post("/vector/store", response_model=VectorStoreResponse)
async def store_in_vector_db(request: VectorStoreRequest):
    """Store content in Pinecone vector database."""
    if not pinecone_client:
        raise HTTPException(status_code=503, detail="Pinecone not configured")
    
    try:
        # Get index - Pinecone 5.0+ uses Index() method
        index = pinecone_client.Index(pinecone_index_name)
        
        # Validate content size (limit to 10MB to prevent memory issues)
        max_content_size = 10 * 1024 * 1024  # 10MB
        if len(request.content) > max_content_size:
            raise HTTPException(
                status_code=400, 
                detail=f"Content too large ({len(request.content)} bytes). Maximum size is {max_content_size} bytes."
            )
        
        # Chunk the content based on token count
        # Use max_tokens=1024 to ensure proper chunk sizes and reduce repetition
        chunks = chunk_text(request.content, max_tokens=128)
        if not chunks:
            return {
                "success": False,
                "chunks_count": 0,
                "message": "No content to store after chunking"
            }
        
        # Process chunks in batches to avoid memory issues
        vectors = []
        batch_size = 50  # Reduced batch size for embeddings
        
        for i, chunk in enumerate(chunks):
            try:
                embedding = await get_embedding(chunk)
                
                metadata = {
                    "interview_id": request.interview_id,
                    "file_id": request.file_id,
                    "filename": request.filename,
                    "chunk_index": i,
                    "content": chunk  # Limit metadata content to prevent large metadata
                }
                
                # Add page_number to metadata if provided
                if request.page_number is not None:
                    metadata["page_number"] = request.page_number
                
                # Build vector ID - include page_number if available
                if request.page_number is not None:
                    vector_id = f"{request.interview_id}-{request.file_id}-{request.page_number}-{i}"
                else:
                    vector_id = f"{request.interview_id}-{request.file_id}-{i}"
                
                vectors.append({
                    "id": vector_id,
                    "values": embedding,
                    "metadata": metadata
                })
                
                # Upsert in batches to avoid memory buildup
                if len(vectors) >= batch_size:
                    try:
                        index.upsert(vectors=vectors)
                    except Exception as upsert_error:
                        error_msg = str(upsert_error)
                        # Check for dimension mismatch error from Pinecone
                        if "dimension" in error_msg.lower() or ("code" in error_msg and "3" in error_msg):
                            raise HTTPException(
                                status_code=400,
                                detail=f"Pinecone dimension mismatch: {error_msg}. "
                                       f"Your Pinecone index expects 1024 dimensions, but the embedding model produces {len(embedding)}. "
                                       f"Please set EMBEDDING_MODEL=text-embedding-3-large and EMBEDDING_DIMENSIONS=1024 in your .env file, "
                                       f"or recreate your Pinecone index with dimension {len(embedding)}."
                            )
                        # Stop processing on any upsert error
                        raise HTTPException(
                            status_code=500,
                            detail=f"Error upserting vectors to Pinecone at chunk {i}: {error_msg}. Training stopped."
                        )
                    vectors = []  # Clear after upsert
                    
            except HTTPException:
                # Re-raise HTTP exceptions (like dimension mismatch) - stops processing
                raise
            except Exception as e:
                error_msg = str(e)
                print(f"Error processing chunk {i}: {error_msg}")
                
                # Check for dimension mismatch error from Pinecone
                if "dimension" in error_msg.lower() and ("does not match" in error_msg.lower() or "mismatch" in error_msg.lower()):
                    raise HTTPException(
                        status_code=400,
                        detail=f"Vector dimension mismatch: {error_msg}. "
                               f"Your Pinecone index expects 1024 dimensions. "
                               f"Please set EMBEDDING_MODEL=text-embedding-3-large and EMBEDDING_DIMENSIONS=1024 in your .env file, "
                               f"or recreate your Pinecone index with dimension 1536."
                    )
                
                # Check for Pinecone error code 3 (dimension mismatch)
                if "code" in error_msg and "3" in error_msg and "dimension" in error_msg.lower():
                    raise HTTPException(
                        status_code=400,
                        detail=f"Pinecone dimension mismatch: {error_msg}. "
                               f"Your Pinecone index expects 1024 dimensions. "
                               f"Please set EMBEDDING_MODEL=text-embedding-3-large and EMBEDDING_DIMENSIONS=1024 in your .env file, "
                               f"or recreate your Pinecone index with dimension 1536."
                    )
                
                # If it's a geographic restriction, stop processing all chunks
                if "unsupported_country_region_territory" in error_msg or "not available in your region" in error_msg:
                    raise HTTPException(
                        status_code=503,
                        detail=f"OpenAI API is not available in your region. Cannot process embeddings. Please use a VPN/proxy or configure an alternative embedding service. Error: {error_msg}"
                    )
                
                # Stop processing on any other error - don't continue with next chunk
                raise HTTPException(
                    status_code=500,
                    detail=f"Error processing chunk {i} of {len(chunks)}: {error_msg}. Training stopped. No vectors were stored."
                )
        
        # Upsert remaining vectors
        if vectors:
            try:
                index.upsert(vectors=vectors)
            except Exception as upsert_error:
                error_msg = str(upsert_error)
                # Check for dimension mismatch error from Pinecone
                if "dimension" in error_msg.lower() or ("code" in error_msg and "3" in error_msg):
                    raise HTTPException(
                        status_code=400,
                        detail=f"Pinecone dimension mismatch: {error_msg}. "
                               f"Please set EMBEDDING_MODEL=text-embedding-3-large and EMBEDDING_DIMENSIONS=1024 in your .env file."
                    )
                # Stop processing on any upsert error
                raise HTTPException(
                    status_code=500,
                    detail=f"Error upserting remaining vectors to Pinecone: {error_msg}. Training stopped."
                )
        
        return {
            "success": True,
            "chunks_count": len(chunks),
            "message": f"Stored {len(chunks)} chunks successfully"
        }
    except Exception as e:
        import traceback
        error_detail = f"Error storing in vector DB: {str(e)}\n{traceback.format_exc()}"
        print(error_detail)  # Log full error for debugging
        raise HTTPException(status_code=500, detail=f"Error storing in vector DB: {str(e)}")

@app.post("/vector/search", response_model=VectorSearchResponse)
async def search_vector_db(request: VectorSearchRequest):
    """Search in Pinecone vector database."""
    if not pinecone_client:
        raise HTTPException(status_code=503, detail="Pinecone not configured")
    
    try:
        index = pinecone_client.Index(pinecone_index_name)
        
        # Get query embedding
        query_embedding = await get_embedding(request.query)
        
        # Search
        results = index.query(
            vector=query_embedding,
            top_k=request.top_k,
            include_metadata=True,
            filter={
                "interview_id": {"$eq": request.interview_id}
            }
        )
        
        formatted_results = [
            {
                "content": match.metadata.get("content", ""),
                "filename": match.metadata.get("filename", ""),
                "score": match.score
            }
            for match in results.matches
        ]
        
        return {
            "results": formatted_results,
            "query": request.query
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error searching vector DB: {str(e)}")

@app.delete("/vector/interview/{interview_id}")
async def delete_interview_vectors(interview_id: str):
    """Delete all vectors for an interview."""
    if not pinecone_client:
        raise HTTPException(status_code=503, detail="Pinecone not configured")
    
    try:
        # Get index - Pinecone 5.0+ uses Index() method
        index = pinecone_client.Index(pinecone_index_name)
        
        # Query to find all vectors for this interview
        # We'll use a dummy query vector and filter by interview_id
        # Use 1024 dimensions to match the Pinecone index
        embedding_dimensions = int(os.getenv("EMBEDDING_DIMENSIONS", "1024"))
        dummy_vector = [0.0] * embedding_dimensions
        results = index.query(
            vector=dummy_vector,
            top_k=10000,  # Get all vectors
            include_metadata=True,
            filter={
                "interview_id": {"$eq": interview_id}
            }
        )
        
        # Extract vector IDs to delete
        vector_ids = [match.id for match in results.matches]
        
        if vector_ids:
            # Delete vectors in batches
            batch_size = 1000
            for i in range(0, len(vector_ids), batch_size):
                batch = vector_ids[i:i + batch_size]
                index.delete(ids=batch)
        
        return {
            "success": True,
            "deleted_count": len(vector_ids),
            "message": f"Deleted {len(vector_ids)} vectors for interview {interview_id}"
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error deleting vectors: {str(e)}")

@app.delete("/vector/file/{interview_id}/{file_id}")
async def delete_file_vectors(interview_id: str, file_id: str):
    """Delete all vectors for a specific file."""
    if not pinecone_client:
        raise HTTPException(status_code=503, detail="Pinecone not configured")
    
    try:
        # Get index - Pinecone 5.0+ uses Index() method
        index = pinecone_client.Index(pinecone_index_name)
        
        # Query to find all vectors for this file
        # We'll use a dummy query vector and filter by interview_id and file_id
        # Use 1024 dimensions to match the Pinecone index
        embedding_dimensions = int(os.getenv("EMBEDDING_DIMENSIONS", "1024"))
        dummy_vector = [0.0] * embedding_dimensions
        results = index.query(
            vector=dummy_vector,
            top_k=10000,  # Get all vectors
            include_metadata=True,
            filter={
                "interview_id": {"$eq": interview_id},
                "file_id": {"$eq": file_id}
            }
        )
        
        # Extract vector IDs to delete
        vector_ids = [match.id for match in results.matches]
        
        if vector_ids:
            # Delete vectors in batches
            batch_size = 1000
            for i in range(0, len(vector_ids), batch_size):
                batch = vector_ids[i:i + batch_size]
                index.delete(ids=batch)
        
        return {
            "success": True,
            "deleted_count": len(vector_ids),
            "message": f"Deleted {len(vector_ids)} vectors for file {file_id}"
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error deleting file vectors: {str(e)}")

if __name__ == "__main__":
    port = int(os.getenv("AI_SERVICE_PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)

