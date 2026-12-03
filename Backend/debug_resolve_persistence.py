
from app.database import SessionLocal
from app import models
from app.routers.api_ui_incidents import resolve_incident_group, ResolveGroupPayload

# Setup
db = SessionLocal()

# 1. Create a dummy incident
title = "Persistence Test 123"
print(f"Creating incident '{title}'...")
inc = models.Incident(
    title=title,
    description="Test description",
    policy_id="default-policy-id", # Assuming this exists or is not strict FK if string
    status=models.IncidentStatus.NEW
)
db.add(inc)
db.commit()
print(f"Created Incident ID: {inc.id}")

# 2. Verify it is NEW
inc = db.query(models.Incident).filter(models.Incident.id == inc.id).first()
print(f"Status before resolve: {inc.status}")

# 3. Call Resolve Group
print("Calling resolve_incident_group...")
payload = ResolveGroupPayload(title=title)
resolve_incident_group(payload, db)

# 4. Verify it is RESOLVED
db.expire_all() # Clear cache
inc = db.query(models.Incident).filter(models.Incident.id == inc.id).first()
print(f"Status after resolve: {inc.status}")

if inc.status == models.IncidentStatus.RESOLVED:
    print("✅ Persistence Confirmed.")
else:
    print("❌ Persistence FAILED.")

# Cleanup
db.delete(inc)
db.commit()
db.close()
