from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app import models, schemas
from sqlalchemy import func
from datetime import datetime, timedelta

router = APIRouter(prefix="/api", tags=["api"])

@router.get("/dashboard")
def get_dashboard_data(
    days: int = 7,
    status: str = None,
    db: Session = Depends(get_db)
):
    # Time window
    start_date = datetime.utcnow() - timedelta(days=days)
    
    # Base query for incidents within time window (for some KPIs)
    incidents_query = db.query(models.Incident).filter(models.Incident.created_at >= start_date)
    
    # Apply status filter if provided (affects recent activity primarily, but let's see)
    # Actually, for the dashboard, KPIs usually show specific states "Active", "Acked", etc. regardless of filter?
    # Or should the filter apply to everything?
    # "Active Incidents" usually means CURRENTLY running options.
    # "Incidents (7d)" implies time range.
    
    # Let's make the filter apply to:
    # 1. "Incidents (Xd)" -> count of incidents created in X days.
    # 2. "Recent Activity" -> list of incidents (filtered by status if provided).
    # 3. "Currently Running" -> probably should remain "Active" (Triggered/Acked) regardless of time, OR constrained by time? 
    #    Standard practice: "Active" is snapshot of NOW. "History" is filtered by time.
    
    # Let's follow this logic:
    # Top Cards:
    # - Active Incidents: CURRENT active (Triggered/Acked) - Global snapshot.
    # - Incidents (Xd): Count of incidents in last X days.
    # - Acknowledged: Current ACKNOWLEDGED count - Global snapshot.
    # - Policies: Global count.
    
    # Recent Activity List:
    # - Filtered by Time Window AND Status (if provided).
    
    today = datetime.utcnow()
    
    today = datetime.utcnow()
    
    # Helper to apply status filter
    def apply_status_filter(query, status_filter):
        if not status_filter or status_filter == "ALL":
            return query
            
        if status_filter == "TRIGGERED":
             return query.filter(
                 models.Incident.status.in_([models.IncidentStatus.NEW, models.IncidentStatus.CALLING, models.IncidentStatus.FAILED]),
                 models.Incident.is_silenced == False
             )
        elif status_filter == "SILENCED":
            return query.filter(
                models.Incident.is_silenced == True,
                models.Incident.status != models.IncidentStatus.RESOLVED
            )
        else:
             return query.filter(models.Incident.status == status_filter)

    # Helper to count with filters
    def count_with_filter(base_q, status_val):
        q = base_q
        if status_val == "SILENCED":
            return q.filter(models.Incident.is_silenced == True, models.Incident.status != models.IncidentStatus.RESOLVED).count()
        elif status_val == "TRIGGERED":
             return q.filter(
                 models.Incident.status.in_([models.IncidentStatus.NEW, models.IncidentStatus.CALLING, models.IncidentStatus.FAILED]),
                 models.Incident.is_silenced == False
             ).count()
        elif status_val == "ACKNOWLEDGED":
             return q.filter(models.Incident.status == models.IncidentStatus.ACKNOWLEDGED).count()
        elif status_val == "RESOLVED":
             return q.filter(models.Incident.status == models.IncidentStatus.RESOLVED).count()
        return 0

    # 1. Incident Trends (Line Chart)
    trend_data = []
    
    if days == 1:
        # HOURLY Aggregation for Last 24 Hours
        now_hour = datetime.utcnow().replace(minute=0, second=0, microsecond=0)
        start_time = now_hour - timedelta(hours=23)
        
        for i in range(24):
            current_window_start = start_time + timedelta(hours=i)
            next_window_start = current_window_start + timedelta(hours=1)
            
            # Label: HH:00 (e.g. 14:00)
            ist_time = current_window_start + timedelta(hours=5, minutes=30)
            hourly_label = ist_time.strftime("%H:%M")
            
            q = db.query(models.Incident).filter(
                models.Incident.created_at >= current_window_start,
                models.Incident.created_at < next_window_start
            )
            # Apply global filter first (e.g. if we only want to see Triggered incidents, the graph should reflect that)
            q = apply_status_filter(q, status)
            
            # Since q is a query object, we can't easily deep copy it for sub-filtering in SQLAlchemy without re-constructing.
            # However, count_with_filter adds filters to the existing query object. 
            # If we pass `q` to count_with_filter, it returns `q.filter(...)`. 
            # This is fine because `q.filter()` returns a NEW query object, it doesn't mutate `q` in place for immutable operators.
            
            c_triggered = count_with_filter(q, "TRIGGERED")
            c_silenced = count_with_filter(q, "SILENCED")
            c_acked = count_with_filter(q, "ACKNOWLEDGED")
            c_resolved = count_with_filter(q, "RESOLVED")
            
            trend_data.append({
                "date": hourly_label, 
                "TRIGGERED": c_triggered,
                "SILENCED": c_silenced,
                "ACKNOWLEDGED": c_acked,
                "RESOLVED": c_resolved,
                "count": c_triggered + c_silenced + c_acked + c_resolved # Total for tooltip or scaling
            })
            
    else:
        # DAILY Aggregation for > 24 Hours
        today_date = datetime.utcnow().date()
        start_date_trends = today_date - timedelta(days=days - 1)
        
        for i in range(days):
            date = start_date_trends + timedelta(days=i)
            date_label = date.strftime("%b %d")
            
            next_day = datetime(date.year, date.month, date.day) + timedelta(days=1)
            current_day_start = datetime(date.year, date.month, date.day)
            
            q = db.query(models.Incident).filter(
                models.Incident.created_at >= current_day_start,
                models.Incident.created_at < next_day
            )
            q = apply_status_filter(q, status)
            
            c_triggered = count_with_filter(q, "TRIGGERED")
            c_silenced = count_with_filter(q, "SILENCED")
            c_acked = count_with_filter(q, "ACKNOWLEDGED")
            c_resolved = count_with_filter(q, "RESOLVED")
            
            trend_data.append({
                "date": date_label, 
                "TRIGGERED": c_triggered,
                "SILENCED": c_silenced,
                "ACKNOWLEDGED": c_acked,
                "RESOLVED": c_resolved,
                "count": c_triggered + c_silenced + c_acked + c_resolved
            })

    # 2. Status Distribution (Donut Chart)
    # This must also be filtered by time window and status (if applied)
    # If status filter is applied, the pie chart shows breakdown of THAT status (e.g. 100% Triggered)
    # But usually pie chart shows ALL statuses to show context. 
    # However, user said "even after choosing triggered all status are showing". 
    # This implies they WANT the charts to strictly follow the filter.
    
    status_query = db.query(models.Incident.status, func.count(models.Incident.id))
    status_query = status_query.filter(models.Incident.created_at >= start_date)
    status_query = apply_status_filter(status_query, status)
    status_counts = status_query.group_by(models.Incident.status).all()
    
    # We need to manually handle SILENCED count for the chart if we want it as a separate slice
    # But database stores status. Silenced is a flag. 
    # If we want "Silenced" as a slice in the pie chart:
    # We should probably run separate counts if we want to synthesize a "Silenced" slice.
    # OR, we just return the raw status distribution and let frontend handle it? 
    # But frontend just maps colors.
    # Let's clean up the distribution to match user expectations (Triggered, Ack, Resolved, Silenced)
    
    # Better approach: Calculate counts for the 4 categories manually
    base_pie_query = db.query(models.Incident).filter(models.Incident.created_at >= start_date)
    base_pie_query = apply_status_filter(base_pie_query, status)
    
    # We can't easily group_by if we are mixing status column and boolean flag. 
    # Let's just fetch all valid incidents in window (and filtered) and aggregate in python (inefficient if huge, but fine for dashboard)
    # OR run 4 queries. 4 queries is safer.
    
    # Actually, if we use apply_status_filter, query is already narrowed.
    # If status="TRIGGERED", query only returns triggered. piezo will have 1 slice.
    # IF status="ALL", we want 4 slices.
    
    dist_data = []
    
    # If filter is specific, we only get that. 
    # But for "ALL", we want to separate Silenced from Triggered.

    # Base query for distribution (just time filtered)
    # Use the 'status' argument to determine if we show all slices or just one
    dist_base = db.query(models.Incident).filter(models.Incident.created_at >= start_date)
    # Note: We DON'T apply 'status' filter to dist_base immediately if we want to show other slices? 
    # No, if user filters "Triggered", they usually want to see stats FOR Triggered. 
    # Pie chart of "Triggered" incidents... is just 100% Triggered.
    # The user complaint "even after choosing triggered all status are showing" implies the filter WAS NOT WORKING.
    # So if I fix the filter, the pie chart will just show Triggered. That is correct behavior for a filter.
    
    dist_base = apply_status_filter(dist_base, status)
    
    # Now we just group by status? But we have the Silenced overlap.
    # Let's just do manual counts of the result set for the 4 categories.
    # Since apply_status_filter already handles the inclusion/exclusion logic:
    # If status="TRIGGERED", apply_status_filter excludes silenced. So count_with_filter(dist_base, "SILENCED") will be 0.
    
    # Wait, if we use Dist Base = Filtered Query, then:
    # Triggered Count = count active in Dist Base
    # Silenced Count = count silenced in Dist Base
    # This works.
    
    # We unfortunately need to iterate or run sub-queries because 'is_silenced' gets mixed with 'status'.
    # Running 4 filtered counts on the already-filtered base seems safest to get accurate "View" of data.
    
    c_triggered = count_with_filter(dist_base, "TRIGGERED")
    c_silenced = count_with_filter(dist_base, "SILENCED")
    c_acked = count_with_filter(dist_base, "ACKNOWLEDGED")
    c_resolved = count_with_filter(dist_base, "RESOLVED")
    
    status_distribution = []
    if c_triggered > 0: status_distribution.append({"name": "TRIGGERED", "value": c_triggered})
    if c_silenced > 0: status_distribution.append({"name": "SILENCED", "value": c_silenced})
    if c_acked > 0: status_distribution.append({"name": "ACKNOWLEDGED", "value": c_acked})
    if c_resolved > 0: status_distribution.append({"name": "RESOLVED", "value": c_resolved})

    
    # 3. Severity Distribution (Bar Chart)
    # Also needs to respect the filter
    sev_query = db.query(models.Incident.severity, func.count(models.Incident.id))
    sev_query = sev_query.filter(models.Incident.created_at >= start_date)
    sev_query = apply_status_filter(sev_query, status)
    severity_counts = sev_query.group_by(models.Incident.severity).all()
    
    severity_distribution = [{"name": s[0] if s[0] else "Unknown", "value": s[1]} for s in severity_counts]

    # KPIs
    # Active Incidents (Global)
    # Active Incidents (Global)
    total_running = db.query(models.Incident).filter(
        models.Incident.status.in_([models.IncidentStatus.NEW, models.IncidentStatus.CALLING, models.IncidentStatus.FAILED, models.IncidentStatus.ACKNOWLEDGED]),
        models.Incident.status != models.IncidentStatus.RESOLVED
    ).count()
    
    # Incidents in Period (Time Window)
    total_time_window = db.query(models.Incident).filter(models.Incident.created_at >= start_date).count()
    
    # Acknowledged (Global)
    total_acked = db.query(models.Incident).filter(models.Incident.status == models.IncidentStatus.ACKNOWLEDGED).count()
    
    # Policies (Global)
    total_policies = db.query(models.EscalationPolicy).count()
    
    # Silenced (Global Active)
    total_silenced = db.query(models.Incident).filter(
        models.Incident.is_silenced == True,
        models.Incident.status != models.IncidentStatus.RESOLVED
    ).count()
    
    # Recent Activity Query
    recent_query = db.query(models.Incident)
    recent_query = recent_query.filter(models.Incident.created_at >= start_date)
    recent_query = apply_status_filter(recent_query, status)
    recent_incidents = recent_query.order_by(models.Incident.created_at.desc()).limit(20).all()

    return {
        "kpis": {
            "running": total_running,
            "total_7d": total_time_window, 
            "acked": total_acked,
            "policies": total_policies,
            "silenced": total_silenced
        },
        "charts": {
            "trends": trend_data,
            "status_distribution": status_distribution,
            "severity_distribution": severity_distribution
        },
        "recent_incidents": recent_incidents
    }

@router.get("/stats/summary")
def get_stats_summary(db: Session = Depends(get_db)):
    """Lightweight endpoint for polling active incident counts"""
    # Count Active (active + acked + new)
    active_count = db.query(models.Incident).filter(
        models.Incident.status.notin_([models.IncidentStatus.RESOLVED, models.IncidentStatus.FAILED])
    ).count()
    
    # Fetch recent 5 alerts for dropdown
    recent = db.query(models.Incident).order_by(models.Incident.created_at.desc()).limit(5).all()
    
    return {
        "active_count": active_count,
        "latest_alerts": [
            {
                "id": i.id,
                "title": i.title,
                "status": i.status.value,
                "created_at": i.created_at
            } for i in recent
        ]
    }
