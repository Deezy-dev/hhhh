#!/usr/bin/env python3
"""
Initialize the database for Fake Camera Extension
"""
import sys
import os

# Add backend to Python path
sys.path.append(os.path.join(os.path.dirname(__file__), 'backend'))

from backend.database import engine
from backend.models import Base

def init_database():
    """Initialize the database with all tables"""
    print("🗄️  Initializing database tables...")
    
    try:
        # Create all tables
        Base.metadata.create_all(bind=engine)
        print("✅ Database tables created successfully!")
        print("📊 Tables created:")
        for table_name in Base.metadata.tables.keys():
            print(f"   - {table_name}")
            
    except Exception as e:
        print(f"❌ Error creating database: {str(e)}")
        return False
    
    return True

if __name__ == "__main__":
    print("🚀 Fake Camera Extension - Database Initialization")
    print("=" * 50)
    
    success = init_database()
    
    if success:
        print("\n✅ Database initialization completed!")
        print("🔗 You can now start the API server")
    else:
        print("\n❌ Database initialization failed!")
        sys.exit(1)