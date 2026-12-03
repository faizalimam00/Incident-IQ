import requests
import sys

BASE_URL = "http://127.0.0.1:8000/api"
UI_URL = "http://127.0.0.1:8000/api/ui/incidents"
AUTH_TOKEN = "FaizaldeletesIncident"
HEADERS = {"Authorization": f"Bearer {AUTH_TOKEN}"}

def create_incident(title):
    # We need a policy ID. Let's fetch one first.
    try:
        policies = requests.get(f"{BASE_URL}/policies/").json()
        if not policies:
            print("No policies found. Cannot create incident.")
            sys.exit(1)
        policy_id = policies[0]['id']
        
        payload = {
            "title": title,
            "description": "Test verification incident",
            "policy_id": policy_id,
            "trigger": False
        }
        res = requests.post(f"{UI_URL}/trigger", json=payload)
        res.raise_for_status()
        return res.json()['id']
    except Exception as e:
        print(f"Error creating incident: {e}")
        sys.exit(1)

def test_delete_group():
    print("1. Creating 2 incidents with title 'Test Group Verification'...")
    id1 = create_incident("Test Group Verification")
    id2 = create_incident("Test Group Verification")
    print(f"   Created IDs: {id1}, {id2}")
    
    # Verify they exist
    res = requests.get(UI_URL, params={"q": "Test Group Verification"})
    data = res.json()
    # ui/incidents returns groups. 
    # Logic: It should return 1 group with count 2.
    found = False
    for group in data:
         if group['title'] == "Test Group Verification":
             print(f"   Verified group exists with count: {group['count']}")
             if group['count'] < 2:
                 print("   WARNING: Count is less than 2. Maybe strictly grouped?")
             found = True
             break
    if not found:
        print("   ERROR: Could not find created group.")
        
    print(f"2. Deleting incident {id1} with delete_group=True...")
    res = requests.delete(f"{UI_URL}/{id1}", params={"delete_group": "true"}, headers=HEADERS)
    print(f"   Response: {res.status_code} {res.json()}")
    
    if res.status_code != 200:
        print("   FAILED: Delete request failed.")
        sys.exit(1)
        
    print("3. Verifying both are deleted...")
    res1 = requests.get(f"{UI_URL}/{id1}")
    res2 = requests.get(f"{UI_URL}/{id2}")
    
    if res1.status_code == 404 and res2.status_code == 404:
        print("   SUCCESS: Both incidents Not Found (Deleted).")
    else:
        print(f"   FAILED: One or both incidents still exist. Statuses: {res1.status_code}, {res2.status_code}")

if __name__ == "__main__":
    test_delete_group()
