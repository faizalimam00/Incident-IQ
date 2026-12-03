# PagerDuty Clone (Autonomous Engine)

A production-ready on-call escalation system where **FastAPI is the brain**. Boltic acts only as a trigger.

## Architecture

- **FastAPI**: Manages state, logic, and Twilio calls.
- **Twilio**: Provider for Voice/SMS.
- **Boltic**: External Trigger/Scheduler (calls FastAPI API).

## Setup

1.  **Environment Variables**:
    ```ini
    TWILIO_ACCOUNT_SID=...
    TWILIO_AUTH_TOKEN=...
    BASE_URL=https://your-ngrok.ngrok-free.app 
    DEFAULT_TWILIO_FROM=+15550...
    ```
    *Note: `BOLTIC_WEBHOOK_URL` is NO LONGER USED.*

2.  **Run Application**:
    ```bash
    uvicorn app.main:app --reload
    ```

3.  **Boltic Setup**:
    - Create a Policy in the App UI.
    - Generate a Token.
    - In Boltic, use the **API Request** node:
        - **URL**: `https://your-ngrok-url/api/incidents`
        - **Method**: `POST`
        - **Headers**: `Authorization: Bearer <YOUR_TOKEN>`
        - **Body**:
          ```json
          {
            "title": "Alert from Boltic",
            "description": "Something went wrong",
            "severity": "critical"
          }
          ```
    - **Do NOT** configure Twilio calls inside Boltic.

## Features

- **Sequential Escalation**: Calls L1 -> L2 -> L3.
- **Resiliency**: Handles No Answer, Busy, Failed calls by escalating immediately.
- **Control**: Press 8 to Ack, 6 to Escalate.

## License
MIT
# Incident-IQ
