import React from 'react';
import { FaSpinner } from 'react-icons/fa';
import './LoadingSpinner.css';

function LoadingSpinner({ size = 'medium', text = '' }) {
  return (
    <div className="loading-spinner-container">
      <FaSpinner className={`loading-spinner spinning ${size}`} />
      {text && <span className="loading-text">{text}</span>}
    </div>
  );
}

export default LoadingSpinner;

