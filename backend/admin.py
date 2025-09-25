from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from sqlalchemy import func, and_, or_
from datetime import datetime, timedelta
from typing import Dict, List, Any, Optional
import os

from .database import get_db
from .models import User, ActivationRequest, ActivationToken
from . import schemas

# Admin routes
admin_router = APIRouter(prefix="/admin", tags=["admin"])
security = HTTPBearer()

# Simple admin authentication - In production, use proper admin role system
ADMIN_SECRET = os.getenv("ADMIN_SECRET", "admin_secret_key_123")

def verify_admin_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Verify admin access token"""
    if credentials.credentials != ADMIN_SECRET:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid admin credentials"
        )
    return credentials

@admin_router.get("/dashboard", response_model=Dict[str, Any])
async def get_dashboard_stats(
    db: Session = Depends(get_db),
    admin: HTTPAuthorizationCredentials = Depends(verify_admin_token)
):
    """Get dashboard statistics for admin"""
    
    # Total users count
    total_users = db.query(User).count()
    
    # Active subscribers count
    active_subscribers = db.query(User).filter(
        User.subscription_status == "active"
    ).count()
    
    # Pending activation requests count
    pending_requests = db.query(ActivationRequest).filter(
        ActivationRequest.status == "pending"
    ).count()
    
    # Active tokens count
    now = datetime.utcnow()
    active_tokens = db.query(ActivationToken).filter(
        and_(
            ActivationToken.is_active == True,
            ActivationToken.expires_at > now
        )
    ).count()
    
    # Revenue calculation (assuming $20 per active subscriber)
    monthly_revenue = active_subscribers * 20
    
    # Recent registrations (last 7 days)
    week_ago = datetime.utcnow() - timedelta(days=7)
    recent_registrations = db.query(User).filter(
        User.created_at >= week_ago
    ).count()
    
    # Recent activation requests (last 7 days)
    recent_requests = db.query(ActivationRequest).filter(
        ActivationRequest.created_at >= week_ago
    ).count()
    
    # Monthly stats for chart (last 6 months)
    monthly_stats = []
    for i in range(6):
        start_date = datetime.utcnow().replace(day=1) - timedelta(days=30*i)
        end_date = start_date + timedelta(days=32)
        end_date = end_date.replace(day=1)
        
        month_users = db.query(User).filter(
            and_(User.created_at >= start_date, User.created_at < end_date)
        ).count()
        
        month_requests = db.query(ActivationRequest).filter(
            and_(ActivationRequest.created_at >= start_date, ActivationRequest.created_at < end_date)
        ).count()
        
        monthly_stats.append({
            "month": start_date.strftime("%Y-%m"),
            "users": month_users,
            "requests": month_requests
        })
    
    monthly_stats.reverse()  # Oldest first
    
    return {
        "total_users": total_users,
        "active_subscribers": active_subscribers,
        "pending_requests": pending_requests,
        "active_tokens": active_tokens,
        "monthly_revenue": monthly_revenue,
        "recent_registrations": recent_registrations,
        "recent_requests": recent_requests,
        "monthly_stats": monthly_stats,
        "conversion_rate": round((active_subscribers / max(total_users, 1)) * 100, 2)
    }

@admin_router.get("/users", response_model=List[Dict[str, Any]])
async def get_all_users(
    skip: int = 0,
    limit: int = 100,
    search: Optional[str] = None,
    status_filter: Optional[str] = None,
    db: Session = Depends(get_db),
    admin: HTTPAuthorizationCredentials = Depends(verify_admin_token)
):
    """Get all users with pagination and filtering"""
    
    query = db.query(User)
    
    # Apply search filter
    if search:
        query = query.filter(
            or_(
                User.email.ilike(f"%{search}%"),
                User.username.ilike(f"%{search}%")
            )
        )
    
    # Apply status filter
    if status_filter:
        query = query.filter(User.subscription_status == status_filter)
    
    # Get users with pagination
    users = query.order_by(User.created_at.desc()).offset(skip).limit(limit).all()
    
    # Format user data with additional info
    user_data = []
    for user in users:
        # Get latest activation request
        latest_request = db.query(ActivationRequest).filter(
            ActivationRequest.user_id == user.id
        ).order_by(ActivationRequest.created_at.desc()).first()
        
        # Get active token count
        active_token_count = db.query(ActivationToken).filter(
            and_(
                ActivationToken.user_id == user.id,
                ActivationToken.is_active == True,
                ActivationToken.expires_at > datetime.utcnow()
            )
        ).count()
        
        user_data.append({
            "id": user.id,
            "email": user.email,
            "username": user.username,
            "subscription_status": user.subscription_status,
            "stripe_customer_id": user.stripe_customer_id,
            "created_at": user.created_at.isoformat(),
            "last_login": user.last_login.isoformat() if user.last_login else None,
            "latest_request": {
                "id": latest_request.id,
                "status": latest_request.status,
                "created_at": latest_request.created_at.isoformat(),
                "browser_info": latest_request.browser_info,
                "device_info": latest_request.device_info
            } if latest_request else None,
            "active_tokens": active_token_count
        })
    
    return user_data

@admin_router.get("/activation-requests", response_model=List[Dict[str, Any]])
async def get_activation_requests(
    status_filter: Optional[str] = None,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    admin: HTTPAuthorizationCredentials = Depends(verify_admin_token)
):
    """Get activation requests with filtering"""
    
    query = db.query(ActivationRequest)
    
    # Apply status filter
    if status_filter:
        query = query.filter(ActivationRequest.status == status_filter)
    
    requests = query.order_by(ActivationRequest.created_at.desc()).offset(skip).limit(limit).all()
    
    # Format request data with user info
    request_data = []
    for req in requests:
        user = db.query(User).filter(User.id == req.user_id).first()
        
        request_data.append({
            "id": req.id,
            "user_id": req.user_id,
            "user_email": user.email if user else None,
            "user_username": user.username if user else None,
            "user_subscription_status": user.subscription_status if user else None,
            "status": req.status,
            "browser_info": req.browser_info,
            "device_info": req.device_info,
            "created_at": req.created_at.isoformat(),
            "processed_at": req.processed_at.isoformat() if req.processed_at else None,
            "admin_notes": req.admin_notes
        })
    
    return request_data

@admin_router.post("/activation-requests/{request_id}/approve")
async def approve_activation_request(
    request_id: int,
    notes: Optional[str] = None,
    db: Session = Depends(get_db),
    admin: HTTPAuthorizationCredentials = Depends(verify_admin_token)
):
    """Approve an activation request and create token"""
    
    # Get the request
    activation_request = db.query(ActivationRequest).filter(
        ActivationRequest.id == request_id
    ).first()
    
    if not activation_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Activation request not found"
        )
    
    if activation_request.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Request is not pending"
        )
    
    # Get the user
    user = db.query(User).filter(User.id == activation_request.user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Check if user has active subscription
    if user.subscription_status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User does not have active subscription"
        )
    
    try:
        # Update request status
        activation_request.status = "approved"
        activation_request.processed_at = datetime.utcnow()
        activation_request.admin_notes = notes
        
        # Create activation token (valid for 30 days)
        expires_at = datetime.utcnow() + timedelta(days=30)
        
        activation_token = ActivationToken(
            user_id=user.id,
            request_id=activation_request.id,
            expires_at=expires_at,
            is_active=True,
            browser_info=activation_request.browser_info,
            device_info=activation_request.device_info
        )
        
        db.add(activation_token)
        db.commit()
        
        return {
            "success": True,
            "message": "Activation request approved successfully",
            "token_expires_at": expires_at.isoformat()
        }
        
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error approving request: {str(e)}"
        )

@admin_router.post("/activation-requests/{request_id}/reject")
async def reject_activation_request(
    request_id: int,
    notes: Optional[str] = None,
    db: Session = Depends(get_db),
    admin: HTTPAuthorizationCredentials = Depends(verify_admin_token)
):
    """Reject an activation request"""
    
    # Get the request
    activation_request = db.query(ActivationRequest).filter(
        ActivationRequest.id == request_id
    ).first()
    
    if not activation_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Activation request not found"
        )
    
    if activation_request.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Request is not pending"
        )
    
    try:
        # Update request status
        activation_request.status = "rejected"
        activation_request.processed_at = datetime.utcnow()
        activation_request.admin_notes = notes
        
        db.commit()
        
        return {
            "success": True,
            "message": "Activation request rejected successfully"
        }
        
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error rejecting request: {str(e)}"
        )

@admin_router.delete("/users/{user_id}/tokens")
async def revoke_user_tokens(
    user_id: int,
    reason: Optional[str] = None,
    db: Session = Depends(get_db),
    admin: HTTPAuthorizationCredentials = Depends(verify_admin_token)
):
    """Revoke all active tokens for a user"""
    
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    try:
        # Deactivate all active tokens for this user
        active_tokens = db.query(ActivationToken).filter(
            and_(
                ActivationToken.user_id == user_id,
                ActivationToken.is_active == True
            )
        ).all()
        
        for token in active_tokens:
            token.is_active = False
            token.revoked_at = datetime.utcnow()
            if reason:
                token.revoke_reason = reason
        
        db.commit()
        
        return {
            "success": True,
            "message": f"Revoked {len(active_tokens)} active tokens for user {user.email}",
            "revoked_count": len(active_tokens)
        }
        
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error revoking tokens: {str(e)}"
        )

@admin_router.get("/stats/revenue")
async def get_revenue_stats(
    db: Session = Depends(get_db),
    admin: HTTPAuthorizationCredentials = Depends(verify_admin_token)
):
    """Get detailed revenue statistics"""
    
    # Current active subscribers
    active_subs = db.query(User).filter(User.subscription_status == "active").count()
    
    # Monthly recurring revenue
    mrr = active_subs * 20
    
    # Annual recurring revenue
    arr = mrr * 12
    
    # Revenue by month (last 12 months)
    monthly_revenue = []
    for i in range(12):
        start_date = datetime.utcnow().replace(day=1) - timedelta(days=30*i)
        end_date = start_date + timedelta(days=32)
        end_date = end_date.replace(day=1)
        
        month_active = db.query(User).filter(
            and_(
                User.subscription_status == "active",
                User.created_at < end_date
            )
        ).count()
        
        monthly_revenue.append({
            "month": start_date.strftime("%Y-%m"),
            "revenue": month_active * 20,
            "subscribers": month_active
        })
    
    monthly_revenue.reverse()  # Oldest first
    
    return {
        "current_mrr": mrr,
        "projected_arr": arr,
        "active_subscribers": active_subs,
        "monthly_breakdown": monthly_revenue,
        "average_revenue_per_user": 20
    }