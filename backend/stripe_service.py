import stripe
import os
from typing import Optional
from sqlalchemy.orm import Session
from .models import User, Subscription
from datetime import datetime

# Initialize Stripe
stripe.api_key = os.getenv("STRIPE_SECRET_KEY")

class StripeService:
    
    @staticmethod
    async def create_customer(user: User) -> str:
        """Create a Stripe customer"""
        try:
            customer = stripe.Customer.create(
                email=user.email,
                name=user.username,
                metadata={'user_id': str(user.id)}
            )
            return customer.id
        except stripe.error.StripeError as e:
            raise Exception(f"Failed to create Stripe customer: {str(e)}")
    
    @staticmethod 
    async def create_subscription(customer_id: str, price_id: str = None) -> dict:
        """Create a subscription for $20/month"""
        # Default price ID for $20/month - should be set in environment
        if not price_id:
            price_id = os.getenv("STRIPE_PRICE_ID", "price_1234567890")  # Replace with actual price ID
            
        try:
            subscription = stripe.Subscription.create(
                customer=customer_id,
                items=[{'price': price_id}],
                payment_behavior='default_incomplete',
                payment_settings={'save_default_payment_method': 'on_subscription'},
                expand=['latest_invoice.payment_intent'],
            )
            return subscription
        except stripe.error.StripeError as e:
            raise Exception(f"Failed to create subscription: {str(e)}")
    
    @staticmethod
    async def get_subscription(subscription_id: str) -> dict:
        """Get subscription details"""
        try:
            return stripe.Subscription.retrieve(subscription_id)
        except stripe.error.StripeError as e:
            raise Exception(f"Failed to retrieve subscription: {str(e)}")
    
    @staticmethod
    async def cancel_subscription(subscription_id: str) -> dict:
        """Cancel a subscription"""
        try:
            return stripe.Subscription.delete(subscription_id)
        except stripe.error.StripeError as e:
            raise Exception(f"Failed to cancel subscription: {str(e)}")
    
    @staticmethod
    async def handle_webhook_event(event_type: str, event_data: dict, db: Session):
        """Handle Stripe webhook events"""
        try:
            if event_type == 'checkout.session.completed':
                await StripeService._handle_checkout_completed(event_data, db)
            elif event_type == 'invoice.payment_succeeded':
                await StripeService._handle_payment_succeeded(event_data, db)
            elif event_type == 'invoice.payment_failed':
                await StripeService._handle_payment_failed(event_data, db)
            elif event_type == 'customer.subscription.updated':
                await StripeService._handle_subscription_updated(event_data, db)
            elif event_type == 'customer.subscription.deleted':
                await StripeService._handle_subscription_deleted(event_data, db)
        except Exception as e:
            print(f"Error handling webhook {event_type}: {str(e)}")
            raise
    
    @staticmethod
    async def _handle_checkout_completed(data: dict, db: Session):
        """Handle successful checkout"""
        subscription_id = data['object']['subscription']
        customer_id = data['object']['customer']
        
        # Find user by customer ID
        user = db.query(User).filter(User.stripe_customer_id == customer_id).first()
        if not user:
            return
        
        # Create subscription record
        subscription = Subscription(
            user_id=user.id,
            stripe_subscription_id=subscription_id,
            status='active'
        )
        db.add(subscription)
        
        # Update user subscription status
        user.subscription_status = 'active'
        user.stripe_subscription_id = subscription_id
        
        db.commit()
    
    @staticmethod
    async def _handle_payment_succeeded(data: dict, db: Session):
        """Handle successful payment"""
        subscription_id = data['object']['subscription']
        
        subscription = db.query(Subscription).filter(
            Subscription.stripe_subscription_id == subscription_id
        ).first()
        
        if subscription:
            subscription.status = 'active'
            subscription.user.subscription_status = 'active'
            db.commit()
    
    @staticmethod
    async def _handle_payment_failed(data: dict, db: Session):
        """Handle failed payment"""
        subscription_id = data['object']['subscription']
        
        subscription = db.query(Subscription).filter(
            Subscription.stripe_subscription_id == subscription_id
        ).first()
        
        if subscription:
            subscription.status = 'past_due'
            subscription.user.subscription_status = 'past_due'
            db.commit()
    
    @staticmethod
    async def _handle_subscription_updated(data: dict, db: Session):
        """Handle subscription updates"""
        subscription_id = data['object']['id']
        status = data['object']['status']
        
        subscription = db.query(Subscription).filter(
            Subscription.stripe_subscription_id == subscription_id
        ).first()
        
        if subscription:
            subscription.status = status
            subscription.user.subscription_status = status
            
            # Update period dates if available
            if 'current_period_start' in data['object']:
                subscription.current_period_start = datetime.fromtimestamp(
                    data['object']['current_period_start']
                )
            if 'current_period_end' in data['object']:
                subscription.current_period_end = datetime.fromtimestamp(
                    data['object']['current_period_end']
                )
            
            db.commit()
    
    @staticmethod
    async def _handle_subscription_deleted(data: dict, db: Session):
        """Handle subscription cancellation"""
        subscription_id = data['object']['id']
        
        subscription = db.query(Subscription).filter(
            Subscription.stripe_subscription_id == subscription_id
        ).first()
        
        if subscription:
            subscription.status = 'canceled'
            subscription.user.subscription_status = 'canceled'
            db.commit()