# Cron-Job Health Observability Engine (SRE Platform)

A real-time tracking dashboard and observability engine designed to monitor, intercept, and analyze background shell scripts, automation pipelines, and cron executions. 

This platform acts as a secure, sandboxed command harness that captures high-resolution execution telemetry (monotonic timing deltas, exit codes, log streams), routes events through event pipelines, and utilizes **Gemini AI** to automatically generate Root Cause Analyses (RCAs) and remediation walkthroughs for slow or failing subprocesses.

---

## 🏗️ System Architecture

```mermaid
graph TD
    A[Remote SRE Daemon / CLI Agent] -->|1. Executes Command| B(secure monitor.py wrapper)
    B -->|2. High-Res Monotonic Telemetry| C[Temporal Orchestrator Queue]
    C -->|3. Stateful DB Log Entry| D[(SQLite via Prisma)]
    C -->|4. Stream Telemetry Event| E[Apache Kafka Broker]
    E -->|5. Real-Time Consumer Map| F[Fastify Backend API Server]
    F -->|6. Server-Sent Events / WS| G[React 19 Dashboard UI]
    G -->|7. Request AI Audit| F
    F -->|8. Generates Diagnostic Guide| H[Gemini 2.5 Flash API]
```

---

## 🛠️ Enterprise Technology Stack (HR Keywords Checklist)

*   **Frontend**: React 19, Tailwind CSS v4, Lucide Icons, Recharts (Performance Timelines), Framer Motion (Transitions), React-Markdown.
*   **Backend & API**: Node.js (TypeScript), Fastify (High-Performance REST & WebSockets), Zod (Request Validation).
*   **Orchestration & Workflow**: Temporal (Stateful Worker queues & Activity logs).
*   **Event-Driven Telemetry**: Apache Kafka (Real-time telemetry streams & DLQ routing).
*   **Caching & Rate Limiting**: Redis (Sliding-window rate limiting & WS heartbeat storage).
*   **Database**: PostgreSQL (Production) / SQLite (Development Sandbox), Prisma ORM.
*   **Security & Configuration**: HashiCorp Vault (Dynamic secret fetches), JWT cookie-based session verification.
*   **DevOps & Deployment**: Kubernetes (Deployments, Horizontal Pod Autoscalers, NetworkPolicies, OPA Gatekeeper constraints), ArgoCD (GitOps sync declarations).
*   **AI Integration**: Gemini 2.5 Flash (`@google/genai` SDK for SRE diagnostic narration).

---

## 🚀 How to Start the Application (Quickstart)

### 1. Run Backend Services (Standalones & Mocks)
The platform is designed with **resilient mock adapters** that activate automatically if local development infrastructure is missing, allowing the entire application to boot seamlessly in offline sandbox modes.

If you have Docker installed and want to run the real infrastructure nodes:
```bash
docker-compose up -d
```

### 2. Configure Environment Secrets
Create a `.env` file in the root directory (referencing `.env.example`):
```env
# Optional: Set your personal key to activate live Gemini AI diagnostics
GEMINI_API_KEY="your_api_key_here"
```

### 3. Install Dependencies & Seed Database
Ensure you have Node.js installed. In your terminal, run:
```bash
# Install NPM dependencies
npm install

# Push the schema changes and seed mock telemetry historical data
npx prisma db push
npx prisma db seed
```

### 4. Boot the SRE Command Center
Start the Fastify server and React frontend in development mode:
```bash
npm run dev
```
Navigate to **[http://localhost:3000](http://localhost:3000)** in your browser.

---

## 📖 SRE Design & Resiliency Considerations

*   **Fail-Closed Security Sandbox**: The `monitor.py` wrapper uses `shell=False` execution, argument checking, and rigid command allowlists to prevent shell injection attempts.
*   **Dynamic Fallback Adapters**:
    *   **Temporal Sandbox**: If no Temporal server is running, the client transparently proxies work through a local background asynchronous executor.
    *   **Redis Sandbox**: If Redis is unreachable, the server falls back to an in-memory client to maintain session caches and sliding-window rate limit checks.
    *   **Kafka Sandbox**: If Kafka brokers are down, the producer routes telemetry payloads directly to internal pub/sub queues.
*   **AI Observability vs Monitoring**: Standard monitoring only reports *if* a task fails. This Observability platform parses stdout/stderr and triggers the Gemini model on-demand to generate a plain-language root cause explanation, saving valuable minutes during incident remediation.

---

## 🔑 Login Credentials (Seed Data)
- **Tenant**: `Observability Command`
- **Email**: `sre@government.gov`
- **Passphrase**: `password123`

---
*Developed for Resume and Technical SRE Internship Showcases.*
