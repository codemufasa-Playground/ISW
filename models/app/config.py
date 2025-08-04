"""Configuration settings for the LLM wrapper application."""

from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""
    
    # Database Configuration
    mongodb_url: str = "mongodb://localhost:27017"
    mongodb_database: str = "llm_wrapper"
    
    # Model Endpoints
    ollama_base_url: str = "http://localhost:11434"
    vllm_base_url: str = "http://localhost:8000"
    
    # Security
    secret_key: str = "your-super-secret-jwt-key-change-this-in-production"
    algorithm: str = "HS256"
    access_token_expire_hours: int = 24
    
    # Rate Limiting
    redis_url: str = "redis://localhost:6379"
    default_hourly_rate_limit: int = 100
    
    # Azure AD Configuration
    azure_client_id: str = "your-azure-client-id"
    azure_client_secret: str = "your-azure-client-secret"
    azure_tenant_id: str = "your-azure-tenant-id"
    azure_authority: str = "https://login.microsoftonline.com/"
    azure_scopes: list[str] = ["User.Read"]
    
    # Admin Configuration (for initial admin creation)
    admin_email: str = "admin@test.com"
    
    # Server Configuration
    host: str = "0.0.0.0"
    port: int = 8080
    debug: bool = False
    
    class Config:
        env_file = ".env"
        case_sensitive = False


settings = Settings() 