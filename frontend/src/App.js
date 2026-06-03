import React, { useState, useEffect, useRef } from 'react';
import './App.css';
import InterviewManager from './components/InterviewManager';
import InterviewPreparation from './components/InterviewPreparation';
import ConversationView from './components/ConversationView';
import SpeechCapture from './components/SpeechCapture';
import LoadingSpinner from './components/LoadingSpinner';
import axios from 'axios';
import { FaCircle, FaChevronLeft, FaChevronRight } from 'react-icons/fa';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

function App() {
  const [selectedInterviewId, setSelectedInterviewId] = useState(null);
  const [interview, setInterview] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isInterviewStarted, setIsInterviewStarted] = useState(false);
  const [loadingInterview, setLoadingInterview] = useState(false);
  const [startingInterview, setStartingInterview] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const speechCaptureRef = useRef(null);
  const [aiSuggestionsInputEl, setAiSuggestionsInputEl] = useState(null);

  useEffect(() => {
    // Load interview and messages if selected
    if (selectedInterviewId) {
      loadInterview(selectedInterviewId);
      loadMessages(selectedInterviewId);
    }
  }, [selectedInterviewId]);

  const loadInterview = async (id) => {
    setLoadingInterview(true);
    try {
      const response = await axios.get(`${API_BASE_URL}/interviews/${id}`);
      if (response.data.success) {
        setInterview(response.data.interview);
      }
    } catch (error) {
      console.error('Error loading interview:', error);
    } finally {
      setLoadingInterview(false);
    }
  };

  const handleSelectInterview = (id) => {
    setSelectedInterviewId(id);
    setIsInterviewStarted(false);
    // Don't clear messages here - let loadMessages fetch them
  };

  const handleStartInterview = async () => {
    if (!selectedInterviewId) {
      alert('Please select an interview first');
      return;
    }

    setStartingInterview(true);
    try {
      const response = await axios.post(`${API_BASE_URL}/interviews/${selectedInterviewId}/start`);
      if (response.data.success) {
        setIsInterviewStarted(true);
        loadMessages(selectedInterviewId);
      }
    } catch (error) {
      console.error('Error starting interview:', error);
      alert('Error starting interview: ' + error.message);
    } finally {
      setStartingInterview(false);
    }
  };

  const handleStopInterview = async () => {
    if (!selectedInterviewId) {
      return;
    }

    // Stop any ongoing recording
    if (isRecording) {
      setIsRecording(false);
    }

    // Reset interview state
    setIsInterviewStarted(false);
    setIsProcessing(false);
    
    // Keep messages visible but stop any active processes
    // Messages are preserved so user can still see the conversation history
  };

  const loadMessages = async (interviewId, showLoading = true) => {
    if (!interviewId) return;
    
    if (showLoading) {
      setLoadingMessages(true);
    }
    try {
      const response = await axios.get(`${API_BASE_URL}/interviews/${interviewId}/messages`);
      if (response.data.success) {
        setMessages(response.data.messages || []);
      }
    } catch (error) {
      console.error('Error loading messages:', error);
    } finally {
      if (showLoading) {
        setLoadingMessages(false);
      }
    }
  };

  // Poll for new messages when interview is started (real-time updates)
  useEffect(() => {
    let pollInterval = null;
    
    if (isInterviewStarted && selectedInterviewId) {
      // Poll every 2 seconds for new messages (without showing loading spinner)
      pollInterval = setInterval(() => {
        loadMessages(selectedInterviewId, false);
      }, 2000);
    }
    
    return () => {
      if (pollInterval) {
        clearInterval(pollInterval);
      }
    };
  }, [isInterviewStarted, selectedInterviewId]);

  const handleTranscript = async (transcript, speaker, mode) => {
    if (!selectedInterviewId || !transcript.trim() || !isInterviewStarted) return;

    setIsProcessing(true);
    try {
      const response = await axios.post(`${API_BASE_URL}/interviews/${selectedInterviewId}/process`, {
        transcript,
        speaker,
        mode: mode || interview?.mode || 'auto'
      });

      if (response.data.success) {
        await loadMessages(selectedInterviewId, false);
        
        if (response.data.response && mode === 'auto' && speaker === 'opponent') {
          setTimeout(() => {
            loadMessages(selectedInterviewId, false);
          }, 1000);
        }
      }
    } catch (error) {
      console.error('Error processing transcript:', error);
      alert('Error processing transcript: ' + error.message);
    } finally {
      setIsProcessing(false);
    }
  };


  const handleAskQuestion = async (question) => {
    if (!selectedInterviewId || !question.trim() || !isInterviewStarted) return;

    setIsProcessing(true);
    try {
      const response = await axios.post(
        `${API_BASE_URL}/interviews/${selectedInterviewId}/ask-question`,
        { question: question.trim() }
      );

      if (response.data.success) {
        loadMessages(selectedInterviewId, false);
      }
    } catch (error) {
      console.error('Error sending question:', error);
      alert('Error sending question: ' + (error.response?.data?.error || error.message));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>Interview Support</h1>
        <p>AI-powered interview assistance</p>
        {isInterviewStarted && (
          <div className="interview-status">
            <span className="status-indicator"><FaCircle /></span>
            Interview in progress
          </div>
        )}
      </header>

      <div className="App-container">
        <div className={`App-sidebar ${isSidebarCollapsed ? 'collapsed' : ''}`}>
          <button 
            className="sidebar-toggle-btn"
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isSidebarCollapsed ? <FaChevronRight /> : <FaChevronLeft />}
          </button>
          {!isSidebarCollapsed && (
            <InterviewManager
              onSelectInterview={handleSelectInterview}
              selectedInterviewId={selectedInterviewId}
            />
          )}
        </div>

        {selectedInterviewId && (
          <>
            <div className="App-preparation">
              {loadingInterview ? (
                <div className="loading-container">
                  <LoadingSpinner text="Loading interview..." />
                </div>
              ) : (
                <InterviewPreparation
                  interviewId={selectedInterviewId}
                  interview={interview}
                  onStartInterview={handleStartInterview}
                  onStopInterview={handleStopInterview}
                  startingInterview={startingInterview}
                  isInterviewStarted={isInterviewStarted}
                  onInterviewUpdate={(updatedInterview) => {
                    setInterview(updatedInterview);
                  }}
                />
              )}
            </div>

            <div className="App-main">
                <ConversationView
                  messages={messages}
                  isProcessing={isProcessing}
                  loadingMessages={loadingMessages}
                  isInterviewStarted={isInterviewStarted}
                  isRecording={isRecording}
                  mode={interview?.mode || 'auto'}
                  onStartRecording={() => speechCaptureRef.current?.startRecording()}
                  onStopRecording={() => speechCaptureRef.current?.stopRecording()}
                  onAiSuggestionsInputMount={setAiSuggestionsInputEl}
                />

                {selectedInterviewId && (
                  <SpeechCapture
                    ref={speechCaptureRef}
                    interviewId={selectedInterviewId}
                    isRecording={isRecording}
                    onRecordingChange={setIsRecording}
                    onTranscript={handleTranscript}
                    onAskQuestion={handleAskQuestion}
                    mode={interview?.mode || 'auto'}
                    isInterviewStarted={isInterviewStarted}
                    isProcessing={isProcessing}
                    portalTarget={aiSuggestionsInputEl}
                  />
                )}
              </div>
          </>
        )}

        {!selectedInterviewId && (
          <div className="App-empty">
            <div className="empty-message">
              <h2>Welcome to Interview Support</h2>
              <p>Select an interview from the sidebar or create a new one to get started.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
