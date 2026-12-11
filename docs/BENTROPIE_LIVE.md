# BENTROPIE LIVE — opt-in, authenticated SSE

## Activation
- Set a new random password (at least 32 bytes) as the private server environment variable BENTROPIE_LIVE_TOKEN. Never commit it, put it in a URL, or share it in chat.
- Run the existing server locally with npm run server. Use localhost for local testing, HTTPS for remote access.
- Open /telemetry, enter username telemetry and the password in the browser's HTTP Basic authentication dialog.
- The same-origin EventSource connects to /api/telemetry/stream. No token in the URL or browser JavaScript.
- No configuration means both routes respond 404. Limit: eight simultaneous stream subscribers. No periodic measurements without subscribers.

## Actual data
Every five seconds while connected: process RSS (bytes), CPU delta / elapsed wall time (CPU cores), process uptime (seconds), UTC and random process instance ID.
On completion of a request to an allowlisted ALICE route: route (without query), status, duration (ms), local correlation UUID. No body, query, headers, IP, user identity, provider payload or credentials are recorded. Local correlation UUID is not an OTLP trace ID.
No retention, replay, external exporter or cross-process aggregation; reload/reconnect resets browser history. No private chat contents.
The dashboard marks a disconnected or stale stream explicitly. No synthetic measurements.

## Evidence gates
1. Run npm run test:run and npm run build on the branch.
2. With a configured local server, authenticate the dashboard and observe at least two fresh process events and a request event. Verify invalid credentials return 401.
3. For staging use a separate deployment and a new private password. Do not copy production credentials. Verify the received events and interruption behavior.
4. Production activation requires reviewed changes, successful CI and private environment configuration. A Free Render instance is not an always-on collector; a connected stream can affect inactivity behavior. No keepalive/paid upgrade is provisioned by this change.

Status of GitHub code does not establish a deployed live stream. Grafana/OTLP, external durable collector, browser/VRM events, Drive/GitHub event sources and crossmodal correlation are separate follow-up work.
