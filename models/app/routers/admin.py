"""Admin routes for user management and usage monitoring."""

from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status, Query
from bson import ObjectId

from app.database import get_database
from app.dependencies import get_current_admin_user
from app.models import User, UserUpdate, UsageStats
from app.rate_limiter import rate_limiter

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/users", response_model=List[dict])
async def list_users(
    admin_user: User = Depends(get_current_admin_user),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000)
):
    """List all users with pagination."""
    db = get_database()
    
    cursor = db.users.find().skip(skip).limit(limit)
    users = []
    
    async for user_data in cursor:
        user = User(**user_data)
        users.append({
            "id": str(user.id),
            "email": user.email,
            "is_active": user.is_active,
            "is_admin": user.is_admin,
            "hourly_rate_limit": user.hourly_rate_limit,
            "created_at": user.created_at
        })
    
    return users


@router.get("/users/{user_id}", response_model=dict)
async def get_user_details(
    user_id: str,
    admin_user: User = Depends(get_current_admin_user)
):
    """Get detailed information about a specific user."""
    db = get_database()
    
    try:
        user_object_id = ObjectId(user_id)
    except:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid user ID"
        )
    
    # Get user data
    user_data = await db.users.find_one({"_id": user_object_id})
    if not user_data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    user = User(**user_data)
    
    # Get API keys count
    api_keys_count = await db.api_keys.count_documents({"user_id": user_object_id})
    
    # Get usage statistics
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=7)
    
    # Total requests
    total_requests = await db.usage_records.count_documents({"user_id": user_object_id})
    
    # Today's requests
    today_requests = await db.usage_records.count_documents({
        "user_id": user_object_id,
        "timestamp": {"$gte": today_start}
    })
    
    # This week's requests
    week_requests = await db.usage_records.count_documents({
        "user_id": user_object_id,
        "timestamp": {"$gte": week_start}
    })
    
    # Most used models
    pipeline = [
        {"$match": {"user_id": user_object_id}},
        {"$group": {
            "_id": "$model_name",
            "count": {"$sum": 1},
            "provider": {"$first": "$model_provider"}
        }},
        {"$sort": {"count": -1}},
        {"$limit": 5}
    ]
    
    popular_models = []
    async for model_data in db.usage_records.aggregate(pipeline):
        popular_models.append({
            "model": model_data["_id"],
            "provider": model_data["provider"],
            "count": model_data["count"]
        })
    
    # Get rate limit stats
    rate_limit_stats = await rate_limiter.get_usage_stats(user_id)
    
    return {
        "user": {
            "id": str(user.id),
            "email": user.email,
            "is_active": user.is_active,
            "is_admin": user.is_admin,
            "hourly_rate_limit": user.hourly_rate_limit,
            "created_at": user.created_at
        },
        "statistics": {
            "api_keys_count": api_keys_count,
            "total_requests": total_requests,
            "today_requests": today_requests,
            "week_requests": week_requests,
            "popular_models": popular_models,
            "rate_limit": rate_limit_stats
        }
    }


@router.patch("/users/{user_id}", response_model=dict)
async def update_user(
    user_id: str,
    user_update: UserUpdate,
    admin_user: User = Depends(get_current_admin_user)
):
    """Update user settings."""
    db = get_database()
    
    try:
        user_object_id = ObjectId(user_id)
    except:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid user ID"
        )
    
    # Check if user exists
    user_data = await db.users.find_one({"_id": user_object_id})
    if not user_data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Prepare update data
    update_data = {}
    if user_update.email is not None:
        # Check if email is already taken
        existing_user = await db.users.find_one({
            "email": user_update.email,
            "_id": {"$ne": user_object_id}
        })
        if existing_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already in use"
            )
        update_data["email"] = user_update.email
    
    if user_update.is_active is not None:
        update_data["is_active"] = user_update.is_active
    
    if user_update.hourly_rate_limit is not None:
        update_data["hourly_rate_limit"] = user_update.hourly_rate_limit
    
    # Update user
    await db.users.update_one(
        {"_id": user_object_id},
        {"$set": update_data}
    )
    
    return {"message": "User updated successfully"}


@router.post("/users/{user_id}/reset-rate-limit", response_model=dict)
async def reset_user_rate_limit(
    user_id: str,
    admin_user: User = Depends(get_current_admin_user)
):
    """Reset rate limit for a specific user."""
    db = get_database()
    
    try:
        user_object_id = ObjectId(user_id)
    except:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid user ID"
        )
    
    # Check if user exists
    user_data = await db.users.find_one({"_id": user_object_id})
    if not user_data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Reset rate limit
    await rate_limiter.reset_user_limit(user_id)
    
    return {"message": "Rate limit reset successfully"}


@router.get("/usage-statistics", response_model=dict)
async def get_global_usage_statistics(
    admin_user: User = Depends(get_current_admin_user),
    days: int = Query(7, ge=1, le=30)
):
    """Get global usage statistics for the past N days."""
    db = get_database()
    
    now = datetime.now(timezone.utc)
    start_date = now - timedelta(days=days)
    
    # Total users
    total_users = await db.users.count_documents({})
    active_users = await db.users.count_documents({"is_active": True})
    
    # Total API keys
    total_api_keys = await db.api_keys.count_documents({})
    active_api_keys = await db.api_keys.count_documents({"is_active": True})
    
    # Requests in time period
    total_requests = await db.usage_records.count_documents({
        "timestamp": {"$gte": start_date}
    })
    
    # Requests by provider
    provider_pipeline = [
        {"$match": {"timestamp": {"$gte": start_date}}},
        {"$group": {
            "_id": "$model_provider",
            "count": {"$sum": 1}
        }}
    ]
    
    provider_stats = {}
    async for provider_data in db.usage_records.aggregate(provider_pipeline):
        provider_stats[provider_data["_id"]] = provider_data["count"]
    
    # Most popular models
    model_pipeline = [
        {"$match": {"timestamp": {"$gte": start_date}}},
        {"$group": {
            "_id": {
                "model": "$model_name",
                "provider": "$model_provider"
            },
            "count": {"$sum": 1}
        }},
        {"$sort": {"count": -1}},
        {"$limit": 10}
    ]
    
    popular_models = []
    async for model_data in db.usage_records.aggregate(model_pipeline):
        popular_models.append({
            "model": model_data["_id"]["model"],
            "provider": model_data["_id"]["provider"],
            "count": model_data["count"]
        })
    
    # Daily request counts
    daily_pipeline = [
        {"$match": {"timestamp": {"$gte": start_date}}},
        {"$group": {
            "_id": {
                "$dateToString": {
                    "format": "%Y-%m-%d",
                    "date": "$timestamp"
                }
            },
            "count": {"$sum": 1}
        }},
        {"$sort": {"_id": 1}}
    ]
    
    daily_requests = []
    async for daily_data in db.usage_records.aggregate(daily_pipeline):
        daily_requests.append({
            "date": daily_data["_id"],
            "count": daily_data["count"]
        })
    
    # Error rate
    error_requests = await db.usage_records.count_documents({
        "timestamp": {"$gte": start_date},
        "status_code": {"$gte": 400}
    })
    
    error_rate = (error_requests / total_requests * 100) if total_requests > 0 else 0
    
    return {
        "period_days": days,
        "users": {
            "total": total_users,
            "active": active_users
        },
        "api_keys": {
            "total": total_api_keys,
            "active": active_api_keys
        },
        "requests": {
            "total": total_requests,
            "error_rate": round(error_rate, 2),
            "by_provider": provider_stats,
            "daily": daily_requests
        },
        "popular_models": popular_models
    }


@router.get("/user-usage-analytics", response_model=dict)
async def get_user_usage_analytics(
    admin_user: User = Depends(get_current_admin_user),
    period: str = Query("week", enum=["week", "month"]),
    limit: int = Query(20, ge=1, le=100)
):
    """Get per-user usage analytics showing top API users."""
    db = get_database()
    
    now = datetime.now(timezone.utc)
    if period == "week":
        start_date = now - timedelta(days=7)
        period_label = "Weekly"
    else:  # month
        start_date = now - timedelta(days=30)
        period_label = "Monthly"
    
    # Get all users first for email mapping
    users_dict = {}
    async for user in db.users.find():
        users_dict[user["_id"]] = {
            "email": user["email"],
            "is_active": user.get("is_active", True),
            "hourly_rate_limit": user.get("hourly_rate_limit", 100)
        }
    
    # Aggregate usage by user
    user_usage_pipeline = [
        {"$match": {"timestamp": {"$gte": start_date}}},
        {"$group": {
            "_id": "$user_id",
            "total_requests": {"$sum": 1},
            "error_requests": {"$sum": {"$cond": [{"$gte": ["$status_code", 400]}, 1, 0]}},
            "models_used": {"$addToSet": "$model_name"},
            "first_request": {"$min": "$timestamp"},
            "last_request": {"$max": "$timestamp"}
        }},
        {"$sort": {"total_requests": -1}},
        {"$limit": limit}
    ]
    
    user_analytics = []
    async for usage_data in db.usage_records.aggregate(user_usage_pipeline):
        user_id = usage_data["_id"]
        user_info = users_dict.get(user_id, {})
        
        # Calculate error rate
        error_rate = 0
        if usage_data["total_requests"] > 0:
            error_rate = (usage_data["error_requests"] / usage_data["total_requests"]) * 100
        
        # Calculate daily average
        days_active = (usage_data["last_request"] - usage_data["first_request"]).days + 1
        daily_average = usage_data["total_requests"] / days_active if days_active > 0 else 0
        
        user_analytics.append({
            "user_id": str(user_id),
            "email": user_info.get("email", "Unknown"),
            "is_active": user_info.get("is_active", False),
            "hourly_rate_limit": user_info.get("hourly_rate_limit", 100),
            "total_requests": usage_data["total_requests"],
            "error_rate": round(error_rate, 2),
            "models_used_count": len(usage_data["models_used"]),
            "models_used": list(usage_data["models_used"])[:5],  # Top 5 models
            "daily_average": round(daily_average, 1),
            "first_request": usage_data["first_request"],
            "last_request": usage_data["last_request"]
        })
    
    # Get total stats for the period
    total_requests = await db.usage_records.count_documents({
        "timestamp": {"$gte": start_date}
    })
    
    unique_users = await db.usage_records.distinct("user_id", {
        "timestamp": {"$gte": start_date}
    })
    
    return {
        "period": period_label,
        "start_date": start_date,
        "end_date": now,
        "total_requests": total_requests,
        "unique_users": len(unique_users),
        "top_users": user_analytics
    } 