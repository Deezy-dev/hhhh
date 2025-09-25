from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime

# User schemas
class UserBase(BaseModel):
    email: EmailStr
    username: str

class UserCreate(UserBase):
    password: str

class UserResponse(UserBase):
    id: int
    is_active: bool
    subscription_status: str
    created_at: datetime
    
    class Config:
        from_attributes = True

class UserLogin(BaseModel):
    email: EmailStr
    password: str

# Token schemas
class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    email: Optional[str] = None

# Activation Request schemas
class ActivationRequestCreate(BaseModel):
    browser_info: Optional[str] = None
    device_info: Optional[str] = None

class ActivationRequestResponse(BaseModel):
    id: int
    user_id: int
    status: str
    browser_info: Optional[str] = None
    device_info: Optional[str] = None
    created_at: datetime
    expires_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True

class ActivationRequestUpdate(BaseModel):
    status: str  # approved, rejected
    approved_by: Optional[str] = None

# Extension Installation schemas
class ExtensionInstallationCreate(BaseModel):
    browser_type: str
    browser_version: Optional[str] = None
    extension_version: str
    installation_id: str

class ExtensionInstallationResponse(BaseModel):
    id: int
    browser_type: str
    browser_version: Optional[str] = None
    extension_version: str
    last_seen: datetime
    is_active: bool
    
    class Config:
        from_attributes = True

# Subscription schemas  
class SubscriptionResponse(BaseModel):
    id: int
    stripe_subscription_id: str
    status: str
    current_period_start: Optional[datetime] = None
    current_period_end: Optional[datetime] = None
    created_at: datetime
    
    class Config:
        from_attributes = True

# Admin Dashboard schemas
class DashboardStats(BaseModel):
    total_users: int
    active_subscriptions: int
    pending_activations: int
    total_installations: int
    monthly_revenue: float

class UserStats(BaseModel):
    user: UserResponse
    subscription: Optional[SubscriptionResponse] = None
    installations: List[ExtensionInstallationResponse] = []
    recent_activations: List[ActivationRequestResponse] = []