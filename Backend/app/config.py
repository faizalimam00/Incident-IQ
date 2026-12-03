import os
from dotenv import load_dotenv

load_dotenv(override=True)

TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID")
TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN")
BASE_URL = os.getenv("BASE_URL", "http://localhost:8000") 
BOLTIC_WEBHOOK_URL = os.getenv("BOLTIC_WEBHOOK_URL")
DEFAULT_TWILIO_FROM = os.getenv("DEFAULT_TWILIO_FROM", "+15550000000")

if TWILIO_ACCOUNT_SID:
    print(f"Loaded Twilio SID: {TWILIO_ACCOUNT_SID[:5]}...{TWILIO_ACCOUNT_SID[-4:]}")

if not BOLTIC_WEBHOOK_URL:
    print("Warning: BOLTIC_WEBHOOK_URL not set. Incidents will not trigger workflows.")
