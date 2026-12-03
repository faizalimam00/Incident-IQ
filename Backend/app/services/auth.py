import secrets
import hashlib
from datetime import datetime, timedelta
from typing import Optional
import jwt
from passlib.context import CryptContext

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# JWT Configuration
SECRET_KEY = "your-secret-key-change-in-production"  # TODO: Move to environment variable
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 24 hours

def generate_token() -> str:
    """Generates a secure random token."""
    return secrets.token_urlsafe(32)

def hash_token(token: str) -> str:
    """Hashes the token for storage."""
    return hashlib.sha256(token.encode()).hexdigest()

def verify_token(token: str, hashed_token: str) -> bool:
    """Verifies a token against its hash."""
    return hash_token(token) == hashed_token

# Password functions
def hash_password(password: str) -> str:
    """Hashes a password using bcrypt. Truncates to 72 bytes due to bcrypt limitation."""
    # bcrypt has a maximum password length of 72 bytes
    truncated_password = password.encode('utf-8')[:72].decode('utf-8', errors='ignore')
    return pwd_context.hash(truncated_password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a password against its hash. Truncates to 72 bytes due to bcrypt limitation."""
    # bcrypt has a maximum password length of 72 bytes
    truncated_password = plain_password.encode('utf-8')[:72].decode('utf-8', errors='ignore')
    return pwd_context.verify(truncated_password, hashed_password)

# JWT functions
def create_access_token(user_id: str, email: str, role: str, expires_delta: Optional[timedelta] = None) -> str:
    """Creates a JWT access token."""
    to_encode = {"sub": user_id, "email": email, "role": role}
    
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def verify_access_token(token: str) -> Optional[dict]:
    """Verifies and decodes a JWT access token."""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None
