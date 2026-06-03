import React, { useState, useEffect } from 'react';
import './InterviewPreparation.css';
import FileUpload from './FileUpload';
import axios from 'axios';
import { FaFile, FaCheck, FaExclamationTriangle, FaTrash, FaTimes, FaSpinner, FaRedo } from 'react-icons/fa';
import LoadingSpinner from './LoadingSpinner';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

function InterviewPreparation({ interviewId, interview, onStartInterview, onStopInterview, startingInterview = false, isInterviewStarted = false, onInterviewUpdate }) {
  const [context, setContext] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [mode, setMode] = useState('auto');
  const [isUploading, setIsUploading] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [updatingContext, setUpdatingContext] = useState(false);
  const [changingMode, setChangingMode] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState(null);
  const [retrainingFileId, setRetrainingFileId] = useState(null);

  useEffect(() => {
    if (interview) {
      setContext(interview.context || '');
      setMode(interview.mode || 'auto');
      setUploadedFiles(interview.files || []);
    }
  }, [interview]);

  // Load files when interview changes
  useEffect(() => {
    if (interviewId) {
      loadFiles();
    }
  }, [interviewId]);

  const loadFiles = async () => {
    if (!interviewId) return;

    setLoadingFiles(true);
    try {
      const response = await axios.get(`${API_BASE_URL}/interviews/${interviewId}`);
      if (response.data.success && response.data.interview) {
        setUploadedFiles(response.data.interview.files || []);
      }
    } catch (error) {
      console.error('Error loading files:', error);
    } finally {
      setLoadingFiles(false);
    }
  };

  const handleFileUpload = async (files) => {
    if (!interviewId) return;

    setIsUploading(true);
    const formData = new FormData();
    files.forEach(file => {
      formData.append('files', file);
    });

    try {
      const response = await axios.post(
        `${API_BASE_URL}/interviews/${interviewId}/upload`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      if (response.data.success) {
        // Update files immediately with the response (files will show 'training' status)
        setUploadedFiles(response.data.files);
        alert(`Successfully uploaded ${response.data.files.length} file(s). Training in progress...`);

        // Poll for updates to show when training completes
        // Check every 2 seconds for up to 60 seconds
        let pollCount = 0;
        const uploadedFileIds = response.data.files.map(f => f.id); // Track uploaded file IDs

        const pollInterval = setInterval(async () => {
          pollCount++;

          // Load files and check status
          try {
            const updateResponse = await axios.get(`${API_BASE_URL}/interviews/${interviewId}`);
            if (updateResponse.data.success && updateResponse.data.interview) {
              const allFiles = updateResponse.data.interview.files || [];
              const uploadedFilesStatus = allFiles.filter(f => uploadedFileIds.includes(f.id));

              // Update UI with latest status
              setUploadedFiles(allFiles);

              // Stop polling if all uploaded files are trained or failed, or max polls reached
              const allProcessed = uploadedFilesStatus.every(f =>
                f.trained === 'trained' || f.trained === 'failed' || f.error
              );

              if (allProcessed) {
                clearInterval(pollInterval);
              }
            }
          } catch (error) {
            console.error('Error polling file status:', error);
            // Continue polling on error
          }
        }, 2000); // Poll every 2 seconds
      }
    } catch (error) {
      console.error('Error uploading files:', error);
      alert('Error uploading files: ' + error.message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRetrainFile = async (fileId) => {
    if (!interviewId) return;

    setRetrainingFileId(fileId);
    try {
      const response = await axios.post(
        `${API_BASE_URL}/interviews/${interviewId}/files/${fileId}/retrain`
      );
      if (response.data.success) {
        // Reload files to update the list
        await loadFiles();
        alert(`File retrained successfully! ${response.data.chunksCount || 0} chunks stored.`);
      }
    } catch (error) {
      console.error('Error retraining file:', error);
      alert('Error retraining file: ' + (error.response?.data?.error || error.message));
      // Reload files to update status even on error
      await loadFiles();
    } finally {
      setRetrainingFileId(null);
    }
  };

  const handleDeleteFile = async (fileId) => {
    if (!interviewId || !window.confirm('Are you sure you want to delete this file?')) return;

    setDeletingFileId(fileId);
    try {
      const response = await axios.delete(
        `${API_BASE_URL}/interviews/${interviewId}/files/${fileId}`
      );
      if (response.data.success) {
        // Reload files to update the list
        await loadFiles();
        // Also reload interview to update training status if needed
        if (interview && interview.isTrained) {
          window.location.reload();
        }
      }
    } catch (error) {
      console.error('Error deleting file:', error);
      alert('Error deleting file: ' + error.message);
    } finally {
      setDeletingFileId(null);
    }
  };

  const handleContextInputChange = (newContext) => {
    setContext(newContext);
  };

  const handleContextUpdate = async () => {
    if (!interviewId) return;

    setUpdatingContext(true);
    try {
      const response = await axios.put(`${API_BASE_URL}/interviews/${interviewId}/context`, { context: context });
      if (response.data.success) {
        if (response.data.interview) {
          setContext(response.data.interview.context || '');
          // Notify parent component to reload interview data
          if (onInterviewUpdate) {
            onInterviewUpdate(response.data.interview);
          }
        }
        alert('Context updated successfully!');
      }
    } catch (error) {
      console.error('Error updating context:', error);
      alert('Error updating context: ' + (error.response?.data?.error || error.message));
    } finally {
      setUpdatingContext(false);
    }
  };

  const handleModeChange = async (newMode) => {
    if (!interviewId) return;

    // Optimistically update UI
    const previousMode = mode;
    setMode(newMode);

    setChangingMode(true);
    try {
      await axios.put(`${API_BASE_URL}/interviews/${interviewId}/mode`, { mode: newMode });
      // Success - mode is already updated in state
    } catch (error) {
      console.error('Error updating mode:', error);
      alert('Error updating mode: ' + (error.response?.data?.error || error.message));
      // Revert mode on error
      setMode(previousMode);
    } finally {
      setChangingMode(false);
    }
  };


  if (!interview) {
    return (
      <div className="interview-preparation">
        <div className="empty-state">Select an interview to prepare</div>
      </div>
    );
  }

  return (
    <div className="interview-preparation">
      <div className="preparation-header">
        <h2>{interview.name}</h2>
        <div className="header-actions">
          <button
            className={`btn-start-interview ${isInterviewStarted ? 'btn-stop-interview' : ''}`}
            onClick={isInterviewStarted ? onStopInterview : onStartInterview}
            disabled={startingInterview}
          >
            {startingInterview ? (
              <><LoadingSpinner size="small" /> Starting...</>
            ) : isInterviewStarted ? (
              'Stop'
            ) : (
              'Start'
            )}
          </button>
          <div className="mode-toggle">
            <label>Mode:</label>
            <button
              className={mode === 'auto' ? 'active' : ''}
              onClick={() => handleModeChange('auto')}
              disabled={changingMode}
            >
              {changingMode && mode === 'auto' ? <LoadingSpinner size="small" /> : 'Auto'}
            </button>
            <button
              className={mode === 'manual' ? 'active' : ''}
              onClick={() => handleModeChange('manual')}
              disabled={changingMode}
            >
              {changingMode && mode === 'manual' ? <LoadingSpinner size="small" /> : 'Manual'}
            </button>
          </div>
        </div>
      </div>

      <div className="preparation-content">
        <div className="preparation-section">
          <h3>Files</h3>
          <FileUpload onUpload={handleFileUpload} isUploading={isUploading} />

          {loadingFiles ? (
            <div className="loading-files">
              <LoadingSpinner text="Loading files..." />
            </div>
          ) : uploadedFiles.length > 0 && (
            <div className="uploaded-files-section">
              <h4>Uploaded Files ({uploadedFiles.length})</h4>
              <div className="uploaded-files-list">
                {uploadedFiles.map((file) => (
                  <div key={file.id} className="uploaded-file-item">
                    <div className="file-info">
                      <span className="file-icon"><FaFile /></span>
                      <div className="file-details">
                        <span className="file-name">{file.filename || file.originalFilename}</span>
                        <div className="file-meta">
                          {file.size && (
                            <span className="file-size">
                              {(file.size / 1024).toFixed(2)} KB
                            </span>
                          )}
                          {file.trained === 'trained' && !file.error && (
                            <span className="trained-badge"><FaCheck /> Trained</span>
                          )}
                          {file.trained === 'training' && !file.error && (
                            <span className="training-badge"><FaSpinner className="spinning" /> Training...</span>
                          )}
                          {file.trained === 'failed' && !file.error && (
                            <span className="failed-badge"><FaExclamationTriangle /> Failed</span>
                          )}
                        </div>
                        {file.error && (
                          <span className="file-error"><FaExclamationTriangle /> {file.error}</span>
                        )}
                      </div>
                    </div>
                    <div className="file-actions">
                      {file.error && (
                        <span className="error-badge">Error</span>
                      )}
                      {(file.trained === 'failed' || file.trained === 'trained') && !file.error && (
                        <button
                          className="retrain-file-btn"
                          onClick={() => handleRetrainFile(file.id)}
                          title="Retrain file"
                          disabled={file.trained === 'training' || retrainingFileId === file.id}
                        >
                          {retrainingFileId === file.id ? (
                            <LoadingSpinner size="small" />
                          ) : (
                            <FaRedo />
                          )}
                        </button>
                      )}
                      <button
                        className="delete-file-btn"
                        onClick={() => handleDeleteFile(file.id)}
                        title="Delete file"
                        disabled={deletingFileId === file.id}
                      >
                        {deletingFileId === file.id ? (
                          <LoadingSpinner size="small" />
                        ) : (
                          <FaTrash />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="preparation-section">
          <div className="section-header-with-badge">
            <h3>Additional Context</h3>
            {interview.context && interview.context.trim() && (
              <span className={`context-status-badge ${interview.isTrained ? 'trained' : 'not-trained'}`}>
                {interview.isTrained ? (
                  <><FaCheck /> Context Trained</>
                ) : (
                  <><FaExclamationTriangle /> Context Not Trained</>
                )}
              </span>
            )}
          </div>
          <textarea
            value={context}
            onChange={(e) => handleContextInputChange(e.target.value)}
            placeholder="Enter additional context or notes for the interview..."
            rows={6}
          />
          <button
            className="btn-update-context"
            onClick={handleContextUpdate}
            disabled={updatingContext}
          >
            {updatingContext ? (
              <><LoadingSpinner size="small" /> Updating...</>
            ) : (
              'Update'
            )}
          </button>
        </div>

      </div>
    </div>
  );
}

export default InterviewPreparation;

