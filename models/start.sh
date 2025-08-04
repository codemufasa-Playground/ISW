#!/bin/bash

# LLM Wrapper Quick Start Script
set -e

echo "🚀 LLM Wrapper - Quick Start"
echo "============================="
echo ""

# Check if .env exists, if not run setup
if [ ! -f .env ]; then
    echo "📄 No .env file found. Running setup..."
    ./setup.sh
else
    echo "📄 .env file found, using existing configuration"
fi

echo ""
echo "🏗️  Starting all services..."
echo ""

# Start services
docker-compose up -d --build

echo ""
echo "⏳ Waiting for services to be ready..."

# Wait for backend
echo "   Waiting for backend..."
for i in {1..60}; do
    if curl -s http://localhost:8080/health > /dev/null 2>&1; then
        echo "   ✅ Backend is ready!"
        break
    elif [ $i -eq 60 ]; then
        echo "   ❌ Backend failed to start. Check logs: docker-compose logs llm-wrapper"
        exit 1
    fi
    sleep 2
done

# Wait for frontend
echo "   Waiting for frontend..."
for i in {1..60}; do
    if curl -s http://localhost:3000 > /dev/null 2>&1; then
        echo "   ✅ Frontend is ready!"
        break
    elif [ $i -eq 60 ]; then
        echo "   ❌ Frontend failed to start. Check logs: docker-compose logs frontend"
        exit 1
    fi
    sleep 2
done

echo ""
echo "🎉 All services are ready!"
echo ""
echo "📍 Access Points:"
echo "   🖥️  Web Interface:     http://localhost:3000"
echo "   📚 API Documentation: http://localhost:8080/docs"
echo "   🏥 Health Check:      http://localhost:8080/health"
echo ""
echo "🔑 Default Admin Login:"
echo "   📧 Email:    admin@example.com"
echo "   🔒 Password: admin123"
echo "   ⚠️  Please change these credentials after first login!"
echo ""
echo "📚 Next Steps:"
echo "   1. Visit http://localhost:3000 to access the web interface"
echo "   2. Create a user account or login as admin"
echo "   3. Generate API keys through the dashboard"
echo "   4. Start using the LLM endpoints!"
echo ""
echo "🔧 Useful Commands:"
echo "   📋 View logs:     docker-compose logs -f"
echo "   ⏹️  Stop services: docker-compose down"
echo "   🔄 Restart:       docker-compose restart"
echo "   🧪 Test API:      python3 test_api.py"
echo ""
echo "🚀 Happy coding!" 