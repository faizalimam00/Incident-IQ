import React from 'react';
import { Terminal, Shield, AlertCircle, Users, GitMerge, CheckCircle, Clock, Plus, ArrowRight, Bell } from 'lucide-react';

// --- Helper Components ---

const InfoBox = ({ title, children, type = 'info' }) => {
    const styles = {
        info: { border: 'border-brand/25', bg: 'bg-surface', icon: 'text-brand', iconType: Terminal },
        warning: { border: 'border-amber-500/20', bg: 'bg-amber-500/5', icon: 'text-amber-400', iconType: AlertCircle },
        success: { border: 'border-emerald-500/20', bg: 'bg-emerald-500/5', icon: 'text-emerald-400', iconType: CheckCircle },
    };
    const s = styles[type] || styles.info;
    const Icon = s.iconType;

    return (
        <div className={`my-6 p-6 ${s.bg} border ${s.border} rounded-xl relative overflow-hidden`}>
            {type === 'info' && <div className="absolute top-0 left-0 w-1 h-full bg-brand"></div>}
            <h3 className="text-lg font-bold text-content mb-2 flex items-center gap-2">
                <Icon size={18} className={s.icon} />
                {title}
            </h3>
            <div className="text-content-secondary text-sm">{children}</div>
        </div>
    );
};

const Step = ({ number, title, children }) => (
    <div className="flex gap-4 mb-8">
        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-brand/20 border border-brand/25 text-brand font-bold flex items-center justify-center text-sm">
            {number}
        </div>
        <div>
            <h4 className="text-lg font-bold text-content mb-2">{title}</h4>
            <div className="text-content-secondary text-base">{children}</div>
        </div>
    </div>
);

// --- Content Components ---

export const ContentKeyConcepts = () => (
    <div className="prose prose-invert max-w-none">
        <h1 className="text-4xl font-bold font-display tracking-tight text-content mb-6">Key Concepts</h1>
        <p className="lead text-lg text-content-secondary mb-8">
            Before diving into configuration, it's important to understand the core primitives of IncidentIQ.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 my-10">
            <div className="p-6 border border-border rounded-xl bg-surface">
                <div className="w-10 h-10 rounded-lg bg-red-400/10 flex items-center justify-center text-red-400 mb-4">
                    <AlertCircle size={20} />
                </div>
                <h3 className="text-lg font-bold text-content mb-2">Incidents</h3>
                <p className="text-content-secondary text-sm">
                    An event that requires human attention. Incidents are stateful objects that move from <strong>Triggered</strong> to <strong>Acknowledged</strong> to <strong>Resolved</strong>.
                </p>
            </div>
            <div className="p-6 border border-border rounded-xl bg-surface">
                <div className="w-10 h-10 rounded-lg bg-brand/10 flex items-center justify-center text-brand mb-4">
                    <Shield size={20} />
                </div>
                <h3 className="text-lg font-bold text-content mb-2">Policies</h3>
                <p className="text-content-secondary text-sm">
                    Logic sets that determine <em>who</em> gets notified. A policy defines escalation steps (L1, L2, L3) and timeouts between them.
                </p>
            </div>
            <div className="p-6 border border-border rounded-xl bg-surface">
                <div className="w-10 h-10 rounded-lg bg-brand/10 flex items-center justify-center text-brand mb-4">
                    <GitMerge size={20} />
                </div>
                <h3 className="text-lg font-bold text-content mb-2">Alert Groups</h3>
                <p className="text-content-secondary text-sm">
                    A container for related incident events. If a monitoring tool fires the same alert 50 times in 1 minute, they are grouped into a single "Incident Group" to reduce noise.
                </p>
            </div>
            <div className="p-6 border border-border rounded-xl bg-surface">
                <div className="w-10 h-10 rounded-lg bg-emerald-400/10 flex items-center justify-center text-emerald-400 mb-4">
                    <Users size={20} />
                </div>
                <h3 className="text-lg font-bold text-content mb-2">Responders</h3>
                <p className="text-content-secondary text-sm">
                    Users who are on-call. Responders receive notifications via voice call and are responsible for acknowledging and resolving incidents.
                </p>
            </div>
        </div>
    </div>
);

export const ContentCreatingIncidents = () => (
    <div className="prose prose-invert max-w-none">
        <h1 className="text-4xl font-bold font-display tracking-tight text-content mb-6">Creating an Incident</h1>
        <p className="lead text-lg text-content-secondary mb-8">
            Incidents can be created manually via the dashboard or automatically via API integrations.
        </p>

        <h2 className="text-2xl font-bold text-content mt-12 mb-6">Manual Creation</h2>
        <Step number="1" title="Navigate to Incidents">
            Click the <strong className="text-content">Incidents</strong> tab in the sidebar, then click the <strong className="text-brand">Create New</strong> button.
        </Step>
        <Step number="2" title="Select a Policy">
            Choose the specific <strong>Escalation Policy</strong> (e.g., "Database Critical"). This determines who gets paged.
        </Step>
        <Step number="3" title="Enter Details">
            Provide a clear Title (e.g., "High CPU on Prod-DB-01") and a Description.
        </Step>
        <Step number="4" title="Trigger">
            Click <strong>Trigger Incident</strong>. The system will immediately execute Step 1 of the selected policy.
        </Step>

        <InfoBox title="Automatic API Triggering" type="info">
            <p className="mb-2">Most incidents are created by monitoring tools.</p>
            <div className="terminal p-3 rounded-lg font-mono text-xs text-accent">
                POST /api/incidents/trigger<br />
                {'{'}<br />
                &nbsp;&nbsp;"title": "Server Down",<br />
                &nbsp;&nbsp;"service_id": "srv-123",<br />
                &nbsp;&nbsp;"status": "critical"<br />
                {'}'}
            </div>
        </InfoBox>
    </div>
);

export const ContentLifecycle = () => (
    <div className="prose prose-invert max-w-none">
        <h1 className="text-4xl font-bold font-display tracking-tight text-content mb-6">Incident Lifecycle</h1>
        <p className="text-content-secondary mb-8">
            Every incident in IncidentIQ follows a strict state machine to ensure accountability.
        </p>

        <div className="relative border-l-2 border-border ml-6 space-y-12 my-12">
            <div className="relative pl-8">
                <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-triggered border-4 border-app"></div>
                <h3 className="text-xl font-bold text-red-400 mb-2">Triggered</h3>
                <p className="text-content-secondary text-sm">
                    The clock starts ticking. The L1 responder is notified. If they acknowledge, the state changes. If they don't respond within the <strong>Timeout</strong>, the incident escalates to L2.
                </p>
            </div>
            <div className="relative pl-8">
                <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-acknowledged border-4 border-app"></div>
                <h3 className="text-xl font-bold text-amber-400 mb-2">Acknowledged</h3>
                <p className="text-content-secondary text-sm">
                    A responder has said "I'm on it." <strong>Escalation stops.</strong> The responder is now the owner. Other team members can see who is working on it.
                </p>
            </div>
            <div className="relative pl-8">
                <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-resolved border-4 border-app"></div>
                <h3 className="text-xl font-bold text-emerald-400 mb-2">Resolved</h3>
                <p className="text-content-secondary text-sm">
                    The issue is fixed. The incident is closed. No further notifications are sent for this specific ID.
                </p>
            </div>
        </div>
    </div>
);

export const ContentTimeline = () => (
    <div className="prose prose-invert max-w-none">
        <h1 className="text-4xl font-bold font-display tracking-tight text-content mb-6">Timeline Events</h1>
        <p className="text-content-secondary mb-6">
            The Incident Timeline provides a forensic audit trail of everything that happened during an incident.
        </p>
        <h3 className="text-xl font-bold text-content mt-8 mb-4">What is recorded?</h3>
        <ul className="space-y-3 text-content-secondary">
            <li className="flex items-center gap-2"><ArrowRight size={14} className="text-brand" /> <strong>State Changes:</strong> Transitions between Triggered/Ack/Resolved.</li>
            <li className="flex items-center gap-2"><ArrowRight size={14} className="text-brand" /> <strong>Notifications:</strong> "Voice call placed", "No answer — escalated".</li>
            <li className="flex items-center gap-2"><ArrowRight size={14} className="text-brand" /> <strong>Escalations:</strong> "Timeout reached. Escalating to Level 2".</li>
            <li className="flex items-center gap-2"><ArrowRight size={14} className="text-brand" /> <strong>Manual Notes:</strong> Status updates added by engineers.</li>
        </ul>
    </div>
);

export const ContentGrouping = () => (
    <div className="prose prose-invert max-w-none">
        <h1 className="text-4xl font-bold font-display tracking-tight text-content mb-6">Incident Grouping</h1>
        <p className="text-content-secondary mb-8">
            IncidentIQ uses advanced grouping logic to keep your pager quiet when systems generate noise.
        </p>

        <InfoBox title="Grouping Rule" type="success">
            <p><strong>One Active Group Per Trigger Key.</strong></p>
            <p className="mt-2 text-sm opacity-80">
                If an incident is already <strong>Active</strong> (Triggered or Acknowledged), new incoming alerts with the same key are merged into the existing incident as "Events". No new phone call is made.
            </p>
        </InfoBox>

        <h3 className="text-xl font-bold text-content mt-8 mb-4">Resolved Separation</h3>
        <p className="text-content-secondary">
            Once an incident is <strong>Resolved</strong>, it is sealed. If the same key fires 1 second later, a <strong>New Incident</strong> is created. This ensures you track the recurrence of issues accurately (Phase 1 vs Phase 2 of an outage).
        </p>
    </div>
);

export const ContentCreatePolicy = () => (
    <div className="prose prose-invert max-w-none">
        <h1 className="text-4xl font-bold font-display tracking-tight text-content mb-6">Creating a Policy</h1>
        <p className="text-content-secondary mb-8">
            Escalation Policies define the "Who" and "When" of incident response.
        </p>
        <Step number="1" title="Name the Policy">
            Give it a descriptive name like <em>"Frontend Ops - P1"</em>.
        </Step>
        <Step number="2" title="Add Levels">
            Add <strong>Level 1</strong> responders (first line of defense). You can select multiple users; all will be notified simultaneously.
        </Step>
        <Step number="3" title="Set Timeouts">
            Define how long to wait (e.g., <strong>15 minutes</strong>) before escalating to Level 2.
        </Step>
    </div>
);

export const ContentEscalation = () => (
    <div className="prose prose-invert max-w-none">
        <h1 className="text-4xl font-bold font-display tracking-tight text-content mb-6">Escalation Levels</h1>
        <p className="text-content-secondary mb-6">
            Policies are built as a chain of responsibility.
        </p>

        <div className="grid gap-4 mt-8">
            <div className="p-4 bg-surface rounded-lg border-l-4 border-brand">
                <h4 className="font-bold text-content">Level 1 (The Primary)</h4>
                <p className="text-sm text-content-secondary">The on-call engineer. They should ack within 5-10 minutes.</p>
            </div>
            <div className="p-4 bg-surface rounded-lg border-l-4 border-brand/60">
                <h4 className="font-bold text-content">Level 2 (The Backup)</h4>
                <p className="text-sm text-content-secondary">Contacted if L1 is asleep or unavailable. Usually a senior engineer.</p>
            </div>
            <div className="p-4 bg-surface rounded-lg border-l-4 border-brand/25">
                <h4 className="font-bold text-content">Level 3 (Management)</h4>
                <p className="text-sm text-content-secondary">Engineering Manager or Director. Notified only if the system is melting down and nobody is responding.</p>
            </div>
        </div>
    </div>
);

export const ContentTimeouts = () => (
    <div className="prose prose-invert max-w-none">
        <h1 className="text-4xl font-bold font-display tracking-tight text-content mb-6">Timeouts & Delays</h1>
        <p className="text-content-secondary mb-6">
            Timeouts control the "patience" of the system before it escalates an incident.
        </p>
        <InfoBox title="Ring Time vs Escalation Time" type="warning">
            <p className="font-bold text-amber-200">IncidentIQ simplifies this concepts:</p>
            <p className="mt-2 text-sm text-amber-100/70">
                There is one single <strong>Escalation Timeout</strong> per level. If L1 does not Ack within 15 minutes (or 5 minutes, whatever you configure), the system proceeds to L2.
            </p>
        </InfoBox>
    </div>
);

export const ContentAutofill = () => (
    <div className="prose prose-invert max-w-none">
        <h1 className="text-4xl font-bold font-display tracking-tight text-content mb-6">Policy Autofill</h1>
        <p className="text-content-secondary mb-6">
            To prevent data entry errors, IncidentIQ pulls contact details directly from the User Directory when you configure policies.
        </p>
        <h3 className="text-xl font-bold text-content mt-8 mb-4">How it works</h3>
        <ol className="list-decimal pl-5 space-y-2 text-content-secondary">
            <li>Go to <strong>Policies</strong> &gt; <strong>Create</strong>.</li>
            <li>In the "Add User" input, select a user's email (e.g., <em>alice@company.com</em>).</li>
            <li>The system automatically fetches and locks their <strong>Phone Number</strong> and <strong>Designation</strong>.</li>
        </ol>
        <p className="text-sm text-content-tertiary mt-4 italic">
            Note: You cannot manually edit the phone number in the policy. You must update it in the User Directory. This ensures the directory is the source of truth.
        </p>
    </div>
);

export const ContentUserDirectory = () => (
    <div className="prose prose-invert max-w-none">
        <h1 className="text-4xl font-bold font-display tracking-tight text-content mb-6">User Directory</h1>
        <p className="text-content-secondary mb-6">
            The User Directory is the heart of your team configuration. It stores the contact methods for every responder.
        </p>
        <div className="bg-surface rounded-xl overflow-hidden border border-border">
            <table className="w-full text-left text-sm text-content-secondary">
                <thead className="bg-surface-hover text-content">
                    <tr>
                        <th className="px-4 py-3">Field</th>
                        <th className="px-4 py-3">Usage</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border">
                    <tr>
                        <td className="px-4 py-3 font-mono text-brand">Full Name</td>
                        <td className="px-4 py-3">Displayed in dashboards and schedules.</td>
                    </tr>
                    <tr>
                        <td className="px-4 py-3 font-mono text-brand">Email</td>
                        <td className="px-4 py-3">Unique identifier for login and policy selection.</td>
                    </tr>
                    <tr>
                        <td className="px-4 py-3 font-mono text-brand">Phone</td>
                        <td className="px-4 py-3">Number called during voice escalation.</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>
);

export const ContentRoles = () => (
    <div className="prose prose-invert max-w-none">
        <h1 className="text-4xl font-bold font-display tracking-tight text-content mb-6">Defining Roles</h1>
        <p className="text-content-secondary mb-6">IncidentIQ supports Role-Based Access Control (RBAC) to secure your incident management.</p>
        <ul className="space-y-4">
            <li className="bg-surface p-4 rounded-lg border border-border">
                <strong className="text-brand block mb-1">Admin</strong>
                <span className="text-sm text-content-secondary">Full access. Can create users, policies, and delete incidents.</span>
            </li>
            <li className="bg-surface p-4 rounded-lg border border-border">
                <strong className="text-emerald-400 block mb-1">Responder</strong>
                <span className="text-sm text-content-secondary">Can view and manage incidents assigned to them. Cannot modify system policies.</span>
            </li>
            <li className="bg-surface p-4 rounded-lg border border-border">
                <strong className="text-content-secondary block mb-1">Observer</strong>
                <span className="text-sm text-content-tertiary">Read-only access to dashboards and status pages.</span>
            </li>
        </ul>
    </div>
);

export const ContentLogic = () => (
    <div className="prose prose-invert max-w-none">
        <h1 className="text-4xl font-bold font-display tracking-tight text-content mb-6">Alert Grouping Rule Logic</h1>
        <p className="text-content-secondary mb-6">
            A technical breakdown of how IncidentIQ decides to group triggers.
        </p>
        <pre className="bg-surface p-4 rounded-lg border border-border text-xs font-mono text-content-secondary overflow-x-auto">
            {`IF (IncomingAlert.ServiceID + IncomingAlert.Title) matches ExistingIncident:
    IF ExistingIncident.Status != RESOLVED:
        ADD Trigger to ExistingIncident.Events
        DO NOT notify responders
    ELSE:
        CREATE NewIncident
        NOTIFY responders
ELSE:
    CREATE NewIncident
    NOTIFY responders`}
        </pre>
        <p className="text-content-secondary mt-6">
            This simple but powerful logic ensures that you are never waked up for the "same" incident twice, but you never miss a recurrence.
        </p>
    </div>
);
