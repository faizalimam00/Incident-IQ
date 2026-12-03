/**
 * Single source of truth for the public API surface.
 *
 * Mirrors the FastAPI routers in `Backend/app/routers/*` — router prefixes and
 * paths are kept in step with the server so the landing-page explorer and the
 * docs reference can never drift apart from each other.
 */

export const API_BASE = 'https://api.incidentiq.app';

/** Ingest token (per escalation policy) vs. session bearer from `/api/auth/login`. */
export const AUTH = {
    policy: { label: 'Policy token', hint: 'Authorization: Bearer <policy API token>' },
    session: { label: 'Session token', hint: 'Authorization: Bearer <login token>' },
    none: { label: 'Public', hint: 'No authentication required' },
};

export const ENDPOINT_GROUPS = [
    {
        id: 'ingest',
        name: 'Alert ingestion',
        blurb: 'The one endpoint your monitoring stack needs. Authenticated with a per-policy token, it opens an incident and starts escalating immediately.',
        endpoints: [
            {
                id: 'create-incident',
                method: 'POST',
                path: '/api/incidents',
                auth: 'policy',
                summary: 'Raise an incident and start escalation',
                description:
                    'Verifies the bearer token against an escalation policy, opens an incident against that policy and begins calling responders in order. This is the endpoint Grafana, Prometheus, security scanners and custom webhooks should call.',
                params: [
                    { name: 'title', type: 'string', required: true, note: 'Short alert headline. Repeated titles group together.' },
                    { name: 'description', type: 'string', required: true, note: 'Human-readable context shown on the incident.' },
                    { name: 'severity', type: 'string', required: false, note: 'critical | high | medium | low. Defaults to critical.' },
                    { name: 'source', type: 'string', required: false, note: 'Origin label, e.g. grafana. Defaults to manual.' },
                    { name: 'metadata', type: 'object', required: false, note: 'Arbitrary key/value context stored with the incident.' },
                ],
                body: {
                    title: 'Checkout API — elevated 5xx rate',
                    description: 'Threshold breached for 3 consecutive evaluation windows.',
                    severity: 'critical',
                    source: 'grafana',
                    metadata: { service: 'checkout-api', region: 'ap-south-1' },
                },
                status: 201,
                response: { id: 'inc_8f31c2', status: 'triggered' },
                errors: [
                    ['401', 'Missing Authorization header'],
                    ['401', 'Invalid Authorization header format'],
                    ['403', 'Invalid token — no policy matches this token'],
                ],
            },
        ],
    },
    {
        id: 'incidents',
        name: 'Incidents',
        blurb: 'Read and act on incidents from the console or your own tooling — acknowledge, assign, resolve and silence.',
        endpoints: [
            {
                id: 'list-incidents',
                method: 'GET',
                path: '/api/ui/incidents',
                auth: 'session',
                summary: 'List incidents',
                description: 'Returns incidents with their current status, severity, policy and escalation level.',
                status: 200,
                response: [
                    {
                        id: 'inc_8f31c2',
                        title: 'Checkout API — elevated 5xx rate',
                        severity: 'critical',
                        status: 'acknowledged',
                        current_level: 2,
                        acknowledged_by: 'platform lead',
                        is_silenced: false,
                        created_at: '2026-08-16T04:12:09Z',
                    },
                ],
            },
            {
                id: 'get-incident',
                method: 'GET',
                path: '/api/ui/incidents/{id}',
                auth: 'session',
                summary: 'Fetch one incident with its timeline',
                description: 'Returns the incident plus every call attempt and keypad response recorded against it.',
                status: 200,
                response: {
                    id: 'inc_8f31c2',
                    status: 'acknowledged',
                    current_level: 2,
                    ack_method: 'dtmf',
                    call_logs: [
                        { level: 1, to_number: '+1415•••0192', status: 'no-answer', digits: null },
                        { level: 2, to_number: '+1415•••0455', status: 'completed', digits: '8' },
                    ],
                },
            },
            {
                id: 'trigger-incident',
                method: 'POST',
                path: '/api/ui/incidents/trigger',
                auth: 'session',
                summary: 'Raise an incident manually',
                description: 'Creates an incident from the console against a chosen policy — the same engine path as the ingest API.',
                body: { policy_id: 'pol_2c9a11', title: 'Manual failover drill', severity: 'high' },
                status: 201,
                response: { id: 'inc_91ab07', status: 'triggered' },
            },
            {
                id: 'ack-incident',
                method: 'POST',
                path: '/api/ui/incidents/{id}/ack',
                auth: 'session',
                summary: 'Acknowledge an incident',
                description: 'Takes ownership and stops the escalation timer — the API equivalent of pressing 8 on the keypad.',
                status: 200,
                response: { id: 'inc_8f31c2', status: 'acknowledged', ack_method: 'api' },
            },
            {
                id: 'resolve-incident',
                method: 'POST',
                path: '/api/ui/incidents/{id}/resolve',
                auth: 'session',
                summary: 'Resolve an incident',
                description: 'Closes the incident. A new occurrence of the same alert opens a fresh incident in the group.',
                status: 200,
                response: { id: 'inc_8f31c2', status: 'resolved' },
            },
            {
                id: 'silence-incident',
                method: 'POST',
                path: '/api/ui/incidents/{id}/silence',
                auth: 'session',
                summary: 'Silence a noisy alert group',
                description: 'Suppresses paging for this incident group. New matching alerts inherit the active silence until it expires.',
                body: { minutes: 120, reason: 'Known flapping check, fix deploying' },
                status: 200,
                response: {
                    id: 'inc_8f31c2',
                    is_silenced: true,
                    silenced_until: '2026-08-16T06:12:09Z',
                    silence_reason: 'Known flapping check, fix deploying',
                },
            },
            {
                id: 'unsilence-incident',
                method: 'POST',
                path: '/api/ui/incidents/{id}/unsilence',
                auth: 'session',
                summary: 'Lift a silence early',
                description: 'Restores paging for the group before the silence window expires.',
                status: 200,
                response: { id: 'inc_8f31c2', is_silenced: false },
            },
            {
                id: 'delete-incident',
                method: 'DELETE',
                path: '/api/ui/incidents/{id}',
                auth: 'session',
                summary: 'Delete an incident',
                description: 'Permanently removes an incident and its call history.',
                status: 200,
                response: { deleted: true },
            },
        ],
    },
    {
        id: 'policies',
        name: 'Escalation policies',
        blurb: 'Define who gets called, in what order, and how long each level rings before escalation.',
        endpoints: [
            {
                id: 'list-policies',
                method: 'GET',
                path: '/api/policies',
                auth: 'session',
                summary: 'List escalation policies',
                description: 'Returns every policy with its levels and timing. Token hashes are never returned.',
                status: 200,
                response: [
                    {
                        id: 'pol_2c9a11',
                        name: 'Production Critical',
                        l1_name: 'On-call engineer',
                        l2_name: 'Platform lead',
                        l3_name: 'Head of engineering',
                        ring_timeout_sec: 20,
                        dtmf_timeout_sec: 8,
                        escalation_delay_sec: 60,
                        token_last4: '4f21',
                    },
                ],
            },
            {
                id: 'create-policy',
                method: 'POST',
                path: '/api/policies',
                auth: 'session',
                summary: 'Create a policy',
                description: 'Creates a policy and issues its ingest API token. The raw token is returned once and never again.',
                body: {
                    name: 'Production Critical',
                    l1_phone: '+14155550192',
                    l2_phone: '+14155550455',
                    ring_timeout_sec: 20,
                    dtmf_timeout_sec: 8,
                    escalation_delay_sec: 60,
                },
                status: 201,
                response: { id: 'pol_2c9a11', api_token: 'iq_live_9d2f…4f21', token_last4: '4f21' },
            },
            {
                id: 'update-policy',
                method: 'PUT',
                path: '/api/policies/{id}',
                auth: 'session',
                summary: 'Update a policy',
                description: 'Changes levels, phone numbers or timing. Running escalations pick up the new values at the next level.',
                body: { ring_timeout_sec: 25, l3_phone: '+14155550777' },
                status: 200,
                response: { id: 'pol_2c9a11', updated: true },
            },
            {
                id: 'delete-policy',
                method: 'DELETE',
                path: '/api/policies/{id}',
                auth: 'session',
                summary: 'Delete a policy',
                description: 'Removes the policy and revokes its ingest token.',
                status: 200,
                response: { deleted: true },
            },
        ],
    },
    {
        id: 'responders',
        name: 'Responders',
        blurb: 'The contact directory that escalation levels draw from, so numbers live in one place.',
        endpoints: [
            {
                id: 'list-contacts',
                method: 'GET',
                path: '/api/contacts',
                auth: 'session',
                summary: 'List responders',
                description: 'Returns the responder directory used to autofill escalation levels.',
                status: 200,
                response: [
                    {
                        id: 'con_44de10',
                        full_name: 'Priya Nair',
                        email: 'priya@example.com',
                        phone: '+14155550192',
                        designation: 'SRE',
                        role: 'Responder',
                        status: 'Active',
                    },
                ],
            },
            {
                id: 'create-contact',
                method: 'POST',
                path: '/api/contacts',
                auth: 'session',
                summary: 'Add a responder',
                description: 'Creates a responder that can be attached to any escalation level.',
                body: {
                    full_name: 'Priya Nair',
                    email: 'priya@example.com',
                    phone: '+14155550192',
                    designation: 'SRE',
                    role: 'Responder',
                },
                status: 201,
                response: { id: 'con_44de10', full_name: 'Priya Nair', status: 'Active' },
            },
            {
                id: 'get-contact-email',
                method: 'GET',
                path: '/api/contacts/by-email/{email}',
                auth: 'session',
                summary: 'Look up a responder by email',
                description: 'Convenience lookup used by the policy editor to autofill contact details.',
                status: 200,
                response: { id: 'con_44de10', full_name: 'Priya Nair', phone: '+14155550192' },
            },
            {
                id: 'update-contact',
                method: 'PUT',
                path: '/api/contacts/{id}',
                auth: 'session',
                summary: 'Update a responder',
                description: 'Updating a phone number here updates every escalation level that points at this responder.',
                body: { phone: '+14155550193', status: 'Active' },
                status: 200,
                response: { id: 'con_44de10', phone: '+14155550193' },
            },
            {
                id: 'delete-contact',
                method: 'DELETE',
                path: '/api/contacts/{id}',
                auth: 'session',
                summary: 'Remove a responder',
                description: 'Deletes the responder from the directory. Returns 204 with no body.',
                status: 204,
                response: null,
            },
        ],
    },
    {
        id: 'auth',
        name: 'Authentication',
        blurb: 'Session tokens for the console API. Ingest uses per-policy tokens instead.',
        endpoints: [
            {
                id: 'login',
                method: 'POST',
                path: '/api/auth/login',
                auth: 'none',
                summary: 'Exchange credentials for a session token',
                description: 'Returns a bearer token for the console endpoints along with the signed-in user.',
                body: { email: 'ops@example.com', password: '••••••••' },
                status: 200,
                response: {
                    access_token: 'eyJhbGciOi…',
                    token_type: 'bearer',
                    user: { id: 'usr_1a2b3c', name: 'Ops Admin', role: 'ADMIN' },
                },
            },
            {
                id: 'register',
                method: 'POST',
                path: '/api/auth/register',
                auth: 'none',
                summary: 'Create an account',
                description: 'Registers a user and returns a session token in the same shape as login.',
                body: { name: 'Ops Admin', email: 'ops@example.com', password: '••••••••' },
                status: 201,
                response: { access_token: 'eyJhbGciOi…', token_type: 'bearer' },
            },
            {
                id: 'me',
                method: 'GET',
                path: '/api/auth/me',
                auth: 'session',
                summary: 'Current user',
                description: 'Returns the user behind the supplied session token.',
                status: 200,
                response: { id: 'usr_1a2b3c', email: 'ops@example.com', name: 'Ops Admin', role: 'ADMIN' },
            },
        ],
    },
    {
        id: 'dashboard',
        name: 'Dashboard',
        blurb: 'Aggregated counts and trends behind the operations overview.',
        endpoints: [
            {
                id: 'dashboard',
                method: 'GET',
                path: '/api/dashboard',
                auth: 'session',
                summary: 'Operations overview',
                description: 'Returns active counts, status breakdowns and recent incident activity.',
                status: 200,
                response: {
                    active: 3,
                    acknowledged: 18,
                    resolved_today: 41,
                    policies: 12,
                    by_severity: { critical: 2, high: 5, medium: 9, low: 5 },
                },
            },
            {
                id: 'stats',
                method: 'GET',
                path: '/api/stats/summary',
                auth: 'session',
                summary: 'Summary statistics',
                description: 'Compact rollup for headline metrics and sparkline charts.',
                status: 200,
                response: { mtta_seconds: 41, mttr_seconds: 622, total_incidents: 1284 },
            },
        ],
    },
];

export const ALL_ENDPOINTS = ENDPOINT_GROUPS.flatMap((group) =>
    group.endpoints.map((endpoint) => ({ ...endpoint, groupId: group.id, groupName: group.name })),
);

export function findEndpoint(id) {
    return ALL_ENDPOINTS.find((endpoint) => endpoint.id === id);
}

const tokenFor = (auth) => (auth === 'policy' ? 'iq_live_••••4f21' : 'eyJhbGciOi…');

/** Renders a runnable snippet for an endpoint in the requested language. */
export function buildSnippet(endpoint, language) {
    const url = `${API_BASE}${endpoint.path}`;
    const hasBody = Boolean(endpoint.body);
    const authHeader = endpoint.auth === 'none' ? null : `Bearer ${tokenFor(endpoint.auth)}`;

    if (language === 'curl') {
        const lines = [`curl -X ${endpoint.method} ${url} \\`];
        if (authHeader) lines.push(`  -H "Authorization: ${authHeader}" \\`);
        lines.push(`  -H "Content-Type: application/json"${hasBody ? ' \\' : ''}`);
        if (hasBody) lines.push(`  -d '${JSON.stringify(endpoint.body, null, 2)}'`);
        return lines.join('\n');
    }

    if (language === 'javascript') {
        const headers = [`    'Content-Type': 'application/json',`];
        if (authHeader) headers.unshift(`    Authorization: '${authHeader}',`);
        return [
            `const response = await fetch('${url}', {`,
            `  method: '${endpoint.method}',`,
            `  headers: {`,
            ...headers,
            `  },`,
            ...(hasBody ? [`  body: JSON.stringify(${JSON.stringify(endpoint.body, null, 2).replace(/\n/g, '\n  ')}),`] : []),
            `});`,
            ``,
            `const incident = await response.json();`,
        ].join('\n');
    }

    // python
    const kwargs = [];
    if (authHeader) kwargs.push(`    headers={"Authorization": "${authHeader}"},`);
    if (hasBody) {
        const pythonBody = JSON.stringify(endpoint.body, null, 4)
            .replace(/\n/g, '\n    ')
            .replace(/true/g, 'True')
            .replace(/false/g, 'False')
            .replace(/null/g, 'None');
        kwargs.push(`    json=${pythonBody},`);
    }
    return [
        `import requests`,
        ``,
        `response = requests.${endpoint.method.toLowerCase()}(`,
        `    "${url}",`,
        ...kwargs,
        `)`,
        ``,
        `print(response.status_code, response.json())`,
    ].join('\n');
}

export const LANGUAGES = [
    { id: 'curl', label: 'cURL' },
    { id: 'javascript', label: 'JavaScript' },
    { id: 'python', label: 'Python' },
];
