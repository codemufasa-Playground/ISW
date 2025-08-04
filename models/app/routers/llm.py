"""OpenAI-compatible LLM API routes."""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse

from app.dependencies import check_rate_limit_dependency
from app.llm_service import llm_service
from app.models import (
    ChatCompletionRequest,
    CompletionRequest,
    ModelsResponse,
    User,
    ApiKey
)

router = APIRouter(prefix="/v1", tags=["LLM API"])


@router.get("/models", response_model=ModelsResponse)
async def list_models(
    user_and_key: tuple[User, ApiKey] = Depends(check_rate_limit_dependency)
):
    """
    List available models from both Ollama and vLLM.
    
    Returns a list of models compatible with OpenAI API format.
    """
    try:
        models = await llm_service.get_available_models()
        return models
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Failed to retrieve models: {str(e)}"
        )


@router.post("/chat/completions", response_model=dict)
async def create_chat_completion(
    request: ChatCompletionRequest,
    user_and_key: tuple[User, ApiKey] = Depends(check_rate_limit_dependency)
):
    """
    Create a chat completion using the specified model.
    
    This endpoint abstracts the differences between Ollama and vLLM,
    providing a unified OpenAI-compatible interface.
    
    **Example Usage:**
    ```python
    import requests
    
    headers = {
        "Authorization": "Bearer YOUR_API_KEY",
        "Content-Type": "application/json"
    }
    
    data = {
        "model": "llama2",
        "messages": [
            {"role": "user", "content": "Hello, how are you?"}
        ],
        "temperature": 0.7,
        "max_tokens": 150
    }
    
    response = requests.post(
        "http://localhost:8080/v1/chat/completions",
        headers=headers,
        json=data
    )
    
    result = response.json()
    print(result["choices"][0]["message"]["content"])
    ```
    """
    user, api_key = user_and_key
    
    try:
        result = await llm_service.chat_completion(
            request=request,
            user_id=str(user.id),
            api_key_id=str(api_key.id)
        )
        return result
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Model service error: {str(e)}"
        )


@router.post("/completions", response_model=dict)
async def create_completion(
    request: CompletionRequest,
    user_and_key: tuple[User, ApiKey] = Depends(check_rate_limit_dependency)
):
    """
    Create a text completion using the specified model.
    
    This endpoint abstracts the differences between Ollama and vLLM,
    providing a unified OpenAI-compatible interface.
    
    **Example Usage:**
    ```python
    import requests
    
    headers = {
        "Authorization": "Bearer YOUR_API_KEY",
        "Content-Type": "application/json"
    }
    
    data = {
        "model": "llama2",
        "prompt": "The capital of France is",
        "temperature": 0.7,
        "max_tokens": 50
    }
    
    response = requests.post(
        "http://localhost:8080/v1/completions",
        headers=headers,
        json=data
    )
    
    result = response.json()
    print(result["choices"][0]["text"])
    ```
    """
    user, api_key = user_and_key
    
    try:
        result = await llm_service.completion(
            request=request,
            user_id=str(user.id),
            api_key_id=str(api_key.id)
        )
        return result
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Model service error: {str(e)}"
        ) 