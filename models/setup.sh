#!/bin/bash

# LLM Wrapper API Setup Script
set -e

echo "🚀 LLM Wrapper API Setup"
echo "========================"

# Function to check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Check prerequisites
echo "📋 Checking prerequisites..."

if ! command_exists docker; then
    echo "❌ Docker is not installed. Please install Docker first."
    exit 1
fi

if ! command_exists docker-compose; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

echo "✅ Prerequisites satisfied"

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "📄 Creating .env file..."
    
    # Generate a random secret key
    SECRET_KEY=$(openssl rand -base64 32 2>/dev/null || python3 -c "import secrets; print(secrets.token_urlsafe(32))" 2>/dev/null || echo "CHANGE-THIS-SECRET-KEY-$(date +%s)")
    
    cat > .env << EOF
# LLM Service URLs (Update these with your actual Ollama and vLLM endpoints)
OLLAMA_BASE_URL=http://host.docker.internal:11434
VLLM_BASE_URL=http://host.docker.internal:8000

# Database Configuration
MONGO_ROOT_USERNAME=admin
MONGO_ROOT_PASSWORD=secure_password_123

# Security (Generated automatically)
SECRET_KEY=${SECRET_KEY}
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=admin123

# Rate Limiting
DEFAULT_HOURLY_RATE_LIMIT=100

# Optional Admin Tools
MONGOEXPRESS_LOGIN=admin
MONGOEXPRESS_PASSWORD=pass

# Development
DEBUG=false
EOF
    
    echo "✅ .env file created with random secret key"
    echo "⚠️  Please update OLLAMA_BASE_URL and VLLM_BASE_URL in .env if needed"
    echo "⚠️  Please change ADMIN_PASSWORD in .env for production use"
else
    echo "📄 .env file already exists"
fi

# Ask user if they want to start with admin tools
echo ""
read -p "🔧 Do you want to start with admin tools (MongoDB Express & Redis Commander)? [y/N]: " -n 1 -r
echo ""

if [[ $REPLY =~ ^[Yy]$ ]]; then
    COMPOSE_COMMAND="docker-compose --profile tools up -d"
else
    COMPOSE_COMMAND="docker-compose up -d"
fi

# Build and start services
echo "🏗️  Building and starting services..."
eval $COMPOSE_COMMAND

# Wait for services to be ready
echo "⏳ Waiting for services to start..."
sleep 10

# Test health endpoint
echo "🏥 Testing API health..."
for i in {1..30}; do
    if curl -s http://localhost:8080/health > /dev/null 2>&1; then
        echo "✅ API is healthy!"
        break
    else
        echo "⏳ Waiting for API to be ready... ($i/30)"
        sleep 2
    fi
done

# Check if API is responding
if ! curl -s http://localhost:8080/health > /dev/null 2>&1; then
    echo "❌ API health check failed. Check logs:"
    echo "   docker-compose logs llm-wrapper"
    exit 1
fi

echo ""
echo "🎉 LLM Wrapper API is ready!"
echo ""
echo "📍 Service URLs:"
echo "   • API Documentation: http://localhost:8080/docs"
echo "   • Health Check:      http://localhost:8080/health"
echo "   • API Info:          http://localhost:8080/info"

if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo ""
    echo "🔧 Admin Tools:"
    echo "   • MongoDB Express:   http://localhost:8081"
    echo "   • Redis Commander:   http://localhost:8082"
fi

echo ""
echo "🔑 Default Admin Credentials:"
echo "   • Email:    admin@example.com"
echo "   • Password: admin123"
echo "   ⚠️  Please change these in production!"

echo ""
echo "📚 Next Steps:"
echo "1. Visit http://localhost:8080/docs to explore the API"
echo "2. Register a user account"
echo "3. Create an API key"
echo "4. Test the LLM endpoints"
echo ""
echo "🧪 Test the API with: python3 test_api.py"
echo ""
echo "📋 Useful Commands:"
echo "   • View logs:     docker-compose logs -f"
echo "   • Stop services: docker-compose down"
echo "   • Restart:       docker-compose restart"
echo ""
echo "Happy coding! 🚀" 