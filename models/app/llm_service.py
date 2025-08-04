"""LLM service for communicating with Ollama and vLLM."""

import asyncio
import time
import json
import httpx
import logging
from typing import Dict, List, Any, Optional, AsyncGenerator
from datetime import datetime, timezone

from app.config import settings
from app.models import ChatCompletionRequest, CompletionRequest, ModelInfo, ModelsResponse

logger = logging.getLogger(__name__)


class LLMService:
    """Service for interacting with Ollama and vLLM models."""
    
    def __init__(self):
        self.ollama_client = httpx.AsyncClient(base_url=settings.ollama_base_url)
        self.vllm_client = httpx.AsyncClient(base_url=settings.vllm_base_url)
    
    async def close(self):
        """Close HTTP clients."""
        await self.ollama_client.aclose()
        await self.vllm_client.aclose()
    
    async def get_available_models(self) -> ModelsResponse:
        """Get available models from both Ollama and vLLM."""
        models = []
        
        # Get Ollama models
        try:
            response = await self.ollama_client.get("/api/tags")
            if response.status_code == 200:
                ollama_data = response.json()
                for model in ollama_data.get("models", []):
                    models.append(ModelInfo(
                        id=model["name"],
                        created=int(datetime.now(timezone.utc).timestamp()),
                        owned_by="ollama",
                        provider="ollama"
                    ))
        except Exception as e:
            logger.error(f"Failed to get Ollama models: {e}")
        
        # Get vLLM models
        try:
            response = await self.vllm_client.get("/v1/models")
            if response.status_code == 200:
                vllm_data = response.json()
                for model in vllm_data.get("data", []):
                    models.append(ModelInfo(
                        id=model["id"],
                        created=model.get("created", int(datetime.now(timezone.utc).timestamp())),
                        owned_by=model.get("owned_by", "vllm"),
                        provider="vllm"
                    ))
        except Exception as e:
            logger.error(f"Failed to get vLLM models: {e}")
        
        return ModelsResponse(data=models)
    
    async def determine_model_provider(self, model_name: str) -> Optional[str]:
        """Determine which provider hosts the given model."""
        models = await self.get_available_models()
        for model in models.data:
            if model.id == model_name:
                return model.provider
        return None
    
    async def chat_completion(
        self,
        request: ChatCompletionRequest,
        user_id: str,
        api_key_id: str
    ) -> Dict[str, Any]:
        """Handle chat completion request."""
        provider = await self.determine_model_provider(request.model)
        if not provider:
            raise ValueError(f"Model {request.model} not found")
        
        start_time = time.time()
        
        try:
            if provider == "ollama":
                result = await self._ollama_chat_completion(request)
            else:  # vllm
                result = await self._vllm_chat_completion(request)
            
            # Log usage
            await self._log_usage(
                user_id=user_id,
                api_key_id=api_key_id,
                endpoint="/v1/chat/completions",
                model_name=request.model,
                model_provider=provider,
                response_time=time.time() - start_time,
                status_code=200,
                input_tokens=result.get("usage", {}).get("prompt_tokens"),
                output_tokens=result.get("usage", {}).get("completion_tokens")
            )
            
            return result
            
        except Exception as e:
            await self._log_usage(
                user_id=user_id,
                api_key_id=api_key_id,
                endpoint="/v1/chat/completions",
                model_name=request.model,
                model_provider=provider,
                response_time=time.time() - start_time,
                status_code=500,
                error_message=str(e)
            )
            raise
    
    async def completion(
        self,
        request: CompletionRequest,
        user_id: str,
        api_key_id: str
    ) -> Dict[str, Any]:
        """Handle completion request."""
        provider = await self.determine_model_provider(request.model)
        if not provider:
            raise ValueError(f"Model {request.model} not found")
        
        start_time = time.time()
        
        try:
            if provider == "ollama":
                result = await self._ollama_completion(request)
            else:  # vllm
                result = await self._vllm_completion(request)
            
            # Log usage
            await self._log_usage(
                user_id=user_id,
                api_key_id=api_key_id,
                endpoint="/v1/completions",
                model_name=request.model,
                model_provider=provider,
                response_time=time.time() - start_time,
                status_code=200,
                input_tokens=result.get("usage", {}).get("prompt_tokens"),
                output_tokens=result.get("usage", {}).get("completion_tokens")
            )
            
            return result
            
        except Exception as e:
            await self._log_usage(
                user_id=user_id,
                api_key_id=api_key_id,
                endpoint="/v1/completions",
                model_name=request.model,
                model_provider=provider,
                response_time=time.time() - start_time,
                status_code=500,
                error_message=str(e)
            )
            raise
    
    async def _ollama_chat_completion(self, request: ChatCompletionRequest) -> Dict[str, Any]:
        """Handle Ollama chat completion."""
        ollama_request = {
            "model": request.model,
            "messages": request.messages,
            "stream": False,
            "options": {
                "temperature": request.temperature,
                "top_p": request.top_p,
            }
        }
        
        if request.max_tokens:
            ollama_request["options"]["num_predict"] = request.max_tokens
        
        response = await self.ollama_client.post("/api/chat", json=ollama_request)
        response.raise_for_status()
        ollama_data = response.json()
        
        # Convert to OpenAI format
        return {
            "id": f"chatcmpl-{int(time.time())}",
            "object": "chat.completion",
            "created": int(time.time()),
            "model": request.model,
            "choices": [{
                "index": 0,
                "message": {
                    "role": "assistant",
                    "content": ollama_data["message"]["content"]
                },
                "finish_reason": "stop"
            }],
            "usage": {
                "prompt_tokens": ollama_data.get("prompt_eval_count", 0),
                "completion_tokens": ollama_data.get("eval_count", 0),
                "total_tokens": ollama_data.get("prompt_eval_count", 0) + ollama_data.get("eval_count", 0)
            }
        }
    
    async def _vllm_chat_completion(self, request: ChatCompletionRequest) -> Dict[str, Any]:
        """Handle vLLM chat completion."""
        vllm_request = {
            "model": request.model,
            "messages": request.messages,
            "temperature": request.temperature,
            "top_p": request.top_p,
            "frequency_penalty": request.frequency_penalty,
            "presence_penalty": request.presence_penalty,
            "stream": False
        }
        
        if request.max_tokens:
            vllm_request["max_tokens"] = request.max_tokens
        
        response = await self.vllm_client.post("/v1/chat/completions", json=vllm_request)
        response.raise_for_status()
        return response.json()
    
    async def _ollama_completion(self, request: CompletionRequest) -> Dict[str, Any]:
        """Handle Ollama completion."""
        ollama_request = {
            "model": request.model,
            "prompt": request.prompt,
            "stream": False,
            "options": {
                "temperature": request.temperature,
                "top_p": request.top_p,
            }
        }
        
        if request.max_tokens:
            ollama_request["options"]["num_predict"] = request.max_tokens
        
        response = await self.ollama_client.post("/api/generate", json=ollama_request)
        response.raise_for_status()
        ollama_data = response.json()
        
        # Convert to OpenAI format
        return {
            "id": f"cmpl-{int(time.time())}",
            "object": "text_completion",
            "created": int(time.time()),
            "model": request.model,
            "choices": [{
                "index": 0,
                "text": ollama_data["response"],
                "finish_reason": "stop"
            }],
            "usage": {
                "prompt_tokens": ollama_data.get("prompt_eval_count", 0),
                "completion_tokens": ollama_data.get("eval_count", 0),
                "total_tokens": ollama_data.get("prompt_eval_count", 0) + ollama_data.get("eval_count", 0)
            }
        }
    
    async def _vllm_completion(self, request: CompletionRequest) -> Dict[str, Any]:
        """Handle vLLM completion."""
        vllm_request = {
            "model": request.model,
            "prompt": request.prompt,
            "temperature": request.temperature,
            "top_p": request.top_p,
            "frequency_penalty": request.frequency_penalty,
            "presence_penalty": request.presence_penalty,
            "stream": False
        }
        
        if request.max_tokens:
            vllm_request["max_tokens"] = request.max_tokens
        
        response = await self.vllm_client.post("/v1/completions", json=vllm_request)
        response.raise_for_status()
        return response.json()
    
    async def _log_usage(
        self,
        user_id: str,
        api_key_id: str,
        endpoint: str,
        model_name: str,
        model_provider: str,
        response_time: float,
        status_code: int,
        input_tokens: Optional[int] = None,
        output_tokens: Optional[int] = None,
        error_message: Optional[str] = None
    ):
        """Log usage to database."""
        from app.database import get_database
        from app.models import UsageRecord
        from bson import ObjectId
        
        try:
            db = get_database()
            usage_record = UsageRecord(
                user_id=ObjectId(user_id),
                api_key_id=ObjectId(api_key_id),
                endpoint=endpoint,
                model_name=model_name,
                model_provider=model_provider,
                response_time=response_time,
                status_code=status_code,
                input_tokens=input_tokens,
                output_tokens=output_tokens,
                error_message=error_message
            )
            
            await db.usage_records.insert_one(usage_record.dict(by_alias=True))
            
        except Exception as e:
            logger.error(f"Failed to log usage: {e}")


# Global LLM service instance
llm_service = LLMService() 