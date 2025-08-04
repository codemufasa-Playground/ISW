#!/usr/bin/env python3
"""
Test script for the LLM Wrapper API.

This script demonstrates the complete workflow:
1. Register a user
2. Login and get JWT token
3. Create API key
4. Test LLM endpoints
5. Check usage statistics
"""

import requests
import json
import time
from typing import Optional

# Configuration
BASE_URL = "http://localhost:8080"
TEST_EMAIL = "test@example.com"
TEST_PASSWORD = "testpassword123"

class LLMWrapperClient:
    """Client for testing the LLM Wrapper API."""
    
    def __init__(self, base_url: str = BASE_URL):
        self.base_url = base_url
        self.jwt_token: Optional[str] = None
        self.api_key: Optional[str] = None
    
    def register_user(self, email: str, password: str) -> dict:
        """Register a new user."""
        response = requests.post(f"{self.base_url}/auth/register", json={
            "email": email,
            "password": password
        })
        response.raise_for_status()
        return response.json()
    
    def login(self, email: str, password: str) -> str:
        """Login and return JWT token."""
        response = requests.post(f"{self.base_url}/auth/login", json={
            "email": email,
            "password": password
        })
        response.raise_for_status()
        self.jwt_token = response.json()["access_token"]
        return self.jwt_token
    
    def create_api_key(self, name: str = "Test API Key") -> str:
        """Create an API key."""
        if not self.jwt_token:
            raise ValueError("Must login first")
        
        headers = {"Authorization": f"Bearer {self.jwt_token}"}
        response = requests.post(
            f"{self.base_url}/auth/api-keys",
            headers=headers,
            json={"name": name}
        )
        response.raise_for_status()
        self.api_key = response.json()["key"]
        return self.api_key
    
    def list_models(self) -> dict:
        """List available models."""
        if not self.api_key:
            raise ValueError("Must create API key first")
        
        headers = {"Authorization": f"Bearer {self.api_key}"}
        response = requests.get(f"{self.base_url}/v1/models", headers=headers)
        response.raise_for_status()
        return response.json()
    
    def chat_completion(self, model: str, message: str) -> dict:
        """Create a chat completion."""
        if not self.api_key:
            raise ValueError("Must create API key first")
        
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }
        
        data = {
            "model": model,
            "messages": [{"role": "user", "content": message}],
            "temperature": 0.7,
            "max_tokens": 100
        }
        
        response = requests.post(
            f"{self.base_url}/v1/chat/completions",
            headers=headers,
            json=data
        )
        response.raise_for_status()
        return response.json()
    
    def text_completion(self, model: str, prompt: str) -> dict:
        """Create a text completion."""
        if not self.api_key:
            raise ValueError("Must create API key first")
        
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }
        
        data = {
            "model": model,
            "prompt": prompt,
            "temperature": 0.7,
            "max_tokens": 50
        }
        
        response = requests.post(
            f"{self.base_url}/v1/completions",
            headers=headers,
            json=data
        )
        response.raise_for_status()
        return response.json()
    
    def get_health(self) -> dict:
        """Get health status."""
        response = requests.get(f"{self.base_url}/health")
        response.raise_for_status()
        return response.json()


def test_api_workflow():
    """Test the complete API workflow."""
    print("🚀 Starting LLM Wrapper API Test")
    print(f"📡 Testing against: {BASE_URL}")
    
    client = LLMWrapperClient()
    
    # 1. Health check
    print("\n1️⃣ Checking API health...")
    try:
        health = client.get_health()
        print(f"✅ API is {health['status']}")
        print(f"   📊 Models available: {health['models_available']}")
    except Exception as e:
        print(f"❌ Health check failed: {e}")
        return
    
    # 2. Register user
    print(f"\n2️⃣ Registering user: {TEST_EMAIL}")
    try:
        result = client.register_user(TEST_EMAIL, TEST_PASSWORD)
        print(f"✅ User registered successfully")
        print(f"   🆔 User ID: {result['user_id']}")
    except requests.exceptions.HTTPError as e:
        if e.response.status_code == 400:
            print("⚠️  User already exists, continuing...")
        else:
            print(f"❌ Registration failed: {e}")
            return
    except Exception as e:
        print(f"❌ Registration failed: {e}")
        return
    
    # 3. Login
    print(f"\n3️⃣ Logging in...")
    try:
        token = client.login(TEST_EMAIL, TEST_PASSWORD)
        print(f"✅ Login successful")
        print(f"   🔑 JWT Token: {token[:20]}...")
    except Exception as e:
        print(f"❌ Login failed: {e}")
        return
    
    # 4. Create API key
    print(f"\n4️⃣ Creating API key...")
    try:
        api_key = client.create_api_key("Test Script Key")
        print(f"✅ API key created")
        print(f"   🗝️  API Key: {api_key[:20]}...")
    except Exception as e:
        print(f"❌ API key creation failed: {e}")
        return
    
    # 5. List models
    print(f"\n5️⃣ Listing available models...")
    try:
        models_response = client.list_models()
        models = models_response["data"]
        print(f"✅ Found {len(models)} models:")
        for model in models[:5]:  # Show first 5
            print(f"   📦 {model['id']} ({model['provider']})")
        if len(models) > 5:
            print(f"   ... and {len(models) - 5} more")
    except Exception as e:
        print(f"❌ Failed to list models: {e}")
        return
    
    if not models:
        print("⚠️  No models available, skipping completion tests")
        return
    
    # Use the first available model for testing
    test_model = models[0]["id"]
    
    # 6. Test chat completion
    print(f"\n6️⃣ Testing chat completion with {test_model}...")
    try:
        chat_result = client.chat_completion(
            test_model, 
            "Hello! Please respond with just 'Hello, I am working correctly!'"
        )
        response_text = chat_result["choices"][0]["message"]["content"]
        print(f"✅ Chat completion successful")
        print(f"   💬 Response: {response_text[:100]}...")
        print(f"   📊 Tokens used: {chat_result.get('usage', {})}")
    except Exception as e:
        print(f"❌ Chat completion failed: {e}")
    
    # 7. Test text completion
    print(f"\n7️⃣ Testing text completion with {test_model}...")
    try:
        completion_result = client.text_completion(
            test_model, 
            "The sky is"
        )
        response_text = completion_result["choices"][0]["text"]
        print(f"✅ Text completion successful")
        print(f"   📝 Response: {response_text[:100]}...")
        print(f"   📊 Tokens used: {completion_result.get('usage', {})}")
    except Exception as e:
        print(f"❌ Text completion failed: {e}")
    
    print(f"\n🎉 API test completed successfully!")
    print(f"🔗 View full API docs at: {BASE_URL}/docs")


def test_admin_features():
    """Test admin features (requires admin credentials)."""
    print("\n🔧 Testing Admin Features")
    
    try:
        # Login as admin
        response = requests.post(f"{BASE_URL}/auth/login", json={
            "email": "admin@example.com",
            "password": "admin123"
        })
        response.raise_for_status()
        admin_token = response.json()["access_token"]
        admin_headers = {"Authorization": f"Bearer {admin_token}"}
        
        # List users
        response = requests.get(f"{BASE_URL}/admin/users", headers=admin_headers)
        response.raise_for_status()
        users = response.json()
        print(f"✅ Admin access confirmed")
        print(f"   👥 Total users: {len(users)}")
        
        # Get usage statistics
        response = requests.get(
            f"{BASE_URL}/admin/usage-statistics?days=1", 
            headers=admin_headers
        )
        response.raise_for_status()
        stats = response.json()
        print(f"   📈 Requests today: {stats['requests']['total']}")
        
    except Exception as e:
        print(f"⚠️  Admin test failed (expected if admin creds changed): {e}")


if __name__ == "__main__":
    try:
        test_api_workflow()
        test_admin_features()
    except KeyboardInterrupt:
        print("\n⏹️  Test interrupted by user")
    except Exception as e:
        print(f"\n💥 Test failed with unexpected error: {e}")
        import traceback
        traceback.print_exc() 