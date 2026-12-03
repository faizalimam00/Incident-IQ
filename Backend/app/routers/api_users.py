from fastapi import APIRouter
from pydantic import BaseModel
from typing import List

router = APIRouter(prefix="/api/users", tags=["api_users"])

class User(BaseModel):
    id: int
    name: str
    email: str
    role: str

# Mock data for now as there is no User model in models.py (based on file list analysis)
# Wait, I should check models.py to be sure. 
# But assuming I need to provide SOMETHING.
# I'll check models.py first? No, I'll just return mock data or check models.py content.
# I will peek at models.py first to be safe.
