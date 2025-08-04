"""Authentication and user management routes."""

import logging
from datetime import datetime, timezone, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request, Query
from fastapi.responses import RedirectResponse
from bson import ObjectId

from app.auth import create_access_token, generate_api_key
from app.azure_auth import azure_ad_service
from app.database import get_database
from app.dependencies import get_current_user, get_current_admin_user
from app.models import (
    User, 
    TokenResponse, 
    ApiKeyCreate, 
    ApiKeyResponse,
    ApiKey
)
from app.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.get("/azure/login")
async def azure_login(request: Request):
    """Initiate Azure AD login flow."""
    # Build redirect URI - use frontend port 8000 for Azure AD callback
    redirect_uri = f"{request.url.scheme}://{request.url.hostname}:8000/auth/callback"
    
    # Get authorization URL
    auth_url = azure_ad_service.get_authorization_url(redirect_uri)
    
    return {"auth_url": auth_url}


@router.get("/azure/callback")
async def azure_callback(code: str = Query(...), state: Optional[str] = Query(None)):
    """Handle Azure AD callback and create/login user."""
    db = get_database()
    
    # Build redirect URI (should match the one used in login) - use frontend port 8000
    redirect_uri = "http://localhost:8000/auth/callback"
    
    # Exchange code for token
    token_result = await azure_ad_service.get_token_from_code(code, redirect_uri)
    if not token_result:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to exchange code for token"
        )
    
    # Get user info from Microsoft Graph
    user_info = await azure_ad_service.get_user_info(token_result["access_token"])
    if not user_info:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to get user information from Azure AD"
        )
    
    # Check if user exists
    existing_user = await db.users.find_one({
        "$or": [
            {"email": user_info["email"]},
            {"azure_id": user_info["id"]}
        ]
    })
    
    logger.info(f"Azure callback - User info: {user_info['email']}, Azure ID: {user_info['id']}")
    logger.info(f"Azure callback - Existing user found: {existing_user is not None}")
    
    if existing_user:
        # Update existing user with Azure AD info
        user = User(**existing_user)
        logger.info(f"Azure callback - Using existing user: {user.id}")
        await db.users.update_one(
            {"_id": user.id},
            {"$set": {
                "azure_id": user_info["id"],
                "name": user_info.get("name"),
                "given_name": user_info.get("given_name"),
                "family_name": user_info.get("family_name")
            }}
        )
    else:
        # Create new user
        user_dict = {
            "email": user_info["email"],
            "azure_id": user_info["id"],
            "name": user_info.get("name"),
            "given_name": user_info.get("given_name"),
            "family_name": user_info.get("family_name"),
            "is_active": True,
            "is_admin": False,
            "hourly_rate_limit": settings.default_hourly_rate_limit,
            "created_at": datetime.now(timezone.utc)
        }
        
        result = await db.users.insert_one(user_dict)
        user_dict["_id"] = result.inserted_id
        user = User(**user_dict)
        logger.info(f"Azure callback - Created new user: {user.id}")
    
    # Create access token
    access_token_expires = timedelta(hours=settings.access_token_expire_hours)
    token_data = {"sub": str(user.id)}
    logger.info(f"Azure callback - Creating token with user ID: {user.id}")
    access_token = create_access_token(
        data=token_data, 
        expires_delta=access_token_expires
    )
    
    return TokenResponse(
        access_token=access_token,
        expires_in=settings.access_token_expire_hours * 3600
    )


@router.get("/me", response_model=User)
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    """Get current user information."""
    return current_user


@router.post("/api-keys", response_model=ApiKeyResponse, status_code=status.HTTP_201_CREATED)
async def create_api_key(
    key_data: ApiKeyCreate,
    current_user: User = Depends(get_current_user)
):
    """Create a new API key for the current user."""
    db = get_database()
    
    # Generate API key
    api_key, key_hash, prefix = generate_api_key()
    
    # Create API key record
    api_key_dict = key_data.dict()
    api_key_dict.update({
        "user_id": current_user.id,
        "key_hash": key_hash,
        "prefix": prefix
    })
    
    result = await db.api_keys.insert_one(api_key_dict)
    
    # Return the key (only time it's shown in plain text)
    return ApiKeyResponse(
        id=str(result.inserted_id),
        name=key_data.name,
        key=api_key,
        prefix=prefix,
        is_active=True,
        created_at=key_data.created_at,
        last_used=None
    )


@router.get("/api-keys", response_model=List[dict])
async def list_api_keys(current_user: User = Depends(get_current_user)):
    """List all API keys for the current user."""
    db = get_database()
    
    cursor = db.api_keys.find({"user_id": current_user.id})
    api_keys = []
    
    async for key_data in cursor:
        api_key = ApiKey(**key_data)
        api_keys.append({
            "id": str(api_key.id),
            "name": api_key.name,
            "prefix": api_key.prefix,
            "is_active": api_key.is_active,
            "created_at": api_key.created_at,
            "last_used": api_key.last_used
        })
    
    return api_keys


@router.delete("/api-keys/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_api_key(
    key_id: str,
    current_user: User = Depends(get_current_user)
):
    """Delete an API key."""
    db = get_database()
    
    try:
        key_object_id = ObjectId(key_id)
    except:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid key ID"
        )
    
    # Check if key belongs to current user
    api_key_data = await db.api_keys.find_one({
        "_id": key_object_id,
        "user_id": current_user.id
    })
    
    if not api_key_data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="API key not found"
        )
    
    # Delete the key
    await db.api_keys.delete_one({"_id": key_object_id})


@router.patch("/api-keys/{key_id}/toggle", response_model=dict)
async def toggle_api_key(
    key_id: str,
    current_user: User = Depends(get_current_user)
):
    """Toggle API key active status."""
    db = get_database()
    
    try:
        key_object_id = ObjectId(key_id)
    except:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid key ID"
        )
    
    # Check if key belongs to current user
    api_key_data = await db.api_keys.find_one({
        "_id": key_object_id,
        "user_id": current_user.id
    })
    
    if not api_key_data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="API key not found"
        )
    
    # Toggle status
    new_status = not api_key_data["is_active"]
    await db.api_keys.update_one(
        {"_id": key_object_id},
        {"$set": {"is_active": new_status}}
    )
    
    return {
        "message": f"API key {'activated' if new_status else 'deactivated'}",
        "is_active": new_status
    } 