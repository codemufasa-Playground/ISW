"""Azure AD authentication service for Microsoft Graph integration."""

import logging
from typing import Optional, Dict, Any
import msal
import httpx
from .config import settings

logger = logging.getLogger(__name__)


class AzureADService:
    """Service for Azure AD authentication and user information retrieval."""
    
    def __init__(self):
        self.client_id = settings.azure_client_id
        self.client_secret = settings.azure_client_secret
        self.tenant_id = settings.azure_tenant_id
        self.authority = f"{settings.azure_authority}{self.tenant_id}"
        self.scopes = settings.azure_scopes
        
        # Create MSAL confidential client application
        self.app = msal.ConfidentialClientApplication(
            client_id=self.client_id,
            client_credential=self.client_secret,
            authority=self.authority
        )
    
    def get_authorization_url(self, redirect_uri: str, state: str = None) -> str:
        """Generate authorization URL for Azure AD OAuth flow."""
        auth_url = self.app.get_authorization_request_url(
            scopes=self.scopes,
            redirect_uri=redirect_uri,
            state=state
        )
        return auth_url
    
    async def get_token_from_code(self, code: str, redirect_uri: str) -> Optional[Dict[str, Any]]:
        """Exchange authorization code for access token."""
        try:
            result = self.app.acquire_token_by_authorization_code(
                code=code,
                scopes=self.scopes,
                redirect_uri=redirect_uri
            )
            
            if "access_token" in result:
                return result
            else:
                logger.error(f"Failed to acquire token: {result.get('error_description', 'Unknown error')}")
                return None
                
        except Exception as e:
            logger.error(f"Error acquiring token: {str(e)}")
            return None
    
    async def get_user_info(self, access_token: str) -> Optional[Dict[str, Any]]:
        """Get user information from Microsoft Graph API."""
        try:
            headers = {
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json"
            }
            
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    "https://graph.microsoft.com/v1.0/me",
                    headers=headers
                )
                
                if response.status_code == 200:
                    user_data = response.json()
                    return {
                        "id": user_data.get("id"),
                        "email": user_data.get("mail") or user_data.get("userPrincipalName"),
                        "name": user_data.get("displayName"),
                        "given_name": user_data.get("givenName"),
                        "family_name": user_data.get("surname")
                    }
                else:
                    logger.error(f"Failed to get user info: {response.status_code} - {response.text}")
                    return None
                    
        except Exception as e:
            logger.error(f"Error getting user info: {str(e)}")
            return None
    
    async def validate_token(self, access_token: str) -> bool:
        """Validate if the access token is still valid."""
        try:
            user_info = await self.get_user_info(access_token)
            return user_info is not None
        except Exception:
            return False


# Global Azure AD service instance
azure_ad_service = AzureADService() 