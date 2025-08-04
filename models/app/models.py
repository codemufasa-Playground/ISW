"""Database models for the LLM wrapper application."""

from datetime import datetime, timezone
from typing import Optional, List, Dict, Any, Annotated
from pydantic import BaseModel, EmailStr, Field, ConfigDict, GetJsonSchemaHandler
from pydantic.json_schema import JsonSchemaValue
from pydantic_core import core_schema
from bson import ObjectId


class PyObjectId(ObjectId):
    """Custom ObjectId type for Pydantic models."""
    
    @classmethod
    def __get_pydantic_core_schema__(
        cls, source_type: Any, handler: GetJsonSchemaHandler
    ) -> core_schema.CoreSchema:
        return core_schema.json_or_python_schema(
            json_schema=core_schema.str_schema(),
            python_schema=core_schema.union_schema([
                core_schema.is_instance_schema(ObjectId),
                core_schema.chain_schema([
                    core_schema.str_schema(),
                    core_schema.no_info_plain_validator_function(cls.validate),
                ])
            ]),
            serialization=core_schema.plain_serializer_function_ser_schema(
                lambda x: str(x)
            ),
        )

    @classmethod
    def validate(cls, v: Any) -> ObjectId:
        if isinstance(v, ObjectId):
            return v
        if isinstance(v, str):
            if ObjectId.is_valid(v):
                return ObjectId(v)
        raise ValueError("Invalid ObjectId")

    @classmethod
    def __get_pydantic_json_schema__(
        cls, _core_schema: core_schema.CoreSchema, handler: GetJsonSchemaHandler
    ) -> JsonSchemaValue:
        return {"type": "string"}


class UserBase(BaseModel):
    """Base user model."""
    email: EmailStr
    azure_id: Optional[str] = None  # Azure AD user ID
    name: Optional[str] = None  # Display name from Azure AD
    given_name: Optional[str] = None
    family_name: Optional[str] = None
    is_active: bool = True
    is_admin: bool = False
    hourly_rate_limit: int = Field(default=100, ge=0)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class UserCreate(UserBase):
    """User creation model."""
    password: str = Field(..., min_length=8)


class UserUpdate(BaseModel):
    """User update model."""
    email: Optional[EmailStr] = None
    is_active: Optional[bool] = None
    hourly_rate_limit: Optional[int] = Field(None, ge=0)


class User(UserBase):
    """User model with database fields."""
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    hashed_password: Optional[str] = None  # Optional for Azure AD users
    
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True,
        json_encoders={ObjectId: str},
        protected_namespaces=()
    )


class ApiKeyBase(BaseModel):
    """Base API key model."""
    name: str = Field(..., description="Human-readable name for the API key")
    is_active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    last_used: Optional[datetime] = None


class ApiKeyCreate(ApiKeyBase):
    """API key creation model."""
    pass


class ApiKey(ApiKeyBase):
    """API key model with database fields."""
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    user_id: PyObjectId
    key_hash: str  # Hashed version of the API key
    prefix: str = Field(..., description="First 8 characters of the key for identification")
    
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True,
        json_encoders={ObjectId: str},
        protected_namespaces=()
    )


class UsageRecord(BaseModel):
    """Usage tracking model."""
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    user_id: PyObjectId
    api_key_id: PyObjectId
    endpoint: str = Field(..., description="API endpoint called")
    model_name: str = Field(..., description="Model used")
    model_provider: str = Field(..., description="ollama or vllm")
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    input_tokens: Optional[int] = None
    output_tokens: Optional[int] = None
    response_time: Optional[float] = Field(None, description="Response time in seconds")
    status_code: int = Field(..., description="HTTP status code")
    error_message: Optional[str] = None
    
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True,
        json_encoders={ObjectId: str},
        protected_namespaces=()
    )


# Authentication models
class LoginRequest(BaseModel):
    """Login request model."""
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    """Token response model."""
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class ApiKeyResponse(BaseModel):
    """API key response model."""
    id: str
    name: str
    key: Optional[str] = None  # Only present when first created
    prefix: str
    is_active: bool
    created_at: datetime
    last_used: Optional[datetime] = None
    message: Optional[str] = None


class UsageStats(BaseModel):
    """Usage statistics model."""
    user_id: str
    total_requests: int = 0
    requests_today: int = 0
    requests_this_hour: int = 0
    last_request: Optional[datetime] = None
    popular_models: List[Dict[str, Any]] = []
    hourly_usage: List[Dict[str, Any]] = []


# OpenAI compatible models
class Message(BaseModel):
    """Chat message model."""
    role: str = Field(..., description="The role of the message author")
    content: str = Field(..., description="The content of the message")


class ChatCompletionRequest(BaseModel):
    """Chat completion request model (OpenAI compatible)."""
    model: str = Field(..., description="Model to use for completion")
    messages: List[Message] = Field(..., description="List of messages")
    temperature: Optional[float] = Field(1.0, ge=0, le=2, description="Sampling temperature")
    max_tokens: Optional[int] = Field(None, ge=1, description="Maximum tokens to generate")
    top_p: Optional[float] = Field(1.0, ge=0, le=1, description="Nucleus sampling parameter")
    stream: bool = Field(False, description="Whether to stream responses")
    stop: Optional[List[str]] = Field(None, description="Stop sequences")


class CompletionRequest(BaseModel):
    """Text completion request model (OpenAI compatible)."""
    model: str = Field(..., description="Model to use for completion")
    prompt: str = Field(..., description="The prompt to generate completion for")
    temperature: Optional[float] = Field(1.0, ge=0, le=2, description="Sampling temperature")
    max_tokens: Optional[int] = Field(None, ge=1, description="Maximum tokens to generate")
    top_p: Optional[float] = Field(1.0, ge=0, le=1, description="Nucleus sampling parameter")
    stream: bool = Field(False, description="Whether to stream responses")
    stop: Optional[List[str]] = Field(None, description="Stop sequences")


class ModelInfo(BaseModel):
    """Model information model."""
    id: str = Field(..., description="Model identifier")
    object: str = Field(default="model", description="Object type")
    created: int = Field(..., description="Unix timestamp")
    owned_by: str = Field(..., description="Organization that owns the model")
    provider: str = Field(..., description="Model provider (ollama or vllm)")


class ModelsResponse(BaseModel):
    """Models list response model."""
    object: str = Field(default="list", description="Object type")
    data: List[ModelInfo] = Field(..., description="List of available models") 