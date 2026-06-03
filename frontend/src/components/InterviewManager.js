import React, { useState, useEffect } from 'react';
import './InterviewManager.css';
import axios from 'axios';
import { FaCheck, FaEllipsisV, FaTrash, FaRedo } from 'react-icons/fa';
import LoadingSpinner from './LoadingSpinner';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

function InterviewManager({ onSelectInterview, selectedInterviewId }) {
  const [interviews, setInterviews] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newInterview, setNewInterview] = useState({ name: '', description: '' });
  const [loading, setLoading] = useState(false);
  const [loadingInterviews, setLoadingInterviews] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [retrainingId, setRetrainingId] = useState(null);
  const [openDropdownId, setOpenDropdownId] = useState(null);

  useEffect(() => {
    loadInterviews();
  }, []);

  const loadInterviews = async () => {
    setLoadingInterviews(true);
    try {
      const response = await axios.get(`${API_BASE_URL}/interviews`);
      if (response.data.success) {
        setInterviews(response.data.interviews);
      }
    } catch (error) {
      console.error('Error loading interviews:', error);
    } finally {
      setLoadingInterviews(false);
    }
  };

  const handleCreateInterview = async () => {
    if (!newInterview.name.trim()) {
      alert('Please enter an interview name');
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(`${API_BASE_URL}/interviews`, newInterview);
      if (response.data.success) {
        setShowCreateModal(false);
        setNewInterview({ name: '', description: '' });
        loadInterviews();
        onSelectInterview(response.data.interview.id);
      }
    } catch (error) {
      console.error('Error creating interview:', error);
      alert('Error creating interview: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteInterview = async (interviewId, e) => {
    e.stopPropagation(); // Prevent selecting the interview when clicking delete
    
    if (!window.confirm('Are you sure you want to delete this interview? This action cannot be undone.')) {
      return;
    }

    setDeletingId(interviewId);
    try {
      const response = await axios.delete(`${API_BASE_URL}/interviews/${interviewId}`);
      if (response.data.success) {
        // If deleted interview was selected, clear selection
        if (selectedInterviewId === interviewId) {
          onSelectInterview(null);
        }
        loadInterviews();
      }
    } catch (error) {
      console.error('Error deleting interview:', error);
      alert('Error deleting interview: ' + error.message);
    } finally {
      setDeletingId(null);
      setOpenDropdownId(null);
    }
  };

  const handleRetrainInterview = async (interviewId, e) => {
    e.stopPropagation(); // Prevent selecting the interview when clicking retrain
    
    if (!window.confirm('Retrain untrained files for this interview?')) {
      return;
    }

    setRetrainingId(interviewId);
    try {
      const response = await axios.post(`${API_BASE_URL}/interviews/${interviewId}/train`);
      if (response.data.success) {
        const successCount = response.data.retrainedCount || 0;
        const totalCount = response.data.results?.length || 0;
        alert(`Successfully retrained ${successCount} out of ${totalCount} file(s).`);
        loadInterviews();
      }
    } catch (error) {
      console.error('Error retraining interview:', error);
      alert('Error retraining interview: ' + error.message);
    } finally {
      setRetrainingId(null);
      setOpenDropdownId(null);
    }
  };

  const toggleDropdown = (interviewId, e) => {
    e.stopPropagation(); // Prevent selecting the interview when clicking menu
    setOpenDropdownId(openDropdownId === interviewId ? null : interviewId);
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = () => {
      setOpenDropdownId(null);
    };
    
    if (openDropdownId) {
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
  }, [openDropdownId]);

  return (
    <div className="interview-manager">
      <div className="interview-manager-header">
        <h2>Interviews</h2>
        <button 
          className="btn-create"
          onClick={() => setShowCreateModal(true)}
        >
          + New Interview
        </button>
      </div>

      <div className="interview-list">
        {loadingInterviews ? (
          <div className="empty-state">
            <LoadingSpinner text="Loading interviews..." />
          </div>
        ) : interviews.length === 0 ? (
          <div className="empty-state">No interviews yet. Create one to get started.</div>
        ) : (
          interviews.map(interview => (
            <div
              key={interview.id}
              className={`interview-item ${selectedInterviewId === interview.id ? 'selected' : ''}`}
              onClick={() => onSelectInterview(interview.id)}
            >
              <div className="interview-item-header">
                <h3>{interview.name}</h3>
                <div className="header-right">
                  <div className="dropdown-container">
                    <button
                      className="menu-icon-btn"
                      onClick={(e) => toggleDropdown(interview.id, e)}
                      title="More options"
                    >
                      <FaEllipsisV />
                    </button>
                    {openDropdownId === interview.id && (
                      <div className="dropdown-menu">
                        {interview.hasUntrainedFiles && (
                          <button
                            className="dropdown-item retrain-item"
                            onClick={(e) => handleRetrainInterview(interview.id, e)}
                            disabled={retrainingId === interview.id}
                          >
                            {retrainingId === interview.id ? (
                              <><LoadingSpinner size="small" /> Retraining...</>
                            ) : (
                              <><FaRedo /> Retrain</>
                            )}
                          </button>
                        )}
                        <button
                          className="dropdown-item delete-item"
                          onClick={(e) => handleDeleteInterview(interview.id, e)}
                          disabled={deletingId === interview.id}
                        >
                          {deletingId === interview.id ? (
                            <><LoadingSpinner size="small" /> Deleting...</>
                          ) : (
                            <><FaTrash /> Delete</>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <p className="interview-description">{interview.description || 'No description'}</p>
              <div className="interview-meta">
                <span>{interview.filesCount || 0} files</span>
                <span className="mode-badge">{interview.mode || 'auto'}</span>
              </div>
            </div>
          ))
        )}
      </div>

      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Create New Interview</h3>
            <div className="form-group">
              <label>Interview Name *</label>
              <input
                type="text"
                value={newInterview.name}
                onChange={(e) => setNewInterview({ ...newInterview, name: e.target.value })}
                placeholder="e.g., Software Engineer Interview"
              />
            </div>
            <div className="form-group">
              <label>Description</label>
              <textarea
                value={newInterview.description}
                onChange={(e) => setNewInterview({ ...newInterview, description: e.target.value })}
                placeholder="Optional description..."
                rows={3}
              />
            </div>
            <div className="modal-actions">
              <button onClick={() => setShowCreateModal(false)}>Cancel</button>
              <button 
                className="btn-primary" 
                onClick={handleCreateInterview}
                disabled={loading}
              >
                {loading ? 'Creating...' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default InterviewManager;

