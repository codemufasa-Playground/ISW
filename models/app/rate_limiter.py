"""Rate limiting system for the LLM wrapper application."""

import time
import redis.asyncio as redis
from datetime import datetime, timezone
from typing import Optional
import logging

from app.config import settings

logger = logging.getLogger(__name__)


class RateLimiter:
    """Redis-based rate limiter for API requests."""
    
    def __init__(self):
        self.redis_client: Optional[redis.Redis] = None
    
    async def connect(self):
        """Connect to Redis."""
        try:
            self.redis_client = redis.from_url(settings.redis_url, decode_responses=True)
            await self.redis_client.ping()
            logger.info("Successfully connected to Redis")
        except Exception as e:
            logger.error(f"Failed to connect to Redis: {e}")
            raise
    
    async def close(self):
        """Close Redis connection."""
        if self.redis_client:
            await self.redis_client.close()
            logger.info("Disconnected from Redis")
    
    async def check_rate_limit(self, user_id: str, hourly_limit: int) -> tuple[bool, int, int]:
        """
        Check if user has exceeded their hourly rate limit.
        
        Args:
            user_id: User ID to check
            hourly_limit: Maximum requests per hour for this user
            
        Returns:
            tuple: (is_allowed, current_count, remaining_requests)
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not initialized")
        
        # Use sliding window approach with current hour as key
        current_hour = datetime.now(timezone.utc).strftime("%Y-%m-%d-%H")
        key = f"rate_limit:{user_id}:{current_hour}"
        
        try:
            # Get current count
            current_count = await self.redis_client.get(key)
            current_count = int(current_count) if current_count else 0
            
            # Check if limit exceeded
            if current_count >= hourly_limit:
                return False, current_count, 0
            
            # Increment counter
            pipe = self.redis_client.pipeline()
            pipe.incr(key)
            pipe.expire(key, 3600)  # Expire after 1 hour
            await pipe.execute()
            
            remaining = hourly_limit - (current_count + 1)
            return True, current_count + 1, remaining
            
        except Exception as e:
            logger.error(f"Rate limit check failed: {e}")
            # On Redis failure, allow the request to prevent service disruption
            return True, 0, hourly_limit
    
    async def get_usage_stats(self, user_id: str) -> dict:
        """
        Get usage statistics for a user.
        
        Args:
            user_id: User ID to get stats for
            
        Returns:
            dict: Usage statistics
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not initialized")
        
        current_hour = datetime.now(timezone.utc).strftime("%Y-%m-%d-%H")
        key = f"rate_limit:{user_id}:{current_hour}"
        
        try:
            current_count = await self.redis_client.get(key)
            current_count = int(current_count) if current_count else 0
            
            # Get today's usage (sum of all hours today)
            today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
            pattern = f"rate_limit:{user_id}:{today}-*"
            keys = await self.redis_client.keys(pattern)
            
            daily_count = 0
            if keys:
                values = await self.redis_client.mget(keys)
                daily_count = sum(int(v) if v else 0 for v in values)
            
            return {
                "current_hour_requests": current_count,
                "today_requests": daily_count,
                "last_request_time": datetime.now(timezone.utc).isoformat()
            }
            
        except Exception as e:
            logger.error(f"Failed to get usage stats: {e}")
            return {
                "current_hour_requests": 0,
                "today_requests": 0,
                "last_request_time": None
            }
    
    async def reset_user_limit(self, user_id: str):
        """
        Reset rate limit for a user (admin function).
        
        Args:
            user_id: User ID to reset
        """
        if not self.redis_client:
            raise RuntimeError("Redis client not initialized")
        
        try:
            pattern = f"rate_limit:{user_id}:*"
            keys = await self.redis_client.keys(pattern)
            if keys:
                await self.redis_client.delete(*keys)
            logger.info(f"Reset rate limit for user {user_id}")
        except Exception as e:
            logger.error(f"Failed to reset rate limit for user {user_id}: {e}")


# Global rate limiter instance
rate_limiter = RateLimiter() 