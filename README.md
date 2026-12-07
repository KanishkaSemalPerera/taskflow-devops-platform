# TaskFlow DevOps Platform

![Node](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Docker](https://img.shields.io/badge/Docker-multi--stage-2496ED?logo=docker&logoColor=white)
![Kubernetes](https://img.shields.io/badge/Kubernetes-kind-326CE5?logo=kubernetes&logoColor=white)
![Terraform](https://img.shields.io/badge/Terraform-IaC-7B42BC?logo=terraform&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/CI-GitHub%20Actions-2088FF?logo=githubactions&logoColor=white)
![Jenkins](https://img.shields.io/badge/CD-Jenkins-D24939?logo=jenkins&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Edge-Cloudflare%20Workers-F38020?logo=cloudflare&logoColor=white)

**TaskFlow** is a small full-stack task tracker (React UI + Node.js REST API backed by DynamoDB and S3) used as the
vehicle for an end-to-end **DevOps platform**: Infrastructure as Code, containerisation, continuous integration with
security scanning, continuous delivery to Kubernetes with automatic rollback, autoscaling, and observability.

The application is deliberately simple so the focus stays on *how software is built, tested, shipped and run*.
Everything runs locally and for free — AWS services are emulated with **Floci** (an AWS-compatible local emulator),
and Kubernetes runs on **kind** (Kubernetes in Docker).

---

## Table of contents

- [What the project does](#what-the-project-does)
- [Architecture](#architecture)
- [CI/CD pipeline](#cicd-pipeline)
- [DevOps coverage](#devops-coverage)
- [Tech stack](#tech-stack)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [API reference](#api-reference)
- [Configuration](#configuration)
- [Project milestones](#project-milestones)

---

## What the project does

| Part | Description |
|------|-------------|
| **taskflow-ui** | React 19 + Vite single-page app to create, complete and delete tasks. Light/dark theme. If the API is unreachable it automatically switches to **Demo mode** (tasks stored in `localStorage`) and re-checks `/health` every 15 s. |
| **taskflow-api** | Express 5 REST API. Tasks are stored in **DynamoDB**; each task is also archived as JSON to **S3** (`tasks/<id>.json`). Exposes `/health`, `/ready` and Prometheus `/metrics`. Structured JSON logging with pino. |
| **Platform** | Terraform, Docker, Docker Compose, GitHub Actions, Trivy, Docker Hub, Jenkins, Kubernetes (kind) with HPA, Cloudflare Workers. |

---

## Architecture

### Runtime architecture (Kubernetes on kind)

```mermaid
flowchart LR
    user([👤 User / Browser])

    subgraph edge [Cloudflare]
        cf["Workers Static Assets<br/>taskflow-ui dist/"]
    end

    subgraph kind [kind cluster · 1 control-plane + 2 workers]
        subgraph ns [namespace: taskflow]
            uisvc[[Service taskflow-ui<br/>NodePort 30030]]
            ui[Deployment taskflow-ui<br/>nginx-unprivileged]
            apisvc[[Service taskflow-api<br/>NodePort 30080]]
            api[Deployment taskflow-api<br/>2-5 replicas]
            hpa{{HPA<br/>CPU 70%}}
            cm[(ConfigMap<br/>taskflow-config)]
            sec[(Secret<br/>aws-creds)]
            floci[Deployment floci<br/>AWS emulator :4566]
            ddb[(DynamoDB<br/>taskflow-tasks)]
            s3[(S3<br/>taskflow-attachments)]
        end
    end

    user -->|:30030| uisvc --> ui
    user -.->|static site| cf
    user -->|REST :30080| apisvc --> api
    cf -.->|REST| apisvc
    hpa -. scales .-> api
    cm --> api
    sec --> api
    api -->|AWS SDK v3| floci
    floci --- ddb
    floci --- s3
```

### Application architecture

```mermaid
flowchart TB
    subgraph UI [taskflow-ui · React 19 + Vite]
        app[App.jsx]
        apijs[api.js<br/>online mode]
        demo[demoStore.js<br/>demo mode · localStorage]
        app --> apijs
        app --> demo
    end

    subgraph API [taskflow-api · Express 5]
        mw["helmet · cors · json · metrics · pino-http"]
        routes["/api/tasks · /api/info<br/>/health · /ready · /metrics"]
        db[db.js<br/>DynamoDB + S3 clients]
        mw --> routes --> db
    end

    apijs -->|HTTP JSON| mw
    db -->|PutItem / Scan / UpdateItem / DeleteItem| dynamo[(DynamoDB)]
    db -->|PutObject / DeleteObject| s3[(S3)]
    prom[Prometheus] -.->|scrape /metrics| routes
```

---

## CI/CD pipeline

```mermaid
flowchart LR
    dev([Developer]) -->|git push / PR| gh[GitHub]

    subgraph GA [GitHub Actions · CI]
        direction TB
        t1["1 · Lint + unit tests<br/>Jest ≥ 80% coverage<br/>frontend lint + build"]
        t2["2 · Integration<br/>Floci service container<br/>terraform fmt/validate/apply<br/>API smoke test"]
        t3["3 · Build & scan<br/>docker build<br/>Trivy · fail on CRITICAL"]
        t4["4 · Push<br/>Docker Hub :sha + :latest"]
        t1 --> t2 --> t3 --> t4
    end

    subgraph JK [Jenkins · CD]
        direction TB
        j1[Checkout<br/>poll SCM every 2 min]
        j2[Wait for CI image<br/>tag = commit SHA]
        j3["kubectl apply -k k8s/base<br/>rollout status"]
        j4["Smoke test<br/>curl /api/info in cluster"]
        j5[[On failure:<br/>rollout undo]]
        j1 --> j2 --> j3 --> j4
        j3 -.-> j5
        j4 -.-> j5
    end

    gh --> GA
    t4 --> hub[("Docker Hub<br/>kanishka2000/taskflow-api")]
    gh --> JK
    hub --> j2
    j3 --> k8s[kind cluster]
    gh -->|frontend build| cfw[Cloudflare Workers]
```

**Flow summary**

1. Every push / PR to `main` or `develop` runs lint and unit tests (backend coverage gate: 80 % statements, branches, functions, lines) and builds the frontend.
2. An integration job starts **Floci** as a service container, provisions DynamoDB + S3 with **Terraform**, starts the API and runs a create → list → metrics smoke test.
3. On `main` only, the API image is built (version = short SHA), scanned with **Trivy** (pipeline fails on fixable CRITICAL CVEs) and pushed to **Docker Hub** tagged with the full commit SHA and `latest`.
4. **Jenkins** polls the repo, waits until the image for that exact commit exists on Docker Hub, deploys it to the **kind** cluster with Kustomize, waits for the rolling update, runs an in-cluster smoke test and **automatically rolls back** if any step fails.

---

## DevOps coverage

| Area | Tooling | What is implemented |
|------|---------|---------------------|
| **Source control & branching** | Git, GitHub | Feature branches (`feature/*`, `fix/*`) → PR into `develop` → `main`. Conventional commit messages. |
| **Infrastructure as Code** | Terraform (`infra/terraform`) | DynamoDB table (`PAY_PER_REQUEST`, hash key `id`) and S3 bucket, tagged with `Project` / `Environment` / `ManagedBy`. AWS provider pointed at Floci via custom endpoints. `fmt` + `validate` enforced in CI. |
| **Local cloud emulation** | Floci | AWS-compatible DynamoDB + S3 on port 4566 — used in Compose, CI and Kubernetes, so no AWS account or cost is needed. |
| **Containerisation** | Docker | Multi-stage builds. API runs as non-root (UID 1000), OS packages patched with `apk upgrade`, **npm / npx / corepack removed** from the runtime image, built-in `HEALTHCHECK`. UI served by `nginx-unprivileged`. `.dockerignore` for both apps. |
| **Local orchestration** | Docker Compose | One command brings up Floci → Terraform (provisions resources, then exits) → API → UI with correct start ordering. |
| **Continuous Integration** | GitHub Actions | Lint, unit tests with coverage gate, frontend build, Terraform on Floci, live API smoke test. |
| **DevSecOps** | Trivy, helmet | Image scanning blocks the push on CRITICAL vulnerabilities; security headers via helmet; JSON body size limit; non-root containers with `allowPrivilegeEscalation: false`. |
| **Artifact registry** | Docker Hub | Immutable image tags per commit SHA plus `latest`. |
| **Continuous Delivery** | Jenkins (`Jenkinsfile`, `jenkins/Dockerfile`) | Custom Jenkins image with `kubectl`. Declarative pipeline: SCM polling, wait-for-image gate, Kustomize deploy, change-cause annotation, rollout status, smoke test, **automatic rollback**, workspace cleanup. |
| **Container orchestration** | Kubernetes on kind (`k8s/`) | 3-node cluster (1 control-plane + 2 workers). Namespace, ConfigMap, Secret, Deployments, NodePort Services, Kustomize. Rolling updates with `maxUnavailable: 0` (zero downtime). |
| **Health & self-healing** | Kubernetes probes | Liveness → `/health` (never touches AWS); readiness → `/ready` (calls DynamoDB `DescribeTable`), so pods only receive traffic when the database is reachable. |
| **Autoscaling** | HorizontalPodAutoscaler | API scales 2 → 5 replicas at 70 % CPU; resource requests and limits on every container. |
| **Observability** | prom-client, pino | Prometheus metrics `http_requests_total` and `http_request_duration_seconds` labelled by method / route pattern / status (low cardinality), plus Node.js default metrics. Structured JSON logs. `/api/info` reports version, pod name and environment. |
| **Edge / static hosting** | Cloudflare Workers (`frontend/wrangler.jsonc`) | UI deployed as Workers Static Assets with SPA fallback; Demo mode keeps it usable without a backend. |
| **Graceful shutdown** | Node.js | SIGTERM / SIGINT handling closes the HTTP server and AWS clients so Kubernetes rolling updates don't drop requests. |

---

## Tech stack

| Layer | Technology |
|-------|------------|
| Frontend | React 19, Vite, plain CSS (custom properties, light/dark) |
| Backend | Node.js 22, Express 5, AWS SDK v3 (DynamoDB, S3), pino, prom-client, helmet |
| Testing | Jest, Supertest, aws-sdk-client-mock |
| Data | Amazon DynamoDB, Amazon S3 (emulated by Floci) |
| IaC | Terraform ≥ 1.6, AWS provider ≥ 5 |
| Containers | Docker, Docker Compose, nginx-unprivileged |
| CI | GitHub Actions, Trivy, Docker Hub |
| CD | Jenkins (LTS, JDK 21), kubectl, Kustomize |
| Orchestration | Kubernetes (kind), HPA |
| Edge | Cloudflare Workers (Wrangler) |

---

## Repository structure

```text
taskflow-devops-platform/
├── .github/workflows/ci.yml   # GitHub Actions: test → integration → build/scan/push
├── backend/                   # taskflow-api (Express 5, CommonJS)
│   ├── src/
│   │   ├── app.js             # routes & middleware (exported, not started)
│   │   ├── config.js          # all env vars, read once
│   │   ├── db.js              # DynamoDB / S3 clients, ensureResources()
│   │   ├── logger.js          # pino logger
│   │   ├── metrics.js         # Prometheus registry & middleware
│   │   └── server.js          # start(), graceful shutdown
│   ├── tests/                 # Jest + Supertest + aws-sdk-client-mock
│   └── Dockerfile
├── frontend/                  # taskflow-ui (React 19 + Vite)
│   ├── src/                   # App.jsx, api.js, demoStore.js, index.css
│   ├── wrangler.jsonc         # Cloudflare Workers static assets
│   └── Dockerfile
├── infra/terraform/           # DynamoDB table + S3 bucket
├── jenkins/Dockerfile         # Jenkins LTS + kubectl + plugins
├── k8s/
│   ├── kind-config.yaml       # 1 control-plane + 2 workers, NodePort mappings
│   └── base/                  # namespace, floci, configmap, api, ui, hpa (Kustomize)
├── Jenkinsfile                # CD pipeline to kind with auto-rollback
└── docker-compose.yml         # full local stack
```

---

## Getting started

### Prerequisites

Docker, Node.js 22, and — for the Kubernetes part — `kind`, `kubectl` and Terraform.

### Option 1 — Docker Compose (whole stack, one command)

```bash
docker compose up --build
```

| Service | URL |
|---------|-----|
| UI | http://localhost:3000 |
| API | http://localhost:8080 |
| Floci (AWS emulator) | http://localhost:4566 |

### Option 2 — Run the apps locally

```bash
# Start the AWS emulator
docker run -d -p 4566:4566 floci/floci:latest

# API (creates the table and bucket on start)
cd backend
npm install
AWS_ENDPOINT_URL=http://localhost:4566 AUTO_CREATE=true npm run dev   # http://localhost:8080

# UI (new terminal)
cd frontend
npm install
npm run dev                                                           # http://localhost:5173
```

### Option 3 — Kubernetes on kind

```bash
kind create cluster --config k8s/kind-config.yaml

# UI image is built locally and loaded into the cluster
docker build -t taskflow-ui:local --build-arg VITE_API_URL=http://localhost:30080 ./frontend
kind load docker-image taskflow-ui:local --name taskflow

# Dummy credentials for Floci
kubectl create namespace taskflow
kubectl -n taskflow create secret generic aws-creds \
  --from-literal=AWS_ACCESS_KEY_ID=test --from-literal=AWS_SECRET_ACCESS_KEY=test

kubectl apply -k k8s/base
kubectl -n taskflow get pods,svc,hpa
```

The API needs its DynamoDB table and S3 bucket in the in-cluster Floci — create them with Terraform
(`terraform -chdir=infra/terraform apply -var aws_endpoint=<floci-url>` through a port-forward) or set
`AUTO_CREATE=true` in the ConfigMap.

| Service | URL |
|---------|-----|
| UI | http://localhost:30030 |
| API | http://localhost:30080 |

### Jenkins (CD)

```bash
docker build -t taskflow-jenkins ./jenkins
docker run -d --name jenkins -p 8081:8080 --network kind \
  -v jenkins_home:/var/jenkins_home taskflow-jenkins
```

Create a pipeline job pointing at this repository (`Jenkinsfile`) and add a **Secret file** credential
`kubeconfig-kind` containing the kind kubeconfig (`kind get kubeconfig --internal --name taskflow`).

### Tests and lint

```bash
cd backend && npm test        # Jest with 80% coverage gate
cd backend && npm run lint
cd frontend && npm run lint && npm run build
```

---

## API reference

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Liveness — always `200`, never calls AWS |
| `GET` | `/ready` | Readiness — checks DynamoDB with `DescribeTable` |
| `GET` | `/metrics` | Prometheus metrics |
| `GET` | `/api/info` | App name, version, pod hostname, environment |
| `GET` | `/api/tasks` | List all tasks (newest first) |
| `POST` | `/api/tasks` | Create a task `{ "title": "..." }` → saved to DynamoDB and S3 |
| `PATCH` | `/api/tasks/:id` | Update `title` and/or `done`; `404` if the task does not exist |
| `DELETE` | `/api/tasks/:id` | Delete a task from DynamoDB and S3 |

A task looks like:

```json
{ "id": "8f1c…", "title": "Write README", "done": false, "createdAt": "2026-12-08T10:00:00.000Z" }
```

---

## Configuration

**API (`backend`)**

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `8080` | HTTP port |
| `AWS_REGION` | `us-east-1` | AWS region |
| `AWS_ENDPOINT_URL` | — | Custom AWS endpoint (e.g. Floci `http://localhost:4566`) |
| `TABLE_NAME` | `taskflow-tasks` | DynamoDB table |
| `BUCKET_NAME` | `taskflow-attachments` | S3 bucket |
| `CORS_ORIGIN` | `*` | Allowed CORS origin |
| `APP_VERSION` | `dev` | Version shown in `/api/info` (set to the commit SHA in CI) |
| `AUTO_CREATE` | `false` | Create the table and bucket on start-up |
| `LOG_LEVEL` | `info` | pino log level |

**UI (`frontend`)**

| Variable | Default | Purpose |
|----------|---------|---------|
| `VITE_API_URL` | `http://localhost:8080` | API base URL — fixed at **build** time |

**GitHub Actions secrets:** `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`.
**Jenkins credentials:** `kubeconfig-kind` (secret file).

---

## Project milestones

| # | Milestone | Highlights |
|---|-----------|------------|
| 1 | Application | API + UI with unit tests and 80 % coverage gate |
| 2 | Terraform | DynamoDB + S3 as code on Floci |
| 3 | Docker | Multi-stage Dockerfiles and Compose stack |
| 4 | CI | GitHub Actions: tests → Terraform integration → build/push |
| 5 | Security | Trivy scanning, npm removed from runtime image, OS packages patched |
| 6 | Kubernetes | kind cluster, Kustomize manifests, probes, HPA |
| 7 | CD | Jenkins pipeline to kind with smoke test and auto-rollback |
| 8 | Edge | Cloudflare Workers static assets for the UI |
| 9 | Monitoring *(in progress)* | Prometheus, Grafana, ServiceMonitor, alert rules |

---

## Author

**Kanishka Semal Perera** — [GitHub](https://github.com/KanishkaSemalPerera)
