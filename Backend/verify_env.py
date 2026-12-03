
import os
from dotenv import load_dotenv
import requests

# Force reload of .env
load_dotenv(override=True)

BASE_URL = os.getenv("BASE_URL")
print(f"Loaded BASE_URL: {BASE_URL}")

if not BASE_URL:
    print("❌ BASE_URL is not set!")
    exit(1)

if "localhost" in BASE_URL or "127.0.0.1" in BASE_URL:
    print("⚠️ BASE_URL is pointing to localhost. Twilio cannot reach this!")
else:
    print("✅ BASE_URL looks public.")

# Test Reachability
try:
    print(f"Testing connectivity to {BASE_URL}/docs ...")
    res = requests.get(f"{BASE_URL}/docs", timeout=5)
    print(f"Status Code: {res.status_code}")
    if res.status_code == 200:
        print("✅ Ngrok tunnel is active and reachable.")
    else:
        print(f"⚠️ Ngrok tunnel returned status {res.status_code}.")
except Exception as e:
    print(f"❌ Failed to reach ngrok tunnel: {e}")
    print("Is ngrok running?")
