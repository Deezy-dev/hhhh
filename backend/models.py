from sqlalchemy import Column, Integer, String, Boolean, DateTime, Text, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from .database import Base

class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    username = Column(String, unique=True, index=True, nullable=False) 
    hashed_password = Column(String, nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Stripe fields
    stripe_customer_id = Column(String, unique=True, nullable=True)
    stripe_subscription_id = Column(String, unique=True, nullable=True)
    subscription_status = Column(String, default="inactive")  # active, inactive, canceled, past_due
    
    # Relationships
    subscriptions = relationship("Subscription", back_populates="user")
    activation_requests = relationship("ActivationRequest", back_populates="user")
    extension_installations = relationship("ExtensionInstallation", back_populates="user")
    audit_logs = relationship("AuditLog", back_populates="user")
    last_login = Column(DateTime, nullable=True)

class Subscription(Base):
    __tablename__ = "subscriptions"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    stripe_subscription_id = Column(String, unique=True, nullable=False)
    status = Column(String, nullable=False)  # active, canceled, past_due, unpaid
    current_period_start = Column(DateTime, nullable=True)
    current_period_end = Column(DateTime, nullable=True) 
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationship
    user = relationship("User", back_populates="subscriptions")

class ActivationRequest(Base):
    __tablename__ = "activation_requests"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    status = Column(String, default="pending")  # pending, approved, rejected, expired
    browser_info = Column(Text, nullable=True)  # JSON string with browser details
    device_info = Column(Text, nullable=True)   # JSON string with device details
    expires_at = Column(DateTime, nullable=True)
    approved_at = Column(DateTime, nullable=True)
    approved_by = Column(String, nullable=True)  # Admin who approved
    processed_at = Column(DateTime, nullable=True)  # When request was processed
    admin_notes = Column(Text, nullable=True)  # Admin notes about the decision
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationship
    user = relationship("User", back_populates="activation_requests")

class ActivationToken(Base):
    __tablename__ = "activation_tokens"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    request_id = Column(Integer, ForeignKey("activation_requests.id"), nullable=True)
    token_hash = Column(String, nullable=True, unique=True)  # Optional for some workflows
    expires_at = Column(DateTime, nullable=False)
    is_active = Column(Boolean, default=True)
    revoked_at = Column(DateTime, nullable=True)  # When token was revoked
    revoke_reason = Column(String, nullable=True)  # Reason for revocation
    browser_info = Column(Text, nullable=True)  # Browser info for this token
    device_info = Column(Text, nullable=True)   # Device info for this token
    created_at = Column(DateTime(timezone=True), server_default=func.now())

class ExtensionInstallation(Base):
    __tablename__ = "extension_installations"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    browser_type = Column(String, nullable=False)  # chrome, firefox, edge
    browser_version = Column(String, nullable=True)
    extension_version = Column(String, nullable=False)
    installation_id = Column(String, nullable=False)  # Unique ID from extension
    last_seen = Column(DateTime(timezone=True), server_default=func.now())
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationship
    user = relationship("User", back_populates="extension_installations")

class AuditLog(Base):
    __tablename__ = "audit_logs"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    action = Column(String, nullable=False)  # login, register, activation_request, etc.
    details = Column(Text, nullable=True)  # JSON string with additional details
    ip_address = Column(String, nullable=True)
    user_agent = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationship
    user = relationship("User", back_populates="audit_logs")