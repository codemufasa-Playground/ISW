# Azure AD Integration Setup Guide

This guide will help you configure Azure AD authentication for your LLM Wrapper API.

## Prerequisites

- Azure AD tenant with admin access
- An Azure subscription (free tier is sufficient)
- Your LLM Wrapper application running

## Step 1: Register Your Application in Azure AD

1. **Navigate to Azure Portal**
   - Go to [Azure Portal](https://portal.azure.com/)
   - Sign in with your Azure AD admin account

2. **Register New Application**
   - Go to **Azure Active Directory** > **App registrations**
   - Click **"New registration"**
   - Fill in the application details:
     - **Name**: `LLM Wrapper API`
     - **Supported account types**: Choose based on your needs (single tenant recommended)
     - **Redirect URI**: 
       - Platform: `Web`
       - URI: `http://localhost:3001/auth/callback` (for development)
       - For production: `https://yourdomain.com/auth/callback`

3. **Note the Application Details**
   After registration, copy these values from the **Overview** page:
   - **Application (client) ID** - This is your `AZURE_CLIENT_ID`
   - **Directory (tenant) ID** - This is your `AZURE_TENANT_ID`

## Step 2: Create Client Secret

1. **Generate Client Secret**
   - In your app registration, go to **Certificates & secrets**
   - Click **"New client secret"**
   - Add a description: `LLM Wrapper Secret`
   - Choose expiration period (24 months recommended)
   - Click **"Add"**

2. **Copy the Secret Value**
   - **Important**: Copy the secret **value** immediately (not the ID)
   - This is your `AZURE_CLIENT_SECRET`
   - You won't be able to see this value again!

## Step 3: Configure API Permissions

1. **Add Required Permissions**
   - Go to **API permissions**
   - Click **"Add a permission"**
   - Select **Microsoft Graph** > **Delegated permissions**
   - Add these permissions:
     - `User.Read` (should be added by default)

2. **Grant Admin Consent** (if required)
   - Click **"Grant admin consent for [your tenant]"**
   - Confirm the action

## Step 4: Configure Your Application

### Backend Configuration

Create or update your `.env` file in the project root:

```bash
# Database Configuration
MONGODB_URL=mongodb://mongodb:27017
MONGODB_DATABASE=llm_wrapper

# Model Endpoints
OLLAMA_BASE_URL=http://localhost:11434
VLLM_BASE_URL=http://localhost:8000

# Security
SECRET_KEY=your-super-secret-jwt-key-change-this-in-production
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_HOURS=24

# Rate Limiting
REDIS_URL=redis://redis:6379
DEFAULT_HOURLY_RATE_LIMIT=100

# Azure AD Configuration - REPLACE WITH YOUR ACTUAL VALUES
AZURE_CLIENT_ID=your-application-client-id-here
AZURE_CLIENT_SECRET=your-client-secret-value-here
AZURE_TENANT_ID=your-tenant-id-here
AZURE_AUTHORITY=https://login.microsoftonline.com/
AZURE_SCOPES=["User.Read"]

# Admin Configuration
ADMIN_EMAIL=admin@test.com

# Server Configuration
HOST=0.0.0.0
PORT=8080
DEBUG=false
```

### Frontend Configuration

Create `frontend/.env.local`:

```bash
# Frontend Environment Variables
NEXT_PUBLIC_API_BASE_URL=http://localhost:8080

# Azure AD Configuration - REPLACE WITH YOUR ACTUAL VALUES
NEXT_PUBLIC_AZURE_CLIENT_ID=your-application-client-id-here
NEXT_PUBLIC_AZURE_TENANT_ID=your-tenant-id-here
```

## Step 5: Restart and Test

1. **Restart Your Services**
   ```bash
   docker-compose down
   docker-compose up -d
   ```

2. **Test the Authentication**
   - Open your browser to `http://localhost:3001`
   - Click "Sign in with Azure AD"
   - You should be redirected to Microsoft login
   - After successful login, you'll be redirected back to your dashboard

## Step 6: Production Deployment

### Update Redirect URIs

For production deployment:

1. **Update App Registration**
   - Go back to your Azure app registration
   - Navigate to **Authentication**
   - Add your production redirect URI:
     - `https://yourdomain.com/auth/callback`
   - Save the changes

2. **Update Environment Variables**
   - Update `NEXT_PUBLIC_API_BASE_URL` to your production API URL
   - Ensure all Azure AD configuration is correctly set

### Security Considerations

- **Keep secrets secure**: Never commit `.env` files to version control
- **Use HTTPS**: Always use HTTPS in production
- **Secret rotation**: Regularly rotate your client secrets
- **Least privilege**: Only request the minimum required permissions

## Troubleshooting

### Common Issues

1. **"Invalid redirect URI" error**
   - Verify the redirect URI in Azure matches exactly: `http://localhost:3001/auth/callback`
   - Ensure there are no trailing slashes or extra characters

2. **"Application not found" error**
   - Double-check your `AZURE_CLIENT_ID` is correct
   - Ensure the application is registered in the correct tenant

3. **"Unauthorized client" error**
   - Verify your `AZURE_CLIENT_SECRET` is correct and not expired
   - Check that the secret was copied immediately after creation

4. **"User not found" error**
   - Ensure the user exists in your Azure AD tenant
   - Check that the user has permission to sign in to applications

### Testing Azure AD Configuration

You can test your Azure AD setup using these endpoints:

```bash
# Test authorization URL generation
curl "http://localhost:8080/auth/azure/login"

# Check if the backend can reach Microsoft Graph (requires valid token)
# This will be tested automatically during the login flow
```

## Admin User Setup

The system will automatically create regular users when they sign in via Azure AD. To make a user an admin:

1. **Sign in once** with the user account via Azure AD
2. **Access the database** and update the user record:
   ```bash
   docker exec models-mongodb-1 mongosh llm_wrapper --eval 'db.users.updateOne({"email": "admin@yourcompany.com"}, {"$set": {"is_admin": true, "hourly_rate_limit": 1000}})'
   ```

Replace `admin@yourcompany.com` with the actual email address of your admin user.

## Support

If you encounter issues:
1. Check the backend logs: `docker-compose logs llm-wrapper`
2. Check the frontend logs: `docker-compose logs frontend`
3. Verify your Azure AD configuration matches this guide
4. Ensure all environment variables are correctly set 