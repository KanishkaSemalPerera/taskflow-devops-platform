#!/usr/bin/env bash
# Start the TaskFlow local platform after a reboot.
set -e
cd "$(dirname "$0")"
echo "Starting kind cluster and Jenkins..."
docker start taskflow-control-plane taskflow-worker taskflow-worker2 jenkins >/dev/null
echo "Waiting for Kubernetes..."
until kubectl get nodes >/dev/null 2>&1; do sleep 3; done
kubectl wait --for=condition=Ready nodes --all --timeout=180s
kubectl -n taskflow wait --for=condition=available deployment/floci --timeout=180s
echo "Recreating DynamoDB table and S3 bucket in Floci..."
kubectl -n taskflow port-forward svc/floci 4566:4566 >/dev/null 2>&1 &
PF=$!
sleep 3
(cd infra/terraform && terraform workspace select k8s >/dev/null && terraform apply -auto-approve -input=false >/dev/null)
kill $PF
kubectl -n taskflow rollout status deployment/taskflow-api --timeout=180s
echo "Ready. API on http://localhost:30080  UI on http://localhost:30030  Jenkins on http://localhost:8081"
