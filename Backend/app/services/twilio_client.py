from twilio.rest import Client
from twilio.twiml.voice_response import VoiceResponse, Gather
from app.config import TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN
import ssl
import urllib3

# Disable SSL warnings (development only)
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

# Fix SSL certificate verification issue on macOS
def get_twilio_client():
    # Re-import to ensure fresh values if reload happening, or just use os.getenv
    import os
    sid = os.getenv("TWILIO_ACCOUNT_SID")
    token = os.getenv("TWILIO_AUTH_TOKEN")
    
    if not sid or not token:
        print("Twilio credentials missing in env.")
        return None
    
    print(f"Initializing Twilio Client with SID: {sid[:5]}...{sid[-4:]}")
    
    try:
        # Create custom HTTP client that bypasses SSL verification (development only)
        from twilio.http.http_client import TwilioHttpClient
        import requests
        
        class CustomHttpClient(TwilioHttpClient):
            def __init__(self):
                super().__init__()
                
            def request(self, method, url, params=None, data=None, headers=None, auth=None, timeout=None, allow_redirects=False):
                # Disable SSL verification for development
                session = requests.Session()
                session.verify = False
                
                response = session.request(
                    method=method,
                    url=url,
                    params=params,
                    data=data,
                    headers=headers,
                    auth=auth,
                    timeout=timeout,
                    allow_redirects=allow_redirects
                )
                return response
        
        http_client = CustomHttpClient()
        return Client(sid, token, http_client=http_client)
    except Exception as e:
        print(f"Warning: Could not initialize Twilio client: {e}")
        print("Falling back to mock mode")
        return None

# Initialize client (will use env vars now)
client = get_twilio_client()

def normalize_phone_number(phone: str) -> str:
    """
    Normalize phone number to E.164 format.
    Handles Indian phone numbers by adding +91 prefix.
    """
    if not phone:
        return phone
    
    # Remove any whitespace and common separators
    phone = phone.strip().replace(" ", "").replace("-", "").replace("(", "").replace(")", "")
    
    # If already has country code, return as-is
    if phone.startswith("+"):
        return phone
    
    # If it's a 10-digit Indian number, add +91
    if len(phone) == 10 and phone.isdigit():
        return f"+91{phone}"
    
    # If it starts with 91 and is 12 digits total, add +
    if phone.startswith("91") and len(phone) == 12:
        return f"+{phone}"
    
    # Default: assume US number if it's 10 digits and doesn't match Indian pattern
    # This is a fallback - ideally all numbers should be stored with country code
    if len(phone) == 10 and phone.isdigit():
        return f"+1{phone}"
    
    # Return as-is if we can't determine format
    return phone if phone.startswith("+") else f"+{phone}"


def make_call(to_number: str, from_number: str, webhook_url: str, status_callback_url: str, timeout: int = 30):
    global client
    # Refresh client if it's None or we want to be sure? 
    # For now, just check if it exists.
    if not client:
        # Try to init one more time
        client = get_twilio_client()
        
    if not client:
        print("Mock: Twilio client not initialized. Call would be sent to", to_number)
        return "mock_sid"
    
    # Normalize phone numbers to E.164 format
    to_number = normalize_phone_number(to_number)
    from_number = normalize_phone_number(from_number)
    
    print(f"Initiating call to {to_number} from {from_number}...")
    
    try:
        call = client.calls.create(
            to=to_number,
            from_=from_number,
            url=webhook_url,
            status_callback=status_callback_url,
            status_callback_event=['initiated', 'ringing', 'answered', 'completed', 'busy', 'failed', 'no-answer'],
            timeout=timeout
        )
        print(f"Call initiated successfully. SID: {call.sid}")
        return call.sid
    except Exception as e:
        print(f"Error making call: {e}")
        return None

def generate_incident_twiml(incident_description: str, action_url: str, dtmf_timeout: int = 15):
    response = VoiceResponse()
    gather = Gather(num_digits=1, action=action_url, method="POST", timeout=dtmf_timeout)
    gather.say(f"PagerDuty Alert. {incident_description}. Press 8 to acknowledge. Press 6 to escalate.")
    response.append(gather)
    # If no input, redirect back to action_url (empty digits) or just hangup?
    # Better to say "No input received" and let the logic handle the timeout (status callback will strictly handle it, or we can explicit redirect)
    # The gather timeout will not trigger 'action' if nothing is pressed, it just falls through.
    response.redirect(action_url) # Redirect to action URL with no digits to signal timeout
    return str(response)

def generate_ack_twiml():
    response = VoiceResponse()
    response.say("Incident acknowledged. Goodbye.")
    response.hangup()
    return str(response)

def generate_escalated_twiml():
    response = VoiceResponse()
    response.say("Incident escalated. Calling the next level.")
    response.hangup()
    return str(response)
