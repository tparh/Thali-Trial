import React from 'react';
import './Footer.css';

export const Footer = () => {
  return (
    <footer className="footer">
      <div className="container footer-container">
        <p className="footer-text">
          Production-Grade Food Delivery Platform — Engineering Learning Project
        </p>
        <div className="footer-badges">
          <span className="footer-tag">Node.js + Express</span>
          <span className="footer-tag">MongoDB</span>
          <span className="footer-tag">React + Vite</span>
        </div>
      </div>
    </footer>
  );
};
