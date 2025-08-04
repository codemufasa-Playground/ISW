# LLM Wrapper API with Frontend

A comprehensive API wrapper for Ollama and vLLM models with authentication, rate limiting, usage monitoring, and a modern web interface.

## Features

- 🔐 **Azure AD Authentication**: Enterprise SSO integration with Azure Active Directory
- 🚦 **Rate Limiting**: Hourly request limits with admin override
- 🔄 **OpenAI Compatible**: Use familiar OpenAI API endpoints
- 🏢 **Multi-Provider**: Abstracts Ollama and vLLM differences
- 📊 **Usage Monitoring**: Track requests, tokens, and performance
- 👨‍💼 **Admin Dashboard**: User management and analytics via web UI
- 🖥️ **Modern Frontend**: Next.js web interface for easy management
- 🐳 **Docker Ready**: Easy deployment with Docker Compose

## Quick Start

### Prerequisites

- Docker and Docker Compose
- Azure AD tenant with admin access
- Ollama running on your host (default: `http://localhost:11434`)
- vLLM running on your host (default: `http://localhost:8000`)

### 1. Clone and Configure

```bash
git clone <repository>
cd llm-wrapper
```

Run the setup script for automated configuration:

```bash
./setup.sh
```

### 2. Setup Azure AD Authentication

**⚠️ Important**: You must configure Azure AD before users can sign in.

Follow the [Azure AD Setup Guide](AZURE_AD_SETUP.md) for detailed instructions, then:

1. **Configure Backend (.env)**:
```env
# Your Azure AD app credentials
AZURE_CLIENT_ID=your-application-client-id-here
AZURE_CLIENT_SECRET=your-client-secret-value-here
AZURE_TENANT_ID=your-tenant-id-here

# Your LLM endpoints
OLLAMA_BASE_URL=http://localhost:11434
VLLM_BASE_URL=http://localhost:8000
SECRET_KEY=your-super-secret-jwt-key-change-this-in-production
```

2. **Configure Frontend (frontend/.env.local)**:
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8080
NEXT_PUBLIC_AZURE_CLIENT_ID=your-application-client-id-here
NEXT_PUBLIC_AZURE_TENANT_ID=your-tenant-id-here
```

### 3. Deploy with Docker

```bash
# Start all services including frontend
docker-compose up -d

# Start with admin tools (MongoDB Express & Redis Commander)
docker-compose --profile tools up -d
```

### 4. Access the Services

- **Frontend Web Interface**: http://localhost:3001 (Sign in with Azure AD)
- **API Documentation**: http://localhost:8080/docs
- **Health Check**: http://localhost:8080/health
- **Admin Tools** (if started with tools profile):
  - MongoDB Express: http://localhost:8081
  - Redis Commander: http://localhost:8082

### 5. Make Yourself Admin

After signing in via Azure AD for the first time:

```bash
# Replace with your actual Azure AD email
docker exec models-mongodb-1 mongosh llm_wrapper --eval 'db.users.updateOne({"email": "your-email@company.com"}, {"$set": {"is_admin": true, "hourly_rate_limit": 1000}})'
```

## Web Interface

The frontend provides a modern web interface for:

### User Features
- **Azure AD Login**: Single sign-on with your organization account
- **Dashboard**: Overview of API keys and usage
- **API Key Management**: Create, view, and manage API keys
- **Usage Statistics**: View your API usage and limits
- **Model Browser**: See available models from Ollama and vLLM

### Admin Features
- **User Management**: View and manage all users
- **Usage Analytics**: Global usage statistics and trends
- **Rate Limit Control**: Adjust user limits and reset usage
- **System Monitoring**: Health status and performance metrics

## API Usage Examples

### 1. Register via Web Interface

Visit http://localhost:3000 and click "Get Started" to create an account.

### 2. Create API Key via Dashboard

After logging in, use the dashboard to create and manage your API keys.

### 3. Use API Programmatically

```python
import requests

# Your API key from the dashboard
api_key = "llm-your-api-key-here"

headers = {
    "Authorization": f"Bearer {api_key}",
    "Content-Type": "application/json"
}

# Chat completion
response = requests.post(
    "http://localhost:8080/v1/chat/completions",
    headers=headers,
    json={
        "model": "llama2",  # or any available model
        "messages": [
            {"role": "user", "content": "Hello, how are you?"}
        ],
        "temperature": 0.7,
        "max_tokens": 150
    }
)

result = response.json()
print(result["choices"][0]["message"]["content"])
```

### 4. List Available Models

```python
response = requests.get(
    "http://localhost:8080/v1/models",
    headers=headers
)

models = response.json()["data"]
for model in models:
    print(f"{model['id']} ({model['provider']})")
```

## Admin Features via Web Interface

### User Management

Admins can access the admin panel at http://localhost:3000/admin to:

- View all registered users
- See detailed user statistics
- Update user rate limits
- Activate/deactivate user accounts
- Reset user rate limits

### Global Analytics

The admin dashboard provides:

- Total users and API keys
- Request volume over time
- Popular models and usage patterns
- Error rates and performance metrics
- Provider usage (Ollama vs vLLM)

## API Endpoints

The system provides OpenAI-compatible endpoints:

- `POST /v1/chat/completions` - Chat completions
- `POST /v1/completions` - Text completions  
- `GET /v1/models` - List available models

Authentication endpoints:
- `POST /auth/register` - User registration
- `POST /auth/login` - User login
- `POST /auth/api-keys` - Create API key
- `GET /auth/api-keys` - List API keys

Admin endpoints:
- `GET /admin/users` - List users
- `GET /admin/users/{id}` - User details
- `PATCH /admin/users/{id}` - Update user
- `GET /admin/usage-statistics` - Global stats

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `OLLAMA_BASE_URL` | Ollama server URL | `http://localhost:11434` |
| `VLLM_BASE_URL` | vLLM server URL | `http://localhost:8000` |
| `MONGODB_URL` | MongoDB connection string | `mongodb://localhost:27017` |
| `REDIS_URL` | Redis connection string | `redis://localhost:6379` |
| `SECRET_KEY` | JWT signing key | ⚠️ **Change in production!** |
| `ADMIN_EMAIL` | Admin user email | `admin@example.com` |
| `ADMIN_PASSWORD` | Admin user password | ⚠️ **Change in production!** |
| `DEFAULT_HOURLY_RATE_LIMIT` | Default rate limit | `100` |

### Rate Limiting

Each user has an hourly rate limit that can be:
- Set during user creation (defaults to `DEFAULT_HOURLY_RATE_LIMIT`)
- Modified by admins via the web interface
- Reset by admins if needed

Rate limiting is enforced per user per hour using Redis for tracking.

## Development

### Local Development Setup

```bash
# Backend
pip install -r requirements.txt
export MONGODB_URL="mongodb://localhost:27017"
export REDIS_URL="redis://localhost:6379"
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8080

# Frontend
cd frontend
npm install
npm run dev
```

### Project Structure

```
├── app/                     # FastAPI backend
│   ├── __init__.py
│   ├── main.py              # FastAPI application
│   ├── config.py            # Configuration settings
│   ├── models.py            # Pydantic models
│   ├── database.py          # MongoDB connection
│   ├── auth.py              # Authentication utilities
│   ├── dependencies.py      # FastAPI dependencies
│   ├── rate_limiter.py      # Rate limiting system
│   ├── llm_service.py       # LLM service abstraction
│   └── routers/
│       ├── __init__.py
│       ├── auth.py          # Authentication routes
│       ├── llm.py           # LLM API routes
│       └── admin.py         # Admin routes
├── frontend/                # Next.js frontend
│   ├── src/
│   │   ├── app/             # Next.js 13+ app directory
│   │   ├── components/      # React components
│   │   ├── contexts/        # React contexts
│   │   ├── lib/             # Utilities and API client
│   │   └── styles/          # CSS styles
│   ├── Dockerfile
│   └── package.json
├── requirements.txt
├── Dockerfile
├── docker-compose.yml
├── setup.sh                 # Automated setup script
├── test_api.py             # API testing script
└── README.md
```

## Screenshots

### Landing Page
Clean, modern landing page with feature overview and call-to-action.

### User Dashboard  
Comprehensive dashboard showing API keys, usage stats, and available models.

### Admin Panel
Powerful admin interface for user management and system analytics.

## Security Considerations

1. **Change Default Credentials**: Update `SECRET_KEY`, `ADMIN_PASSWORD`, and database passwords
2. **HTTPS**: Use HTTPS in production (configure reverse proxy)
3. **Network Security**: Restrict database and Redis access
4. **Rate Limiting**: Monitor and adjust rate limits as needed
5. **Logging**: Monitor logs for suspicious activity

## Troubleshooting

### Common Issues

1. **Connection to Ollama/vLLM fails**
   - Ensure services are running and accessible
   - Check URL configuration in `.env`
   - For Docker: Use `host.docker.internal` instead of `localhost`

2. **Frontend not loading**
   - Check if backend is running on port 8080
   - Verify environment variables in frontend service
   - Check browser console for errors

3. **Database connection issues**
   - Verify MongoDB is running
   - Check connection string format
   - Ensure network connectivity

### Logs

View application logs:
```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f llm-wrapper
docker-compose logs -f frontend
```

## License

MIT License - see LICENSE file for details.

## Support

For issues and questions:
1. Check the troubleshooting section
2. Review logs for error messages
3. Open an issue with detailed information

The combination of a powerful API backend with a modern web frontend makes this the complete solution for managing access to your Ollama and vLLM models! 