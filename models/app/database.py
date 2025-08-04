"""Database connection and utilities for MongoDB."""

import logging
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from typing import Optional

from app.config import settings

logger = logging.getLogger(__name__)


class MongoDB:
    """MongoDB connection manager."""
    
    client: Optional[AsyncIOMotorClient] = None
    database: Optional[AsyncIOMotorDatabase] = None


mongodb = MongoDB()


async def connect_to_mongo():
    """Create database connection."""
    try:
        mongodb.client = AsyncIOMotorClient(settings.mongodb_url)
        mongodb.database = mongodb.client[settings.mongodb_database]
        
        # Test the connection
        await mongodb.client.admin.command('ping')
        logger.info("Successfully connected to MongoDB")
        
        # Create indexes (optional - may fail without authentication)
        await create_indexes()
        
    except Exception as e:
        logger.error(f"Failed to connect to MongoDB: {e}")
        raise


async def close_mongo_connection():
    """Close database connection."""
    if mongodb.client is not None:
        mongodb.client.close()
        logger.info("Disconnected from MongoDB")


async def create_indexes():
    """Create database indexes for optimal performance."""
    try:
        if mongodb.database is None:
            logger.warning("Database not initialized, skipping index creation")
            return
            
        # User indexes
        await mongodb.database.users.create_index("email", unique=True)
        await mongodb.database.users.create_index("is_active")
        await mongodb.database.users.create_index([("email", 1), ("is_active", 1)])
        
        # API key indexes
        await mongodb.database.api_keys.create_index("user_id")
        await mongodb.database.api_keys.create_index("key_hash", unique=True)
        await mongodb.database.api_keys.create_index("is_active")
        await mongodb.database.api_keys.create_index([("user_id", 1), ("is_active", 1)])
        
        # Usage record indexes
        await mongodb.database.usage_records.create_index("user_id")
        await mongodb.database.usage_records.create_index("timestamp")
        await mongodb.database.usage_records.create_index([("user_id", 1), ("timestamp", -1)])
        await mongodb.database.usage_records.create_index([("model_name", 1), ("timestamp", -1)])
        
        logger.info("Database indexes created successfully")
        
    except Exception as e:
        logger.warning(f"Failed to create indexes (this is normal for non-authenticated MongoDB): {e}")


def get_database() -> AsyncIOMotorDatabase:
    """Get database instance."""
    if mongodb.database is None:
        raise RuntimeError("Database not initialized")
    return mongodb.database 