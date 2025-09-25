#!/usr/bin/env python3
"""
Start the FastAPI backend server
"""
import sys
import os
import uvicorn

# Add backend to Python path
sys.path.append(os.path.join(os.path.dirname(__file__), 'backend'))

def run_api_server():
    """Run the FastAPI server"""
    print("🚀 Starting Fake Camera Extension API Server")
    print("📡 Server will be available at: http://localhost:8000")
    print("📚 API documentation: http://localhost:8000/docs")
    print("🔧 Make sure DATABASE_URL environment variable is set")
    print("💳 Make sure Stripe keys are configured")
    print("=" * 60)
    
    try:
        # Import and run the FastAPI app
        from backend.main import app
        uvicorn.run(
            app,
            host="localhost",  # Backend uses localhost
            port=8000,
            reload=True,
            log_level="info"
        )
    except Exception as e:
        print(f"❌ Error starting server: {str(e)}")
        sys.exit(1)

if __name__ == "__main__":
    run_api_server()