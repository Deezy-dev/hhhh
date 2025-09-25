from fastapi import FastAPI, Depends, HTTPException, status, Request
from fastapi.security import HTTPBearer
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from typing import List, Optional
import stripe
import os
from datetime import datetime, timedelta
import secrets

from .database import get_db, engine
from .models import User, ActivationRequest, ExtensionInstallation, AuditLog, ActivationToken, Base
from .schemas import (
    UserCreate, UserResponse, UserLogin, Token, 
    ActivationRequestCreate, ActivationRequestResponse, ActivationRequestUpdate,
    ExtensionInstallationCreate, ExtensionInstallationResponse,
    DashboardStats, UserStats
)
from .auth import (
    authenticate_user, get_current_user, get_current_active_user,
    create_access_token, get_password_hash, create_activation_token, 
    hash_activation_token, check_activation_token
)
from .stripe_service import StripeService
from .admin import admin_router

# Create tables
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Fake Camera Extension API",
    description="API for managing subscriptions and activations",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify actual origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Security
security = HTTPBearer()

# Stripe webhook endpoint secret
WEBHOOK_SECRET = os.getenv("STRIPE_WEBHOOK_SECRET", "")

@app.get("/")
async def root():
    return {"message": "Fake Camera Extension API", "version": "1.0.0"}

# Authentication Routes
@app.post("/auth/register", response_model=UserResponse)
async def register(user: UserCreate, db: Session = Depends(get_db)):
    """Register a new user"""
    # Check if user already exists
    if db.query(User).filter(User.email == user.email).first():
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )
    if db.query(User).filter(User.username == user.username).first():
        raise HTTPException(
            status_code=400,
            detail="Username already taken"
        )
    
    # Create new user
    hashed_password = get_password_hash(user.password)
    db_user = User(
        email=user.email,
        username=user.username,
        hashed_password=hashed_password
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    
    # Log registration
    audit_log = AuditLog(
        user_id=db_user.id,
        action="register",
        details=f"User registered: {user.email}"
    )
    db.add(audit_log)
    db.commit()
    
    return db_user

@app.post("/auth/login", response_model=Token)
async def login(user_credentials: UserLogin, db: Session = Depends(get_db)):
    """Login user and return access token"""
    user = authenticate_user(db, user_credentials.email, user_credentials.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token_expires = timedelta(minutes=30)
    access_token = create_access_token(
        data={"sub": user.email}, expires_delta=access_token_expires
    )
    
    # Log login
    audit_log = AuditLog(
        user_id=user.id,
        action="login",
        details="User logged in"
    )
    db.add(audit_log)
    db.commit()
    
    return {"access_token": access_token, "token_type": "bearer"}

@app.get("/auth/me", response_model=UserResponse)
async def get_current_user_info(current_user: User = Depends(get_current_active_user)):
    """Get current user information"""
    return current_user

# Subscription Routes
@app.post("/subscription/create")
async def create_subscription(current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    """Create a Stripe subscription for the user"""
    try:
        # Create Stripe customer if not exists
        if not current_user.stripe_customer_id:
            customer_id = await StripeService.create_customer(current_user)
            current_user.stripe_customer_id = customer_id
            db.commit()
        
        # Create subscription
        subscription = await StripeService.create_subscription(current_user.stripe_customer_id)
        
        return {
            "subscription_id": subscription.id,
            "client_secret": subscription.latest_invoice.payment_intent.client_secret,
            "status": subscription.status
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

# Activation Routes
@app.post("/activation/request", response_model=ActivationRequestResponse)
async def request_activation(
    request_data: ActivationRequestCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Request monthly activation"""
    # Check if user has active subscription
    if current_user.subscription_status != "active":
        raise HTTPException(
            status_code=403,
            detail="Active subscription required"
        )
    
    # Check for existing pending request
    existing_request = db.query(ActivationRequest).filter(
        ActivationRequest.user_id == current_user.id,
        ActivationRequest.status == "pending"
    ).first()
    
    if existing_request:
        raise HTTPException(
            status_code=400,
            detail="You already have a pending activation request"
        )
    
    # Create new activation request
    activation_request = ActivationRequest(
        user_id=current_user.id,
        browser_info=request_data.browser_info,
        device_info=request_data.device_info,
        expires_at=datetime.utcnow() + timedelta(days=30)
    )
    db.add(activation_request)
    db.commit()
    db.refresh(activation_request)
    
    # Log request
    audit_log = AuditLog(
        user_id=current_user.id,
        action="activation_request",
        details="Monthly activation requested"
    )
    db.add(audit_log)
    db.commit()
    
    return activation_request

@app.get("/activation/status")
async def get_activation_status(current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    """Get user's activation status"""
    # Check for active token
    active_token = db.query(ActivationToken).filter(
        ActivationToken.user_id == current_user.id,
        ActivationToken.is_active == True,
        ActivationToken.expires_at > datetime.utcnow()
    ).first()
    
    # Get latest activation request
    latest_request = db.query(ActivationRequest).filter(
        ActivationRequest.user_id == current_user.id
    ).order_by(ActivationRequest.created_at.desc()).first()
    
    return {
        "has_active_token": active_token is not None,
        "token_expires_at": active_token.expires_at if active_token else None,
        "latest_request": latest_request,
        "subscription_status": current_user.subscription_status
    }

# Extension Routes
@app.post("/extension/register", response_model=ExtensionInstallationResponse)
async def register_extension(
    installation: ExtensionInstallationCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Register extension installation"""
    # Check for existing installation
    existing = db.query(ExtensionInstallation).filter(
        ExtensionInstallation.user_id == current_user.id,
        ExtensionInstallation.installation_id == installation.installation_id
    ).first()
    
    if existing:
        # Update existing installation
        existing.last_seen = datetime.utcnow()
        existing.is_active = True
        existing.browser_version = installation.browser_version
        existing.extension_version = installation.extension_version
        db.commit()
        return existing
    else:
        # Create new installation record
        db_installation = ExtensionInstallation(
            user_id=current_user.id,
            **installation.dict()
        )
        db.add(db_installation)
        db.commit()
        db.refresh(db_installation)
        return db_installation

@app.get("/extension/token")
async def get_extension_token(current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    """Get activation token for extension"""
    # Check if user has active subscription and approved activation
    if current_user.subscription_status != "active":
        raise HTTPException(status_code=403, detail="Active subscription required")
    
    # Check for approved activation request
    approved_request = db.query(ActivationRequest).filter(
        ActivationRequest.user_id == current_user.id,
        ActivationRequest.status == "approved",
        ActivationRequest.expires_at > datetime.utcnow()
    ).first()
    
    if not approved_request:
        raise HTTPException(status_code=403, detail="No approved activation request found")
    
    # Check for existing active token
    active_token = db.query(ActivationToken).filter(
        ActivationToken.user_id == current_user.id,
        ActivationToken.is_active == True,
        ActivationToken.expires_at > datetime.utcnow()
    ).first()
    
    if active_token:
        # Return existing token info (without the actual token)
        return {
            "has_token": True,
            "expires_at": active_token.expires_at,
            "message": "Active token already exists"
        }
    
    # Create new activation token
    token = create_activation_token(current_user.id)
    token_hash = hash_activation_token(token)
    
    db_token = ActivationToken(
        user_id=current_user.id,
        token_hash=token_hash,
        expires_at=datetime.utcnow() + timedelta(days=30)
    )
    db.add(db_token)
    db.commit()
    
    return {
        "token": token,
        "expires_at": db_token.expires_at,
        "message": "New activation token created"
    }

# Admin authorization
def verify_admin_user(current_user: User = Depends(get_current_active_user)):
    """Verify user has admin privileges"""
    admin_emails = os.getenv("ADMIN_EMAILS", "").split(",")
    if current_user.email not in admin_emails:
        raise HTTPException(
            status_code=403, 
            detail="Admin privileges required"
        )
    return current_user

# Admin Routes
@app.get("/admin/dashboard", response_model=DashboardStats)
async def get_dashboard_stats(
    current_user: User = Depends(verify_admin_user), 
    db: Session = Depends(get_db)
):
    """Get admin dashboard statistics"""
    try:
        total_users = db.query(User).count()
        active_subscriptions = db.query(User).filter(User.subscription_status == "active").count()
        pending_activations = db.query(ActivationRequest).filter(ActivationRequest.status == "pending").count()
        total_installations = db.query(ExtensionInstallation).filter(ExtensionInstallation.is_active == True).count()
        
        stats = DashboardStats(
            total_users=total_users,
            active_subscriptions=active_subscriptions,
            pending_activations=pending_activations,
            total_installations=total_installations,
            monthly_revenue=float(active_subscriptions * 20.0)  # $20 per subscription
        )
        
        return stats
        
    except Exception as e:
        print(f"Error getting dashboard stats: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to get dashboard statistics")

@app.get("/admin/activation-requests", response_model=List[ActivationRequestResponse])
async def get_activation_requests(
    status: Optional[str] = None,
    current_user: User = Depends(verify_admin_user),
    db: Session = Depends(get_db)
):
    """Get activation requests for admin review"""
    
    query = db.query(ActivationRequest)
    if status:
        query = query.filter(ActivationRequest.status == status)
    
    requests = query.order_by(ActivationRequest.created_at.desc()).all()
    return requests

@app.put("/admin/activation-requests/{request_id}")
async def update_activation_request(
    request_id: int,
    update_data: ActivationRequestUpdate,
    current_user: User = Depends(verify_admin_user),
    db: Session = Depends(get_db)
):
    """Approve or reject activation request"""
    
    request = db.query(ActivationRequest).filter(ActivationRequest.id == request_id).first()
    if not request:
        raise HTTPException(status_code=404, detail="Activation request not found")
    
    request.status = update_data.status
    request.approved_by = update_data.approved_by or current_user.username
    request.approved_at = datetime.utcnow()
    
    db.commit()
    
    # Log admin action
    audit_log = AuditLog(
        user_id=current_user.id,
        action="activation_approval",
        details=f"Activation request {request_id} {update_data.status} by {current_user.username}"
    )
    db.add(audit_log)
    db.commit()
    
    return {"message": f"Activation request {update_data.status}"}

# Stripe Webhooks
@app.post("/webhooks/stripe")
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    """Handle Stripe webhook events with proper signature verification"""
    payload = await request.body()
    sig_header = request.headers.get('stripe-signature')
    
    if not WEBHOOK_SECRET:
        raise HTTPException(status_code=500, detail="Webhook secret not configured")
    
    try:
        # This properly validates the webhook signature
        event = stripe.Webhook.construct_event(
            payload, sig_header, WEBHOOK_SECRET
        )
    except ValueError as e:
        print(f"Invalid payload: {str(e)}")
        raise HTTPException(status_code=400, detail="Invalid payload")
    except stripe.error.SignatureVerificationError as e:
        print(f"Invalid signature: {str(e)}")
        raise HTTPException(status_code=400, detail="Invalid signature")
    
    # Handle the event with proper error logging
    try:
        await StripeService.handle_webhook_event(
            event['type'], 
            event['data'], 
            db
        )
        print(f"Successfully processed webhook: {event['type']}")
    except Exception as e:
        print(f"Error handling webhook {event['type']}: {str(e)}")
        # Log audit trail for webhook failures
        audit_log = AuditLog(
            action="webhook_error",
            details=f"Webhook {event['type']} failed: {str(e)}"
        )
        db.add(audit_log)
        db.commit()
        raise HTTPException(status_code=500, detail="Webhook processing failed")
    
    return {"status": "success"}

# Include admin router
app.include_router(admin_router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)