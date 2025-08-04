"""FastAPI dependencies for authentication and authorization."""

import logging
from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.auth import verify_token
from app.models import User
from app.database import get_database
from app.rate_limiter import RateLimiter
from pymongo.database import Database

logger = logging.getLogger(__name__)

# Security scheme
security = HTTPBearer()

async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Database = Depends(get_database)
) -> User:
    """
    Get the current authenticated user from JWT token.
    
    Args:
        credentials: HTTP authorization credentials containing the JWT token
        db: Database connection
        
    Returns:
        User: The authenticated user object
        
    Raises:
        HTTPException: If token is invalid or user not found
    """
    try:
        # Verify the JWT token
        payload = verify_token(credentials.credentials)
        user_id = payload.get("sub")
        
        logger.info(f"get_current_user - JWT payload: {payload}")
        logger.info(f"get_current_user - User ID from token: {user_id}")
        
        if user_id is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication token",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        # Get user from database - convert string user_id to ObjectId
        from bson import ObjectId
        try:
            user_object_id = ObjectId(user_id)
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid user ID format",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        logger.info(f"get_current_user - Querying database for ObjectId: {user_object_id}")
        user_data = await db.users.find_one({"_id": user_object_id})
        logger.info(f"get_current_user - Database result: {user_data}")
        
        if user_data is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        if not user_data.get("is_active", True):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Inactive user",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        return User(**user_data)
        
    except Exception as e:
        logger.error(f"Authentication error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )


async def get_current_admin_user(
    current_user: User = Depends(get_current_user)
) -> User:
    """
    Get the current authenticated admin user.
    
    Args:
        current_user: The current authenticated user
        
    Returns:
        User: The authenticated admin user object
        
    Raises:
        HTTPException: If user is not an admin
    """
    if not current_user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not enough permissions. Admin access required."
        )
    return current_user


async def validate_api_key(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Database = Depends(get_database)
) -> User:
    """
    Validate API key and return the associated user.
    
    Args:
        credentials: HTTP authorization credentials containing the API key
        db: Database connection
        
    Returns:
        User: The user associated with the API key
        
    Raises:
        HTTPException: If API key is invalid or user not found
    """
    try:
        from app.auth import hash_api_key
        
        # Hash the provided API key
        key_hash = hash_api_key(credentials.credentials)
        
        # Find the API key in database
        api_key_data = await db.api_keys.find_one({
            "key_hash": key_hash,
            "is_active": True
        })
        
        if api_key_data is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid API key",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        # Update last_used timestamp
        from datetime import datetime, timezone
        await db.api_keys.update_one(
            {"_id": api_key_data["_id"]},
            {"$set": {"last_used": datetime.now(timezone.utc)}}
        )
        
        # Get the user associated with this API key
        user_data = await db.users.find_one({"_id": api_key_data["user_id"]})
        if user_data is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        if not user_data.get("is_active", True):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Inactive user",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        return User(**user_data)
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"API key validation error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate API key",
            headers={"WWW-Authenticate": "Bearer"},
        )


async def check_rate_limit_dependency(
    user: User = Depends(validate_api_key)
) -> User:
    """
    Check rate limit for the user and return the user if within limits.
    
    Args:
        user: The authenticated user
        
    Returns:
        User: The user if within rate limits
        
    Raises:
        HTTPException: If rate limit exceeded
    """
    try:
        from app.main import rate_limiter
        
        # Check rate limit
        allowed = await rate_limiter.check_rate_limit(str(user.id), user.hourly_rate_limit)
        
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded. Maximum {user.hourly_rate_limit} requests per hour."
            )
        
        return user
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Rate limit check error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Rate limit check failed"
        )


async def get_optional_user(
    db: Database = Depends(get_database)
) -> Optional[User]:
    """
    Get the current authenticated user without raising an error if not authenticated.
    Used for optional authentication.
    
    Args:
        db: Database connection
        
    Returns:
        Optional[User]: The authenticated user object or None
    """
    # This dependency is for optional authentication and doesn't require credentials
    # It should be used in conjunction with request headers parsing
    return None 