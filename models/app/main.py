"""Main FastAPI application for the LLM wrapper."""

import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from app.auth import create_admin_user_data
from app.config import settings
from app.database import connect_to_mongo, close_mongo_connection, get_database
from app.llm_service import llm_service
from app.rate_limiter import rate_limiter
from app.routers import auth, llm, admin

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan manager."""
    # Startup
    logger.info("Starting up LLM Wrapper API...")
    
    try:
        # Connect to databases
        await connect_to_mongo()
        await rate_limiter.connect()
        
        # Create admin user if it doesn't exist
        await create_admin_user_if_not_exists()
        
        logger.info("Startup completed successfully")
        
    except Exception as e:
        logger.error(f"Startup failed: {e}")
        raise
    
    yield
    
    # Shutdown
    logger.info("Shutting down LLM Wrapper API...")
    
    try:
        await close_mongo_connection()
        await rate_limiter.close()
        await llm_service.close()
        
        logger.info("Shutdown completed successfully")
        
    except Exception as e:
        logger.error(f"Shutdown error: {e}")


async def create_admin_user_if_not_exists():
    """Create admin user if it doesn't exist."""
    try:
        db = get_database()
        
        # Check if admin user exists
        admin_user = await db.users.find_one({"email": settings.admin_email})
        
        if admin_user is None:
            admin_data = create_admin_user_data(
                settings.admin_email,
                settings.admin_password
            )
            
            result = await db.users.insert_one(admin_data)
            logger.info(f"Created admin user: {settings.admin_email} (ID: {result.inserted_id})")
        else:
            logger.info(f"Admin user already exists: {settings.admin_email}")
            
    except Exception as e:
        logger.error(f"Failed to create admin user: {e}")


# Create FastAPI app
app = FastAPI(
    title="LLM Wrapper API",
    description="""
    A comprehensive API wrapper for Ollama and vLLM models with authentication, 
    rate limiting, and usage monitoring.
    
    ## Features
    
    * **User Authentication**: Register users and manage API keys
    * **Rate Limiting**: Hourly request limits with admin override
    * **OpenAI Compatible**: Use familiar OpenAI API endpoints
    * **Multi-Provider**: Abstracts Ollama and vLLM differences
    * **Usage Monitoring**: Track requests, tokens, and performance
    * **Admin Dashboard**: User management and analytics
    
    ## Getting Started
    
    1. Register a new user account via `/auth/register`
    2. Login to get a JWT token via `/auth/login`
    3. Create an API key via `/auth/api-keys`
    4. Use the API key to make requests to `/v1/chat/completions` or `/v1/completions`
    
    ## Authentication
    
    All API endpoints require a Bearer token in the Authorization header:
    ```
    Authorization: Bearer YOUR_API_KEY
    ```
    
    For user management endpoints, use JWT tokens from the login endpoint.
    For LLM API endpoints, use API keys created via the API key management endpoints.
    """,
    version="1.0.0",
    contact={
        "name": "LLM Wrapper API",
        "email": settings.admin_email,
    },
    license_info={
        "name": "MIT License",
        "url": "https://opensource.org/licenses/MIT",
    },
    lifespan=lifespan
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure appropriately for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router)
app.include_router(llm.router)
app.include_router(admin.router)


@app.get("/", include_in_schema=False)
async def root():
    """Redirect to documentation."""
    return RedirectResponse(url="/docs")


@app.get("/health", tags=["Health"])
async def health_check():
    """Health check endpoint."""
    try:
        # Check database connection
        db = get_database()
        await db.command("ping")
        
        # Check Redis connection
        redis_status = "disconnected"
        if rate_limiter.redis_client is not None:
            await rate_limiter.redis_client.ping()
            redis_status = "connected"
        
        # Check LLM services (optional)
        models_count = 0
        try:
            models = await llm_service.get_available_models()
            models_count = len(models.data)
        except Exception as e:
            logger.warning(f"Could not fetch models: {e}")
        
        return {
            "status": "healthy",
            "database": "connected",
            "redis": redis_status,
            "models_available": models_count,
            "version": "1.0.0"
        }
        
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Service unhealthy: {str(e)}"
        )


@app.get("/info", tags=["Info"])
async def get_info():
    """Get API information and configuration."""
    return {
        "name": "LLM Wrapper API",
        "version": "1.0.0",
        "description": "API wrapper for Ollama and vLLM models",
        "features": [
            "User authentication and API key management",
            "Rate limiting with admin controls",
            "OpenAI-compatible endpoints",
            "Multi-provider support (Ollama & vLLM)",
            "Usage tracking and analytics",
            "Admin dashboard"
        ],
        "endpoints": {
            "authentication": "/auth/*",
            "llm_api": "/v1/*",
            "admin": "/admin/*",
            "documentation": "/docs",
            "health": "/health"
        },
        "default_rate_limit": settings.default_hourly_rate_limit,
        "supported_providers": ["ollama", "vllm"]
    }


if __name__ == "__main__":
    import uvicorn
    
    uvicorn.run(
        "app.main:app",
        host=settings.host,
        port=settings.port,
        reload=settings.debug,
        log_level="info"
    ) 