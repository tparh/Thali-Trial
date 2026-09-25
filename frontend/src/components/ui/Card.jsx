import React from 'react';
import './Card.css';

export const Card = ({ children, title, subtitle, icon: Icon, className = '' }) => {
  return (
    <div className={`card ${className}`}>
      {(title || Icon) && (
        <div className="card-header">
          {Icon && <div className="card-icon-wrapper"><Icon size={20} /></div>}
          <div>
            {title && <h3 className="card-title">{title}</h3>}
            {subtitle && <p className="card-subtitle">{subtitle}</p>}
          </div>
        </div>
      )}
      <div className="card-body">{children}</div>
    </div>
  );
};
